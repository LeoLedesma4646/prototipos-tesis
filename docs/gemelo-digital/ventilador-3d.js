"use strict";

const {scene,orbit,bindPan,bindFullscreen,bindInspector}=window.escena3D;
const query=new URLSearchParams(location.search);
const axial=query.get("ensayo")==="axial"||["14","20","26"].includes(query.get("angulo"));
const byId=id=>document.getElementById(id);
const canvas=document.getElementById("fan-canvas");
const view=orbit(canvas,{
  initial:{yaw:.58,pitch:.18,zoom:1},
  span:[3.5,3.55],
  center:[0,.34,0],
  onSelect:identify,
});
const inspector=bindInspector(view,canvas,clearPart);
let selectedPart="";

// Puntos digitalizados de la p. 82: caudal [m³/h], presión estática [Pa] y potencia absorbida [W].
const curves={
  14:[[11730,114,690],[12175,101,660],[12520,89,640]],
  20:[[13190,145,1000],[13560,135,1000],[13855,127,990],[14300,114,980]],
  26:[[14650,166,1440],[15070,155,1440],[15455,145,1440]],
};
const format=new Intl.NumberFormat("es-PE");
const tau=Math.PI*2;
const airflowResistance=flow=>100*(flow/12000)**2;

function operatingPoint(angle) {
  const curve=curves[angle];
  for(let index=1;index<curve.length;index++) {
    const [q0,p0,w0]=curve[index-1];
    const [q1,p1,w1]=curve[index];
    if(p1>airflowResistance(q1))continue;
    let low=0, high=1;
    for(let i=0;i<20;i++) {
      const mid=(low+high)/2;
      const q=q0+(q1-q0)*mid;
      const p=p0+(p1-p0)*mid;
      if(p>=airflowResistance(q))low=mid;
      else high=mid;
    }
    const flow=q0+(q1-q0)*low;
    return {flow,pressure:airflowResistance(flow),power:w0+(w1-w0)*low};
  }
  throw new Error("Las curvas no encierran el punto de trabajo.");
}

