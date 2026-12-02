"use strict";

const {scene,orbit,bindPan,bindFullscreen,bindInspector}=window.escena3D;
const canvas=document.getElementById("plant-canvas");
const area=document.getElementById("area");
const fanId=document.getElementById("fan-id");
const allWiring=document.getElementById("all-wiring");
const plantLayer=document.getElementById("plant-layer");
const isolateLayer=document.getElementById("plant-isolate");
const scaleField=document.getElementById("model-scale");
const gateways=document.getElementById("gateway-count");
const controls=document.getElementById("connections");
const {floors,groups:fanGroups,byId:fansById,trunkZ,core,cabinet,trunk,summarize,topology}=window.plantaCableado;
const elements=[
  ["ventilador","Ventilador","Cada equipo tiene puntos de montaje para temperatura y vibración y una ruta propuesta hasta el gabinete de zona. El piloto instrumenta un equipo representativo."],
  ["pt100","Pt100 → ADAM-6015","La Pt100 se coloca sobre la carcasa, cerca del alojamiento del rodamiento. El ADAM-6015 adquiere la temperatura."],
  ["vibracion","Acelerómetro → AL1350","El acelerómetro se fija al soporte del rodamiento. El AL1350 concentra su señal por IO-Link."],
  ["variador","Variador de frecuencia","El variador alimenta al motor trifásico y entrega datos de corriente y velocidad al PLC. La velocidad se verifica en el piloto."],
  ["plc","PLC de planta","El controlador recoge las señales del variador y las publica si el equipo y la configuración lo permiten. Se ilustra un controlador compacto de referencia."],
  ["switch","Switch Ethernet","El switch reúne los enlaces del PLC, el ADAM-6015 y el AL1350. Las troncales conectan los gabinetes de zona con la red de instrumentación."],
  ["gateway","SIMATIC IOT2050","La pasarela sincroniza y reúne los datos de temperatura, vibración, corriente y velocidad. Se reconocen la carcasa aleteada y los puertos frontales."],
  ["pc","Mini PC del gemelo","El equipo de cómputo recibe la telemetría por Ethernet y ejecuta la aplicación."],
  ["proteccion","Protección eléctrica de IoT","Una fuente industrial aislada de 24 V CC alimenta la instrumentación. Las salidas protegidas limitan sobrecargas y cortos, y el DPS limita picos de tensión si la instalación lo requiere. El motor trifásico conserva su circuito de potencia y el PLC transmite datos."],
];
const cyan="#0b7584", green="#388365", amber="#a87218", dark="#537277", steel="#a8bec0", blue="#507abc", hot="#ae471f";
const baseSpan=[14.9,5.65];
const locationFor=position=>position==="pre"?"Presecado":`Secado · Piso ${position}`;
const view=orbit(canvas,{
  initial:{yaw:.31,pitch:.21,zoom:1},
  span:baseSpan,
  center:[0,2.56,0],
  onSelect:selectFromCanvas,
});
let active="pt100";
let currentFrame="general";
let inspected="";
const inspector=bindInspector(view,canvas,clearInspection);
let network=topology(Number(gateways.value));
let scale=scaleField.valueAsNumber;
let metering;

function route(model,points,color=cyan,dash=[]) {
  model.path(points,color,1.75,dash);
  const [x,y,z]=points.at(-1);
  const [x0,y0,z0]=points.at(-2);
  const length=Math.hypot(x-x0,y-y0,z-z0)||1;
  const head=Math.min(.14,length*.59);
  const along=[(x-x0)*head/length,(y-y0)*head/length,(z-z0)*head/length];
  const across=Math.hypot(along[0],along[1])>.03
    ? [-along[1]*.46,along[0]*.46,0]
    : [.07,0,0];
  const tip=[x,y,z];
  model.path([
    tip.map((v,i)=>v-along[i]+across[i]),
    tip,
    tip.map((v,i)=>v-along[i]-across[i]),
  ],color,1.75);
}

