"use strict";

const {scene,orbit,bindPan,bindFullscreen}=window.escena3D;
const canvas=document.getElementById("plant-canvas");
const area=document.getElementById("area");
const fanId=document.getElementById("fan-id");
const allWiring=document.getElementById("all-wiring");
const plantLayer=document.getElementById("plant-layer");
const isolateLayer=document.getElementById("plant-isolate");
const controls=document.getElementById("connections");
const {floors,groups:fanGroups,byId:fansById,trunkZ,cabinet,trunk,branch,summarize}=window.plantaCableado;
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
const cyan="#0b7584", amber="#a87218", dark="#537277", steel="#a8bec0", blue="#507abc", hot="#ae471f", tray="#607e8c";
const locationFor=position=>position==="pre"?"Presecado":`Secado · Piso ${position}`;
const view=orbit(canvas,{
  initial:{yaw:.31,pitch:.21,zoom:1},
  span:[14.9,5.65],
  center:[0,2.56,0],
  onSelect:selectFromCanvas,
});
let active="pt100";
let currentFrame="general";

function route(model,points,color=cyan,dash=[]) {
  model.path(points,color,1.75,dash);
  const [x,y,z]=points.at(-1);
  const [x0,y0,z0]=points.at(-2);
  const length=Math.hypot(x-x0,y-y0,z-z0)||1;
  const head=.14;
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
  model.loft(fanSections.map(([x,r])=>Array.from({length:36},(_,i)=>{
    const theta=tau*i/36;
    return [x,y+r*Math.sin(theta),r*Math.cos(theta)];
  })),steel);
  box([fanX,.77,0],[.33,.32,.37],"#607d78");
  box([fanX,.96,-.04],[.13,.10,.22],"#8a9b91");
  for(let i=-2;i<=2;i++)box([fanX,.75+i*.05,.191],[.23,.019,.022],"#3f6060");
  for(let i=0;i<6;i++){
    const theta=tau*i/6+.13;
    model.face([[.07,-.033],[.35,-.088],[.38,.038],[.08,.047]].map(([r,t])=>[
      fanX,y+r*Math.sin(theta)+t*Math.cos(theta),r*Math.cos(theta)-t*Math.sin(theta),
    ]),"#df7929");
  }
  box([fanX,y,0],[.15,.18,.18],"#c76a28");

  for(const z of [-.43,.43])box([coilX,.24,z],[.17,.89,.045],support);
  for(let i=-4;i<=4;i++)box([coilX+.008,.24,i*.086],[.105,.76,.025],"#bdc9bb");
  for(let i=0;i<5;i++) {
    const tubeY=-.08+i*.144;
    box([coilX-.057,tubeY,0],[.042,.035,.89],copper);
    if(i<4)box([coilX-.057,tubeY+.072,(i%2?-.45:.45)],[.044,.168,.034],"#b56643");
  }
  box([coilX-.056,.66,.445],[.045,.33,.045],copper);
  box([coilX-.056,-.185,-.445],[.045,.235,.045],copper);

  for(const cx of [pastaX-.27,pastaX+.16]) {
    box([cx,.65,0],[.043,.043,1.02],"#8d743c");
    for(let i=-5;i<=5;i++){
      const z=i*.085;
      const bottom=predrying?-.34:-.28;
      for(const offset of [-.030,.030])box([cx+offset,(.63+bottom)/2,z],[.022,.63-bottom,.026],"#d5a75d");
      box([cx,.63,z],[.081,.039,.027],"#dcb063");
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
  const cable=(points,color,dash)=>model.mark("cables",()=>route(model,points,color,dash));
  for(let i=-13;i<=13;i++) {
    const x=i*.5;
    model.path([[x,0,-1.8],[x,0,2]],"#d0e0df",.62);
  }
  for(let i=-4;i<=4;i++) {
    const z=i*.45;
    model.path([[-6.5,0,z],[6.5,0,z]],"#d0e0df",.62);
  }
  const machine=(x,y,w,h,d)=>model.box([x,y,0],[w,h,d],steel);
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
    for(const x of [-.27,1.17,2.61])coil(x,y+.20,.53,1.38);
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
    model.box([x,y,z-.025],[.188,.206,.20],highlight?"#e4a049":"#9cb0b0");
    model.box([x,y+.112,z],[.097,.07,.11],highlight?"#db8c31":"#829a9d");
    const rotor=[x,y,z+.092];
    model.ring(rotor,[[0,.094],[.017,.094],[.017,.073],[0,.073]],highlight?"#96561e":dark,18);
    model.ring(rotor,[[.005,.078],[.005,0]],"#406167",18);
    for(let i=0;i<4;i++) {
      const a=i*Math.PI/2+.20;
      const blade=[[.019,-.004],[.066,-.013],[.061,.01],[.022,.014]];
      model.face(blade.map(([r,t])=>[x+r*Math.cos(a)-t*Math.sin(a),y+r*Math.sin(a)+t*Math.cos(a),z+.11]),highlight?"#ffc16d":"#b5c9c6");
    }
    model.ring(rotor,[[.02,.024],[.024,.017],[.024,0]],highlight?"#a35e26":"#7e9d9e",12);
    if(!highlight)model.pin([x,y,z+.125],id);
  }

  for(const group of fanGroups) {
    const left=group.fans[0].x-.1;
    const right=group.fans.at(-1).x+.1;
    const color=group.fans.some(fan=>fan.id===currentId)?"#719fab":"#a1b4bc";
    model.mark("cables",()=>{
      model.box([(left+right)/2,group.trayY,trunkZ],[right-left,.047,.087],color);
      model.path([[left,group.trayY,trunkZ],[right,group.trayY,trunkZ]],tray,1.15);
      model.path(trunk(group).slice(0,2),tray,1.15);
      model.box(cabinet(group),[.15,.23,.16],color);
    });
    for(const fan of group.fans) {
      const selected=fan.id===currentId;
      model.mark(selected?"ventilador":"",()=>sampleFan(fan,selected));
      if(allWiring.checked)model.mark("cables",()=>model.path(branch(fan,group).slice(0,2),"#5d9fa5",1));
    }
  }
  model.mark("cables",()=>{
    model.box([3.48,2.1,trunkZ],[.072,3.62,.09],"#9eb6bd");
    model.path(trunk(fanGroups[1]),tray,1.35);
    model.path(trunk(fanGroups[0]),tray,1.35);
  });

  const {fan,group}=fansById.get(currentId);
  const {x,y,z}=fan;
  const temp=[x-.081,y+.06,z+.105], vibration=[x+.078,y-.055,z+.108];
  const largeSensors=plantLayer.value==="sensores"&&currentFrame!=="io";
  const sensorMark=largeSensors?2:1;
  model.mark("sensores",()=>{
    model.box(temp,[.060,.035,.010].map(size=>size*sensorMark),"#e5b064");
    model.box([temp[0]+.014,temp[1],temp[2]+.007],[.021,.020,.011].map(size=>size*sensorMark),"#9d6d32");
    model.ring(vibration,[[0,.023],[.011,.023],[.011,.019],[.054,.019],[.056,.015],[.056,0]].map(ring=>ring.map(size=>size*sensorMark)),"#829ba4",12);
    model.ring(vibration,[[.056,.014],[.065,.014],[.065,0]].map(ring=>ring.map(size=>size*sensorMark)),"#3f5256",12);
  });
  const airReturnY=group.area==="pre"?.76:y-.1;
  const pastaY=group.area==="pre"?.97:y-.036;
  route(model,[[x,pastaY,-.25],[x-.14,airReturnY,-.27],[x-.27,airReturnY,.86],[x-.25,y+.14,1.08],[x,y+.04,.89]],blue,[4,3]);
  route(model,[[x,y,.75],[x,y,.53],[x,y-.018,.45]],hot);
  for(const offset of [-.10,.10]) {
    route(model,[[x,y-.018,.45],[x+offset,pastaY+.043,.34],[x+offset,pastaY,.09],[x+offset,pastaY,-.22]],hot);
  }
  if(currentFrame==="io") {
    model.faces.length=0;
    model.wires.length=0;
    model.pins.length=0;
  } else {
    model.mark("ventilador",()=>model.pin([x,y+.30,1.29],"ventilador","1",active==="ventilador"?"#713e0f":amber));
    model.mark("sensores",()=>{
      const tempPin=[x-.26,y+.10,1.21], vibrationPin=[x+.28,y-.06,1.22];
      model.pin(tempPin,"pt100","2",active==="pt100"?"#10383e":cyan);
      model.pin(vibrationPin,"vibracion","3",active==="vibracion"?"#10383e":cyan);
      if(largeSensors) {
        model.path([temp,tempPin],cyan,1.25);
        model.path([vibration,vibrationPin],cyan,1.25);
      }
    });
  }

  const drive=[-6,4.20,1.31], plc=[-4.67,4.20,1.31];
  const adam=[-3.32,4.16,1.31], master=[-2.15,4.16,1.31];
  const ethernet=[-.71,4.66,1.31], gateway=[.89,4.66,1.31], computer=[2.63,4.66,1.31];
  const protection=[-5.15,2.88,1.31];
  const equipment=[
    [drive,"variador","4"],[plc,"plc","5"],[adam,"pt100","2"],[master,"vibracion","3"],
    [ethernet,"switch","6"],[gateway,"gateway","7"],[computer,"pc","8"],
    [protection,"proteccion","9"],
  ];
  const raised=([a,b,c],height)=>[a,height,c];
  const lateral=([a,b,c],offset)=>[a+offset,b,c];
  const [cabX,cabY]=cabinet(group);
  if(currentFrame!=="io") {
    cable([temp,[x-.081,cabY,trunkZ],[cabX,cabY,trunkZ]]);
    cable([vibration,[x+.078,cabY-.047,trunkZ+.051],[cabX,cabY-.047,trunkZ+.051]],cyan,[4,2]);
    cable([...trunk(group),lateral(ethernet,-.39)]);
    const motorSupply=[x-.09,y-.20,1.24];
    cable([raised(drive,3.78),raised(drive,3.48),[x-.68,3.48,1.31],[x-.68,y-.20,1.31],motorSupply],"#647c7e",[3,4]);
  }
  cable([lateral(drive,.30),lateral(plc,-.44)]);
  for(const [i,[start,edge,rail]] of [[plc,.45,4.91],[adam,.20,4.76],[master,.21,4.59]].entries()) {
    const from=lateral(start,edge);
    cable([from,raised(from,rail),[-1.30+i*.09,rail,1.31],lateral(ethernet,-.4)]);
  }
  cable([lateral(ethernet,.40),lateral(gateway,-.28)]);
  cable([lateral(gateway,.28),lateral(computer,-.47)]);
  if(active==="proteccion") {
    const supply="#c07b32";
    for(const [target,level] of [[adam,3.79],[master,3.60],[gateway,4.36]]) {
      cable([protection,[protection[0],level,1.03],[target[0],level,1.03],[target[0],target[1]-.17,1.16]],supply,[4,3]);
    }
  }
  for(const [point,id,number] of equipment) {
    window.dibujarEquipoIoT(model,id,point,active===id);
    model.pin([point[0]-.04,point[1]+.50,1.57],id,number,active===id?"#10383e":cyan);
  }
  return model;
}

function selectFromCanvas(id) {
  const selection=fansById.get(id);
  if(selection) {
    area.value=selection.group.area;
    setFans(id);
    focusSelectedFrame();
    select("ventilador");
  } else select(id);
}

function setFans(selectedId) {
  const group=fanGroups.find(candidate=>candidate.area===area.value);
  fanId.replaceChildren(...group.fans.map(({id})=>new Option(id,id)));
  if(selectedId)fanId.value=selectedId;
}

function select(id) {
  active=id;
  const index=elements.findIndex(([key])=>key===id);
  const [,name,detail]=elements[index];
  document.getElementById("element-title").textContent=`${name} · ${locationFor(area.value)} · ${fanId.value}`;
  document.getElementById("element-detail").textContent=detail;
  const thermal=document.getElementById("thermal-reading");
  thermal.hidden=currentFrame!=="air";
  thermal.textContent=`${locationFor(area.value)} · ${fanId.value} · Ventilador → serpentín → pasta → retorno`;
  for(const button of controls.children) button.setAttribute("aria-pressed",button.dataset.item===id);
  view.show(plant(fanId.value));
}
elements.forEach(([id,name],i)=>{
  const button=document.createElement("button");
  button.type="button";
  button.dataset.item=id;
  button.textContent=`${i+1} · ${name}`;
  button.addEventListener("click",()=>select(id));
  controls.append(button);
});
area.addEventListener("change",()=>{
  setFans();
  focusSelectedFrame();
  select(active);
});
fanId.addEventListener("change",()=>{
  focusSelectedFrame();
  select(active);
});
allWiring.addEventListener("change",()=>select(active));
const frames=[...document.querySelectorAll("[data-frame]")];
function focusThermal() {
  view.set({center:[-.18,.18,0],pan:[0,0],yaw:.45,pitch:.24,zoom:2.10});
}
function focusSelectedFrame() {
  if(currentFrame==="air") {focusThermal();return;}
  if(!["ventilador","sensores"].includes(plantLayer.value)||currentFrame==="io")return;
  const {fan}=fansById.get(fanId.value);
  view.set({center:[fan.x,fan.y,fan.z+.09],pan:[0,0],yaw:.34,pitch:.16,zoom:3.25});
}
function frame(name) {
  currentFrame=name;
  for(const button of frames)button.setAttribute("aria-pressed",button.dataset.frame===name);
  if(name==="general") {
    view.reset();
  } else if(name==="air") {
    focusThermal();
  } else if(name==="io") {
    view.set({center:[-1.68,4.0,1.31],pan:[0,0],yaw:.19,pitch:.13,zoom:1.35});
  } else if(name==="pre") {
    if(area.value!=="pre") {
      area.value="pre";
      setFans();
    }
    view.set({center:[-2.66,1.12,0],pan:[0,0],yaw:.40,pitch:.24,zoom:2.2});
  } else {
    if(area.value==="pre") {
      area.value="3";
      setFans();
    }
    view.set({center:[1.2,2,0],pan:[0,0],yaw:.29,pitch:.16,zoom:1.36});
  }
  applyLayer();
  select(active);
}
function applyLayer() {
  const available=currentFrame!=="air";
  const type=available?plantLayer.value:"";
  document.getElementById("plant-layer-control").hidden=!available;
  document.getElementById("plant-isolate-control").hidden=!type;
  view.highlight(type,isolateLayer.checked);
}
plantLayer.addEventListener("change",()=>{
  if(plantLayer.value==="cables")allWiring.checked=true;
  if(["ventilador","sensores"].includes(plantLayer.value)) {
    if(currentFrame==="io")frame("general");
    focusSelectedFrame();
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

const scaleField=document.getElementById("model-scale");
const gateways=document.getElementById("gateway-count");
const format=new Intl.NumberFormat("es-PE");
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
function renderMetering() {
  const scale=scaleField.valueAsNumber;
  if(!scaleField.validity.valid||!Number.isFinite(scale))return;
  const {pilot,rollout,zone,ioParts}=summarize(scale,Number(gateways.value));
  const metres=value=>value===undefined?"Reubicar módulos":`${format.format(value)} m`;
  const total=scope=>scope.io===undefined?undefined:scope.rtd+scope.io+scope.m12d+scope.rj45+scope.dc;
  const cables=scope=>Object.values(scope.counts).reduce((sum,count)=>sum+count,0);
  const cable=(scope,type)=>`${scope.counts[type]} · ${metres(scope[type])}`;
  showTable("metrado-body",[
    ["Pt100 de tres hilos",1,50],
    ["Acelerómetro VVB001",1,50],
    ["ADAM-6015 · 7 canales RTD",1,rollout.adam],
    ["AL1350 · 4 puertos IO-Link",1,rollout.al],
    ["Pasarela SIMATIC IOT2050",pilot.gateway,rollout.gateway],
    ["PLC nuevo · sujeto a inventario",0,0],
    ["Switch industrial",pilot.switches,rollout.switches],
    ["Gabinete o espacio autorizado",1,7],
    ["Fuente aislada 24 V CC · existente o nueva",1,7],
    ["Salidas 24 V CC protegidas individualmente",pilot.protect,rollout.protect],
    ["DPS en cuadro y protección de picos en 24 V CC", "Verificar", "Verificar"],
    ["RTD · 3 hilos apantallados",cable(pilot,"rtd"),cable(rollout,"rtd")],
    ["IO-Link · M12 A",cable(pilot,"io"),cable(rollout,"io")],
    ["Ethernet blindado · M12 D/RJ45",cable(pilot,"m12d"),cable(rollout,"m12d")],
    ["Ethernet blindado · RJ45/RJ45",cable(pilot,"rj45"),cable(rollout,"rj45")],
    ["Alimentación auxiliar · 24 V CC",cable(pilot,"dc"),cable(rollout,"dc")],
    ["Total de tramos de cable",cables(pilot),cables(rollout)],
    ["Total de cable estimado",metres(total(pilot)),metres(total(rollout))],
  ]);
  showTable("metrado-zones",zone.map(({group,sensorCount,rtd,io,uplink})=>[
    locationFor(group.area),sensorCount,metres(rtd),
    metres(io.includes(undefined)?undefined:io.reduce((sum,length)=>sum+length,0)),metres(uplink),
  ]));
  const stock=ioParts.filter(({count})=>count).map(({m,count})=>`${count} de ${m} m`).join(", ");
  document.getElementById("metrado-stock").textContent=`Cables IO-Link para 50 ventiladores por largo de compra. ${stock}.`;
  document.getElementById("gateway-note").textContent=rollout.gateway===2
    ? "Captura dividida entre presecado y pisos 1–2 (26 ventiladores) y pisos 3–5 (24). La segunda pasarela suma un enlace Ethernet y una salida protegida."
    : "La base usa una IOT2050 y el PLC existente si expone las señales. Prueba la carga con 50 equipos antes de cotizar una segunda pasarela.";
  document.getElementById("metrado-notice").textContent=rollout.ioOut
    ? `${rollout.ioOut} ramales superarían el límite de 20 m de IO-Link con la reserva. Acerca los maestros a estos ventiladores antes de cotizar.`
    : "Cada tipo de cable indica tramos y metros. Los recorridos del plano usan 0,75 m para salida y terminación y 10 % de reserva. Revisa los cables aprovechables antes de comprar.";
}
scaleField.addEventListener("input",renderMetering);
gateways.addEventListener("change",renderMetering);
renderMetering();
