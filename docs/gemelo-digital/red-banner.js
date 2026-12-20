"use strict";

// Datos del anteproyecto. Las posiciones SE son ilustrativas y no son etiquetas de planta.
globalThis.redBanner=(()=>{
  const floors=globalThis.plantaCableado.groups.filter(g=>/^S[1-3]$/.test(g.key));
  const locations=floors.flatMap(g=>g.fans.map(f=>f.id));
  const sizes=[1,2,3,4,5,10,15];
  const profiles={single:"Piloto · 1 sensor",pilot:"Piloto · 2 sensores",base:"Uno por motor",plus:"Uno por motor + otro en piloto",dual:"Dos por motor"};
  const scopes={pilot:"Motor piloto",sec:"Secador",presec:"Secador y presecado",general:"Línea completa"};
  const pilotMode=p=>p==="single"||p==="pilot";
  const defaults={profile:"base",pilot:"SE-21",topology:"star",uplink:"lan",edge:false,
    pitch:3.5,cross:4.5,depth:3,feed:9,rise:3,uplinkMetres:15,margin:10,slack:.50,custom:{},
    prices:{sensor:349,master:707,5:49,10:64,15:79}};
  const n=value=>Math.round(value*10000)/10000;
  const money=value=>Math.round(value*100)/100;
  const allowance=(length,cfg)=>n((length+cfg.slack)*(1+cfg.margin/100));
  const total=(rows,key)=>n(rows.reduce((sum,row)=>sum+row[key],0));
  const masterId=(floor,i)=>"MA-"+floor+(i===1?"A":"B");
  const cableSpec=required=>{
    if(required>20)return {stock:null,state:"long",message:"Excede 20 m. Acercar el maestro."};
    const stock=sizes.find(size=>size+.15>=required);
    if(!stock)return {stock:null,state:"special",message:"Cotizar longitud especial ≤ 19,85 m."};
    return {stock,state:"ok",message:stock+" m + 0,15 m"};
  };
  function calculate(options={}){
    const cfg={...defaults,...options,prices:{...defaults.prices,...options.prices}};
    if(!locations.includes(cfg.pilot))cfg.pilot=defaults.pilot;
    if(!Object.hasOwn(profiles,cfg.profile))cfg.profile=defaults.profile;
    const dual=cfg.profile==="dual",pilotOnly=pilotMode(cfg.profile);
    const ports=[],masters=[],ethernet=[],feeders=[],counts={},motors=new Set();
    let patchCost=0,missing=0;
    for(const group of floors){
      const floor=Number(group.area);
      if(pilotOnly&&!group.fans.some(f=>f.id===cfg.pilot))continue;
      // Un punto por motor llena los ocho puertos. El noveno obliga a dividir ese piso.
      const split=dual||cfg.profile==="plus"&&group.fans.some(f=>f.id===cfg.pilot);
      const indices=group.fans.map((_,i)=>i);
      const banks=split?[indices.slice(0,4),indices.slice(4)]:[indices];
      banks.forEach((bank,b)=>{
        const center=(group.fans[bank[0]].station+group.fans[bank.at(-1)].station)/2;
        const id=masterId(floor,b+1);
        const master={id,floor,group,center,bank:b,x:(group.fans[bank[0]].x+group.fans[bank.at(-1)].x)/2,
          y:group.base+.62,z:1.99,ports:[]};
        masters.push(master);
        for(const i of bank) {
          const fan=group.fans[i];
          if(pilotOnly&&fan.id!==cfg.pilot)continue;
          motors.add(fan.id);
          const two=dual||cfg.profile==="pilot"||cfg.profile==="plus"&&fan.id===cfg.pilot;
          for(const side of two?["I","D"]:["I"]){
            const slot=bank.indexOf(i);
            const port=pilotOnly?(side==="I"?1:2):dual?slot*2+(side==="I"?1:2):side==="I"?slot+1:5;
            const uid=fan.id+"-"+side;
            const key=(split?"dos/":"uno/")+uid;
            const measured=Number.isFinite(cfg.custom[key])&&cfg.custom[key]>0;
            const raw=measured?cfg.custom[key]:n(cfg.cross+(fan.z<0?cfg.depth:0)+cfg.pitch*Math.abs(fan.station-center));
            const required=allowance(raw,cfg), spec=cableSpec(required);
            const row={uid,key,floor,fan,motor:fan.id,side,port,master:id,raw,required,measured,...spec};
            ports.push(row);
            master.ports.push(row);
            if(spec.stock)counts[spec.stock]=(counts[spec.stock]||0)+1;
            if(!spec.stock||!Number.isFinite(cfg.prices[spec.stock]))missing++;
            else patchCost+=cfg.prices[spec.stock];
          }
        }
        // La alimentación es radial, incluso cuando se elige una cadena Ethernet.
        const length=allowance(cfg.feed+cfg.pitch*(center-(group.stations-1)/2)+cfg.rise*(floor-1),cfg);
        const previous=masters.find(m=>m.bank===b&&m.floor===floor-1);
        const cascade=cfg.topology==="chain"&&previous;
        const link={from:cascade?previous.id:"SW-OT",to:id,
          length:cascade?allowance(cfg.rise+Math.abs(center-previous.center)*cfg.pitch,cfg):length,kind:cascade?"M12 D / M12 D":"RJ45 / M12 D"};
        ethernet.push(link);
        master.network=link;
        master.amps=n(.15+.05*master.ports.length);
        feeders.push({from:"PS-24",to:id,length,amps:master.amps});
      });
    }
    const cErrors=ports.filter(p=>p.state==="long").length;
    const special=ports.filter(p=>p.state==="special").length;
    const eqCost=money(ports.length*cfg.prices.sensor+masters.length*cfg.prices.master);
    const uplink=cfg.uplink==="wifi"?2:allowance(cfg.uplinkMetres,cfg);
    const local=cfg.edge?2:0;
    const invalidFeed=feeders.some(f=>f.length<=0)||masters.some(m=>m.bank===1)&&cfg.feed<=cfg.pitch;
    const maxEth= Math.max(...ethernet.map(c=>c.length),uplink);
    const amps=total(masters,"amps");
    return {cfg,masters,ports,ethernet,feeders,counts,motors:motors.size,spares:8*masters.length-ports.length,
      io:total(ports,"required"),ordered:ports.reduce((a,r)=>a+(r.stock||0),0),max:Math.max(...ports.map(p=>p.required)),
      measured:ports.filter(p=>p.measured).length,dc:total(feeders,"length"),eth:total(ethernet,"length"),
      uplink,local,maxEth,invalidFeed,amps,watts:n(amps*24),eqCost,patchCost:money(patchCost),
      subtotal:missing?null:money(eqCost+patchCost),cErrors,special,missing,
      switchPorts:ethernet.filter(e=>e.from==="SW-OT").length+1+(cfg.edge?1:0)};
  }
  function routeFor(plan,id){
    let curr=plan.masters.find(m=>m.id===id);
    const links=[];
    while(curr){
      links.push(curr.network);
      curr=plan.masters.find(m=>m.id===curr.network.from);
    }
    return links;
  }
  // Los dos contadores se representan aparte de la cotización de vibración.
  function extend(base,measures={},scope="general"){
    const {cfg}=base,{groups}=globalThis.plantaCableado;
    const dual=cfg.profile==="dual";
    const rack=globalThis.recorrido3D.step("acumulado");
    const extra=[],points=[],feeds=[],links=[];
    const p=groups[0],hu=groups.find(g=>g.area==="hu"),en=groups.find(g=>g.area==="en");
    const counters=[{id:"AC-IN",x:rack.left+.13,y:.78,z:1.18},{id:"AC-OUT",x:rack.right-.13,y:1.24,z:1.18}];
    function add(id,zone,x,fans,run){
      const master={id,floor:0,zone,x,y:.98,z:1.99,ports:[],bank:0};
      extra.push(master);
      const channels=fans.flatMap(f=>dual&&!f.id.startsWith("AC-")?[[f,"I"],[f,"D"]]:[[f,"I"]]);
      channels.forEach(([fan,side],i)=>{
        const count=fan.id.startsWith("AC-"),uid=fan.id+(count?"":"-"+side),key=(dual?"dos/":"uno/")+uid;
        const area=count?"acumulado":globalThis.plantaCableado.byId.get(fan.id).group.area;
        const measured=Number.isFinite(measures[key])&&measures[key]>0;
        const raw=measured?measures[key]:n(count?1.28+Math.abs(x-fan.x):zone==="Presecado"?
          cfg.cross+(fan.z<0?cfg.depth:0)+Math.abs(x-fan.x):cfg.cross+Math.abs(fan.x-x));
        const required=allowance(raw,cfg);
        const spec=count?{stock:null,state:required>20?"long":"ok",message:required>20?"Reubicar el maestro":"Cable por definir"}:cableSpec(required);
        const row={area,uid,key,fan,motor:fan.id,count,side:count?"":side,master:id,port:i+1,measured,raw,required,...spec};
        master.ports.push(row);points.push(row);
      });
      const length=allowance(run,cfg);
      master.network={from:"SW-OT",to:id,length,kind:"RJ45 / M12 D"};
      links.push(master.network);
      feeds.push({from:"PS-24",to:id,length});
    }
    const perBank=dual?4:8;
    for(let i=0;i<Math.ceil(p.fans.length/perBank);i++){
      const bank=p.fans.slice(i*perBank,(i+1)*perBank);
      const x=(bank[0].x+bank.at(-1).x)/2;
      add("MA-PS"+(i+1),"Presecado",x,bank,3+Math.abs(x+1.45));
    }
    if(scope==="general"){
      if(dual){
        add("MA-HU","Humidificado y enfriado",hu.right,[...hu.fans,...en.fans.slice(0,2)],3+Math.abs(hu.right+1.45));
        add("MA-FIN","Enfriado y conteo",en.right-.38,[...en.fans.slice(2),...counters],3+Math.abs(en.right-.38+1.45));
      }else add("MA-FIN","Salida",en.right-.38,[...hu.fans,...en.fans,...counters],3+Math.abs(en.right-.38+1.45));
    }
    return {...base,masters:[...base.masters,...extra],ports:[...base.ports,...points],switchPorts:base.switchPorts+extra.length,
      ethernet:[...base.ethernet,...links],feeders:[...base.feeders,...feeds],extra,points,feeds,links,
      cErrors:base.cErrors+points.filter(a=>a.state==="long").length};
  }
  // Un solo inventario para el presupuesto, los puertos y las rutas de cada escenario.
  function estimate(options,scope,measures={}){
    const profile=options.profile;
    if(pilotMode(profile))scope="pilot";
    const base=calculate(options);
    const net=["presec","general"].includes(scope)?extend(base,measures,scope):base;
    const ports=net.ports.filter(p=>!p.count),count=net.ports.length-ports.length;
    const {prices}=net.cfg,counts={};
    for(const p of ports)if(p.stock)counts[p.stock]=(counts[p.stock]||0)+1;
    const masters=net.masters.length,motors=new Set(ports.map(p=>p.motor)).size;
    const equip=money(ports.length*prices.sensor+masters*prices.master);
    const pending=ports.filter(p=>!p.stock||!Number.isFinite(prices[p.stock])).length;
    const patch=pending?null:money(ports.reduce((a,p)=>a+prices[p.stock],0));
    const subtotal=pending?null:money(equip+patch);
    const eth=n(total(net.ethernet,"length")+net.uplink+net.local),dc=total(net.feeders,"length");
    const items=[["Sensor QM30VT3-KQP",ports.length,prices.sensor],["Maestro DXMR110-8K",masters,prices.master],
      ...Object.entries(counts).map(([k,c])=>["M12 de "+k+" m",c,prices[k]])];
    const extras=[["eth","Ethernet (m)",eth],["dc","Cable de 24 V (m)",dc],
      ["power","Ramal protegido por maestro",masters],["switch","Switch de "+(net.switchPorts>8?16:8)+" puertos",1],
      ["source","Fuente de 24 V",1],["mount","Montaje por punto",ports.length],
      ["edge","Pasarela",+net.cfg.edge],["radio","Puente Wi-Fi",+(net.cfg.uplink==="wifi")],
      ["other","Otros costos del alcance",1]].filter(v=>v[2]>0);
    return {scope,profile,net,ports,count,masters,motors,spares:masters*8-ports.length-count,items,extras,
      equip,patch,pending,subtotal,dc,eth,counts,io:total(ports,"required"),long:ports.filter(p=>p.state==="long").length};
  }
  return {floors,locations,defaults,profiles,scopes,pilotMode,sizes,calculate,cableSpec,routeFor,extend,estimate};
})();
