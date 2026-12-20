"use strict";

globalThis.panelBanner=(()=>{
  const {locations,defaults,profiles,sizes,calculate}=globalThis.redBanner;
  const item=k=>document.getElementById("b-"+k),fmt=(num,d=2)=>num.toLocaleString("es-PE",{maximumFractionDigits:d});
  const dollars=value=>value===null?"Por cotizar":value.toLocaleString("es-PE",{minimumFractionDigits:2,maximumFractionDigits:2});
  const custom={},priceFields={};
  const distances=["pitch","cross","depth","feed","rise","uplinkMetres","slack","margin"];
  const metrics=Object.fromEntries(distances.map(key=>[key,item(key)]));
  const choices=["profile","pilot","topology","uplink","edge"];
  const rows=new Map();
  let plan,notify,line;
  const measured={},additional=new Map();
  const {scopes,pilotMode,estimate}=globalThis.redBanner;
  const addFields=new Map();
  let activeQuote,quotes,exportRows;
  function syncScope(byProfile){
    const scope=item("scope"),prof=item("profile");
    if(byProfile&&pilotMode(prof.value))scope.value="pilot";
    if(byProfile&&!pilotMode(prof.value)&&scope.value==="pilot")scope.value="sec";
    const one=scope.value==="pilot";
    if(one!==pilotMode(prof.value))prof.value=one?(prof.value==="base"?"single":"pilot"):(prof.value==="single"?"base":"plus");
    // Los dos alcances del secador comparten el selector. Elegir 2 en total activa el piloto.
    for(const opt of prof.options)opt.hidden=!["sec","pilot"].includes(scope.value)&&pilotMode(opt.value);
    item("pilot").disabled=!one&&prof.value!=="plus";
    item("view").dataset.scope=one?"sec":scope.value;
    item("pilot-only").hidden=!one;
  }
  function refreshBudget(config,invalid){
    const scope=item("scope").value;
    const list=[];
    for(const s of Object.keys(scopes)){
      for(const mode of Object.keys(profiles)){
        if((s==="pilot")!==pilotMode(mode))continue;
        list.push(estimate({...config,profile:mode},s,measured));
      }
    }
    quotes=list;
    const q=activeQuote=list.find(q=>q.scope===scope&&q.profile===config.profile);
    const extInvalid=[...additional.values()].some(o=>!o.row.hidden&&!o.input.validity.valid&&!o.input.dataset.uid.startsWith("AC-")&&(scope==="general"||scope==="presec"&&o.input.dataset.uid.startsWith("PS-")));
    const bad=invalid||extInvalid;
    const price=v=>v==null?"Pendiente":"USD "+dollars(v);
    const cells=item("cost-table");cells.replaceChildren();
    const head=["Alcance","Cobertura","Motores","Sensores","Maestros","Libres","Equipos USD","M12 USD","Parcial USD"];
    const comparison=list.map(a=>{
      const values=[scopes[a.scope],profiles[a.profile],a.motors,a.ports.length,a.masters,a.spares,a.equip,a.patch,a.subtotal];
      const choose=node("button",profiles[a.profile]);choose.type="button";choose.className="quote-option";
      choose.setAttribute("aria-pressed",String(a===q));
      choose.setAttribute("aria-label",scopes[a.scope]+" · "+profiles[a.profile]);
      choose.onclick=()=>{item("scope").value=a.scope;item("profile").value=a.profile;item("scope").dispatchEvent(new Event("change"));};
      const row=addRow(cells,[values[0],choose,...values.slice(2,6),...values.slice(6).map(d=>invalid||a===q&&bad?"Revisar":d===null?"Pendiente":dollars(d))]);
      row.classList.toggle("net-custom",a===q);
      return values.map(v=>v===null?"Pendiente":v);
    });
    const extraBody=item("extra-list");
    for(const {row} of addFields.values())row.hidden=true;
    let open=0,additionalUSD=0,wrong=false;
    const optional=[];
    for(const [key,label,units] of q.extras){
      const k=key==="switch"?key+(q.net.switchPorts>8?16:8):["other","source"].includes(key)?key+"-"+scope+"-"+q.profile:key;
      if(!addFields.has(k)){
        const input=node("input");Object.assign(input,{type:"number",min:"0",step:"any",placeholder:"Por cotizar"});
        input.dataset.unit=k;input.setAttribute("aria-label","USD · "+label);
        const row=addRow(extraBody,[label,"",input,""]);
        input.oninput=()=>notify(refresh(false),"prices");
        addFields.set(k,{row,input});
      }
      const {row,input}=addFields.get(k);row.hidden=false;row.cells[1].textContent=fmt(units,3);
      const ok=input.validity.valid&&Number.isFinite(input.valueAsNumber);
      wrong||=!input.validity.valid;
      const usd=ok?Math.round(units*input.valueAsNumber*100)/100:null;
      if(ok)additionalUSD+=usd;else open++;
      row.cells[3].textContent=price(usd);
      optional.push([label,units,ok?input.valueAsNumber:"",usd??"Pendiente"]);
    }
    const combined=q.subtotal==null?null:Math.round((q.subtotal+additionalUSD)*100)/100;
    const invalidInput=bad||wrong;
    item("quote-export").disabled=invalidInput;
    item("view").disabled=invalidInput;
    item("view").textContent="Visualizar en 3D · "+q.ports.length+(q.ports.length===1?" sensor":" sensores");
    item("view").title=scopes[scope]+" · "+profiles[q.profile]+" · Solo infraestructura IoT";
    item("quote-detail").replaceChildren();
    const parts=q.items.map(([label,qty,unit])=>{
      const amount=Number.isFinite(unit)?Math.round(qty*unit*100)/100:null;
      addRow(item("quote-detail"),[label,qty,price(unit),price(amount)]);
      return [label,qty,unit??"",amount??"Pendiente"];
    });
    item("quote-total").textContent=invalidInput?"Revisa las entradas":combined===null?"Cotización pendiente":price(combined);
    item("quote-status").textContent=invalidInput?"Corrige los valores marcados.":q.pending?
      q.pending+" rutas sin precio o sin extensión apta. "+(q.long?"Hay "+q.long+" que superan 20 m.":"Revisa las longitudes y precios M12."):
      open?"Subtotal con precios disponibles. Faltan "+open+" partidas opcionales.":"Total de las partidas ingresadas.";
    if(!invalidInput&&pilotMode(q.profile)){
      item("quote-status").textContent="Secador · "+config.pilot+" · "+q.ports.length+(q.ports.length===1?" sensor":" sensores")+" y 1 maestro. "+item("quote-status").textContent;
    }
    item("quote-info").textContent=fmt(q.io,2)+" m de IO-Link con reserva · "+fmt(q.eth,2)+" m de Ethernet · "+fmt(q.dc,2)+" m de 24 V · "+q.net.switchPorts+
      " puertos de switch."+(q.count?" Dos puertos IO-Link se reservan para el acumulador. Los dos detectores y sus cables se cotizan aparte.":"");
    item("summary").replaceChildren(card("Motores",q.motors),card("Sensores",q.ports.length),card("Maestros",q.masters),
      card("Puertos libres",q.spares),card("Equipos",bad?"Revisar":price(q.equip)),card("Extensiones M12",bad?"Revisar":price(q.patch)));
    exportRows=[["Presupuesto referencial · USD",scopes[scope],profiles[q.profile]],["Piloto",config.pilot,"Topología del secador",config.topology,"Enlace",config.uplink,"Pasarela",config.edge?"Sí":"No"],
      ["Puntos de vibración",q.ports.length,"Motores",q.motors,"Maestros",q.masters,"Puertos reservados para conteo",q.count],
      ["Partida","Cantidad","Precio unitario USD","Importe USD"],...parts,["Equipos y M12","","",q.subtotal??"Pendiente"],
      ...optional,["Importe con precios disponibles","","",combined??"Pendiente"],["Pendientes",open,"Rutas sin cotizar",q.pending],
      ["Solo vibración. No incluye sensores de conteo, lazos ambientales ni gastos no ingresados."],[],head,...comparison,[],
      ["Motor","Apoyo","Maestro","Puerto","Ruta m","Con reserva m","M12 m","Estado"],
      ...q.ports.map(p=>[p.motor,p.side,p.master,p.port,p.raw,p.required,p.stock??"",p.message])];
  }
  function extension(){
    const lineBase=pilotMode(plan.cfg.profile)?calculate({...plan.cfg,profile:"base"}):plan;
    line=globalThis.redBanner.extend(lineBase,measured);
    const {points,links,feeds}=line;
    const sum=rows=>fmt(rows.reduce((s,r)=>s+r.length,0));
    const long=points.filter(p=>p.state==="long").length;
    item("ext-totals").textContent=(line.ports.length-2)+" sensores de vibración, 2 de paso y "+line.masters.length+
      " maestros en la línea con este perfil. Switch central con "+line.switchPorts+" puertos ocupados. "+
      (line.switchPorts>8?"Prever un switch de 16 puertos. ":"")+
      "La ampliación añade "+fmt(points.reduce((s,p)=>s+p.required,0))+" m de ramales IO-Link con reserva, "+sum(links)+" m de Ethernet y "+sum(feeds)+" m de alimentación de 24 V.";
    for(const {row} of additional.values())row.hidden=true;
    for(const p of points){
      if(!additional.has(p.key)){
        const input=node("input");input.type="number";input.min=".01";input.step="any";
        input.dataset.uid=p.uid;input.setAttribute("aria-label","Ruta medida de "+p.uid+" en metros");
        const row=addRow(item("ext-ports"),[p.uid,p.master,"P"+p.port,input,"",""]);
        input.addEventListener("input",()=>{
          if(input.validity.valid&&input.valueAsNumber>0)measured[p.key]=input.valueAsNumber;
          else delete measured[p.key];
          notify(refresh(false),"meters");
        });
        additional.set(p.key,{input,row});
      }
      const {input,row}=additional.get(p.key);
      row.hidden=false;
      input.placeholder=fmt(p.raw);input.setAttribute("aria-invalid",String(!input.validity.valid));
      row.cells[4].textContent=fmt(p.required)+" m";
      row.cells[5].textContent=input.validity.valid?p.message:"Revisar medida";
      row.classList.toggle("net-custom",p.measured);
    }
    const bad=[...additional.values()].some(x=>!x.row.hidden&&!x.input.validity.valid);
    item("ext-status").textContent=[bad?"Hay medidas inválidas. Se muestra la estimación.":"",
      long?long+" ramales exceden 20 m. Reubica el maestro.":"",
      links.some(x=>x.length>100)?"Revisar troncales Ethernet de más de 100 m.":"",
      "Confirmar caída de tensión y consumo de los detectores antes de dimensionar la fuente."].filter(Boolean).join(" ");
    item("ext-export").disabled=bad;
  }
  function exportLine(){
    const data=[["Línea · estimación",profiles[line.cfg.profile],"Switch OT",line.switchPorts,"puertos usados"],
      ["Punto","Tipo","Maestro","Puerto","Origen","Ruta m","Con reserva m","Estado"],
      ...line.ports.map(p=>[p.uid,p.count?"Detector de caña":"QM30VT3-KQP",p.master,p.port,p.measured?"Medición":"Propuesta",p.raw,p.required,p.message]),
      [],["Ramal","Origen","Destino","Longitud con reserva (m)"],
      ...line.ethernet.map(p=>["Ethernet",p.from,p.to,p.length]),
      ...line.feeders.map(p=>["24 V CC",p.from,p.to,p.length]),
      ["Ethernet","SW-OT",line.cfg.uplink==="wifi"?"Puente Wi-Fi":"Red OT",line.uplink],
      ...(line.cfg.edge?[["Ethernet","SW-OT","Pasarela",line.local]]:[]),
      [],["Control ambiental local, accionamientos y cableado de potencia fuera de este metrado."]];
    save(data,"linea-pavan-"+line.cfg.profile+".csv");
  }
  function node(tag,content){
    const el=document.createElement(tag);
    if(content!==undefined)el.textContent=content;
    return el;
  }
  function addRow(body,cells){
    const row=node("tr");
    for(const value of cells){
      const cell=node("td");
      if(value instanceof Node)cell.append(value);else cell.textContent=value;
      row.append(cell);
    }
    body.append(row);
    return row;
  }
  function settings(){
    const config={...defaults,prices:{},custom};
    for(const id of choices)config[id]=item(id).value;
    config.edge=config.edge==="yes";
    const bad=[];
    for(const [key,field] of Object.entries(metrics)) {
      const valid=field.disabled||field.checkValidity()&&Number.isFinite(field.valueAsNumber);
      field.setAttribute("aria-invalid",String(!valid));
      if(!valid)bad.push(key);
      config[key]=valid&&!field.disabled?field.valueAsNumber:defaults[key];
    }
    for(const [key,field] of Object.entries(priceFields)){
      const valid=field.checkValidity()&&Number.isFinite(field.valueAsNumber);
      const empty=field.value===""&&!field.validity.badInput;
      const mandatory=["master","sensor"].includes(key);
      field.setAttribute("aria-invalid",String(!valid&&(!empty||mandatory)));
      if(!valid&&(!empty||mandatory))bad.push(key);
      config.prices[key]=valid?field.valueAsNumber:mandatory?defaults.prices[key]:null;
    }
    return {config,bad};
  }
  function card(label,value){
    const div=node("div");div.append(node("dt",label),node("dd",value));return div;
  }
  function createRows(show){
    const body=item("ports");
    rows.clear();
    body.replaceChildren();
    for(const p of plan.ports){
      const length=node("input");
      Object.assign(length,{type:"number",min:"0.15",max:"500",step:"any",value:custom[p.key]??""});
      length.setAttribute("aria-label","Ruta real de "+p.uid+" en metros");
      length.dataset.branch=p.uid;
      length.addEventListener("input",()=>{
        const ok=length.checkValidity();
        length.setAttribute("aria-invalid",String(!ok));
        if(!length.value||!ok)delete custom[p.key];
        else custom[p.key]=length.valueAsNumber;
        notify(refresh(false),"meters");
      });
      const button=node("button","Aislar");
      button.className="button secondary";
      button.type="button";
      button.setAttribute("aria-label","Aislar ruta de "+p.motor);
      button.addEventListener("click",()=>show("ruta",p.motor));
      const row=addRow(body,[p.floor,p.uid,p.master,"P"+p.port,length,"","",button]);
      rows.set(p.uid,{row,length});
    }
  }
  function refresh(rebuild,show){
    const {config,bad}=settings();
    plan=calculate(config);
    extension();
    if(rebuild)createRows(show);
    const b=plan,errs=[];
    const star=calculate({...config,topology:"star"}),chain=calculate({...config,topology:"chain"});
    const savings=star.eth-chain.eth;
    const count=b.masters.length,radio=config.uplink==="wifi";
    const badFields=bad.length||[...rows.values()].some(r=>!r.length.checkValidity());
    if(badFields)errs.push("Revisa los campos señalados. Se muestran valores de referencia mientras corriges el dato.");
    if(b.cErrors)errs.push(b.cErrors+" rutas superan 20 m con reserva. Acerca el maestro o distribuye los puntos antes de comprar.");
    if(b.special)errs.push(b.special+" extensiones especiales. Verifica la longitud y el conector, sin superar 20 m con el chicote.");
    if(b.maxEth>100)errs.push("Hay un tramo Ethernet superior a 100 m. Revisa el canal real y considera fibra.");
    if(b.invalidFeed)errs.push("La distancia hasta el centro del piso es incompatible con el desplazamiento al primer maestro. Mide cada alimentador.");
    const message=errs.join(" ");
    const invalid=badFields||b.invalidFeed;
    item("length-alert").textContent=message;
    item("length-alert").hidden=!message;
    item("export").disabled=!!invalid;
    refreshBudget(config,!!invalid);
    const schedule=b.ports.filter(p=>p.state==="ok");
    const ordered=Object.entries(b.counts).map(([k,v])=>v+" × "+k+" m").join(" + ");
    const orderTxt=schedule.length?ordered+" = "+b.ordered+" m en "+schedule.length+" extensiones estándar. ":"";
    item("scheme").textContent=invalid?message:
      count+" ramal"+(count===1?"":"es")+" de 24 V desde el gabinete y "+b.switchPorts+" puertos de switch en uso. "+
      (count===1?"El piloto usa un maestro reutilizable. ":savings>=0?"La cadena ahorra "+fmt(savings)+" m de Ethernet frente a la estrella y comparte el riesgo de corte entre pisos. ":"La estrella usa menos cable con estas distancias. ")+
      (radio?"El puente exterior solo reemplaza el enlace de salida de planta. ":"")+
      (config.edge?"La pasarela permite almacenar y consolidar lecturas. ":"El maestro asume la función de pasarela si el servicio MQTT es compatible. ")+
      (message||"Importes de referencia sin instalación.");
    item("scheme").classList.toggle("net-error",!!message);
    item("order").textContent=orderTxt+(b.missing?"Hay "+b.missing+" ramales sin precio o sin longitud apta. ":"")+
      "Los "+fmt(b.ports.length*.15)+" m de chicotes ya vienen con los sensores. El total de extensiones se obtiene eligiendo la menor longitud de la lista que cubra cada ruta.";
    item("dist-info").textContent=invalid?"Corrige los valores para exportar.":
      b.measured+" de "+b.ports.length+" rutas editadas. IO-Link con holgura y reserva "+fmt(b.io)+" m. Mayor recorrido "+fmt(b.max)+" m. "+
      "Alimentación a maestros "+fmt(b.dc)+" m. Ethernet local "+fmt(b.eth)+" m. "+
      (radio?"Latiguillo de 2 m al puente exterior. ":"Enlace al punto de red "+fmt(b.uplink)+" m. ")+
      (config.edge?"Latiguillo de 2 m al equipo local. ":"")+"Faltan las acometidas y los puentes internos de 24 V.";
    for(const p of b.ports){
      const entry=rows.get(p.uid);
      if(!entry)continue;
      const {row,length}=entry;
      if(!p.measured)length.placeholder=String(p.raw);
      row.cells[5].textContent=fmt(p.required,3);
      row.cells[6].textContent=p.message;
      row.classList.toggle("net-error",p.state!=="ok");
      row.classList.toggle("net-custom",p.measured);
    }
    const trunk=item("trunks");
    trunk.replaceChildren();
    b.masters.forEach((m,i)=>addRow(trunk,[m.id,m.ports.length+"/8",m.network.from,m.network.kind,
      b.invalidFeed?"Revisar":fmt(m.network.length),b.invalidFeed?"Revisar":fmt(b.feeders[i].length),fmt(m.amps)]));

    item("costs").classList.toggle("invalid-values",!!bad.length);
    return plan;
  }
  function exportCSV(){
    const {cfg,ports,feeders,ethernet}=plan;
    const data=[["Anteproyecto Banner",profiles[cfg.profile],"Piloto de ejemplo",cfg.pilot,"Reserva %",cfg.margin,"Holgura m",cfg.slack],
      ["Piso","Motor","Apoyo","Maestro","Puerto","Origen del dato","Ruta m","Con reserva m","Extensión m","Chicote m","Estado","USD extensión"],
      ...ports.map(p=>[p.floor,p.motor,p.side,p.master,p.port,p.measured?"Entrada del usuario":"Estimación",p.raw,p.required,p.stock??"",.15,p.message,cfg.prices[p.stock]??""]),
      [],["Tipo","Desde","Hasta","Metros","Conector o corriente"],
      ...ethernet.map(p=>["Ethernet",p.from,p.to,p.length,p.kind]),
      ...feeders.map(p=>["24 V CC",p.from,p.to,p.length,p.amps+" A"]),
      ["Ethernet","SW-OT",cfg.uplink==="wifi"?"Puente Wi-Fi":"Red OT",plan.uplink,"RJ45"],
      ...(cfg.edge?[["Ethernet","SW-OT","Pasarela local",plan.local,"RJ45"]]:[]),
      [],["Partida","Cantidad","USD unitario","USD parcial"],
      ["QM30VT3-KQP",ports.length,cfg.prices.sensor,(cfg.prices.sensor*ports.length).toFixed(2)],
      ["DXMR110-8K",plan.masters.length,cfg.prices.master,(cfg.prices.master*plan.masters.length).toFixed(2)],
      ...Object.entries(plan.counts).map(([s,c])=>["Extensión M12 de "+s+" m",c,cfg.prices[s]??"",cfg.prices[s]==null?"Pendiente":(c*cfg.prices[s]).toFixed(2)]),
      ["Parcial solo equipos y extensiones","","",plan.subtotal??"Pendiente"],
      ["No incluye montaje, infraestructura, envío, impuestos ni servicios. Validar temperaturas, humedad, rutas y compatibilidad antes de instalar."]];
    save(data,"red-banner-"+cfg.profile+"-"+cfg.topology+".csv");
  }
  function save(data,name){
    const csv=data.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");
    const link=node("a");
    link.href=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}));
    link.download=name;
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  function init(onChange,show){
    notify=onChange;
    const query=new URLSearchParams(location.search);
    for(const id of locations)item("pilot").add(new Option(id,id));
    item("scope").value=Object.hasOwn(scopes,query.get("alcance"))?query.get("alcance"):query.get("vista")==="presec"?"presec":"sec";
    item("scope").addEventListener("change",()=>{
      syncScope(false);
      onChange(refresh(true,show),"scope");
    });
    item("quote-export").onclick=()=>save(exportRows,"presupuesto-"+activeQuote.scope+"-"+activeQuote.profile+".csv");
    const values={profile:"cobertura",pilot:"piloto",topology:"red",uplink:"enlace",edge:"pasarela"};
    for(const name of choices){
      const value=query.get(values[name]);
      const field=item(name);
      if([...field.options].some(o=>o.value===value))field.value=value;
      else field.value=name==="edge"?"no":defaults[name];
      field.addEventListener("change",()=>{
        metrics.uplinkMetres.disabled=item("uplink").value==="wifi";
        syncScope(name==="profile");
        onChange(refresh(true,show),name);
      });
    }
    metrics.uplinkMetres.disabled=item("uplink").value==="wifi";
    syncScope(query.has("cobertura"));
    for(const field of Object.values(metrics))field.addEventListener("input",()=>onChange(refresh(false),"meters"));
    for(const key of ["sensor","master",...sizes]){
      const label=node("label",key==="sensor"?"Sensor":key==="master"?"Maestro":"M12 de "+key+" m");
      const field=priceFields[key]=node("input");
      Object.assign(field,{type:"number",min:"0",max:"100000",step:"any",value:defaults.prices[key]??"",placeholder:"Por cotizar",id:"b-price-"+key});
      field.addEventListener("input",()=>onChange(refresh(false),"prices"));
      label.append(field);item("prices").append(label);
    }
    item("export").addEventListener("click",exportCSV);
    item("ext-export").addEventListener("click",exportLine);
    item("defaults").addEventListener("click",()=>{
      for(const [k,v] of Object.entries(metrics))v.value=defaults[k];
      for(const key of Object.keys(custom))delete custom[key];
      for(const [key,o] of additional){delete measured[key];o.input.value="";}
      onChange(refresh(true,show),"meters");
    });
    return refresh(true,show);
  }
  return {init,get plan(){return plan;},get line(){return line;},get combined(){return globalThis.redBanner.extend(pilotMode(plan.cfg.profile)?calculate({...plan.cfg,profile:"base"}):plan,measured,"presec");},get budget(){return activeQuote;},get quotes(){return quotes;}};
})();
