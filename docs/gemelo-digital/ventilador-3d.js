"use strict";

const {scene,orbit,bindPan,bindFullscreen,bindInspector}=window.escena3D;
const query=new URLSearchParams(location.search);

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


function identify(id) {
  const parts=Object.fromEntries(Object.entries(window.conjuntoSecador.parts).map(([key,[name,detail]])=>[key,[name,detail,"Conjunto del secador"]]));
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
{
  const {build,parts,airflow}=window.conjuntoSecador;
  const explode=byId("explode"),cutaway=byId("cutaway");
  const list=byId("parts-list");
  const note=byId("part-note"),originalNote=note.textContent;
  const placement=query.get("equipo");
  const pre=/^PS-(0[1-9]|1[0-9]|20)$/.test(placement);
  byId(pre?"variant-pre":"variant-sec").setAttribute("aria-current","page");
  byId("section-link").href+="&equipo="+(pre?placement:/^SE-[012][1-8]$/.test(placement)?placement:"SE-21");
  const supports=byId("show-supports");
  supports.checked=!pre&&query.get("apoyos")==="2";
  byId("supports-option").hidden=byId("supports-guide").hidden=pre;
  if(pre){
    byId("fan-mode").textContent="GEA PAVAN · Presecado";
    byId("fan-summary").textContent="Zona "+Math.ceil(Number(placement.slice(3))/4)+" · "+((Number(placement.slice(3))-1)%4<2?"MV2":"MV2/3")+" · Volutas estrechas y bastidor común. La forma se aproxima a la foto de referencia y puede variar entre tipos.";
    byId("dryer-link").textContent="Ubicar en presecado";
    layer.querySelector('[value="sensores"]').remove();
  }
  const valid=pre||/^SE-[012][1-8]$/.test(placement);
  byId("line-link").href="planta.html";
  byId("dryer-link").href="planta.html?vista="+(pre?"pre":"sec");
  if(valid) {
    byId("fan-heading").textContent="Conjunto "+placement+" · Posición ilustrativa";
    byId("dryer-link").href+="&equipo="+placement;
    byId("line-link").href+="?equipo="+placement;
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
    if(key)supports.checked=false;
    byId("show-flow").disabled=!!key||cutaway.checked||supports.checked;
    byId("flow-key").hidden=byId("show-flow").disabled||!byId("show-flow").checked;
    if(!key)isolate.checked=false;
    applyLayer();
    const compare=supports.checked&&!key;
    const gap=explode.checked?.67:0;
    const m=scene();
    build(m,[0,0,0],1,{gap,pre,points:key==="sensores"||compare,cutaway:cutaway.checked});
    if(compare) {
      for(const s of [-1,1])m.label([0,.53,s*.55],s===1?"apoyo-i":"apoyo-d",s===1?"Apoyo I":"Apoyo D",s*.24,"#8a4d07");
    }
    if(!key||key==="seleccion"){


      if(!key&&!compare) {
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
    if(reframe&&compare){
      view.home({center:[0,.18,0],span:[2.64,1.88],yaw:-1.54,pitch:.39});
    }else if(reframe){
      const [x,y,z,size,yaw]=alone?positions[key]:[.08,-.36,0,5.97+gap*2,-.95];
      view.home({center:[x,y,z],span:[size,alone?size*1.04:4.19+gap*.6],yaw,pitch:alone?.29:.35});
    }
    note.textContent=compare?"Montaje propuesto · Un sensor por extremo sobre el escudo fijo. Selecciona I o D para identificarlo. Confirma la posición real con el despiece.":parts[key]?.[1]||(key==="sensores"?"Dos QM30VT3-KQP en el piloto. Cada sensor mide tres ejes y utiliza un puerto IO-Link. I y D indican el apoyo izquierdo y el derecho.":originalNote);
    for(const button of list.children)button.setAttribute("aria-pressed",String(!!alone&&button.dataset.part===key));
  }
  supports.addEventListener("change",()=>{
    layer.value="";isolate.checked=false;update(true);
  });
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
