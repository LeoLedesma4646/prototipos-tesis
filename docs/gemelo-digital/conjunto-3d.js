"use strict";

// Misma geometría para el detalle, el corte transversal y las cámaras.
// Proporciones visuales, sin cotas de catálogo. Z es el eje transversal.
// En la vista de referencia +Z se proyecta hacia la izquierda.
window.conjuntoSecador=(()=>{
  const tau=Math.PI*2;
  const parts={
    motor:["Motor central","Los apoyos del motor son ilustrativos. Falta verificar el despiece. La potencia, las dimensiones internas y el método de refrigeración requieren ficha técnica."],
    caja:["Caja de bornes","Caja superior con tapa, tornillos y entradas de cable. La disposición de las conexiones es esquemática."],
    "salida-i":["Salida de aire izquierda","La voluta dirige el aire tangencialmente hacia abajo, a la batería. Orientación por verificar."],
    "salida-d":["Salida de aire derecha","Descarga tangencial descendente de la otra turbina. Falta confirmar la orientación de ambas salidas en planta."],
    eje:["Eje común","Representa el accionamiento a ambos lados del motor. Los acoples, apoyos y longitudes quedan por verificar."],
    izquierdo:["Ventilador izquierdo","Entrada circular, rodete de álabes y salida tangencial. Trabaja con la pasta del lado izquierdo de la cámara."],
    derecho:["Ventilador derecho","El segundo rodete tiene su propia salida tangencial. El perfil y el número de álabes son ilustrativos."],
    soporte:["Bancada","Apoyo longitudinal bajo el motor. La forma de los anclajes se muestra como referencia."],
    "apoyo-i":["Apoyo izquierdo","Banner QM30VT3-KQP sobre un apoyo rígido próximo al rodamiento. Un ramal IO-Link. Validar acceso y límite de 105 °C."],
    "apoyo-d":["Apoyo derecho","Segundo Banner QM30VT3-KQP en el piloto. Permite comparar ambos apoyos en el mismo régimen, con un puerto adicional."],
  };
  const sensors={pt100:[-.31,.34,.06],vibracion:[.31,.26,.52]};
  // Puntos propuestos sobre los escudos fijos, a las 12 h y fuera de las aletas.
  const mount=sign=>[0,.408,sign*.55];
  // La rotación de ambas volutas es de −90° en XY. El motor y la caja de bornes conservan su posición.
  const outlet={x:.528,depth:1.3465,y:-1.0685};
  // La segunda foto sugiere menor ancho axial. El factor es solo gráfico.
  const fanDepth=(d,pre)=>pre?.724+(d-.724)*.71:d;
  function build(model,center,k,{compact=false,id="",pre=id.startsWith("PS-"),gap=0,points=false,selected=false,cutaway=false}={}) {
    const at=([x,y,z])=>[center[0]+x*k,center[1]+y*k,center[2]+z*k];
    const box=(p,d,c)=>model.box(at(p),d.map(a=>a*k),c);
    const ring=(p,profile,c,n=64,shine=.45)=>model.ring(at(p),profile.map(([a,b])=>[a*k,b*k]),c,compact?12:n,shine);
    const cylinder=(p,r,h,c,n)=>ring(p,[[-h/2,0],[-h/2,r],[h/2,r],[h/2,0]],c,n);
    const component=(key,fn)=>id?model.identify(id,fn):model.mark(key,()=>model.identify(key,fn));
    const radial=(a,r,t,z)=>at([r*Math.cos(a)-t*Math.sin(a),r*Math.sin(a)+t*Math.cos(a),z]);
    const body=selected?"#b27528":pre?"#35666b":"#52676d",fin=selected?"#e2a74c":pre?"#508689":"#859597";
    const rim=selected?"#e4b466":pre?"#bfae9e":"#bcc4c3",shadow="#25373e",metal="#91a1a5";
    component("soporte",()=>{
      if(pre){
        // Travesaños y bastidor perimetral. Se mantiene libre la sección de ambas salidas.
        for(const side of [-1,1]){
          box([side*.375,.56,0],[.092,.096,1.52],"#958879");
          box([side*.891,-1.061,0],[.095,.069,3.38],"#8b7869");
          box([0,-1.061,side*1.651],[1.862,.069,.083],"#a69889");
          box([-.38,-1.029,side*1.16],[.68,.058,.875],"#998b7c");
          if(!gap&&!cutaway){
            box([-.56,-.76,side*1.16],[.062,.51,.816],"#ad9e8e");
            box([-.208,-.904,side*1.16],[.64,.047,.811],"#aa9a8a");
          }
        }
      }
      box([0,-.58,0],[.96,.09,1.37],"#485c63");
      for(const x of [-.32,.32]){
        box([x,-.445,0],[.145,.215,.95],body);
        if(!compact) {
          box([x,-.511,0],[.28,.064,1.12],fin);
          for(const z of [-.46,.46])box([x+Math.sign(x)*.093,-.466,z],[.073,.052,.078],shadow);
        }
      }
    });
    const spin=draw=>model.motion([1,center[0],center[1],pre?-4:-5],draw);
    component("eje",()=>spin(()=>cylinder([0,0,0],.084,1.84,"#97a6aa",24)));
    model.motion([4,k*.012,center[0],52],()=>{
    component("motor",()=>{
      cylinder([0,0,0],.394,.94,body,64);
      const fins=compact?10:32;
      for(let i=0;i<fins;i++){
        const a=tau*i/fins;
        if(Math.sin(a)>.84||Math.sin(a)<-.86)continue;
        const section=z=>[[.388,-.02],[.47,-.012],[.47,.012],[.388,.02]].map(([r,t])=>radial(a,r,t,z));
        const left=section(-.428),right=section(.428);
        if(compact)model.face([left[0],left[1],right[1],right[0]],fin);
        else {
          model.loft([left,right],fin,.48);
          for(const end of [left,right])model.face(end,metal);
        }
      }
      for(const side of [-1,1]) {
        const profile=[[.436,.402],[.47,.427],[.511,.427],[.55,.37],[.577,.235],[.62,.215],[.62,.077]];
        ring([0,0,0],profile.map(([z,r])=>[z*side,r]),"#61777c",48);
        if(!compact){
          cylinder([0,0,.631*side],.147,.047,shadow,36);
          for(let i=0;i<6;i++) {
            const a=tau*(i+.5)/6;
            cylinder([.335*Math.cos(a),.335*Math.sin(a),.551*side],.029,.041,metal,6);
          }
        }
      }
    });
    component("caja",()=>{
      box([0,.429,0],[.38,.141,.45],body);
      box([0,.57,0],[.51,.20,.57],"#708287");
      box([0,.681,0],[.535,.028,.589],shadow);
      box([0,.713,0],[.554,.054,.612],metal);
      if(!compact){
        for(const x of [-.215,.215])for(const z of [-.241,.241])box([x,.747,z],[.042,.017,.042],shadow);
        for(const x of [-.122,.122]) {
          cylinder([x,.573,.31],.085,.064,"#536468",6);
          ring([x,.573,.33],[[0,.071],[.065,.066],[.076,.055],[.077,.04],[.004,.04]],"#aab6b4",24);
          cylinder([x,.573,.344],.041,.02,shadow,20);
        }
        box([.399,.045,-.04],[.016,.159,.26],"#c1c9c7");
      }
    });
    });
    for(const s of [1,-1]) {
      component(s===1?"izquierdo":"derecho",()=>{
        const z=a=>s*(fanDepth(a,pre)+gap);
        const shell=(profile,c,n,shine)=>ring([0,0,0],profile.map(([t,r])=>[z(t),r]),c,n,shine);
        // Disco posterior, cubo y corona delantera con boca abierta.
        spin(()=>{
        shell([[.724,.066],[.724,.606],[.75,.64],[.782,.64],[.782,.108]],"#56686b",64);
        cylinder([0,0,z(.793)],.178,pre?.1065:.15,"#819095",32);
        cylinder([0,0,z(.879)],.088,pre?.02698:.038,shadow,6);
        // Marca del cubo para seguir el giro desde la boca de la turbina.
        if(id)box([.263,0,z(.793)],[.163,.041,.012],"#efb341");
        });
        if(!cutaway||cutaway==="frente"&&s<0) {
          // Voluta abierta en la tangente. La garganta y la boca rectangular
          // comparten la luz interior, sin una tapa cilíndrica que bloquee el paso.
          const section=(x,y,t)=>at([y,-x,z(t)]);
          const portBox=([x,y,d],[w,h,b],c)=>box([y,-x,d],[h,w,pre&&b>1?b*.71:b],c);
          const arc=compact?12:76;
          const outer=[],inner=[];
          for(let i=0;i<=arc;i++) {
            const a=Math.PI/2+(tau+.40-Math.PI/2)*i/arc;
            const r=.80-.143*i/arc;
            outer.push([r*Math.cos(a),r*Math.sin(a)]);
            inner.push([.632*Math.cos(a),.632*Math.sin(a)]);
          }
          const strip=(u,v,c)=>model.face([section(...u,.75),section(...u,1.943),section(...v,1.943),section(...v,.75)],c,.54);
          const wall=(u,v,a,b,c)=>{for(const t of [.75,1.943])model.face([u,v,a,b].map(p=>section(...p,t)),c,.46);};
          for(let i=1;i<=arc;i++){
            strip(outer[i-1],outer[i],rim);
            wall(outer[i-1],outer[i],inner[i],inner[i-1],metal);
          }
          const lip=outer.at(-1), bottom=[1.035,lip[1]], top=[1.035,.8];
          strip(outer[0],top,rim);
          strip(lip,bottom,"#76878c");
          wall(lip,bottom,top,[lip[0],.8],rim);
          let prev=inner.at(-1);
          for(let i=1;i<=arc/2;i++) {
            const a=.4+(Math.PI/2-.4)*i/(arc/2),next=[.632*Math.cos(a),.632*Math.sin(a)];
            wall(prev,next,[next[0],.8],[prev[0],.8],metal);
            prev=next;
          }
          wall(lip,inner.at(-1),[inner.at(-1)[0],.8],[lip[0],.8],metal);
          const port=()=>{
            const centerZ=z(1.3465);
            for(const y of [.8,lip[1]]) portBox([1.045,y,centerZ],[.047,.052,1.26],metal);
            for(const t of [.75,1.943]) portBox([1.045,(.8+lip[1])/2,z(t)],[.047,.59,.054],metal);
            if(!compact){
              for(const y of [.77,lip[1]+.03])portBox([.94,y,centerZ],[.19,.013,1.14],"#53646b");
              for(const t of [.78,1.913])portBox([.937,.53,z(t)],[.195,.46,.014],"#566870");
            }
          };
          if(id)port();else model.identify(s===1?"salida-i":"salida-d",port);
        }
        shell([[1.932,.63],[1.942,.662],[1.981,.662],[1.996,.642],[1.996,.467],[2.02,.442],[2.025,.402],[1.995,.387],[1.914,.404],[1.89,.48],[1.89,.627],[1.932,.63]],"#c4cdcc",96,.75);
        shell([[1.893,.48],[1.88,.509],[1.847,.509]],"#465558",64);
        if(!compact) {
          shell([[.744,.639],[.747,.661],[.784,.66],[.796,.648]],metal,96);
          for(let i=0;i<8;i++){
            const a=tau*i/8;
            cylinder([.563*Math.cos(a),.563*Math.sin(a),z(1.998)],.016,.009,"#637779",8);
          }
        }
        spin(()=>{
        const count=compact?12:36;
        for(let i=0;i<count;i++){
          const a=tau*i/count;
          const section=t=>[[.49,-.054],[.538,-.015],[.62,.005],[.62,.022],[.536,.002],[.49,-.035]]
            .map(([r,b])=>radial(a,r,b*s,z(t)));
          const a0=section(.78),a1=section(1.896);
          if(cutaway==="frente"&&s>0&&i===0){
            model.loft([a0,a1],"#d59023",.3);model.face(a1,"#f0b84c");
          }else if(compact)model.face([a0[0],a0[2],a1[2],a1[0]],shadow);
          else {model.loft([a0,a1],i%2?"#43565c":"#506267",.32);model.face(a1,metal);}
        }
        });
      });
      if(points)model.mark("sensores",()=>model.identify(s===1?"apoyo-i":"apoyo-d",()=>{
        const [x,y,z]=mount(s);
        const key=s===1?"apoyo-i":"apoyo-d";
        // En la línea una unidad geométrica del ventilador equivale a 170 mm.
        const mm=u=>u/170;
        box([x,y-.029,z],[.157,.058,.104],"#87999a");
        box([x,y+mm(5),z],[mm(30),mm(10),mm(30)],"#253b42");
        box([x,y+mm(11.5),z],[mm(30),mm(3),mm(30)],"#efa72f");
        box([x,y+mm(13.125),z],[mm(19),mm(.25),mm(12)],"#edf2ef");
        for(const a of [-1,1])for(const d of [-1,1])box([x+a*mm(12.7),y+mm(12.7),z+d*mm(12.7)],[mm(2.7),mm(1),mm(2.7)],metal);
        const lead=[[x+mm(15),y+mm(6.6),z],[x+.22,y+mm(6.6),z],[x+.265,y+.118,z],[x+.265,y+.29,z]].map(at);
        model.path(lead,"#344850",2.85,[],6);
        box([x+.265,y+.32,z],[.058,.113,.056],"#35454c");
        box([x+.265,y+.391,z],[.064,.045,.061],metal);
        model.pin(at([x,y+mm(14),z]),key,s===1?"I":"D","#086d62");
      }));
    }
    return model;
  }
  function airflow(m,center,k,gap=0,pre=false) {
    // Las flechas también tienen profundidad. La carcasa puede ocultar una entrada.
    const p=coords=>coords.map((a,i)=>center[i]+a*k);
    const arrow=(origin,axis,color)=>{
      const cross=axis[0]?[0,0,1]:[1,0,0], second=axis[1]?2:1;
      const profile=[[0,.023],[.736,.023],[.736,.084],[.978,.001]];
      m.loft(profile.map(([length,r])=>Array.from({length:14},(_,i)=>{
        const a=tau*i/14;
        return p(origin.map((u,j)=>u+axis[j]*length+r*(cross[j]*Math.cos(a)+(j===second?Math.sin(a):0))));
      })),color);
    };
    for(const side of [-1,1]) {
      const z=side*(fanDepth(outlet.depth,pre)+gap),end=side*(fanDepth(2.025,pre)+.926+gap);
      m.identify(side===1?"izquierdo":"derecho",()=>arrow([0,0,end],[0,0,-side],"#547d91"));
      m.identify(side===1?"salida-i":"salida-d",()=>arrow([outlet.x,outlet.y,z],[0,-.84,0],"#aa6040"));
    }
  }
  return {build,parts,sensors,airflow,mount,outlet,fanDepth};
})();
