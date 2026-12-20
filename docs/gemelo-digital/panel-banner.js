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
  function extension(){
    line=globalThis.redBanner.extend(plan,measured);
    const {points,links,feeds}=line;
    const sum=rows=>fmt(rows.reduce((s,r)=>s+r.length,0));
    const long=points.filter(p=>p.state==="long").length;
    item("ext-totals").textContent=(line.ports.length-2)+" sensores de vibración, 2 de paso y "+line.masters.length+
      " maestros en la línea con este perfil. Switch central con "+line.switchPorts+" puertos ocupados. "+
      (line.switchPorts>8?"Prever un switch de 16 puertos. ":"")+
      "La ampliación añade "+fmt(points.reduce((s,p)=>s+p.required,0))+" m de ramales IO-Link con reserva, "+sum(links)+" m de Ethernet y "+sum(feeds)+" m de alimentación de 24 V.";
    for(const p of points){
      if(!additional.has(p.uid)){
        const input=node("input");input.type="number";input.min=".01";input.step="any";
        input.setAttribute("aria-label","Ruta medida de "+p.uid+" en metros");
        const row=addRow(item("ext-ports"),[p.uid,p.master,"P"+p.port,input,"",""]);
        input.addEventListener("input",()=>{
          if(input.validity.valid&&input.valueAsNumber>0)measured[p.uid]=input.valueAsNumber;
          else delete measured[p.uid];
          extension();notify(plan,"meters");
        });
        additional.set(p.uid,{input,row});
      }
      const {input,row}=additional.get(p.uid);
      input.placeholder=fmt(p.raw);input.setAttribute("aria-invalid",String(!input.validity.valid));
      row.cells[4].textContent=fmt(p.required)+" m";
      row.cells[5].textContent=input.validity.valid?p.message:"Revisar medida";
      row.classList.toggle("net-custom",p.measured);
    }
    const bad=[...additional.values()].some(x=>!x.input.validity.valid);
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
    item("summary").replaceChildren(
      card("Motores cubiertos",b.motors+" / "+locations.length),card("Sensores",b.ports.length),
      card("Maestros de 8 puertos",count),card("Puertos libres",b.spares),
      card("Carga a 24 V",fmt(b.amps)+" A"),card("Equipos y M12",invalid?"Revisar":b.subtotal===null?"Por cotizar":"USD "+dollars(b.subtotal)));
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
    const table=item("cost-table");
    table.replaceChildren();
    for(const [profile,title] of Object.entries(profiles)){
      const d=calculate({...config,profile});
      const row=addRow(table,[title,d.ports.length,d.masters.length,d.spares,invalid?"Revisar":dollars(d.eqCost),
        invalid?"Revisar":d.missing?"Pendiente":dollars(d.patchCost),invalid?"Revisar":dollars(d.subtotal)]);
      row.classList.toggle("net-custom",profile===config.profile);
    }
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
    const values={profile:"cobertura",pilot:"piloto",topology:"red",uplink:"enlace",edge:"pasarela"};
    for(const name of choices){
      const value=query.get(values[name]);
      const field=item(name);
      if([...field.options].some(o=>o.value===value))field.value=value;
      else field.value=name==="edge"?"no":defaults[name];
      field.addEventListener("change",()=>{
        metrics.uplinkMetres.disabled=item("uplink").value==="wifi";
        item("pilot").disabled=!["plus","pilot"].includes(item("profile").value);
        onChange(refresh(true,show),name);
      });
    }
    metrics.uplinkMetres.disabled=item("uplink").value==="wifi";
    item("pilot").disabled=!["plus","pilot"].includes(item("profile").value);
    for(const field of Object.values(metrics))field.addEventListener("input",()=>onChange(refresh(false),"meters"));
    for(const key of ["sensor","master",...sizes]){
      const label=node("label",key==="sensor"?"Sensor":key==="master"?"Maestro":"M12 de "+key+" m");
      const field=priceFields[key]=node("input");
      Object.assign(field,{type:"number",min:"0",max:"100000",step:"any",value:defaults.prices[key]??"",placeholder:"Por cotizar",id:"b-price-"+key});
      field.addEventListener("input",()=>refresh(false));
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
  return {init,get plan(){return plan;},get line(){return line;}};
})();
