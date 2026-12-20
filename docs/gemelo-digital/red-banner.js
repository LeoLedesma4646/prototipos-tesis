"use strict";

// Datos del anteproyecto. Las posiciones SE son ilustrativas y no son etiquetas de planta.
globalThis.redBanner=(()=>{
  const floors=globalThis.plantaCableado.groups.filter(g=>/^S[1-3]$/.test(g.key));
  const locations=floors.flatMap(g=>g.fans.map(f=>f.id));
  const sizes=[1,2,3,4,5,10,15];
  const profiles={pilot:"Solo piloto",base:"Un apoyo por motor",plus:"Piloto con dos apoyos",dual:"Dos apoyos por motor"};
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
    const dual=cfg.profile==="dual",pilotOnly=cfg.profile==="pilot";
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
          const two=dual||pilotOnly||cfg.profile==="plus"&&fan.id===cfg.pilot;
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
  return {floors,locations,defaults,profiles,sizes,calculate,cableSpec,routeFor};
})();
