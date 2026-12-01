"use strict";

globalThis.plantaCableado=(() => {
  const floors=Array.from({length:5},(_,index)=>.63+index*.68);
  const groups=[
    {
      area:"pre",trayY:1.82,right:-1.08,
      fans:Array.from({length:10},(_,i)=>({id:`PS-${String(i+1).padStart(2,"0")}`,x:-4.02+i*.287,y:1.49,z:.78})),
    },
    ...floors.map((y,floor)=>({
      area:String(floor+1),trayY:y+.5,right:3.46,
      fans:Array.from({length:8},(_,i)=>({id:`SE-${String(1+floor*8+i).padStart(2,"0")}`,x:-.78+i*.561,y:y+.28,z:.80})),
    })),
  ];
  const byId=new Map(groups.flatMap(group=>group.fans.map(fan=>[fan.id,{fan,group}])));
  const trunkZ=.98;
  const core=[-1.12,4.44,trunkZ];
  const dryerRiser=3.48;
  const reserve=1.20;
  const serviceLength=1.5;
  const standardIO=[5,10,15,20];
  const cabinet=group=>[group.right,group.trayY,trunkZ];
  function trunk(group) {
    const path=[cabinet(group)];
    if(group.area!=="pre")path.push([dryerRiser,group.trayY,trunkZ],[dryerRiser,core[1],trunkZ]);
    else path.push([group.right,core[1],trunkZ]);
    return [...path,core];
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
  function summarize(scale=3,pilotId="SE-21") {
    const zone=groups.map(group=>{
      const runs=group.fans.map(fan=>metres(branch(fan,group),scale));
      const sensorCount=runs.length;
      const rtd=displayLength(runs.reduce((sum,length)=>sum+length,0));
      const io=runs.map(length=>standardIO.find(size=>size>=length*reserve));
      const uplink=displayLength(metres(trunk(group),scale));
      return {group,runs,sensorCount,rtd,io,uplink,adam:Math.ceil(sensorCount/7),al:Math.ceil(sensorCount/4)};
    });
    const pilotFan=byId.get(pilotId);
    const pilotBranch=metres(branch(pilotFan.fan,pilotFan.group),scale);
    const pilotTrunk=displayLength(metres(trunk(pilotFan.group),scale));
    const cabinPatch=2;
    const coreJumpers=[2,8,12]; // Pasarela, enlace PLC y equipo de cómputo.
    const coreCable=coreJumpers.reduce((total,length)=>total+length,0);
    const adam=zone.reduce((total,item)=>total+item.adam,0);
    const al=zone.reduce((total,item)=>total+item.al,0);
    const ioLengths=zone.flatMap(item=>item.io);
    const pilotIO=standardIO.find(size=>size>=pilotBranch*reserve);
    const ioParts=standardIO.map(m=>({m,count:ioLengths.filter(v=>v===m).length}));
    const rj45=adam*cabinPatch+zone.reduce((total,item)=>total+item.uplink,coreCable);
    const dcLengths=feeds=>displayLength(feeds*1.5);
    return {
      zone,ioParts,scale,reserve,serviceLength,pilotId,pilotBranch,pilotTrunk,
      pilot:{rtd:displayLength(pilotBranch),io:pilotIO,m12d:pilotTrunk,rj45:pilotTrunk+coreCable,
        dc:dcLengths(4),cables:4+coreJumpers.length+4,gateway:1,switches:1},
      rollout:{rtd:zone.reduce((total,item)=>total+item.rtd,0),
        io:ioLengths.includes(undefined)?undefined:ioLengths.reduce((total,length)=>total+length,0),
        ioOut:ioLengths.filter(length=>length===undefined).length,m12d:al*cabinPatch,rj45,
        dc:dcLengths(adam+al+8),adam,al,gateway:1,switches:7,cables:100+adam+al+6+3+adam+al+8},
    };
  }
  return {floors,groups,byId,core,dryerRiser,trunkZ,cabinet,trunk,branch,summarize};
})();