function drawCabinets(model,assignment,cable,closeup) {
  const blocks=new Map(), offset=(p,[dx,dy,dz])=>[p[0]+dx/scale,p[1]+dy/scale,p[2]+dz/scale];
  const put=(type,id,center,delta)=>{
    const at=offset(center,delta);
    blocks.set(id,{type,at});
    model.identify(id,()=>window.dibujarEquipoIoT(model,type,at,id===inspected,scale));
    if(closeup)model.pin(offset(at,[0,.096,.08]),id);
  };
  const port=(id,n)=>{
    const {at,type}=blocks.get(id);
    return window.puertoEquipoIoT(type,at,n,scale);
  };
  function cabinetShell(center,width,id,isCentral) {
    const [x,y,z]=center, w=width/scale, h=.63/scale, d=.24/scale;
    model.identify(id,()=>{
      model.box([x,y,z-d*.36],[w,h,d*.28],"#a5b3b8");
      for(const side of [-1,1]) {
        model.box([x+side*w*.49,y,z],[.023/scale,h,d],"#738c93");
        model.box([x,y+side*h*.48,z],[w,.024/scale,d],"#8ea5ab");
        for(const level of [-.13,.13])model.box(offset(center,[0,level,-.045]),[w*.9,.035/scale,.023/scale],"#798e93");
        if(isCentral) {
          const bottom=y-h/2;
          model.box([x+side*w*.37,bottom/2,z],[.085/scale,bottom,.10/scale],"#607b81");
          model.box([x+side*w*.37,.018,z],[.14/scale,.036,.22/scale],"#566f74");
        } else {
          model.box([x+side*w*.34,y,z-.15],[.035/scale,h*.82,.25],"#69858a");
        }
      }
    });
  }
  function throughDuct(start,end,y,z,color,width) {
    cable([start,[start[0],start[1],z],[start[0],y,z],[end[0],y,z],[end[0],end[1],z],end],color,width);
  }
  function entry(board,dx,y) {
    const socket=offset(board,[dx,y,.055]);
    model.box(socket,[.008/scale,.025/scale,.015/scale],"#596c72");
    return socket;
  }
  const zoneBoards=closeup==="io"?[assignment.section]:closeup==="central"?[]:network.sections;
  for(const zone of zoneBoards) {
    const board=cabinet(zone.group);
    cabinetShell(board,.68,`cab-${zone.key}`,false);
    [...zone.rtd,...zone.vibration].forEach((module,i)=>put(i<zone.rtd.length?"pt100":"vibracion",module.id,board,[-.25+i*.124,.117,.011]));
    put("switch",zone.switchId,board,[.17,-.116,.022]);
    put("proteccion",`PWR-${zone.key}`,board,[-.17,-.115,.018]);
    for(const module of [...zone.rtd,...zone.vibration]) {
      const a=port(module.id,"eth"), b=port(zone.switchId,module.switchPort);
      const via=offset(board,[0,-.024-module.switchPort*.006,.078]);
      throughDuct(a,b,via[1],via[2],module.id===assignment.rtd.id||module.id===assignment.vibration.id?cyan:"#628c94",closeup?1.85:1.35);
    }
    if(closeup==="io") {
      const z=board[2]+.097/scale;
      const count=zone.group.fans.length;
      zone.group.fans.forEach((fan,index)=>{
        const item=network.routes.get(fan.id);
        const rtd=port(item.rtd.id,Number(item.rtd.ports[fan.id].slice(2)));
        const io=port(item.vibration.id,Number(item.vibration.ports[fan.id].slice(1)));
        const tempEntry=entry(board,-.287+index*.011,-.292);
        const ioEntry=entry(board,.170+index*.011,-.292);
        const chosen=fan.id===assignment.fan.id;
        const level=board[1]+(.015+index*.005)/scale;
        throughDuct(tempEntry,rtd,level,z,chosen?cyan:"#588995",chosen?2.65:1.40);
        throughDuct(ioEntry,io,level-.016/scale,z+.014/scale,chosen?green:"#73a692",chosen?2.65:1.40);
      });
      const uplink=port(zone.switchId,zone.uplink);
      const exit=entry(board,.017,-.292);
      throughDuct(uplink,exit,board[1]-.21/scale,z,cyan,2.2);
    } else if(!closeup) {
      model.pin(offset(board,[-.04,.41,.05]),`cab-${zone.key}`,zone.key==="PRE"?"P":zone.key.slice(1),"#44666e");
    }
  }
  if(closeup!=="io") {
    cabinetShell(core,.83,"cab-central",true);
    put("central","SW-CEN",core,[-.27,.135,.022]);
    network.gateways.forEach((gateway,i)=>put("gateway",gateway.id,core,[-.105+i*.118,.132,.022]));
    put("pc","PC-CEN",core,[.195,.12,.025]);
    put("proteccion","PWR-CEN",core,[-.224,-.12,.019]);
    put("plc","PLC-LIN",core,[.04,-.125,.025]);
    const driveBoard=offset(core,[.64,-.035,-.022]);
    cabinetShell(driveBoard,.25,"cab-accionamiento",true);
    put("variador","VFD-REF",driveBoard,[0,0,.026]);
    for(const gateway of network.gateways) {
      const a=port("SW-CEN",gateway.corePort), b=port(gateway.id,"eth"), y=core[1]+.05/scale;
      throughDuct(a,b,y-(gateway.corePort-7)*.018/scale,core[2]+.079/scale,gateway.id===assignment.gateway.id?cyan:"#628c94",2);
    }
    for(const [id,n] of [["PLC-LIN",network.coreSwitch.plcPort],["PC-CEN",network.coreSwitch.pcPort]]) {
      const a=port("SW-CEN",n), b=port(id,"eth"), y=core[1]-.022/scale;
      throughDuct(a,b,y-(n-9)*.014/scale,core[2]+.094/scale,"#628c94",1.85);
    }
    if(closeup==="central") {
      for(const zone of network.sections) {
        const inlet=entry(core,-.37+zone.corePort*.024,-.289);
        const end=port("SW-CEN",zone.corePort);
        throughDuct(inlet,end,core[1]-(.125+zone.corePort*.009)/scale,core[2]+.101/scale,
          zone===assignment.section?cyan:"#628c94",zone===assignment.section?2.5:1.65);
      }
    } else if(!closeup) {
      model.pin(offset(core,[0,.40,.05]),"cab-central","C","#44666e");
    }
  }
  if(!closeup) {
    const {section}=assignment;
    const a=port(section.switchId,section.uplink), b=port("SW-CEN",section.corePort);
    cable([a,[a[0],section.group.trayY,a[2]],...trunk(section.group),[b[0],core[1],core[2]],b],cyan,3.15);
  }
  return port;
}