function fan(angle) {
  const model=scene();
  const metal="#aebfc2", edge="#c3d1d1", dark="#74888a", motor="#6e8578";
  for(let i=-5;i<=5;i++) {
    const p=i*.34;
    model.path([[p,-1.13,-1.3],[p,-1.13,1.3]],"#cbdedd",.55);
    model.path([[-1.7,-1.13,p],[1.7,-1.13,p]],"#cbdedd",.55);
  }
  model.mark("carcasa",()=>{
    model.ring([0,0,0],[[-.69,1.022],[-.65,1.074],[-.32,1.074],[0,1.074],[.32,1.074],[.65,1.074],[.69,1.022],[.69,1.005],[.35,1.005],[0,1.005],[-.35,1.005],[-.69,1.005],[-.69,1.022]],metal,96);
    for(const side of [-1,1]) {
      const z=.685*side;
      model.ring([0,0,z],[[-.035,1.017],[-.035,1.157],[.035,1.157],[.035,1.017],[-.035,1.017]],edge,64);
      for(let index=0;index<12;index++) {
        const a=(index+.5)*tau/12;
        model.ring([1.117*Math.cos(a),1.117*Math.sin(a),z+.037*side],
          [[-.012,0],[-.012,.025],[.012,.025],[.012,0]],dark,6);
      }
      model.box([side*.84,-.63,0],[.075,.115,.86],edge);
      model.box([side*1.02,-.19,0],[.08,.08,1.27],edge);
    }
    model.box([0,0,-.48],[1.92,.11,.14],dark);
    model.box([.03,.54,-.46],[.12,.93,.15],dark);
  });

  model.mark("helice",()=>{
    const pitch=angle*tau/360;
    model.ring([0,0,-.25],[[-.24,0],[-.24,.13],[.39,.13],[.39,0]],"#6b7778",26);
    for(let index=0;index<6;index++) {
      const sweep=index*tau/6+.22;
      const sections=[
        [.12,.047,0],[.31,.119,.025],[.57,.151,.07],[.79,.14,.116],[.968,.093,.16],[.985,.005,.167],
      ].map(([r,width,offset])=>Array.from({length:12},(_,i)=>{
        const a=i*tau/12;
        const chord=width*Math.cos(a);
        const thickness=.12*width*Math.sin(a)+.17*width*(1-Math.cos(a)**2);
        const t=offset+chord*Math.cos(pitch)-thickness*Math.sin(pitch);
        const z=.12+chord*Math.sin(pitch)+thickness*Math.cos(pitch);
        return [r*Math.cos(sweep)-t*Math.sin(sweep),r*Math.sin(sweep)+t*Math.cos(sweep),z];
      }));
      model.loft(sections,"#e77d2e");
    }
    model.ring([0,0,.16],[[-.16,.23],[.085,.23],[.14,.196],[.14,0]],"#cb651a",40);
    model.ring([0,0,.3],[[0,.058],[.016,.052],[.016,.023],[.004,.023]],"#9baca8",20);
  });
  model.mark("motor",()=>{
    model.box([0,1.092,-.21],[.74,.08,.58],dark);
    model.box([.10,1.35,-.54],[.45,.64,.11],dark);
    for(const x of [-.23,.23]) {
      model.box([x,1.099,-.12],[.12,.08,.67],dark);
      model.box([x,1.195,-.12],[.16,.08,.57],motor);
    }
    model.ring([0,1.442,-.12],[[-.44,0],[-.44,.244],[-.34,.285],[.25,.285],[.37,.244],[.37,0]],motor,42);
    for(let index=0;index<14;index++) {
      const a=index*tau/14;
      model.box([.28*Math.cos(a),1.442+.28*Math.sin(a),-.13],[.039,.039,.54],"#87988b");
    }
    model.ring([0,1.442,.25],[[0,.231],[.018,.234],[.018,.19],[.008,.19]],"#65766c",40);
    for(let i=-3;i<=3;i++) {
      const y=i*.047, half=Math.sqrt(.18**2-y*y);
      model.box([0,1.442+y,.271],[half*2,.014,.011],"#43574f");
    }
    model.box([.06,1.774,-.24],[.29,.16,.25],motor);
    model.box([.06,1.86,-.24],[.31,.032,.27],"#99a79a");
  });
  model.mark("sensores",()=>{
    const temp=[-.18,1.664,.035], accel=[.096,1.435,.257];
    model.identify("pt100",()=>model.box(temp,[.079,.009,.060],"#e5b064"));
    model.identify("vibracion",()=>model.ring(accel,
      [[0,.035],[.032,.035],[.168,.035],[.195,.026],[.202,0]],"#8aa7b2",16));
    if(layer.value==="sensores") {
      const tempPin=[-.32,1.79,.075], accelPin=[.20,1.44,.50];
      model.path([temp,tempPin],"#0b7584",1.2);
      model.path([accel,accelPin],"#0b7584",1.2);
      model.pin(tempPin,"pt100","1","#0b7584");
      model.pin(accelPin,"vibracion","2","#0b7584");
    }
  });
  return model;
}

function identify(id) {
  const parts=axial?{
    carcasa:["Carcasa del ventilador","Guía el caudal de aire y rodea el rodete.","Sodeca HPX/SEC-63-4T-1.5 IE3"],
    helice:["Hélice de seis aspas","La inclinación seleccionada cambia el punto de trabajo en el ensayo virtual.","Rodete axial Ø 630 mm"],
    motor:["Motor eléctrico externo","Acciona el rodete. Esta hélice pertenece únicamente al ensayo axial anterior.","Motor trifásico IE3 · 1,10 kW"],
    pt100:["Sensor de temperatura de carcasa","Mide la temperatura superficial del motor. El montaje se verifica en campo.","Omega SA1-RTD Pt100"],
    vibracion:["Sensor de vibración","Mide vibración en un apoyo rígido cerca del rodamiento. El montaje se verifica en campo.","ifm VVB001"],
  }:Object.fromEntries(Object.entries(window.conjuntoSecador.parts).map(([key,[name,detail]])=>[key,[name,detail,"Conjunto del secador"]]));
  if(!parts[id]||inspector.has(id)) {clearPart(parts[id]?id:"");return;}
  const [title,detail,model]=parts[id];
  selectedPart=id;
  inspector.show(id,model,title,detail);
}

function clearPart(id) {
  if(id&&inspector.multi()) {
    inspector.remove(id);
    if(id!==selectedPart)return;
  } else inspector.clear();
  selectedPart="";
}

