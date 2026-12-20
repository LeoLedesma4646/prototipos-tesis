"use strict";

globalThis.plantaCableado=(() => {
  // Escenario visual de 80 ventiladores. El reparto y los códigos NO son un inventario de campo.
  const level={axis:.773,scale:.17,heat:.477,rod:.375,pasta:.245};
  const floors=[.36,1.39,2.42];
  const query=new URLSearchParams(globalThis.location?.search||"");
  // Configuración de la maqueta acordada el 19/12. Cada posición es un motor con dos turbinas.
  const pre=12,perFloor=6;
  const pending=40-pre-floors.length*perFloor;
  const requested=Number(query.get("hum"));
  const humid=Number.isInteger(requested)&&requested>0&&requested<pending?requested:pending/2;
  const cool=pending-humid;
  const positions={pre,perFloor,humid,cool,pending};
  const width=count=>.57+count*.49;
  const huEnd=4.65+width(humid),enStart=huEnd+.10,enEnd=enStart+width(cool);
  function group(area,key,left,right,base,count,first=1){
    const prefix=key.startsWith("S")?"SE":key;
    const paired=prefix==="SE",stations=paired?count/2:count;
    const step=(right-left-.25)/stations;
    return {area,key,left,right,base,paired,stations,trayY:base+.92,cabinetX:(left+right)/2,
      fans:Array.from({length:count},(_,i)=>{
        const station=paired?Math.floor(i/2):i;
        return {id:prefix+"-"+String(first+i).padStart(2,"0"),station,
          x:left+.125+step*(station+.5),y:base+level.axis,z:paired?(i%2?.64:-.64):0};
      })};
  }
  const groups=[
    group("pre","PS",-7.55,-1.35,.36,pre),
    ...floors.map((base,i)=>group(String(i+1),"S"+(i+1),-1.15,4.45,base,perFloor,i*10+1)),
    group("hu","HU",4.65,huEnd,.36,humid),
    group("en","EN",enStart,enEnd,.36,cool),
  ];
  const byId=new Map(groups.flatMap(group=>group.fans.map(fan=>[fan.id,{fan,group}])));
  const trunkZ=1.71;
  const core=[-1.24,.56,2.05];
  const dryerRiser=4.49;
  const preRiser=-1.08;
  const reserve=1.10;
  const serviceLength=.75;
  const standardIO=[2,5,10,15,20];
  const cabinet=group=>[group.cabinetX,group.trayY,trunkZ];
  function trunk(group) {
    const riser=group.area==="pre"?preRiser:group.left>4?group.left:dryerRiser;
    return [cabinet(group),[riser,group.trayY,trunkZ],[riser,core[1],trunkZ],[core[0],core[1],trunkZ],core];
  }
  function branch(fan,group) {
    const point=[fan.x,fan.y+.07,fan.z+.01];
    return [point,[fan.x,group.trayY,trunkZ],cabinet(group)];
  }
  function metres(points,scale) {
    return points.slice(1).reduce((total,point,i)=>total+point.reduce((length,value,axis)=>length+Math.abs(value-points[i][axis])*scale,0),0)+serviceLength;
  }
  function displayLength(length) {
    return Math.ceil(length*reserve);
  }
  const rtdCapacity=7, ioCapacity=4;
  function allocate(fans,prefix,capacity,balanced=false) {
    const modules=Math.ceil(fans.length/capacity);
    const step=balanced?Math.ceil(fans.length/modules):capacity;
    const ports=fans=>Object.fromEntries(fans.map((fan,index)=>[fan.id,prefix.startsWith("RTD")?`CH${index}`:`X0${index+1}`]));
    return Array.from({length:modules},(_,i)=>{
      const members=fans.slice(i*step,(i+1)*step);
      return {id:`${prefix}-${i+1}`,capacity,fans:members.map(({id})=>id),ports:ports(members)};
    });
  }
  function topology(gatewayCount=2) {
    const sections=groups.map((group,index)=>{
      const key=group.key;
      const rtd=allocate(group.fans,`RTD-${key}`,rtdCapacity,true);
      const vibration=allocate(group.fans,`IOL-${key}`,ioCapacity);
      [...rtd,...vibration].forEach((module,i)=>{module.switchPort=i+1;});
      return {group,key,rtd,vibration,switchId:`SW-${key}`,corePort:index+1,uplink:8,
        gateway:gatewayCount===2&&index>=3?"GW-02":"GW-01"};
    });
    const gateways=Array.from({length:gatewayCount},(_,index)=>{
      const id=`GW-0${index+1}`;
      const zones=sections.filter(zone=>zone.gateway===id);
      return {id,corePort:index+7,zones,fans:zones.flatMap(zone=>zone.group.fans.map(fan=>fan.id))};
    });
    const routes=new Map(sections.flatMap(section=>section.group.fans.map(fan=>{
      const rtd=section.rtd.find(module=>Object.hasOwn(module.ports,fan.id));
      const vibration=section.vibration.find(module=>Object.hasOwn(module.ports,fan.id));
      return [fan.id,{fan,section,rtd,vibration,gateway:gateways.find(gateway=>gateway.id===section.gateway)}];
    })));
    return {sections,gateways,routes,coreSwitch:{id:"SW-CEN",capacity:16,plcPort:9,pcPort:10}};
  }
  function summarize(scale=3,gatewayCount=2) {
    const network=topology(gatewayCount);
    const zone=groups.map(group=>{
      const runs=group.fans.map(fan=>metres(branch(fan,group),scale));
      const sensorCount=runs.length;
      const rtd=displayLength(runs.reduce((sum,length)=>sum+length,0));
      const io=runs.map(length=>standardIO.find(size=>size>=length*reserve));
      const uplink=displayLength(metres(trunk(group),scale));
      return {group,runs,sensorCount,rtd,io,uplink,adam:Math.ceil(sensorCount/rtdCapacity),al:Math.ceil(sensorCount/ioCapacity)};
    });
    const pilotFan=byId.get("SE-21");
    const pilotBranch=metres(branch(pilotFan.fan,pilotFan.group),scale);
    const pilotTrunk=displayLength(metres(trunk(pilotFan.group),scale));
    const cabinPatch=2;
    const coreJumpers=[...Array(gatewayCount).fill(cabinPatch),8,12]; // Pasarelas, PLC y cómputo.
    const coreCable=coreJumpers.reduce((total,length)=>total+length,0);
    const adam=zone.reduce((total,item)=>total+item.adam,0);
    const al=zone.reduce((total,item)=>total+item.al,0);
    const ioLengths=zone.flatMap(item=>item.io);
    const pilotIO=standardIO.find(size=>size>=pilotBranch*reserve);
    const ioParts=standardIO.map(m=>({m,count:ioLengths.filter(v=>v===m).length}));
    const rj45=adam*cabinPatch+zone.reduce((total,item)=>total+item.uplink,coreCable);
    const dcLengths=feeds=>displayLength(feeds*1.5);
    const rolloutFeeds=adam+al+groups.length+1+gatewayCount;
    const measuredPortion=values=>values.includes(undefined)?undefined:values.reduce((sum,length)=>sum+length,0);
    return {
      zone,ioParts,scale,reserve,serviceLength,pilotBranch,pilotTrunk,network,
      pilot:{rtd:displayLength(pilotBranch),io:pilotIO,m12d:cabinPatch,rj45:pilotTrunk+2*cabinPatch,dc:dcLengths(4),
        counts:{rtd:1,io:1,m12d:1,rj45:3,dc:4},gateway:1,switches:1,protect:4},
      rollout:{rtd:zone.reduce((total,item)=>total+item.rtd,0),io:measuredPortion(ioLengths),
        ioOut:ioLengths.filter(length=>length===undefined).length,m12d:al*cabinPatch,rj45,dc:dcLengths(rolloutFeeds),
        counts:{rtd:byId.size,io:byId.size,m12d:al,rj45:adam+groups.length+coreJumpers.length,dc:rolloutFeeds},
        adam,al,gateway:gatewayCount,switches:groups.length+1,protect:rolloutFeeds},
    };
  }
  return {level,floors,groups,byId,positions,core,dryerRiser,preRiser,trunkZ,cabinet,trunk,branch,summarize,topology};
})();