function thermalSection(predrying) {
  const model=scene();
  const box=(point,size,color)=>model.box(point,size,color);
  const fanX=-1.64, coilX=-.46, pastaX=1.1;
  const y=.19, depth=.67;
  const support="#8ea5a9", steel="#9cb2b5", copper="#d38150";

  // Corte transversal de un módulo. El eje horizontal en esta vista representa el sentido local del aire.
  for(const z of [-depth,depth]) {
    box([-.07,-.68,z],[4.04,.065,.065],support);
    box([-.07,1.0,z],[4.04,.055,.055],support);
    for(const x of [-2.09,1.95])box([x,.16,z],[.056,1.73,.056],support);
  }
  for(const z of [-.51,.51])box([-.49,-.63,z],[3.10,.11,.039],"#bccbcb");
  const fanSections=[
    [fanX-.28,.43],[fanX-.26,.51],[fanX-.20,.46],[fanX+.23,.46],[fanX+.27,.50],
    [fanX+.30,.43],[fanX-.28,.43],
  ];
  const tau=Math.PI*2;
  model.identify("ventilador",()=>model.loft(fanSections.map(([x,r])=>Array.from({length:36},(_,i)=>{
    const theta=tau*i/36;
    return [x,y+r*Math.sin(theta),r*Math.cos(theta)];
  })),steel));
  const motorX=fanX-.17, rotorX=fanX+.22;
  model.identify("motor-termico",()=>{
    box([motorX,.77,0],[.33,.32,.37],"#607d78");
    box([motorX,.96,-.04],[.13,.10,.22],"#8a9b91");
    for(let i=-2;i<=2;i++)box([motorX,.75+i*.05,.191],[.23,.019,.022],"#3f6060");
  });
  box([fanX+.03,y,0],[.40,.065,.065],"#73898b");
  for(let i=0;i<6;i++){
    const theta=tau*i/6+.13;
    model.identify("helice",()=>model.face([[.07,-.033],[.35,-.088],[.38,.038],[.08,.047]].map(([r,t])=>[
      rotorX,y+r*Math.sin(theta)+t*Math.cos(theta),r*Math.cos(theta)-t*Math.sin(theta),
    ]),"#df7929"));
  }
  box([rotorX,y,0],[.105,.18,.18],"#c76a28");

  model.identify("serpentin",()=>{
    for(const z of [-.43,.43])box([coilX,.24,z],[.17,.89,.045],support);
    for(let i=-4;i<=4;i++)box([coilX+.008,.24,i*.086],[.105,.76,.025],"#bdc9bb");
    for(let i=0;i<5;i++) {
      const tubeY=-.08+i*.144;
      box([coilX-.057,tubeY,0],[.042,.035,.89],copper);
      if(i<4)box([coilX-.057,tubeY+.072,(i%2?-.45:.45)],[.044,.168,.034],"#b56643");
    }
    box([coilX-.056,.66,.445],[.045,.33,.045],copper);
    box([coilX-.056,-.185,-.445],[.045,.235,.045],copper);
  });

  for(const cx of [pastaX-.27,pastaX+.16]) {
    box([cx,.65,0],[.043,.043,1.02],"#8d743c");
    for(let i=-5;i<=5;i++){
      const z=i*.085;
      const bottom=predrying?-.34:-.28;
      model.identify("pasta",()=>{
        for(const offset of [-.030,.030])box([cx+offset,(.63+bottom)/2,z],[.022,.63-bottom,.026],"#d5a75d");
        box([cx,.63,z],[.081,.039,.027],"#dcb063");
      });
    }
  }
  route(model,[[-2.36,.17,.08],[-2.04,.17,.08]],blue,[5,3]);
  route(model,[[fanX+.34,.17,.08],[coilX-.13,.17,.08]],blue,[5,3]);
  for(const [height,offset] of [[.08,.16],[.30,.02],[.48,-.14]]) {
    route(model,[[coilX+.16,height,offset],[pastaX-.34,height,offset],[pastaX+.40,height,offset]],hot);
  }
  route(model,[[1.64,.25,.23],[1.90,.14,.22],[1.89,-.48,.22],[.26,-.47,.23]],blue,[5,3]);
  route(model,[[.26,-.47,.23],[-2.28,-.47,.23],[-2.36,-.28,.18],[-2.36,.14,.08]],blue,[5,3]);
  return model;
}

