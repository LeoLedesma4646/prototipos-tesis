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
const {groups:fanGroups,byId:fansById,trunkZ,core,cabinet,trunk,summarize,topology}=window.plantaCableado;
const elements=[
  ["ventilador","Conjunto doble","Un motor con dos turbinas."],
  ["pt100","Pt100 → ADAM-6015","La Pt100 se coloca sobre la carcasa, cerca del alojamiento del rodamiento. El ADAM-6015 adquiere la temperatura."],
  ["vibracion","Acelerómetro → AL1350","El acelerómetro se fija al soporte del rodamiento. El AL1350 concentra su señal por IO-Link."],
  ["variador","Variador de frecuencia","El variador alimenta al motor trifásico y entrega datos de corriente y velocidad al PLC. La velocidad se verifica en el piloto."],
  ["plc","PLC de planta","El controlador recoge las señales del variador y las publica si el equipo y la configuración lo permiten. Se ilustra un controlador compacto de referencia."],
  ["switch","Switch Ethernet","El switch reúne los enlaces del PLC, el ADAM-6015 y el AL1350. Las troncales conectan los gabinetes de zona con la red de instrumentación."],
  ["gateway","SIMATIC IOT2050","La pasarela sincroniza y reúne los datos de temperatura, vibración, corriente y velocidad. Se reconocen la carcasa aleteada y los puertos frontales."],
  ["pc","Mini PC del gemelo","El equipo de cómputo recibe la telemetría por Ethernet y ejecuta la aplicación."],
  ["proteccion","Protección eléctrica de IoT","Una fuente industrial aislada de 24 V CC alimenta la instrumentación. Las salidas protegidas limitan sobrecargas y cortos, y el DPS limita picos de tensión si la instalación lo requiere. El motor trifásico conserva su circuito de potencia y el PLC transmite datos."],
];
const cyan="#357581",green="#438068";
const baseSpan=[30.4,9.9];
const locationFor=position=>({pre:"Presecado",hu:"Humidificado",en:"Enfriado"})[position]||"Secado · Piso "+position;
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
  const zoneBoards=closeup==="io"?[assignment.section]:closeup==="central"?[]:network.sections.filter(zone=>visibleGroups().includes(zone.group));
  for(const zone of zoneBoards) {
    const board=cabinet(zone.group);
    const modules=[...zone.rtd,...zone.vibration];
    cabinetShell(board,Math.max(.68,modules.length*.129),`cab-${zone.key}`,false);
    modules.forEach((module,i)=>put(i<zone.rtd.length?"pt100":"vibracion",module.id,board,[(i-(modules.length-1)/2)*.124,.117,.011]));
    put(zone.uplink===16?"central":"switch",zone.switchId,board,[.17,-.116,.022]);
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
      model.pin(offset(board,[-.04,.41,.05]),`cab-${zone.key}`,zone.key.startsWith("S")?zone.key.slice(1):zone.key,"#44666e");
    }
  }
  if(closeup==="central"||currentFrame==="general") {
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
  if(!closeup&&currentFrame==="general") {
    const {section}=assignment;
    const a=port(section.switchId,section.uplink), b=port("SW-CEN",section.corePort);
    cable([a,[a[0],section.group.trayY,a[2]],...trunk(section.group),[b[0],core[1],core[2]],b],cyan,3.15);
  }
  return port;
}

const layout=window.recorrido3D;
const el=id=>document.getElementById(id);
const cycle=(()=>{
  const play=el("cycle-play"),tools=el("cycle-tools"),time=el("cycle-time"),speed=el("cycle-speed");
  let playing=false,seconds=0,previous=0,request=0,visible=true;
  function tick(now){
    request=0;
    if(!playing||document.hidden||!visible)return;
    if(!previous||now-previous>=1000/30-1){
      if(previous)seconds=(seconds+Math.min(.25,(now-previous)/1000)*Number(speed.value))%12;
      previous=now;
      time.value=seconds;
      view.seek(seconds);
    }
    request=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(request);
    previous=0;
    if(playing&&visible&&!document.hidden)request=requestAnimationFrame(tick);
    play.textContent=playing?"Ⅱ Pausar":tools.hidden?"▶ Simular":"▶ Seguir";
  }
  function end(){
    playing=false;seconds=0;time.value=0;tools.hidden=true;view.seek(-1);sync();
  }
  const refreshFan=()=>{if(plantLayer.value==="ventilador"&&isolateLayer.checked)select(active)};
  play.onclick=()=>{const start=tools.hidden;playing=!playing;tools.hidden=false;sync();if(start)refreshFan();};
  time.oninput=()=>{playing=false;seconds=time.valueAsNumber;view.seek(seconds);sync();};
  el("cycle-end").onclick=()=>{end();refreshFan();};
  el("cycle-shot").onchange=event=>{
    const name=event.target.value;
    event.target.value="";
    el("hide-pasta").checked=false;
    el("show-panels").checked=false;
    el("open-chamber").checked=true;
    if(name==="turbina"){
      frame("sec");
      plantLayer.value="ventilador";isolateLayer.checked=true;setLayer();
      view.set({yaw:-1.04,pitch:.22,zoom:1.48});
    }else frame(name);
  };
  document.addEventListener("visibilitychange",sync);
  if(window.IntersectionObserver)new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;sync();
  }).observe(canvas);
  return {update(model){
    play.hidden=!model.faces.some(face=>face.motion);
    if(play.hidden&&!tools.hidden)end();
  }};
})();
const external=()=>["io","central"].includes(currentFrame);
const visibleGroups=()=>layout.viewGroups(currentFrame,area.value);
const canWire=()=>!external()&&currentFrame!=="air"&&visibleGroups().length>0;
const installation=window.instalacion3D;
const banner=window.panelBanner;
const legacy=el("legacy-mode");
const isNet=()=>Object.hasOwn(installation.layers,plantLayer.value);
const dryerView=()=>["sec","piso"].includes(currentFrame);
const stockView=()=>["acumulado","corte"].includes(currentFrame);
const stockCount=el("stock-count");
if(location.hash==="#calculo-reserva")el("calculo-reserva").open=true;
function stockSummary(){
  const count=stockCount.valueAsNumber;
  const tonnes=(count*8.3/1000).toLocaleString("es-ES",{maximumFractionDigits:2});
  const value=count?count+" cañas · "+tonnes+" t":"Vacío · 0 cañas";
  el("stock-value").textContent=value;
  const format=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:1});
  el("stock-example").textContent="En tu simulación, "+format(count)+" cañas × 8,3 kg = "+format(count*8.3)+" kg de pasta antes del corte.";
  stockCount.setAttribute("aria-valuetext",value);
}
const finishing=()=>stockView()||["peinado","sierra"].includes(currentFrame);
const hasPanels=()=>finishing()||canWire()&&currentFrame!=="piso";
let fromQuote=false;
const hasSec=()=>dryerView()||["general","presec","pre","hu","en","clima"].includes(currentFrame);
const netPlan=()=>fromQuote?banner.budget.net:dryerView()?banner.plan:currentFrame==="presec"?banner.combined:banner.line;
const wiring=()=>hasSec()&&!legacy.checked&&(isNet()||allWiring.checked);
const thermalLayer=()=>["serpentin","canas","retorno","extraccion","humedad","ambiente"].includes(plantLayer.value);
const motorLayer=()=>plantLayer.value==="ventilador"||legacy.checked&&plantLayer.value==="sensores";
for(const [key,title] of Object.entries(installation.layers))el("net-layers").append(new Option(title,key));

