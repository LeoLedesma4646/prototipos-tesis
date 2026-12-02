"use strict";

const {scene,orbit,bindPan,bindFullscreen,bindInspector}=window.escena3D;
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
  const parts={
    carcasa:["Carcasa del ventilador","Guía el caudal de aire y rodea el rodete.","Sodeca HPX/SEC-63-4T-1.5 IE3"],
    helice:["Hélice de seis aspas","La inclinación seleccionada cambia el punto de trabajo en el ensayo virtual.","Rodete axial Ø 630 mm"],
    motor:["Motor eléctrico externo","Acciona el rodete. El lado de descarga de la hélice apunta al intercambiador en el corte de planta.","Motor trifásico IE3 · 1,10 kW"],
    pt100:["Sensor de temperatura de carcasa","Mide la temperatura superficial del motor. El montaje se verifica en campo.","Omega SA1-RTD Pt100"],
    vibracion:["Sensor de vibración","Mide vibración en un apoyo rígido cerca del rodamiento. El montaje se verifica en campo.","ifm VVB001"],
  };
  if(!parts[id]||inspector.has(id)) {clearPart(parts[id]?id:"");return;}
  const [title,detail,model]=parts[id];
  selectedPart=id;
  inspector.show(id,model,title,detail);
  document.getElementById("fan-selection-title").textContent=title;
  document.getElementById("fan-selection-detail").textContent=detail;
}

function clearPart(id) {
  if(id&&inspector.multi()) {
    inspector.remove(id);
    if(id!==selectedPart)return;
  } else inspector.clear();
  selectedPart="";
  document.getElementById("fan-selection-title").textContent="Selecciona una pieza del ventilador";
  document.getElementById("fan-selection-detail").textContent="";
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