function plant(currentId) {
  if(currentFrame==="air")return thermalSection(fansById.get(currentId).group.area==="pre");
  const model=scene();
  const cable=(points,color=cyan,width=2.25)=>{
    model.mark("cables",()=>model.path(points,color,width,[],8));
  };
  const assignment=network.routes.get(currentId);
  if(["io","central"].includes(currentFrame)) {
    drawCabinets(model,assignment,cable,currentFrame);
    return model;
  }
  for(let i=-13;i<=13;i++) {
    const x=i*.5;
    model.path([[x,0,-1.8],[x,0,2]],"#d0e0df",.62);
  }
  for(let i=-4;i<=4;i++) {
    const z=i*.45;
    model.path([[-6.5,0,z],[6.5,0,z]],"#d0e0df",.62);
  }
  const machine=(x,y,w,h,d)=>model.identify(x<-4.25?"prensa":x<-1.13?"presecado":x<3.53?"secado":"salida",
    ()=>model.box([x,y,0],[w,h,d],steel));
  const frame=(left,right,y)=> {
    for(const z of [-.77,.77]) model.box([(left+right)/2,y,z],[right-left,.07,.08],"#789397");
  };
  const legs=(xs,height)=> {
    for(const x of xs) {
      for(const z of [-.77,.77])model.box([x,height/2,z],[.09,height,.09],"#738e92");
    }
  };
  function coil(x,y,z,span) {
    const copper="#d18155", edge="#9b584a";
    model.box([x,y+.08,z-.06],[span,.214,.07],"#80969a");
    for(let i=1;i<Math.ceil(span/.085);i++) {
      model.box([x-span/2+i*.085,y+.08,z-.020],[.018,.205,.058],"#aab9b3");
    }
    for(let pass=0;pass<4;pass++) {
      const row=y+pass*.054;
      model.box([x,row,z],[span,.024,.024],copper);
      if(pass<3)model.box([x+(pass%2?-1:1)*span/2,row+.027,z],[.025,.068,.025],edge);
    }
  }
  // Prensa y extendido
  legs([-6.05,-4.96],1.27);
  machine(-5.51,1.03,1.55,.72,1.5);
  for(const x of [-5.89,-5.43]) {
    model.box([x,1.56,0],[.21,.53,.23],steel);
    model.box([x,1.90,0],[.40,.27,.43],steel);
    model.box([x,2.06,0],[.43,.08,.47],"#879fa2");
  }
  machine(-4.58,.91,.52,1.05,1.57);
  for(let z=-.55;z<.56;z+=.19)model.box([-4.59,1.46,z],[.48,.06,.07],"#738e92");
  // Presecado
  legs([-4.16,-2.61,-1.20],1.57);
  machine(-2.68,.61,3.04,.22,1.47);
  model.box([-2.69,1.13,-.74],[3.03,1.04,.13],"#9fb8bb");
  model.box([-2.69,1.67,-.33],[3.05,.10,.88],"#91aeb3");
  for(const x of [-4.19,-2.68,-1.18]) {
    model.box([x,1.13,.01],[.09,1.06,1.63],"#83a1a5");
  }
  for(const x of [-3.45,-2.00]) {
    model.box([x,1.53,-.30],[.91,.16,.38],"#7ea0ab");
    model.box([x,1.28,-.55],[.98,.43,.19],"#739da8");
    coil(x,1.41,.52,1.20);
    model.box([x,1.18,0],[.26,.11,1.39],"#93a7a5");
    for(let offset=-.52;offset<.53;offset+=.13) {
      model.box([x+offset,1.16,.17],[.035,.036,1.02],"#778e88");
      model.box([x+offset,.98,.25],[.035,.35,.04],"#d0af73");
      model.box([x+offset,.98,-.01],[.035,.35,.04],"#d0af73");
    }
  }
  frame(-4.23,-1.15,.72);
  // Cámara de secado TAS con el frente abierto en el esquema
  legs([-1.02,.47,2.04,3.45],3.76);
  model.box([1.22,1.99,-.78],[4.56,3.46,.12],"#c5d7d7");
  for(const y of floors) {
    machine(1.22,y,4.52,.12,1.49);
    frame(-1.08,3.51,y+.02);
    model.box([1.22,y+.36,-.61],[4.36,.20,.28],"#86a9ae");
    for(const x of [-.27,1.17,2.61])model.identify("serpentin",()=>coil(x,y+.20,.53,1.38));
    model.box([1.22,y+.10,.59],[4.36,.04,.08],"#81a1a4");
    for(let x=-.85;x<3.50;x+=.32) {
      model.box([x,y+.37,.12],[.027,.03,.97],"#869b90");
      model.box([x,y+.23,.37],[.034,.27,.046],"#c6ae70");
      model.box([x,y+.23,.18],[.034,.27,.046],"#dbc18a");
      model.box([x,y+.23,-.01],[.034,.27,.046],"#c6ae70");
    }
  }
  machine(1.22,3.78,4.66,.12,1.67);
  const stairY=floors.at(-1)+.19;
  // Elevación a la salida superior, pasarela y escalera de servicio.
  for(const z of [-.60,.59]) model.box([3.67,1.98,z],[.07,3.70,.08],"#688a8f");
  for(let y=.29;y<3.8;y+=.24)model.box([3.67,y,.61],[.22,.04,.05],"#688a8f");
  model.box([3.88,3.69,0],[.78,.07,1],"#789397");
  model.box([3.93,2.35,-.31],[.22,2.78,.29],"#a8bec0");
  // Salida hacia el enfriador y corte
  legs([3.66,4.79,5.61],1.2);
  machine(4.42,.95,1.58,.64,1.47);
  machine(5.37,.64,.34,.41,1.29);
  machine(5.93,.67,.75,.26,1.22);
  const travel=[[-6.05,1.55,0],[-5.07,1.55,0],[-4.31,.99,0],[-1.09,.99,0],[-.94,.82,.19]];
  floors.forEach((y,i)=>{
    const start=i%2?3.33:-.94,end=i%2?-.94:3.33;
    travel.push([start,y+.19,.19],[end,y+.19,.19]);
  });
  travel.push([3.65,stairY,.19],[4.25,1.34,.19],[5.04,1.34,.19],[5.33,.82,.19],[6.24,.82,.19]);
  route(model,travel,amber,[5,3]);

  function sampleFan({id,x,y,z},highlight) {
    model.identify(id,()=>{
      model.ring([x,y,z],[[-.108,.105],[-.103,.116],[.10,.116],[.109,.105],[.106,.103],[-.104,.103]],highlight?"#cbbb9a":"#9cb0b0",18);
      model.box([x,y+.122,z+.052],[.097,.076,.105],highlight?"#788976":"#688783");
      for(let i=-2;i<=2;i++)model.box([x,y+.121+i*.010,z+.108],[.064,.004,.007],"#425d5a");
      model.box([x,y,z],[.026,.026,.164],"#728689");
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/3+.20;
        const blade=[[.019,-.005],[.097,-.018],[.087,.012],[.023,.016]];
        model.face(blade.map(([r,t])=>[x+r*Math.cos(a)-t*Math.sin(a),y+r*Math.sin(a)+t*Math.cos(a),z-.079]),highlight?"#ef8a35":"#789891");
      }
      model.ring([x,y,z-.073],[[0,0],[0,.025],[.018,.025],[.018,0]],highlight?"#b46b30":"#6b8789",12);
    });
  }

  for(const group of fanGroups) {
    const left=group.fans[0].x;
    const right=group.fans.at(-1).x;
    model.box([(left+right)/2,group.trayY-.033,trunkZ],[right-left+.20,.047,.087],"#a1b4bc");
    cable(trunk(group),"#527e89",2.2);
    if(allWiring.checked) {
      cable([[left,group.trayY,trunkZ],[right,group.trayY,trunkZ]],"#527e89",1.8);
      cable([[left,group.trayY,trunkZ+.025],[right,group.trayY,trunkZ+.025]],"#729d88",1.8);
    }
    for(const fan of group.fans) {
      const selected=fan.id===currentId;
      model.mark(selected?"ventilador":"",()=>sampleFan(fan,selected));
      if(allWiring.checked) {
        const a=[fan.x-.035,fan.y+.148,fan.z+.038];
        const b=[fan.x+.034,fan.y+.113,fan.z+.105];
        cable([a,[a[0],a[1],trunkZ],[a[0],group.trayY,trunkZ]],"#527e89",1.85);
        cable([b,[b[0],b[1],trunkZ+.025],[b[0],group.trayY,trunkZ+.025]],"#729d88",1.85);
      }
    }
  }
  const port=drawCabinets(model,assignment,cable);

  const {fan,group}=fansById.get(currentId);
  const {x,y,z}=fan;
  const temp=[x-.035,y+.148,z+.038], vibration=[x+.034,y+.113,z+.105];
  const largeSensors=plantLayer.value==="sensores";
  model.mark("sensores",()=>{
    model.identify("pt100",()=>model.box(temp,[.025/scale,.002/scale,.019/scale],"#e5b064"));
    model.identify("vibracion",()=>{
      model.ring(vibration,[[0,.011],[.009,.011],[.054,.011],[.064,.009],[.064,0]].map(ring=>ring.map(size=>size/scale)),"#829ba4",12);
    });
  });
  const airReturnY=group.area==="pre"?.76:y-.1;
  const pastaY=group.area==="pre"?.97:y-.036;
  route(model,[[x,pastaY,-.25],[x-.14,airReturnY,-.27],[x-.27,airReturnY,.86],[x-.25,y+.14,1.08],[x,y+.04,.89]],blue,[4,3]);
  route(model,[[x,y,.75],[x,y,.53],[x,y-.018,.45]],hot);
  for(const offset of [-.10,.10]) {
    route(model,[[x,y-.018,.45],[x+offset,pastaY+.043,.34],[x+offset,pastaY,.09],[x+offset,pastaY,-.22]],hot);
  }
  if(largeSensors) {
    model.mark("sensores",()=>{
      const tempPin=[x-.106,y+.175,z+.124], vibrationPin=[x+.104,y+.096,z+.156];
      model.pin(tempPin,"pt100","2",active==="pt100"?"#10383e":cyan);
      model.pin(vibrationPin,"vibracion","3",active==="vibracion"?"#10383e":cyan);
      model.path([temp,tempPin],cyan,1.25);
      model.path([vibration,vibrationPin],cyan,1.25);
    });
  }
  const {rtd,vibration:io}=assignment;
  const [cabX,cabY,cabZ]=cabinet(group);
  const rtdPin=port(rtd.id,Number(rtd.ports[currentId].slice(2)));
  const ioPin=port(io.id,Number(io.ports[currentId].slice(1)));
  const rtdFront=cabZ+.085/scale, ioFront=cabZ+.105/scale;
  cable([temp,[temp[0],temp[1],trunkZ],[temp[0],cabY,trunkZ],[cabX,cabY,trunkZ],
    [cabX,cabY,rtdFront],[rtdPin[0],cabY,rtdFront],[rtdPin[0],rtdPin[1],rtdFront],rtdPin],cyan,2.75);
  cable([vibration,[vibration[0],vibration[1],trunkZ+.026],[vibration[0],cabY-.025,trunkZ+.026],
    [cabX,cabY-.025,trunkZ+.026],[cabX,cabY-.025,ioFront],[ioPin[0],cabY-.025,ioFront],[ioPin[0],ioPin[1],ioFront],ioPin],green,2.75);
  return model;
}