for(const [key,title] of [["serpentin","Baterías"],["canas","Cañas y pasta"],["retorno","Deflectores de retorno"],["extraccion","Extracción de humedad"],["humedad","Regulación de humedad"],["ambiente","Sondas T y HR y cableado"]])plantLayer.add(new Option(title,key));
function ensureSec(id){
  if(!dryerView()&&!(currentFrame==="general"&&area.value.match(/^[123]$/)))return;
  const cfg=banner.plan.cfg;
  const chosen=redBanner.pilotMode(cfg.profile)&&dryerView()?cfg.pilot:id||(/^[123]$/.test(area.value)?fanId.value:cfg.pilot);
  if(fanId.value!==chosen){area.value=fansById.get(chosen).group.area;setFans(chosen);}
}
function showNet(type,id,scroll=true){
  legacy.checked=false;
  if(id&&(!dryerView()||currentFrame==="piso"&&groupOf(id).area!==area.value)||!hasSec())frame("sec");

  ensureSec(id);
  el("cables-toggle").hidden=true;
  plantLayer.value=type;
  allWiring.checked=true;
  isolateLayer.checked=true;
  setLayer();
  if(scroll)canvas.scrollIntoView({block:"center"});
}
function syncNet(){
  const on=wiring(),type=plantLayer.value;
  const quick=el("net-only");
  quick.hidden=!on||!isNet();
  quick.setAttribute("aria-pressed",String(isolateLayer.checked));
  quick.textContent=isolateLayer.checked?"Mostrar planta":"Solo IoT";
  el("dimension-toggle").hidden=on||!!type||!trieste3D.notes[currentFrame];
  el("control-wires-toggle").hidden=on||!!type||!["general","fig72","hu","en","clima"].includes(currentFrame);
  el("net-tools").hidden=el("banner-key").hidden=!on;
  el("legacy-flag").hidden=!legacy.checked;
  for(const btn of document.querySelectorAll("[data-network]"))btn.setAttribute("aria-pressed",String(on&&(btn.id==="net-start"||btn.dataset.network===(type||"red"))));
  const hide=on&&isNet()&&isolateLayer.checked;
  el("pasta-toggle").hidden=hide||!(canWire()||finishing()||currentFrame==="air");
  const control=el("plant-layer-control");
  if(on){
    if(control.parentNode!==el("network-dock"))el("network-dock").append(control);
  }else if(control.parentNode===el("network-dock"))el("layer-dock").after(control);
  control.querySelector("span").textContent=on?"Capa IoT":"Resaltar";
  el("net-start").hidden=!hasSec()||legacy.checked;
  el("cables-toggle").hidden=!legacy.checked||!canWire();
  el("quote-mirror").hidden=!fromQuote;
  if(fromQuote)el("quote-mirror").textContent=el("b-quote-total").textContent+" · "+banner.budget.ports.length+(banner.budget.ports.length===1?" sensor":" sensores");
  el("b-tune").textContent=fromQuote?"Volver al presupuesto":"Configurar red";
  el("b-tune").href="#banner-panel";
  el("open-toggle").hidden=hide||!canWire()||thermalLayer()||motorLayer()||plantLayer.value==="motores";
  el("panels-toggle").hidden=on||!hasPanels();
  el("route-toggle").hidden=currentFrame==="hebras"||on||external()||(!stockView()&&!visibleGroups().length&&!!layout.step(currentFrame)&&currentFrame!=="air");
  if(!on)return;
  const plan=netPlan();
  const {modules,points}=installation.subset(plan,currentFrame,area.value,fanId.value,type);
  const labels={red:"Sensores, maestros y distribución exterior. La nube se representa de forma simbólica.",
    cables:"Se muestran los cables físicos. Puedes separar IO-Link, Ethernet y 24 V en el selector de capas.",
    maestros:"Cada DXMR110-8K admite ocho puertos. Selecciona un piso para inspeccionar el maestro.",
    sensores:"QM30VT3-KQP en los apoyos. Marcadores ampliados para facilitar la selección.",
    postes:"Soportes exteriores de los maestros y gabinete de alimentación. Se pueden reutilizar estructuras aptas.",
    iol:"Un ramal por sensor. El mismo cable lleva 24 V y datos. Máximo de 20 m incluido el chicote.",
    dc:"Ramales protegidos a los maestros y auxiliares. Alimentación independiente de la potencia de los motores.",
    ethernet:plan.cfg.topology==="star"?"Cada maestro llega al switch por su propio cable.":"Los enlaces entre pisos comparten el tramo de salida al switch.",
    salida:plan.cfg.edge?"Pasarela local con almacenamiento y publicación MQTT/TLS.":"Los maestros asumen la función de pasarela. Switch y enlace a la nube, sin pasarela adicional.",
    ruta:points.map(p=>p.uid+" → "+p.master+" / P"+p.port).join(" · ")+" → Switch OT → "+(plan.cfg.edge?"Pasarela → ":"")+"Nube"};
  const suffix=currentFrame==="presec"?"Secado y presecado":currentFrame==="piso"?"Piso "+area.value:layout.step(currentFrame)?.name||layout.scope(currentFrame)?.[1]||"Línea completa";
  el("scope-label").textContent=suffix+" · "+(installation.layers[type]||"Red IoT");

  el("stage-caption").textContent=points.length+(points.length===1?" sensor":" sensores")+" · "+modules.length+(modules.length===1?" maestro. ":" maestros. ")+(type==="maestros"&&!dryerView()?"Los puertos muestran la ocupación total de cada maestro.":labels[type]||labels.red);
  el("net-limits").hidden=!points.some(p=>p.state!=="ok");
  for(const v of document.querySelectorAll("#banner-key [data-kind]"))v.hidden=isNet()&&type!=="red"&&type!=="ruta"&&type!==v.dataset.kind&&!(type==="cables"&&v.dataset.kind!=="salida");
}

