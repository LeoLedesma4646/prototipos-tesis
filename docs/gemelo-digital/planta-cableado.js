"use strict";

globalThis.plantaCableado=(() => {
  const floors=Array.from({length:5},(_,index)=>.63+index*.68);
  const groups=[
    {
      area:"pre",trayY:1.82,cabinetX:-2.73,
      fans:Array.from({length:10},(_,i)=>({id:`PS-${String(i+1).padStart(2,"0")}`,x:-4.02+i*.287,y:1.49,z:.78})),
    },
    ...floors.map((y,floor)=>({
      area:String(floor+1),trayY:y+.5,cabinetX:1.18,
      fans:Array.from({length:8},(_,i)=>({id:`SE-${String(1+floor*8+i).padStart(2,"0")}`,x:-.78+i*.561,y:y+.28,z:.80})),
    })),
  ];
  const byId=new Map(groups.flatMap(group=>group.fans.map(fan=>[fan.id,{fan,group}])));
  const trunkZ=.98;
  const core=[-1.12,.58,1.33];
  const dryerRiser=3.48;
  const preRiser=-1.08;
  const reserve=1.10;
  const serviceLength=.75;
  const standardIO=[2,5,10,15,20];
  const cabinet=group=>[group.cabinetX,group.trayY,trunkZ];
  function trunk(group) {
    const riser=group.area==="pre"?preRiser:dryerRiser;
    return [cabinet(group),[riser,group.trayY,trunkZ],[riser,core[1],trunkZ],[core[0],core[1],trunkZ],core];
  }
  function branch(fan,group) {
    const point=[fan.x,fan.y+.08,fan.z+.12];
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
      const key=index===0?"PRE":`S${index}`;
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
    const rolloutFeeds=adam+al+7+gatewayCount;
    const measuredPortion=values=>values.includes(undefined)?undefined:values.reduce((sum,length)=>sum+length,0);
    return {
      zone,ioParts,scale,reserve,serviceLength,pilotBranch,pilotTrunk,network,
      pilot:{rtd:displayLength(pilotBranch),io:pilotIO,m12d:cabinPatch,rj45:pilotTrunk+2*cabinPatch,dc:dcLengths(4),
        counts:{rtd:1,io:1,m12d:1,rj45:3,dc:4},gateway:1,switches:1,protect:4},
      rollout:{rtd:zone.reduce((total,item)=>total+item.rtd,0),io:measuredPortion(ioLengths),
        ioOut:ioLengths.filter(length=>length===undefined).length,m12d:al*cabinPatch,rj45,dc:dcLengths(rolloutFeeds),
        counts:{rtd:50,io:50,m12d:al,rj45:adam+6+coreJumpers.length,dc:rolloutFeeds},
        adam,al,gateway:gatewayCount,switches:7,protect:rolloutFeeds},
    };
  }
  return {floors,groups,byId,core,dryerRiser,preRiser,trunkZ,cabinet,trunk,branch,summarize,topology};
})();