function selectFromCanvas(id) {
  if(!id||inspector.has(id)) {clearInspection(id);return;}
  const selection=fansById.get(id);
  if(selection) {
    area.value=selection.group.area;
    setFans(id);
    focusSelectedFrame();
    inspect("ventilador",id);
  } else inspect(id,id);
}

function clearInspection(id) {
  if(id&&inspector.multi()) {
    inspector.remove(id);
    if(id!==inspected)return;
    inspected="";
  } else resetInspector();
  active="";
  select(active);
}

function resetInspector() {inspected="";inspector.clear();}

function inspect(id,geometryId) {
  const route=network.routes.get(fanId.value);
  const [title,detail,model,role]=deviceDetail(id,route);
  inspected=geometryId;
  inspector.show(geometryId,model||title,role||title,detail);
  select(id);
}

function setFans(selectedId) {
  const group=fanGroups.find(candidate=>candidate.area===area.value);
  fanId.replaceChildren(...group.fans.map(({id})=>new Option(id,id)));
  if(selectedId)fanId.value=selectedId;
}

function deviceDetail(id,route) {
  const descriptions={
    "motor-termico":["Motor del ventilador","Acciona la hélice desde el lado de aspiración del esquema.","Motor trifásico","Accionamiento de la hélice"],
    helice:["Hélice axial","Impulsa el aire hacia el serpentín en el sentido mostrado.","Rodete axial","Impulsor de aire"],
    serpentin:["Serpentín de agua caliente","El agua circula dentro de los tubos y cede calor al aire que cruza la batería.","Batería aleteada","Intercambiador de calor"],
    pasta:["Pasta colgada en cañas","El aire caliente pasa entre las tiras para retirar humedad.","Cañas portapasta","Soporte de pasta durante el secado"],
    prensa:["Prensa y extendido","Forma la pasta larga y la coloca en las cañas.","Prensa y extendedora Pavan","Formado y tendido de pasta"],
    presecado:["Cámara de presecado","Primera cámara. Se instrumentan 10 ventiladores.","Presecador Pavan","Primera etapa de secado"],
    secado:["Secador TAS","Cinco pisos con ocho ventiladores por piso.","Pavan TAS Multi-Tier","Secado de pasta en cinco pisos"],
    salida:["Enfriado y corte","Etapas posteriores al secado, fuera del conteo de ventiladores instrumentados.","Salida de línea","Enfriado y corte de pasta"],
    "cab-central":["Gabinete central","Está montado sobre un pedestal. Recibe las seis troncales y aloja las pasarelas y el switch central.","Gabinete CEN","Concentración de la red IoT"],
    "cab-accionamiento":["Gabinete del accionamiento existente","Representación separada del circuito de instrumentación. La ubicación del variador existente se confirma en planta.","Gabinete VFD-REF","Protección del accionamiento"],
    "SW-CEN":["Switch central de 16 puertos",`${8+network.gateways.length} de 16 puertos ocupados. Troncales P1–P6. PLC P9 y PC P10.`,"Siemens SCALANCE XB116","Switch central de red"],
    "PLC-LIN":["PLC de planta","PLC existente sujeto a verificación. Publica corriente y velocidad si las señales pueden identificarse por motor.","Siemens SIMATIC S7-1200 · referencia","Controlador de planta"],
    "VFD-REF":["Variador de frecuencia de referencia","El accionamiento real se comprueba en planta. El diseño aprovecha los equipos existentes y mantiene separado el circuito de potencia.","Siemens SINAMICS G120C · referencia","Variador de frecuencia"],
    "PC-CEN":["Mini PC del gemelo","Recibe la telemetría de las pasarelas a través del switch central P10.","Mini PC N150","Equipo de cómputo del gemelo digital"],
    "PWR-CEN":["Fuente y protección central","Alimentación auxiliar de 24 V CC para los equipos del gabinete central.","Fuente industrial 24 V CC","Alimentación y protección de la instrumentación"],
  };
  if(descriptions[id])return descriptions[id];
  for(const zone of network.sections) {
    if(id===`cab-${zone.key}`)return [`Gabinete ${zone.key}`,`${locationFor(zone.group.area)}. Atiende ${zone.group.fans.length} ventiladores y tiene una troncal al gabinete central.`,`Gabinete ${zone.key}`,"Montaje de los equipos de zona"];
    if(id===`PWR-${zone.key}`)return [`Protección ${id}`,`Fuente de 24 V y protección por circuito en el gabinete ${zone.key}.`,"Fuente industrial 24 V CC","Alimentación y protección de zona"];
    if(id===zone.switchId)return [`Switch Ethernet ${id}`,`${zone.rtd.length+zone.vibration.length+1} de 8 puertos ocupados · ${zone.group.fans.length} ventiladores. P8 → SW-CEN P${zone.corePort}.`,"Siemens SCALANCE XB008","Switch de la cámara"];
    const module=[...zone.rtd,...zone.vibration].find(unit=>unit.id===id);
    if(module) {
      const rtd=id.startsWith("RTD");
      return [`${id} · ${rtd?"ADAM-6015":"AL1350"}`,
        rtd
          ? `${module.fans.length} de ${module.capacity} entradas ocupadas · ${module.fans.join(", ")} · ${zone.switchId} P${module.switchPort}.`
          : `${module.fans.length} de 4 puertos IO-Link ocupados (X01–X04). X21 y X22 son Ethernet. X31 es la alimentación a 24 V. ${module.fans.join(", ")} · ${zone.switchId} P${module.switchPort}.`,
        `${rtd?"Advantech ADAM-6015":"ifm AL1350"} · ${id}`,rtd?"Acondicionador de señal de temperatura":"Concentrador de acelerómetros"];
    }
  }
  const gateway=network.gateways.find(item=>item.id===(id==="gateway"?route.gateway.id:id));
  if(gateway)return [`${gateway.id} · SIMATIC IOT2050`,`Captura ${gateway.fans.length} ventiladores desde ${gateway.zones.map(zone=>zone.key).join(", ")}. Conectada a SW-CEN P${gateway.corePort}.`,
    `Siemens SIMATIC IOT2050 · ${gateway.id}`,"Pasarela de datos del gemelo"];
  const item=elements.find(([key])=>key===id);
  if(!item)return ["Selecciona un equipo en el modelo",""];
  if(id==="ventilador")return [`Ventilador ${route.fan.id}`,`${locationFor(route.section.group.area)} · ${route.fan.id} · ${route.section.switchId}. Modelo homólogo, sujeto a verificación en planta.`,
    "Sodeca HPX/SEC-63-4T-1.5 IE3","Ventilador axial de la cámara"];
  if(id==="pt100")return [`Pt100 de ${route.fan.id}`,`Temperatura de carcasa. ${route.rtd.id} · ${route.rtd.ports[route.fan.id]}.`,"Omega SA1-RTD Pt100","Sensor de temperatura"];
  if(id==="vibracion")return [`Acelerómetro de ${route.fan.id}`,`Vibración en el apoyo rígido del conjunto. ${route.vibration.id} · ${route.vibration.ports[route.fan.id]}.`,"ifm VVB001","Sensor de vibración"];
  return [item[1],item[2]];
}