function plant(currentId) {
  const model=scene();
  const cable=(points,color=cyan,width=2.25)=>{
    model.mark("cables",()=>model.path(points,color,width,[],8));
  };
  const assignment=network.routes.get(currentId);
  if(external()) {
    el("dimension-note").hidden=true;
    drawCabinets(model,assignment,cable,currentFrame);
    return model;
  }
  const {fan,group}=fansById.get(currentId);
  const {x,y,z}=fan;
  const dimensions=el("show-dimensions").checked&&!el("dimension-toggle").hidden;
  el("dimension-note").hidden=!dimensions;
  el("dimension-note").textContent=dimensions?trieste3D.notes[currentFrame]:"";
  const flags={frame:currentFrame,area:area.value,currentId,layer:plantLayer.value,arrow:route,dimensions,
    controlWires:plantLayer.value==="ambiente"||(!plantLayer.value&&el("control-wires").checked)||wiring()&&["red","cables",""].includes(plantLayer.value),
    labels:el("show-labels").checked&&!plantLayer.value&&!dimensions,travel:el("show-route").checked&&!plantLayer.value,
    open:el("open-chamber").checked&&currentFrame!=="air"&&!thermalLayer(),
    stock:stockCount.valueAsNumber,
    pasta:!el("hide-pasta").checked,motors:true,panels:el("show-panels").checked&&!plantLayer.value&&currentFrame!=="piso"};
  if(wiring()){
    const isolated=isNet()&&isolateLayer.checked;
    if(!isolated)layout.draw(model,{...flags,labels:false,travel:false,panels:el("show-panels").checked});
    installation.draw(model,netPlan(),{frame:currentFrame,area:area.value,motor:currentId,
      layer:plantLayer.value,labels:el("show-labels").checked,isolated});
    return model;
  }
  if(thermalLayer()){
    layout.draw(model,{...flags,labels:false,travel:false,pasta:true});
    return model;
  }
  if(plantLayer.value==="motores"&&isolateLayer.checked){
    for(const g of visibleGroups())for(const f of g.fans){
      model.mark("motores",()=>window.conjuntoSecador.build(model,[f.x,f.y,f.z],layout.chamberScale,
        {id:f.id,compact:currentFrame==="general",selected:f.id===currentId}));
    }
    return model;
  }
  if(motorLayer()&&isolateLayer.checked){
    model.mark("ventilador",()=>window.conjuntoSecador.build(model,[x,y,z],layout.chamberScale,{id:currentId,cutaway:el("cycle-tools").hidden?false:"frente"}));
  } else layout.draw(model,flags);
  if(plantLayer.value==="motores") {
    for(const face of model.faces)if(fansById.has(face.target))face.layer="motores";
  }
  if(!canWire()||!legacy.checked)return model;
  const at=(f,p)=>p.map((v,i)=>[f.x,f.y,f.z][i]+v*layout.chamberScale);
  const points=window.conjuntoSecador.sensors;
  const temp=at(fan,points.pt100),vibration=at(fan,points.vibracion);
  if(plantLayer.value==="sensores"||allWiring.checked)model.mark("sensores",()=>{
    model.identify("pt100",()=>model.box(temp,[.024,.018,.031],"#d4933c"));
    model.identify("vibracion",()=>{
      model.ring(vibration,[[0,.013],[.049,.013],[.064,.009],[.064,0]],"#597f8f",14);
    });
    if(plantLayer.value==="sensores") {
      const tempPin=[x-.128,y+.142,z+.05],vibrationPin=[x+.112,y+.125,z+.19];
      model.pin(tempPin,"pt100","T",cyan);
      model.pin(vibrationPin,"vibracion","V",green);
      model.path([temp,tempPin],cyan,1.25);
      model.path([vibration,vibrationPin],green,1.25);
    }
  });
  if(!allWiring.checked&&plantLayer.value!=="cables")return model;
  const whole=currentFrame==="general";
  for(const g of visibleGroups()) {
    const left=g.fans[0].x,right=g.fans.at(-1).x;
    model.box([(left+right)/2,g.trayY-.033,trunkZ],[right-left+.20,.047,.087],"#a1b4bc");
    if(whole)cable(trunk(g),"#688590",1.55);
    for(const f of g.fans){
      if(f.id===currentId)continue;
      for(const [point,offset,color] of [[points.pt100,0,"#527e89"],[points.vibracion,.025,"#729d88"]]){
        const pin=at(f,point);
        cable([pin,[pin[0],g.trayY,pin[2]],[pin[0],g.trayY,trunkZ+offset],[g.cabinetX,g.trayY,trunkZ+offset]],color,1.24);
      }
    }
  }
  const port=drawCabinets(model,assignment,cable);
  const {rtd,vibration:io}=assignment;
  const [cabX,cabY,cabZ]=cabinet(group);
  const rtdPin=port(rtd.id,Number(rtd.ports[currentId].slice(2)));
  const ioPin=port(io.id,Number(io.ports[currentId].slice(1)));
  const rtdFront=cabZ+.085/scale, ioFront=cabZ+.105/scale;
  cable([temp,[temp[0],cabY,temp[2]],[temp[0],cabY,trunkZ],[cabX,cabY,trunkZ],
    [cabX,cabY,rtdFront],[rtdPin[0],cabY,rtdFront],[rtdPin[0],rtdPin[1],rtdFront],rtdPin],cyan,2.5);
  cable([vibration,[vibration[0],cabY-.025,vibration[2]],[vibration[0],cabY-.025,trunkZ+.026],
    [cabX,cabY-.025,trunkZ+.026],[cabX,cabY-.025,ioFront],[ioPin[0],cabY-.025,ioFront],[ioPin[0],ioPin[1],ioFront],ioPin],green,2.5);
  return model;
}