const nominal=operatingPoint(20);
function show(angle) {
  const point=operatingPoint(angle);
  view.show(fan(angle));
  document.getElementById("airflow").textContent=format.format(Math.round(point.flow/50)*50);
  document.getElementById("pressure").textContent=format.format(Math.round(point.pressure));
  document.getElementById("power").textContent=format.format(Math.round(point.power/10)*10);
  const percent=new Intl.NumberFormat("es-PE",{style:"percent",signDisplay:"always"});
  const motorCheck=point.power>1100 ? " La potencia supera los 1 100 W nominales del motor de referencia." : "";
  document.getElementById("pitch-note").textContent=angle===20
    ? "Configuración nominal del homólogo. Selecciona otro ángulo para comparar."
    : `Frente a 20°: ${percent.format(point.flow/nominal.flow-1)} de caudal y ${percent.format(point.power/nominal.power-1)} de potencia absorbida.${motorCheck}`;
  for(const id of ["blade-demo-link","pitch-run-link"]) {
    const link=document.getElementById(id), url=new URL(link.href);
    if(url.pathname.endsWith("motor-ventilador.html"))continue;
    url.searchParams.set("angulo",angle);
    link.href=url.href;
  }
}

document.querySelectorAll('input[name="pitch"]').forEach(input=>input.addEventListener("change",()=>show(Number(input.value))));
document.getElementById("front").addEventListener("click",()=>view.set({yaw:0,pitch:0}));
document.getElementById("reset").addEventListener("click",()=>{clearPart();view.reset();});
document.getElementById("less").addEventListener("click",()=>view.zoom(1/1.18));
document.getElementById("more").addEventListener("click",()=>view.zoom(1.18));
bindPan(document.getElementById("pan"),view);
bindFullscreen(document.getElementById("fullscreen"),canvas.closest(".fan-layout"));
const layer=document.getElementById("fan-layer");
const isolate=document.getElementById("fan-isolate");
function applyLayer() {
  inspector.mode(layer.value==="seleccion");
  document.getElementById("fan-isolate-control").hidden=!layer.value;
  view.highlight(layer.value,isolate.checked);
}
if(axial) {
document.querySelectorAll("[data-twin]").forEach(el=>el.hidden=true);
document.querySelectorAll("[data-axial]").forEach(el=>el.hidden=false);
byId("fan-mode").textContent="Ensayo virtual anterior · Referencia independiente";
byId("fan-title").textContent="Ventilador axial 3D";
byId("fan-summary").textContent="Sodeca HPX/SEC-63-4T-1.5 IE3 · Ø 630 mm · 6 aspas · 1 455 rpm. Estas curvas solo corresponden al ejemplo axial.";
byId("fan-heading").textContent="Ventilador axial y motor externo";
byId("swap-model").textContent="Volver al motor doble del secador";
byId("swap-model").href="ventilador.html";
layer.replaceChildren(...[["Todo",""],["Elementos seleccionados","seleccion"],["Hélice","helice"],["Motor","motor"],["Carcasa","carcasa"],["Sensores","sensores"]].map(([title,id])=>new Option(title,id)));
layer.addEventListener("change",()=>{
  if(layer.value==="seleccion") {applyLayer();return;}
  clearPart();
  if(layer.value==="sensores"||layer.value==="motor") {
    view.set({center:[0,1.49,.20],span:[1.19,1.07],pan:[0,0],yaw:.27,pitch:.20,zoom:1});
  } else view.reset();
  applyLayer();
  show(Number(document.querySelector('input[name="pitch"]:checked').value));
});
isolate.addEventListener("change",applyLayer);
applyLayer();
const requested=document.querySelector(`input[name="pitch"][value="${Number(new URLSearchParams(location.search).get("angulo"))}"]`);
if(requested)requested.checked=true;
show(Number(document.querySelector('input[name="pitch"]:checked').value));

} else {
  const {build,parts,airflow}=window.conjuntoSecador;
  const explode=byId("explode"),cutaway=byId("cutaway");
  const list=byId("parts-list");
  const note=byId("part-note"),originalNote=note.textContent;
  const placement=query.get("equipo");
  const hum=/^[1-9]$/.test(query.get("hum"))?query.get("hum"):"5";
  const pre=/^PS-(0[1-9]|1[012])$/.test(placement);
  byId(pre?"variant-pre":"variant-sec").setAttribute("aria-current","page");
  byId("variant-pre").href+="&hum="+hum;
  byId("variant-sec").href+="?hum="+hum;
  byId("section-link").href+="&hum="+hum+"&equipo="+(pre?placement:/^SE-[012][1-6]$/.test(placement)?placement:"SE-21");
  if(pre){
    byId("fan-mode").textContent="GEA PAVAN · Presecado";
    byId("fan-summary").textContent="Volutas más angostas, travesaños y bastidor común según la segunda foto. El ancho es una aproximación visual.";
    byId("dryer-link").textContent="Ubicar en presecado";
    layer.querySelector('[value="sensores"]').remove();
  }
  const valid=pre||/^SE-[012][1-6]$/.test(placement);
  byId("line-link").href="planta.html?hum="+hum;
  byId("dryer-link").href=byId("line-link").href+(pre?"&vista=pre":"&vista=sec");
  if(valid) {
    byId("fan-heading").textContent="Conjunto "+placement+" · Posición ilustrativa";
    byId("dryer-link").href+="&equipo="+placement;
    byId("line-link").href+="&equipo="+placement;
  }
  const buttons=["izquierdo","motor","derecho","caja","eje","soporte","sensores"];
  if(pre)buttons.pop();
  for(const key of buttons) {
    const button=document.createElement("button");
    button.type="button";
    button.textContent=parts[key]?.[0]||"Sensores Banner";
    button.dataset.part=key;
    button.addEventListener("click",()=>{
      const unselect=isolate.checked&&layer.value===key;
      layer.value=unselect?"":key;
      isolate.checked=!unselect;
      update(true);
    });
    list.append(button);
  }
  function update(reframe) {
    const key=layer.value, alone=isolate.checked&&key&&key!=="seleccion";
    if(key!=="seleccion")clearPart();
    byId("show-flow").disabled=!!key||cutaway.checked;
    byId("flow-key").hidden=byId("show-flow").disabled||!byId("show-flow").checked;
    if(!key)isolate.checked=false;
    applyLayer();
    const gap=explode.checked?.67:0;
    const m=scene();
    build(m,[0,0,0],1,{gap,pre,points:key==="sensores",cutaway:cutaway.checked});
    if(!key||key==="seleccion"){


      if(!key) {
        if(byId("show-flow").checked&&!cutaway.checked)airflow(m,[0,0,0],1,gap,pre);
        m.label([0,.81,(pre?1.24:1.46)+gap],"izquierdo","Izquierdo",-.45);
        m.label([0,.81,-(pre?1.24:1.46)-gap],"derecho","Derecho",.45);
        m.label([0,.76,0],"motor","Motor",0,"#444e53");
      }
    }
    view.show(m);
    const positions={
      izquierdo:[0,0,1.36+gap,2.38,-.57],derecho:[0,0,-1.36-gap,2.38,-2.55],
      motor:[0,0,0,2,-1.04],caja:[0,.58,.04,1.13,-.55],
      soporte:[0,-.36,0,pre?4.51:1.94,-.9],eje:[0,0,0,2.38,-1.2],sensores:[.2,.62,0,1.65,-1.37],
    };
    if(reframe){
      const [x,y,z,size,yaw]=alone?positions[key]:[.08,-.36,0,5.97+gap*2,-.95];
      view.home({center:[x,y,z],span:[size,alone?size*1.04:4.19+gap*.6],yaw,pitch:alone?.29:.35});
    }
    note.textContent=parts[key]?.[1]||(key==="sensores"?"Dos QM30VT3-KQP en el piloto. Cada sensor mide tres ejes y utiliza un puerto IO-Link. I y D indican el apoyo izquierdo y el derecho.":originalNote);
    for(const button of list.children)button.setAttribute("aria-pressed",String(!!alone&&button.dataset.part===key));
  }
  layer.addEventListener("change",()=>update(true));
  isolate.addEventListener("change",()=>update(true));
  explode.addEventListener("change",()=>update(true));
  byId("show-flow").addEventListener("change",()=>update(false));
  cutaway.addEventListener("change",()=>update(false));
  function volume() {
    const values=[byId("bore-mm"),byId("stack-mm")];
    const [d,l]=values.map(v=>v.valueAsNumber);
    const product=d*d*l;
    const result=byId("volume");
    const number=n=>new Intl.NumberFormat("es-PE",{maximumSignificantDigits:8}).format(n);
    if(values.some(v=>v.validity.badInput||v.valueAsNumber<=0))result.value="Usa dos medidas positivas en milímetros.";
    else if(values.some(v=>!v.value))result.value="Faltan D y L del fabricante.";
    else if(!Number.isFinite(product)||product===0)result.value="Revisa las medidas ingresadas.";
    else result.value="D²L = "+number(product/1000)+" cm³ = "+number(product/1e9)+" m³";
  }
  for(const key of ["bore-mm","stack-mm"])byId(key).addEventListener("input",volume);
  update(true);
}