function showRoute(route) {
  const {fan,section,rtd,vibration,gateway}=route;
  const lines=[
    [`Temperatura de ${fan.id}`,`Pt100 de 3 hilos → ${rtd.id} / ${rtd.ports[fan.id]} → ${section.switchId} P${rtd.switchPort}`],
    [`Vibración de ${fan.id}`,`VVB001 · IO-Link → ${vibration.id} / ${vibration.ports[fan.id]} → ${section.switchId} P${vibration.switchPort}`],
    ["Troncal de datos",`${section.switchId} P8 → SW-CEN P${section.corePort} → ${gateway.id} por SW-CEN P${gateway.corePort} → PC-CEN por P10`],
    ["Corriente y velocidad","Variador identificado → PLC existente → SW-CEN P9 → pasarela asignada. Disponible si la planta publica las señales por motor."],
  ];
  const takeoff=metering?.zone.find(item=>item.group===section.group);
  if(takeoff) {
    const index=section.group.fans.indexOf(fan);
    const estimated=(takeoff.runs[index]*metering.reserve).toFixed(1);
    const ordered=takeoff.io[index];
    lines.push(["Distancias estimadas",`Ramal hasta el gabinete ${estimated} m con reserva · cable IO-Link de ${ordered===undefined?"longitud por revisar":ordered+" m"} · troncal de zona ${takeoff.uplink} m.`]);
  }
  document.getElementById("fan-route").replaceChildren(...lines.map(([title,value])=>{
    const div=document.createElement("div"), dt=document.createElement("dt"), dd=document.createElement("dd");
    dt.textContent=title;dd.textContent=value;div.append(dt,dd);return div;
  }));
  for(const tr of document.querySelectorAll("#fan-map tr"))tr.dataset.current=tr.cells[0].textContent===fan.id;
}