function selectFromCanvas(id) {
  if(wiring()&&/^(VT|IO)-(SE|HU|EN|PS)-/.test(id)){
    const code=id.slice(3,8);
    if(fansById.has(code)){area.value=fansById.get(code).group.area;setFans(code);}
  }
  if(id.startsWith("zona-")){frame(id.slice(5));return;}
  if(id.startsWith("nivel-")){area.value=id.slice(6);setFans();frame("piso");return;}
  if(!id||inspector.has(id)) {clearInspection(id);return;}
  const selection=fansById.get(id);
  if(selection) {
    area.value=selection.group.area;
    setFans(id);
    if(motorLayer())focusSelectedFrame();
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
  fanId.replaceChildren(...group.fans.map(({id,zone,family})=>new Option(zone?id+" · Z"+zone+" · "+family:id,id)));
  if(selectedId)fanId.value=selectedId;
}

function deviceDetail(id,route) {
  if(wiring()){const info=installation.detail(id,netPlan());if(info)return info;}
  if(id.startsWith("banco-")){
    const level=Number(id.slice(6)),n=layout.rackLoads(stockCount.valueAsNumber)[level-1];
    const detail=n?n+" cañas junto a la descarga. Ocupan aproximadamente "+(n*layout.rackPitch).toFixed(2).replace(".",",")+" m del nivel.":"Nivel libre para recibir más cañas.";
    return ["Nivel "+level,detail+" Distribución simulada a 39,37 cañas por metro.","Acumulador · N"+level,"Reserva temporal de cañas"];
  }
  if(id==="carga"||id==="descarga")return [id==="carga"?"Elevador de carga":"Elevador de descarga","Transferencia propuesta entre el transporte de cañas y los seis niveles. Verificar mecanismo y accionamiento en planta."];
  const descriptions={
    persona:["Persona de referencia","Altura ilustrativa de 1,70 m con casco, desde el piso. Permite comparar visualmente la línea y sus equipos.","Escala humana","Referencia de tamaño"],
    silos:["Dosificación de sémola","Los extractores alimentan la mezcla en seco. La válvula rotativa entrega la sémola al circuito neumático. Los silos se muestran a escala reducida.","Trieste · Figura 91","Alimentación de la prensa"],
    cpl5:["CPL 5K","Ruta de 5 kg a 10 paquetes por minuto. La agrupación final se hace a mano.","Trieste · Figura 81","Envasado para hostelería"],
    cajas:["Agrupación y encajado","La segunda agrupadora incluye encajadora y precintadora. Su referencia es de 12 cajas por minuto.","Trieste · Figura 81","Empaque secundario"],
    ciclon:["Ciclón de alimentación","La sémola cae a la prensa y el aire con polvo sigue hacia un filtro de mangas y un ventilador común a cuatro líneas.","Trieste · § 7.2.8.4","Separación de aire y sémola"],
    separador:["Módulo de separación","La figura 72 lo sitúa entre el presecador y el TAS. Se representa con 1 m de largo y dos pasos de cañas. Sus dimensiones y mecanismos requieren verificación.","Figura 72 · Equipo 4","Transición entre cámaras"],
    extractor:["Extracción de humedad","Cada zona de presecado tiene una toma con compuerta. El colector conduce el aire al extractor auxiliar, fuera del conteo de 50 unidades.","Extracción central","Control de humedad en presecado"],
    "control-hu":["Temperatura y humedad del humidificador","Dos sondas T y HR se conectan al control local de la válvula de humidificación. La tecnología de aporte de agua queda por verificar.","Control HU","Regulación de humedad"],
    "control-en":["Temperatura y humedad del enfriador","Dos sondas T y HR se conectan al control local del circuito frío. El lazo es independiente del humidificador.","Control EN","Regulación de enfriado"],
    serpentin:["Intercambiador","En secado y presecado se ilustra una batería de agua caliente. En el enfriador se representa intercambio con agua fría.","Batería aleteada","Intercambio de calor"],
    pasta:["Pasta colgada en cañas","Cada hebra pasa sobre la caña. La densidad representada es ilustrativa.","Cañas portapasta","Soporte de pasta larga"],
    "cab-central":["Gabinete central","Está montado sobre un pedestal. Recibe las seis troncales y aloja las pasarelas y el switch central.","Gabinete CEN","Concentración de la red IoT"],
    "cab-accionamiento":["Gabinete del accionamiento existente","Representación separada del circuito de instrumentación. La ubicación del variador existente se confirma en planta.","Gabinete VFD-REF","Protección del accionamiento"],
    "SW-CEN":["Switch central de 16 puertos",`${network.sections.length+2+network.gateways.length} de 16 puertos ocupados. Troncales P1 a P6. PLC P9 y PC P10.`,"Siemens SCALANCE XB116","Switch central de red"],
    "PLC-LIN":["PLC de planta","PLC existente sujeto a verificación. Publica corriente y velocidad si las señales pueden identificarse por motor.","Siemens SIMATIC S7-1200 · referencia","Controlador de planta"],
    "VFD-REF":["Variador de frecuencia de referencia","El accionamiento real se comprueba en planta. El diseño aprovecha los equipos existentes y mantiene separado el circuito de potencia.","Siemens SINAMICS G120C · referencia","Variador de frecuencia"],
    "PC-CEN":["Mini PC del gemelo","Recibe la telemetría de las pasarelas a través del switch central P10.","Mini PC N150","Equipo de cómputo del gemelo digital"],
    "PWR-CEN":["Fuente y protección central","Alimentación auxiliar de 24 V CC para los equipos del gabinete central.","Fuente industrial 24 V CC","Alimentación y protección de la instrumentación"],
  };
  const stage=layout.step(id);
  if(stage)return [stage.name,stage.detail,"Etapa "+stage.index,stage.name];
  if(descriptions[id])return descriptions[id];
  for(const zone of network.sections) {
    if(id===`cab-${zone.key}`)return [`Gabinete ${zone.key}`,`${locationFor(zone.group.area)}. Atiende ${zone.group.fans.length} motores y tiene una troncal al gabinete central.`,`Gabinete ${zone.key}`,"Montaje de los equipos de zona"];
    if(id===`PWR-${zone.key}`)return [`Protección ${id}`,`Fuente de 24 V y protección por circuito en el gabinete ${zone.key}.`,"Fuente industrial 24 V CC","Alimentación y protección de zona"];
    if(id===zone.switchId)return [`Switch Ethernet ${id}`,`${zone.rtd.length+zone.vibration.length+1} de ${zone.uplink} puertos ocupados · ${zone.group.fans.length} motores. P${zone.uplink} → SW-CEN P${zone.corePort}.`,zone.uplink===16?"Siemens SCALANCE XB116":"Siemens SCALANCE XB008","Switch de la cámara"];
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
  if(gateway)return [`${gateway.id} · SIMATIC IOT2050`,`Captura ${gateway.fans.length} motores desde ${gateway.zones.map(zone=>zone.key).join(", ")}. Conectada a SW-CEN P${gateway.corePort}.`,
    `Siemens SIMATIC IOT2050 · ${gateway.id}`,"Pasarela de datos del gemelo"];
  const item=elements.find(([key])=>key===id);
  if(!item)return ["Selecciona un equipo en el modelo",""];
  if(id==="ventilador")return ["Conjunto "+route.fan.id,locationFor(route.section.group.area)+(route.fan.zone?" · Zona "+route.fan.zone+" · "+route.fan.family:route.section.group.paired?" · Par "+(route.fan.station+1)+(route.fan.z<0?" · Fila alejada":" · Fila de servicio"):"")+" · Un motor y dos turbinas con entrada circular y descarga tangencial hacia abajo. Posición ilustrativa."+(legacy.checked?" "+route.section.switchId+".":""),
    route.fan.id+" · Motor central","Dos ventiladores centrífugos"];
  if(id==="pt100")return [`Pt100 de ${route.fan.id}`,`Temperatura de carcasa. ${route.rtd.id} · ${route.rtd.ports[route.fan.id]}.`,"Omega SA1-RTD Pt100","Sensor de temperatura"];
  if(id==="vibracion")return [`Acelerómetro de ${route.fan.id}`,`Vibración en el apoyo rígido del conjunto. ${route.vibration.id} · ${route.vibration.ports[route.fan.id]}.`,"ifm VVB001","Sensor de vibración"];
  return [item[1],item[2]];
}

function showRoute(route) {
  const {fan,section,rtd,vibration,gateway}=route;
  const lines=[
    [`Temperatura de ${fan.id}`,`Pt100 de 3 hilos → ${rtd.id} / ${rtd.ports[fan.id]} → ${section.switchId} P${rtd.switchPort}`],
    [`Vibración de ${fan.id}`,`VVB001 · IO-Link → ${vibration.id} / ${vibration.ports[fan.id]} → ${section.switchId} P${vibration.switchPort}`],
    ["Troncal de datos",`${section.switchId} P${section.uplink} → SW-CEN P${section.corePort} → ${gateway.id} por SW-CEN P${gateway.corePort} → PC-CEN por P10`],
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
  el("air-key").hidden=currentFrame!=="air"||!el("show-route").checked||!!plantLayer.value;
  el("wire-key").hidden=!(legacy.checked&&canWire()&&allWiring.checked||external());
  const url=new URL(location.href);
  if(fromQuote)url.hash="";
  if(stockCount.valueAsNumber!==layout.defaultStock)url.searchParams.set("canas",stockCount.value);
  else url.searchParams.delete("canas");
  el("rack-stock").hidden=!stockView()||el("hide-pasta").checked||el("show-panels").checked;
  if(stockView())stockSummary();
  url.searchParams.set("alcance",el("b-scope").value);
  const located=!el("location-tools").hidden;
  url.searchParams.delete("hum");
  url.searchParams.set("vista",currentFrame);
  if(located)url.searchParams.set("equipo",fanId.value);else url.searchParams.delete("equipo");
  for(const [key,val] of Object.entries({capa:plantLayer.value||"red",cobertura:banner.plan.cfg.profile,piloto:banner.plan.cfg.pilot,red:banner.plan.cfg.topology,enlace:banner.plan.cfg.uplink,pasarela:banner.plan.cfg.edge?"yes":"no",solo:isolateLayer.checked?"1":"0"})){
    if(wiring())url.searchParams.set(key,val);else url.searchParams.delete(key);
  }
  if(!wiring()&&isolateLayer.checked&&(thermalLayer()||plantLayer.value==="motores"))url.searchParams.set("capa",plantLayer.value);
  if(/^https?:$/.test(location.protocol)&&url.href!==location.href)history.replaceState(null,"",url);
  const route=network.routes.get(fanId.value);
  const [name,detail]=deviceDetail(id,route);
  el("element-title").textContent=name;
  el("element-detail").textContent=detail;
  for(const button of controls.children)button.setAttribute("aria-pressed",button.dataset.item===id);
  const base=layout.step(currentFrame);
  const section=layout.scope(currentFrame);
  const details={
    general:["Línea completa","Sigue la pasta desde el cernido hasta la paleta. Pulsa una etiqueta para aislar el área."],
    fig72:["Plano Pavan · Figura 72","Línea THT · 2 500 kg/h de espagueti de 1,7 mm · 5 h 30 min de proceso de diseño. Pulsa una cota para acercarte a la zona."],
    inicio:["Prensa y mezcla","El ciclón se sitúa sobre la prensa PMP 218/2. La cuba elevada y la posición del husillo son aproximaciones. Pulsa una etiqueta para aislar el equipo."],
    pre:["Presecado · 5 zonas","El modelo usa dos MV2 y dos MV2/3 por zona según el caso brasileño. Las cinco tomas descargan en un colector común. Selección actual · Zona "+route.fan.zone+" · "+route.fan.family+" · "+route.fan.id+"."],
    presec:["Secado y presecado","20 motores en presecado y 24 en los tres pisos del secador."],
    sec:["Secador de tres pisos","TAS de 14 × 2,5 m. El modelo propone 24 motores y 48 turbinas. Pulsa un piso para ver sus cuatro pares de motores."],
    piso:["Un piso del secador","Cuatro pares de motores a lo largo del piso. Cada par tiene dos motores a lo ancho y cuatro turbinas."],
    clima:["Dos cámaras independientes","Primero se regula la humedad y después se enfría la pasta. Selecciona una etiqueta para aislar la cámara."],
    hu:["Humidificado","Dos motores propuestos y cuatro turbinas. Las boquillas y el control de humedad son ilustrativos."],
    en:["Enfriado","Cuatro motores de referencia impulsan aire por baterías de agua fría. Las sondas de entrada y salida pertenecen a este recinto."],
    acumulado:["Acumulador de cañas","Las cañas se agrupan en el extremo de la descarga, a 25,4 mm entre centros. Pulsa un nivel para consultar su reserva."],
    hebras:["Detalle de una caña","40 hebras dobladas sobre la caña · 80 extremos colgantes. Cantidad y grosor ilustrativos para distinguir el recorrido."],
    corte:["Acumulado y corte","Las cañas esperan en seis niveles. La descarga alimenta el peinado y la sierra antes de envasar."],
    empaque:["Envasado y despacho","Figura 81 · Cuatro CPL 85, una CPL 5K y dos rutas de agrupación. Activa Recorrido para seguir las cintas. La distribución es esquemática."],
    air:["Corte transversal · "+locationFor(area.value),(route.section.group.paired?"Dos motores y cuatro descargas hacia abajo. ":"Cada turbina descarga hacia abajo. ")+(area.value==="hu"?"Distribución de humedad":area.value==="en"?"Batería de agua fría":"Batería de agua caliente")+" sobre las cañas. "+(route.section.group.paired?"Retornos propuestos por el centro y los laterales.":"Retorno lateral propuesto.")],
    io:["Gabinete de zona · "+route.section.key,"Diseño de instrumentación ilustrativo para "+locationFor(area.value).toLowerCase()+"."],
    central:["Gabinete central","Red de referencia, con pasarelas y equipos de control sujetos a verificación."],
  };
  const [title,summary]=details[currentFrame]||[base?.name||section?.[1],base?.detail||""];
  el("scope-label").textContent=title;
  el("stage-caption").textContent=!el("cycle-tools").hidden&&plantLayer.value==="ventilador"&&isolateLayer.checked
      ?"Una carcasa se oculta para mostrar el rodete. El álabe dorado permite seguir el giro del eje común. Vibración ampliada para la demostración."
      :el("show-panels").checked&&(finishing()||currentFrame==="general")
    ?"Paneles ilustrativos del acumulado y corte. La figura 80 no especifica el cerramiento. Desactiva Paneles exteriores para ver el interior."
    :summary;
  const isDryer=route.section.key.startsWith("S");
  const isPre=area.value==="pre";
  el("open-fan").href="ventilador.html"+(isDryer||isPre?"?equipo="+fanId.value:"");
  document.querySelector('a[href^="ventilador.html"]').href=el("open-fan").href;
  el("open-fan").textContent=isDryer||isPre?"Ver conjunto "+fanId.value+" en 3D":"Ver motor del secador en 3D";
  el("open-fan").hidden=(!isDryer&&!isPre)||(!external()&&!visibleGroups().length&&currentFrame!=="air");
  el("wiring-title").textContent="Ruta de ejemplo · "+fanId.value+" · "+locationFor(area.value);
  showRoute(route);
  syncNet();
  const model=plant(fanId.value);
  cycle.update(model);
  view.show(model);
}
elements.forEach(([id,name],i)=>{
  const button=document.createElement("button");
  button.type="button";
  button.dataset.item=id;
  button.textContent=(i+1)+" · "+name;
  button.addEventListener("click",()=>{
    const route=network.routes.get(fanId.value);
    legacy.checked=true;
    const targets={ventilador:route.fan.id,variador:"VFD-REF",plc:"PLC-LIN",switch:route.section.switchId,
      gateway:route.gateway.id,pc:"PC-CEN",proteccion:"PWR-"+route.section.key};
    if(["variador","plc","gateway","pc"].includes(id))frame("central");
    else if(["switch","proteccion"].includes(id))frame("io");
    else {
      frame(layout.groupStep(route.section.group));
      plantLayer.value=id==="ventilador"?"ventilador":"sensores";
      isolateLayer.checked=true;
      setLayer();
    }
    selectFromCanvas(targets[id]||id);
    canvas.scrollIntoView({block:"center"});
  });
  controls.append(button);
});
const frames=[...document.querySelectorAll("[data-frame]")];
const stages=el("stage-select");
const available=id=>["general","fig72","presec","piso","air","hebras","io","central"].includes(id)||layout.step(id)||layout.scope(id);
const groupOf=id=>fansById.get(id).group;
function focusCabinet() {
  const central=currentFrame==="central";
  const center=central?[core[0]+.13/scale,core[1],core[2]]:cabinet(groupOf(fanId.value));
  view.home({center,span:[(central?1.66:1.12)/scale,1.04/scale],yaw:.18,pitch:.13});
}
function focusSelectedFrame() {
  if(wiring()){view.home(installation.home(netPlan(),currentFrame,area.value,fanId.value,plantLayer.value,isNet()&&isolateLayer.checked));return;}
  if(external()){focusCabinet();return;}
  if(!motorLayer()){view.home(layout.home(currentFrame,area.value));return;}
  const {fan}=fansById.get(fanId.value), sensors=plantLayer.value==="sensores";
  view.home({center:[fan.x,fan.y+(sensors?.101:.039),fan.z+(sensors?.085:0)],
    span:sensors?[.48,.33]:[1.37,.88],yaw:-1.01,pitch:.36});
}
function frame(name) {
  if(!available(name))name="general";
  fromQuote=false;
  const keep=wiring()&&["sec","piso"].includes(name)&&currentFrame!==name;
  const previous=plantLayer.value,alone=isolateLayer.checked;
  if(["io","central"].includes(name))legacy.checked=true;
  else if(external())legacy.checked=false;
  resetInspector();
  currentFrame=name;
  el("control-wires").checked=false;
  if(el("show-dimensions").checked)el("show-labels").checked=true;
  el("show-dimensions").checked=name==="fig72";
  if(name==="fig72")el("show-labels").checked=false;
  plantLayer.value="";
  isolateLayer.checked=false;
  const groups=external()||name==="air"?fanGroups:name==="piso"?layout.viewGroups("sec",area.value):visibleGroups();
  if(groups.length&&!groups.includes(groupOf(fanId.value))){
    const chosen=name==="sec"||name==="piso"?fanGroups[3]:groups[0];
    area.value=chosen.area;
    setFans(chosen.area==="3"?"SE-21":chosen.fans[0].id);
  }
  for(const option of area.options)option.disabled=name==="piso"?!["1","2","3"].includes(option.value):
    !groups.some(g=>g.area===option.value);
  el("location-tools").hidden=!groups.length;
  el("cables-toggle").hidden=legacy.checked?!canWire():!hasSec();
  el("pasta-toggle").hidden=!(canWire()||name==="air");
  el("panels-toggle").hidden=!hasPanels();
  if(!hasPanels())el("show-panels").checked=false;
  el("label-toggle").hidden=external()||name==="hebras";
  el("route-toggle").hidden=external()||(!groups.length&&!!layout.step(name));
  el("show-route").checked=name==="air";
  allWiring.checked=keep;

  if(keep){plantLayer.value=previous;isolateLayer.checked=alone;ensureSec();}
  for(const button of frames)button.setAttribute("aria-pressed",button.dataset.frame===name);
  stages.value=[...stages.options].some(o=>o.value===name)?name:"";
  const route=network.routes.get(fanId.value);
  applyLayer();
  focusSelectedFrame();
  select(name==="central"?"cab-central":name==="io"?"cab-"+route.section.key:layout.step(name)?name:"ventilador");
}
function applyLayer() {
  for(const option of plantLayer.options){
    const k=option.value;
    option.disabled=Object.hasOwn(installation.layers,k)?
      legacy.checked?!(["sensores","cables"].includes(k)&&canWire()||external()&&k==="cables"):!hasSec():
      k==="extraccion"?!["general","pre"].includes(currentFrame):
      k==="humedad"?!(["general","hu","clima"].includes(currentFrame)||currentFrame==="air"&&area.value==="hu"):
      k==="ambiente"?!["general","hu","en","clima"].includes(currentFrame):
      k==="serpentin"&&(currentFrame==="hu"||currentFrame==="air"&&area.value==="hu")?true:
      k==="canas"?!(canWire()||finishing()||currentFrame==="air"):
      ["serpentin","retorno"].includes(k)?!(canWire()||currentFrame==="air"):
      !canWire()&&!["","seleccion"].includes(k);
  }
  if(plantLayer.selectedOptions[0]?.disabled)plantLayer.value="";
  const type=plantLayer.value;
  inspector.mode(type==="seleccion");
  el("plant-isolate-control").hidden=!type||wiring()&&isNet();
  view.highlight(wiring()&&isNet()?"":type,isolateLayer.checked);
}
function setLayer(){
  const type=plantLayer.value;
  if(type!=="seleccion")resetInspector();
  if(!isNet())fromQuote=false;
  if(!type)isolateLayer.checked=false;
  if(type==="motores")isolateLayer.checked=true;
  if(!legacy.checked){
    allWiring.checked=isNet()||type==="seleccion"&&allWiring.checked;
    if(isNet()){ensureSec();isolateLayer.checked=fromQuote||!(type==="red"&&currentFrame==="general");}
    if(thermalLayer()){isolateLayer.checked=true;el("hide-pasta").checked=false;}
  }else if(type==="cables")allWiring.checked=true;
  if(motorLayer())active=type==="sensores"?"pt100":"ventilador";
  applyLayer();
  if(type!=="seleccion"&&!(currentFrame==="general"&&type==="red"))focusSelectedFrame();
  select(active);
}
function changeLocation(){
  if(wiring()&&(isNet()||redBanner.pilotMode(banner.plan.cfg.profile)))ensureSec();
  applyLayer();
  resetInspector();
  focusSelectedFrame();
  select("ventilador");
}
area.addEventListener("change",()=>{setFans();changeLocation();});
fanId.addEventListener("change",changeLocation);
for(const id of ["show-labels","control-wires","show-dimensions","show-route","hide-pasta","all-wiring","show-panels","open-chamber"])el(id).addEventListener("change",()=>{
  if(id==="show-dimensions")el("show-labels").checked=!el(id).checked;
  if(id==="show-labels"&&el(id).checked)el("show-dimensions").checked=false;
  if(id==="open-chamber"&&el(id).checked)el("show-panels").checked=false;
  if(id==="show-panels")el("open-chamber").checked=!el(id).checked;
  if(id==="show-panels"&&el(id).checked&&plantLayer.value){plantLayer.value="";setLayer();return;}
  if(id==="all-wiring"){
    if(!legacy.checked){if(wiring())ensureSec();plantLayer.value="";isolateLayer.checked=false;resetInspector();applyLayer();focusSelectedFrame();}
    else if(!allWiring.checked&&plantLayer.value==="cables"){plantLayer.value="";setLayer();return;}
  }
  select(active);
});
plantLayer.addEventListener("change",setLayer);
isolateLayer.addEventListener("change",()=>{applyLayer();focusSelectedFrame();select(active);});
frames.forEach(button=>button.addEventListener("click",()=>frame(button.dataset.frame)));
for(const control of document.querySelectorAll("[data-visit]"))control.addEventListener("click",()=>{
  frame(control.dataset.visit);
  if(trieste3D.notes[currentFrame]&&currentFrame!=="inicio"){
    el("show-dimensions").checked=true;
    el("show-labels").checked=false;
    select("");
  }
  canvas.closest(".viewer-panel").scrollIntoView({block:"start"});
});
for(const [id,label,a,b] of layout.blocks){
  const group=document.createElement("optgroup");
  group.label=label;
  if(!layout.step(id))group.append(new Option("Todo · "+label,id));
  for(const item of layout.steps)if(item.x>=a&&item.x<=b)group.append(new Option(item.index+". "+item.name,item.id));
  stages.append(group);
}
stages.addEventListener("change",()=>{if(stages.value)frame(stages.value);});
document.getElementById("camera-action").addEventListener("change",event=>{
  const action=event.target.value;
  if(action==="in"||action==="out")view.zoom(action==="in"?1.18:1/1.18);
  else view.set({yaw:0,pitch:action==="top"?Math.PI/2:0,pan:[0,0]});
  event.target.value="";
});
el("reset").addEventListener("click",()=>{resetInspector();focusSelectedFrame();select(active);});

bindPan(el("pan"),view);
bindFullscreen(el("fullscreen"),canvas.closest(".viewer-panel"));
const query=new URLSearchParams(location.search);
if(/^\d{1,4}$/.test(query.get("canas")||""))stockCount.value=query.get("canas");
let stockFrame=0;
stockCount.addEventListener("input",()=>{
  stockSummary();
  if(!stockFrame)stockFrame=requestAnimationFrame(()=>{
    stockFrame=0;
    resetInspector();
    select(active);
  });
});

const initialMotor=fansById.has(query.get("equipo"))?query.get("equipo"):"SE-21";
area.value=groupOf(initialMotor).area;
setFans(initialMotor);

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
  const rate=netPrice, total=fansById.size;
  const money=value=>value===undefined?"Por definir":currency.format(value/100);
  const metres=value=>value===undefined?"Reubicar módulos":`${format.format(value)} m`;
  const totalMetres=scope=>scope.io===undefined?undefined:scope.rtd+scope.io+scope.m12d+scope.rj45+scope.dc;
  const cables=scope=>Object.values(scope.counts).reduce((sum,count)=>sum+count,0);
  const cable=(scope,type)=>`${scope.counts[type]} · ${metres(scope[type])}`;
  const rolloutIO=rollout.io===undefined?undefined:ioParts.reduce((sum,{m,count})=>sum+rate.io[m]*count,0);
  const rows=[
    ["Pt100 Omega SA1-RTD",1,rate.pt100,total,total*rate.pt100],
    ["Acelerómetro ifm VVB001","1 (kit)",0,total+" (1 del kit)",(total-1)*rate.vibration],
    ["ADAM-6015-DE · 7 canales RTD",1,rate.rtdModule,rollout.adam,rollout.adam*rate.rtdModule],
    ["AL1350 · 4 puertos IO-Link","1 (kit)",0,`${rollout.al} (1 del kit)`,(rollout.al-1)*rate.ioMaster],
    ["Kit ifm ZZ0809 · primer VVB001 y AL1350",1,rate.kit,1,rate.kit],
    ["Pasarela SIMATIC IOT2050",pilot.gateway,rate.gateway,rollout.gateway,rollout.gateway*rate.gateway],
    ["MicroSD industrial de 32 GB",pilot.gateway,rate.sd,rollout.gateway,rollout.gateway*rate.sd],
    ["Mini PC para el gemelo",1,rate.pc,1,rate.pc],
    ["Switch de zona · SCALANCE XB008",pilot.switches,rate.zoneSwitch,rollout.switches-2,(rollout.switches-2)*rate.zoneSwitch],
    ["Switch central y presecado · SCALANCE XB116",0,0,2,2*rate.coreSwitch],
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
    ["Total de equipos y materiales",1,money(sum(2)),total,money(sum(4))],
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
    `${section.switchId} P${section.uplink} → SW-CEN P${section.corePort}`,`${gateway.id} · P${gateway.corePort}`,
  ]));
  showTable("equipment-map",[
    ...network.sections.flatMap(({rtd,vibration,switchId,group,uplink})=>[
      ...[...rtd,...vibration].map(module=>[module.id,`${module.fans.length}/${module.capacity} entradas · ${switchId} P${module.switchPort}`,module.fans.join(", ")]),
      [switchId,`${rtd.length+vibration.length+1}/${uplink} puertos · P${uplink} troncal`,group.fans.map(fan=>fan.id).join(", ")],
    ]),
    ["SW-CEN",`${network.sections.length+2+network.gateways.length}/16 puertos`,fansById.size+" motores vía "+network.sections.length+" switches de zona"],
    ...network.gateways.map(gateway=>[gateway.id,`${gateway.fans.length} motores · SW-CEN P${gateway.corePort}`,gateway.fans.join(", ")]),
  ]);
  const stock=ioParts.filter(({count})=>count).map(({m,count})=>`${count} de ${m} m`).join(", ");
  document.getElementById("metrado-stock").textContent=`Cables IO-Link para los motores simulados por largo de compra. ${stock}.`;
  const maximum=Math.max(...zone.flatMap(item=>item.runs))*metering.reserve;
  const decimal=new Intl.NumberFormat("es-PE",{maximumFractionDigits:1});
  el("route-limit").textContent="El ramal IO-Link más largo del ejemplo mide "+decimal.format(maximum)+" m con reserva. Límite de referencia de 20 m. El ejercicio asigna "+rollout.al+" maestros a "+fansById.size+" sensores.";
  el("gateway-note").textContent=network.gateways.map(g=>g.id+" · "+g.zones.map(z=>locationFor(z.group.area)).join(", ")+" ("+g.fans.length+" motores).").join(" ");
  document.getElementById("metrado-notice").textContent=rollout.ioOut
    ? `${rollout.ioOut} ramales superarían el límite de 20 m de IO-Link con la reserva. Acerca los maestros a estos motores antes de cotizar.`
    : "Cada tipo de cable indica tramos y metros. Los recorridos del plano usan 0,75 m para salida y terminación y 10 % de reserva. Revisa los cables aprovechables antes de comprar.";
  if(["central","io"].includes(currentFrame))focusCabinet();
  if(!network.gateways.some(gateway=>gateway.id===active)&&active.startsWith("GW-")) {
    resetInspector();
    active="gateway";
  }
  if(inspected)resetInspector();
  if(initialized)select(active);
}
scaleField.addEventListener("input",renderMetering);
gateways.addEventListener("change",renderMetering);
let initialized=false;
function viewQuote(scroll=true){
  legacy.checked=false;
  const q=banner.budget;
  frame(q.scope==="pilot"?"sec":q.scope);
  fromQuote=true;
  plantLayer.value="red";
  allWiring.checked=true;
  isolateLayer.checked=true;
  ensureSec(q.net.cfg.pilot);
  resetInspector();applyLayer();focusSelectedFrame();select("");
  if(scroll){
    canvas.closest(".viewer-panel").scrollIntoView({block:"start"});
    el("net-only").focus({preventScroll:true});
  }
}
banner.init((plan,key)=>{
  if(!initialized)return;
  if(fromQuote&&wiring()){
    if(["scope","profile","pilot"].includes(key))viewQuote(false);
    else{resetInspector();focusSelectedFrame();select("");}
    return;
  }
  if(wiring()){
    if(key==="scope"||key==="profile"&&redBanner.pilotMode(plan.cfg.profile)){
      const target=el("b-view").dataset.scope;
      if(target!==currentFrame){frame(target);showNet("red",undefined,false);return;}
    }
    if(key==="pilot"||redBanner.pilotMode(plan.cfg.profile))ensureSec(plan.cfg.pilot);
    resetInspector();focusSelectedFrame();select("");
  }
},showNet);
el("net-only").addEventListener("click",()=>{
  isolateLayer.checked=!isolateLayer.checked;
  resetInspector();applyLayer();select("");
});
for(const btn of document.querySelectorAll("[data-network]"))btn.addEventListener("click",()=>{
  if(btn.id==="b-view"){viewQuote();return;}
  if(btn.id==="net-start"&&wiring()&&currentFrame==="general"){
    fromQuote=false;
    plantLayer.value="";allWiring.checked=false;isolateLayer.checked=false;
    resetInspector();applyLayer();select("");
  }else if(btn.id==="net-start"&&wiring())frame(currentFrame);
  else{
    if(btn.dataset.scope)frame(btn.dataset.scope);
    showNet(btn.dataset.network,undefined,!!btn.closest(".net-panel"));
  }
});
legacy.addEventListener("change",()=>{
  const previous=legacy.checked;
  frame("sec");
  legacy.checked=previous;
  allWiring.checked=previous;
  applyLayer();focusSelectedFrame();select("");
  canvas.scrollIntoView({block:"center"});
});
el("b-tune").addEventListener("click",async event=>{
  if(document.fullscreenElement||canvas.closest(".expanded-view")){
    event.preventDefault();
    if(document.fullscreenElement)await document.exitFullscreen();else el("fullscreen").click();
    el("banner-panel").scrollIntoView();
  }
});
renderMetering();
initialized=true;
frame(query.get("vista")||"general");

if(Object.hasOwn(installation.layers,query.get("capa"))&&hasSec()){
  if(query.get("solo")==="0"){
    ensureSec();allWiring.checked=true;
    if(query.get("capa")!=="red")plantLayer.value=query.get("capa");
    applyLayer();focusSelectedFrame();select("");
  }
  else {
    showNet(query.get("capa"),undefined,false);
    if(query.get("solo")==="1"&&!isolateLayer.checked)el("net-only").click();
  }
}else if(["extraccion","humedad","ambiente","motores","canas","serpentin","retorno"].includes(query.get("capa"))){
  const desired=[...plantLayer.options].find(o=>o.value===query.get("capa"));
  if(desired&&!desired.disabled){plantLayer.value=desired.value;setLayer();}
}