function select(id) {
  active=id;
  const route=network.routes.get(fanId.value);
  const [name,detail]=deviceDetail(id,route);
  const title=id==="ventilador"?`Ventilador ${fanId.value} · ${locationFor(area.value)}`:name;
  document.getElementById("element-title").textContent=title;
  document.getElementById("element-detail").textContent=detail;
  const thermal=document.getElementById("thermal-reading");
  thermal.hidden=currentFrame!=="air";
  thermal.textContent=`${locationFor(area.value)} · ${fanId.value} · Ventilador → serpentín → pasta → retorno`;
  for(const button of controls.children) button.setAttribute("aria-pressed",button.dataset.item===id);
  showRoute(route);
  view.show(plant(fanId.value));
}
elements.forEach(([id,name],i)=>{
  const button=document.createElement("button");
  button.type="button";
  button.dataset.item=id;
  button.textContent=`${i+1} · ${name}`;
  button.addEventListener("click",()=>{
    const route=network.routes.get(fanId.value);
    const targets={ventilador:route.fan.id,variador:"VFD-REF",plc:"PLC-LIN",switch:route.section.switchId,
      gateway:route.gateway.id,pc:"PC-CEN",proteccion:`PWR-${route.section.key}`};
    selectFromCanvas(targets[id]||id);
  });
  controls.append(button);
});
area.addEventListener("change",()=>{
  resetInspector();
  setFans();
  focusSelectedFrame();
  select("ventilador");
});
fanId.addEventListener("change",()=>{
  resetInspector();
  focusSelectedFrame();
  select("ventilador");
});
allWiring.addEventListener("change",()=>select(active));
const frames=[...document.querySelectorAll("[data-frame]")];
function focusThermal() {
  view.set({center:[-.18,.18,0],span:baseSpan,pan:[0,0],yaw:.45,pitch:.24,zoom:2.10});
}
function focusCabinet() {
  const route=network.routes.get(fanId.value);
  const central=currentFrame==="central";
  const center=central?[core[0]+.13/scale,core[1],core[2]]:cabinet(route.section.group);
  view.set({center,span:[(central?1.56:1.12)/scale,1.04/scale],pan:[0,0],yaw:.18,pitch:.13,zoom:1});
}
function focusSelectedFrame() {
  if(currentFrame==="air") {focusThermal();return;}
  if(["io","central"].includes(currentFrame)){focusCabinet();return;}
  if(!["ventilador","sensores"].includes(plantLayer.value))return;
  const {fan}=fansById.get(fanId.value);
  const sensors=plantLayer.value==="sensores";
  view.set({center:[fan.x,fan.y+(sensors?.12:0),fan.z+.08],span:sensors?[.62,.42]:[1.45,.99],pan:[0,0],yaw:.34,pitch:.22,zoom:1});
}
function frame(name) {
  resetInspector();
  currentFrame=name;
  for(const button of frames)button.setAttribute("aria-pressed",button.dataset.frame===name);
  if(name==="general") {
    view.reset();
  } else if(name==="air") {
    focusThermal();
  } else if(["io","central"].includes(name)) {
    focusCabinet();
    active=name==="central"?"cab-central":`cab-${network.routes.get(fanId.value).section.key}`;
  } else if(name==="pre") {
    if(area.value!=="pre") {
      area.value="pre";
      setFans();
    }
    view.set({center:[-2.66,1.12,0],span:baseSpan,pan:[0,0],yaw:.40,pitch:.24,zoom:2.2});
  } else {
    if(area.value==="pre") {
      area.value="3";
      setFans();
    }
    view.set({center:[1.2,2,0],span:baseSpan,pan:[0,0],yaw:.29,pitch:.16,zoom:1.36});
  }
  applyLayer();
  select(active);
}
function applyLayer() {
  for(const option of plantLayer.options)option.disabled=currentFrame==="air"&&!["","seleccion"].includes(option.value);
  if(plantLayer.selectedOptions[0]?.disabled)plantLayer.value="";
  const type=plantLayer.value;
  inspector.mode(type==="seleccion");
  document.getElementById("plant-isolate-control").hidden=!type;
  view.highlight(type,isolateLayer.checked);
}
plantLayer.addEventListener("change",()=>{
  if(plantLayer.value==="seleccion") {applyLayer();return;}
  resetInspector();
  if(plantLayer.value==="cables")allWiring.checked=true;
  if(["ventilador","sensores"].includes(plantLayer.value)) {
    if(["io","central"].includes(currentFrame))frame("general");
    focusSelectedFrame();
    active=plantLayer.value==="sensores"?"pt100":"ventilador";
  } else {
    frame(currentFrame);
    return;
  }
  applyLayer();
  select(active);
});
isolateLayer.addEventListener("change",applyLayer);
frames.forEach(button=>button.addEventListener("click",()=>frame(button.dataset.frame)));
document.getElementById("front").addEventListener("click",()=>view.set({yaw:0,pitch:0}));
document.getElementById("reset").addEventListener("click",()=>frame("general"));
document.getElementById("less").addEventListener("click",()=>view.zoom(1/1.18));
document.getElementById("more").addEventListener("click",()=>view.zoom(1.18));
bindPan(document.getElementById("pan"),view);
bindFullscreen(document.getElementById("fullscreen"),canvas.closest(".viewer-panel"));
setFans();
applyLayer();
select(active);

const format=new Intl.NumberFormat("es-PE");
const currency=new Intl.NumberFormat("es-PE",{style:"currency",currency:"PEN"});
// Precios netos del metrado en céntimos. Las referencias y provisiones se documentan junto a la tabla.
const netPrice={
  pt100:47956,vibration:174730,rtdModule:162758,ioMaster:132553,kit:234173,
  gateway:150254,sd:34597,pc:131463,zoneSwitch:73134,coreSwitch:258261,
  pilotCabinet:15000,zoneCabinet:25000,coreCabinet:45000,
  supply:6441,protectedOutput:1500,surgeProvision:150000,masterPowerLead:4600,
  rtdMetre:206,m12d:11190,rj45Metre:126,rj45Ends:800,dcMetre:246,
  io:{2:9000,5:10875,10:13500,15:17500,20:22000},
};
function showTable(id,rows) {
  document.getElementById(id).replaceChildren(...rows.map(([name,...values])=>{
    const row=document.createElement("tr"), heading=document.createElement("th");
    heading.scope="row";
    heading.textContent=name;
    row.append(heading);
    for(const value of values)row.insertCell().textContent=value;
    return row;
  }));
}
function renderMeteringBudget(pilot,rollout,ioParts) {
  const rate=netPrice;
  const money=value=>value===undefined?"Por definir":currency.format(value/100);
  const metres=value=>value===undefined?"Reubicar módulos":`${format.format(value)} m`;
  const totalMetres=scope=>scope.io===undefined?undefined:scope.rtd+scope.io+scope.m12d+scope.rj45+scope.dc;
  const cables=scope=>Object.values(scope.counts).reduce((sum,count)=>sum+count,0);
  const cable=(scope,type)=>`${scope.counts[type]} · ${metres(scope[type])}`;
  const rolloutIO=rollout.io===undefined?undefined:ioParts.reduce((sum,{m,count})=>sum+rate.io[m]*count,0);
  const rows=[
    ["Pt100 Omega SA1-RTD",1,rate.pt100,50,50*rate.pt100],
    ["Acelerómetro ifm VVB001","1 (kit)",0,"50 (1 del kit)",49*rate.vibration],
    ["ADAM-6015-DE · 7 canales RTD",1,rate.rtdModule,rollout.adam,rollout.adam*rate.rtdModule],
    ["AL1350 · 4 puertos IO-Link","1 (kit)",0,`${rollout.al} (1 del kit)`,(rollout.al-1)*rate.ioMaster],
    ["Kit ifm ZZ0809 · primer VVB001 y AL1350",1,rate.kit,1,rate.kit],
    ["Pasarela SIMATIC IOT2050",pilot.gateway,rate.gateway,rollout.gateway,rollout.gateway*rate.gateway],
    ["MicroSD industrial de 32 GB",pilot.gateway,rate.sd,rollout.gateway,rollout.gateway*rate.sd],
    ["Mini PC para el gemelo",1,rate.pc,1,rate.pc],
    ["Switch de zona · SCALANCE XB008",pilot.switches,rate.zoneSwitch,rollout.switches-1,(rollout.switches-1)*rate.zoneSwitch],
    ["Switch central · SCALANCE XB116",0,0,1,rate.coreSwitch],
    ["Gabinetes, riel, bornes y fijaciones",1,rate.pilotCabinet,rollout.switches,(rollout.switches-1)*rate.zoneCabinet+rate.coreCabinet],
    ["Fuente aislada de 24 V CC",1,rate.supply,rollout.switches,rollout.switches*rate.supply],
    ["Salidas de 24 V CC con protección individual",pilot.protect,pilot.protect*rate.protectedOutput,rollout.protect,rollout.protect*rate.protectedOutput],
    ["Protección contra sobretensiones CA y 24 V CC","Provisión",rate.surgeProvision,"Provisión",rate.surgeProvision],
    ["PLC y variadores existentes","Reutilizar",0,"Reutilizar",0],
    ["RTD · conductores apantallados",cable(pilot,"rtd"),pilot.rtd*rate.rtdMetre,cable(rollout,"rtd"),rollout.rtd*rate.rtdMetre],
    ["IO-Link · M12 A",cable(pilot,"io"),rate.io[pilot.io],cable(rollout,"io"),rolloutIO],
    ["Ethernet blindado · M12 D/RJ45",cable(pilot,"m12d"),pilot.counts.m12d*rate.m12d,cable(rollout,"m12d"),rollout.counts.m12d*rate.m12d],
    ["Ethernet blindado · RJ45/RJ45",cable(pilot,"rj45"),pilot.rj45*rate.rj45Metre+pilot.counts.rj45*rate.rj45Ends,
      cable(rollout,"rj45"),rollout.rj45*rate.rj45Metre+rollout.counts.rj45*rate.rj45Ends],
    ["Alimentación auxiliar · cable de 24 V CC",cable(pilot,"dc"),pilot.dc*rate.dcMetre,cable(rollout,"dc"),rollout.dc*rate.dcMetre],
    ["Conector de alimentación M12 para AL1350","Incluido en kit",0,`${rollout.al-1} adicionales`,(rollout.al-1)*rate.masterPowerLead],
  ];
  const sum=index=>rows.some(row=>row[index]===undefined)?undefined:rows.reduce((cost,row)=>cost+row[index],0);
  showTable("metrado-body",rows.map(([part,pilotQty,pilotCost,rolloutQty,rolloutCost])=>[
    part,pilotQty,money(pilotCost),rolloutQty,money(rolloutCost),
  ]));
  showTable("metrado-total",[
    ["Total de cable estimado",cableTotal(pilot),"",cableTotal(rollout),""],
    ["Total de equipos y materiales",1,money(sum(2)),50,money(sum(4))],
  ]);
  function cableTotal(scope) {
    return `${cables(scope)} · ${metres(totalMetres(scope))}`;
  }
}
function renderMetering() {
  const value=scaleField.valueAsNumber;
  if(!scaleField.validity.valid||!Number.isFinite(value))return;
  scale=value;
  metering=summarize(scale,Number(gateways.value));
  const {pilot,rollout,zone,ioParts,network:design}=metering;
  network=design;
  const metres=value=>value===undefined?"Reubicar módulos":`${format.format(value)} m`;
  renderMeteringBudget(pilot,rollout,ioParts);
  showTable("metrado-zones",zone.map(({group,sensorCount,rtd,io,uplink})=>[
    locationFor(group.area),sensorCount,metres(rtd),
    metres(io.includes(undefined)?undefined:io.reduce((sum,length)=>sum+length,0)),metres(uplink),
  ]));
  showTable("fan-map",[...network.routes.values()].map(({fan,section,rtd,vibration,gateway})=>[
    fan.id,`${rtd.id} · ${rtd.ports[fan.id]}`,`${vibration.id} · ${vibration.ports[fan.id]}`,
    `${section.switchId} P8 → SW-CEN P${section.corePort}`,`${gateway.id} · P${gateway.corePort}`,
  ]));
  showTable("equipment-map",[
    ...network.sections.flatMap(({rtd,vibration,switchId,group})=>[
      ...[...rtd,...vibration].map(module=>[module.id,`${module.fans.length}/${module.capacity} entradas · ${switchId} P${module.switchPort}`,module.fans.join(", ")]),
      [switchId,`${rtd.length+vibration.length+1}/8 puertos · P8 troncal`,group.fans.map(fan=>fan.id).join(", ")],
    ]),
    ["SW-CEN",`${8+network.gateways.length}/16 puertos`,"50 ventiladores vía seis switches de zona"],
    ...network.gateways.map(gateway=>[gateway.id,`${gateway.fans.length} ventiladores · SW-CEN P${gateway.corePort}`,gateway.fans.join(", ")]),
  ]);
  const stock=ioParts.filter(({count})=>count).map(({m,count})=>`${count} de ${m} m`).join(", ");
  document.getElementById("metrado-stock").textContent=`Cables IO-Link para 50 ventiladores por largo de compra. ${stock}.`;
  const preMaximum=Math.max(...zone[0].runs)*metering.reserve;
  const dryerMaximum=Math.max(...zone.slice(1).flatMap(item=>item.runs))*metering.reserve;
  const decimal=new Intl.NumberFormat("es-PE",{maximumFractionDigits:1});
  document.getElementById("route-limit").textContent=`Ramales IO-Link máximos del plano con reserva. Presecado ${decimal.format(preMaximum)} m y secado ${decimal.format(dryerMaximum)} m. El límite por ramal es 20 m. Los 13 maestros se reparten por zona y cubren los 50 sensores con puertos individuales.`;
  document.getElementById("gateway-note").textContent=rollout.gateway===2
    ? "Captura dividida entre presecado y pisos 1–2 (26 ventiladores) y pisos 3–5 (24). La segunda pasarela suma un enlace Ethernet y una salida protegida."
    : "Un solo IOT2050 concentra los 50 ventiladores en esta opción. Validar carga, latencia y pérdida de datos antes de seleccionarla.";
  document.getElementById("metrado-notice").textContent=rollout.ioOut
    ? `${rollout.ioOut} ramales superarían el límite de 20 m de IO-Link con la reserva. Acerca los maestros a estos ventiladores antes de cotizar.`
    : "Cada tipo de cable indica tramos y metros. Los recorridos del plano usan 0,75 m para salida y terminación y 10 % de reserva. Revisa los cables aprovechables antes de comprar.";
  if(["central","io"].includes(currentFrame))focusCabinet();
  if(!network.gateways.some(gateway=>gateway.id===active)&&active.startsWith("GW-")) {
    resetInspector();
    active="gateway";
  }
  select(active);
}
scaleField.addEventListener("input",renderMetering);
gateways.addEventListener("change",renderMetering);
renderMetering();
