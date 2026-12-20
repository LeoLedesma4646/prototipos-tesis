// Ilustraciones cinemáticas. No escriben en las lecturas, los umbrales ni el historial.
(() => {
  "use strict";
  const el = id => document.getElementById("mech-"+id);
  const panel = document.getElementById("mechanism");
  if (!panel) return;
  const {sin,cos,PI,abs,max,min,floor} = Math, tau=2*PI;
  const ink="#213b53", muted="#556f87", edge="#8ca6bd", blue="#1e669f", hot="#b64119",
        gold="#f3bc4e", soft="#e6eef6", white="#fff", green="#197771";
  const xyz=["#185d9f","#0a786b","#913e74"];
  let fan,show3d=false;
  const directions = [
    "X · Radial horizontal. Mide el movimiento lateral, perpendicular al eje del motor.",
    "Y · Radial vertical. Mide el movimiento arriba y abajo. La rigidez de la base influye en la amplitud.",
    "Z · Axial. Mide el movimiento paralelo al eje. Revisa empuje, juego axial y alineación."
  ];
  // Frecuencias en órdenes de giro. Pista exterior estacionaria y rodadura ideal.
  const count=8, ratio=.25, cage=(1-ratio)/2, spin=(1-ratio**2)/(2*ratio);
  const cases={
    outer:{
      title:"Una marca fija en la pista exterior",axis:1,order:count*cage,code:"BPFO",label:"Pista exterior",
      story:"El aro exterior permanece fijo. Cada bola que cruza una picadura en la zona cargada produce un impulso. En este ejemplo la carga apunta hacia abajo.",
      hint:"Busca impactos regulares en la envolvente. Una vibración vertical alta por sí sola no distingue las dos pistas.",
      check:"Compara la aceleración de alta frecuencia en ambos apoyos y busca BPFO y sus múltiplos en el espectro de envolvente. Revisa también el ajuste del alojamiento.",
      math:"BPFO es la frecuencia de paso de las bolas sobre la pista exterior. Aquí equivale a 8 × 0,375 = 3 impactos por vuelta."
    },
    inner:{
      title:"La marca gira con el eje",axis:1,order:count*(1-cage),code:"BPFI",label:"Pista interior",
      story:"La pista interior acompaña al rotor. La marca cruza la zona de mayor carga una vez por vuelta. Los impactos se hacen más intensos al pasar por abajo.",
      hint:"Fíjate en los grupos de pulsos. Su amplitud puede variar al ritmo del eje aunque las RPM permanezcan estables.",
      check:"En la envolvente, busca BPFI y bandas laterales separadas por la frecuencia de giro. Contrasta con la pista exterior, la carga y el otro apoyo.",
      math:"BPFI es la frecuencia de paso sobre la pista interior. El ejemplo produce 8 × (1 − 0,375) = 5 contactos por vuelta."
    },
    ball:{
      title:"Una bola con daño localizado",axis:0,order:spin,code:"BSF",label:"Bola marcada",
      story:"La bola gira sobre sí misma mientras la jaula la lleva alrededor del eje. La marca puede golpear ambas pistas y cambiar de intensidad según la carga.",
      hint:"Sigue el punto naranja. Dos contactos por giro de bola pueden generar impactos a 2 × BSF. El deslizamiento puede desplazar los picos.",
      check:"Busca BSF, su doble y bandas laterales a la frecuencia de jaula (FTF). Contrasta con lubricación y presencia de partículas antes de atribuirlo a la bola.",
      math:"Con esta geometría, BSF = 1,875 veces la frecuencia del eje y FTF = 0,375 veces. Se ilustran dos contactos por giro relativo."
    },
    rotor:{
      title:"Desequilibrio en la turbina",axis:0,order:1,code:"1×",label:"Masa excéntrica",
      story:"Una acumulación desigual en una turbina desplaza el centro de masa. La fuerza radial cambia de dirección con el giro y solicita a los dos apoyos.",
      hint:"El patrón dominante puede repetirse una vez por vuelta. La base puede amplificar una dirección más que otra.",
      check:"Compara fase y amplitud a 1× en ambas orientaciones radiales y en ambos apoyos. Contrasta con acumulaciones, holgura y resonancia.",
      math:"Para una masa excéntrica fija, la fuerza crece con el cuadrado de la velocidad angular. La respuesta de la carcasa también depende de la rigidez."
    },
    crack:{
      title:"Una fisura modifica la rigidez",axis:1,order:2,code:"2×",label:"Fisura transversal",
      story:"En este ejemplo de flexión, una grieta transversal del eje se abre y cierra al girar. La rigidez cambia durante la vuelta. La abertura dibujada está ampliada.",
      hint:"Un aumento a 2× también ocurre con desalineación u otras asimetrías. El gráfico no determina la existencia ni el tamaño de una grieta.",
      check:"Compara la evolución de fase, 1× y 2× en condiciones similares. Una sospecha de fisura requiere evaluación especializada y un ensayo no destructivo adecuado.",
      math:"2× representa dos ciclos por vuelta del eje. La respuesta de una fisura depende de su ubicación, carga y velocidad. No se representa una grieta de carcasa."
    },
    axial:{
      title:"Dos ejes forman un ángulo",axis:2,order:1,code:"1×",label:"Acoplamiento",
      story:"En este ejemplo genérico con acoplamiento, los ejes no son colineales. Al girar, el acoplamiento se flexiona y transmite esfuerzos axiales.",
      hint:"Puede crecer la componente axial a 1× y aparecer 2×. Comprueba primero si el conjunto real tiene este tipo de unión.",
      check:"Contrasta la fase axial a ambos lados del acoplamiento y verifica la alineación con instrumentos. En un eje continuo revisa empuje y juego axial.",
      math:"La vista lateral amplifica el ángulo. Este acoplamiento es ilustrativo y no se atribuye a la línea Pavan."
    },
    fases:{
      title:"Las tres fases se separan",
      story:"Cada par de bobinas representa una fase. El ancho del trazo sigue la corriente eficaz. L1 aumenta y L2 disminuye mientras la media puede variar muy poco.",
      hint:"La fase más alejada de la media determina el porcentaje. La asimetría puede aumentar pérdidas y calentamiento.",
      check:"Compara las tres tensiones y corrientes simultáneas, la carga y la instrumentación. La resistencia de devanados y el aislamiento se evalúan por separado.",
      math:"Desbalance de corriente = 100 × máxima desviación absoluta respecto de la media ÷ media. Las barras representan valores RMS, no corrientes instantáneas."
    },
    sobrecarga:{
      title:"El rotor exige más par",
      story:"Al aumentar el par resistente, el motor de inducción pierde algo de velocidad y demanda más corriente en las tres fases. Las flechas representan pares opuestos.",
      hint:"Observa cuánto crecen juntas las tres barras respecto a la referencia. Una corriente alta no basta para confirmar sobrecarga.",
      check:"Contrasta potencia, tensión, corriente nominal, carga del ventilador y régimen de operación. Revisa también posible rozamiento o bloqueo.",
      math:"A frecuencia fija, una mayor diferencia entre velocidad síncrona y real puede acompañar al aumento de carga. Las flechas son cualitativas."
    },
    velocidad:{
      title:"El rotor queda rezagado",
      story:"El indicador gris sigue las RPM de referencia. El azul sigue el eje simulado. Cuando gira más lento, la distancia angular aumenta hasta completar otra vuelta.",
      hint:"Distingue una consigna de velocidad menor de una caída inesperada con demanda de corriente creciente.",
      check:"Compara tacómetro, consigna, frecuencia de alimentación y carga. Descarta errores de conteo de pulsos antes de atribuirlo a un problema mecánico.",
      math:"La diferencia se calcula contra la referencia aprendida. Para calcular el deslizamiento eléctrico hace falta conocer la velocidad síncrona."
    }
  };
  const fmt=(n,d=1)=>n.toLocaleString("es-PE",{maximumFractionDigits:d,minimumFractionDigits:d});
  const part=el("part"),motion=el("angle"),play=el("play"),axes=[...el("axes").children];
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let row,refs,scenario,level,key,axis=1,turn=0,offset=0,playing=!reduced.matches,visible=false,frame=0,last=0;
  const put=(id,s)=>{if(el(id).textContent!==s)el(id).textContent=s};
  const frac=x=>x-floor(x);
  const isMech=()=>scenario==="rodamiento";
  const severity=()=>level===0?0:min(1,max(.3,row.score));
  const phase=()=>[row.current_l1_a,row.current_l2_a,row.current_l3_a];
  const impactRate=()=>cases[key].order*(key==="ball"?2:1);
  function info(){
    const c=cases[key],hz=row.rpm/60;
    part.hidden=!isMech();
    el("axes").hidden=key==="velocidad";
    el("axes").setAttribute("aria-label",isMech()?"Dirección de vibración":"Fase que quieres explorar");
    axes.forEach((b,i)=>{
      const label=isMech()?["X · Horizontal","Y · Vertical","Z · Axial"][i]:"L"+(i+1);
      if(b.textContent!==label)b.textContent=label;
      b.setAttribute("aria-pressed",String(i===axis));
    });
    put("title",c.title);put("story",c.story);put("hint",c.hint);put("check",c.check);
    put("math",c.math+(isMech()?" Frecuencia de giro = RPM ÷ 60.":""));
    el("machine").setAttribute("aria-label",c.title+". "+c.story);
    put("mode",["Referencia","Planificar","Revisar pronto","Urgente"][level]);
    el("mode").dataset.tone=document.querySelector("#case-levels [aria-pressed=true]")?.dataset.tone||"";
    put("compare",level?"Ver referencia":"Simular falla");
    const delta=row.rpm-refs.rpm.center;
    if(isMech()){
      put("variable",c.code+" · teórica");
      put("value",fmt(c.order*hz)+" Hz");
      put("direction",directions[axis]+(show3d?" Vista aislada del eje "+ "XYZ"[axis]+".":""));
      el("scope").setAttribute("aria-label","Trazos sintéticos horizontal, vertical y axial. "+directions[axis]);
    }else{
      const speed=key==="velocidad", imbalance=key==="fases";
      put("variable",speed?"Cambio de velocidad":imbalance?"Desbalance de corriente":"Corriente media");
      put("value",speed?(delta>0?"+":"")+fmt(delta,0)+" RPM":imbalance?fmt(row.imbalance_pct,2)+" %":fmt(row.current_a,2)+" A");
      const diff=phase()[axis]-(imbalance?row.current_a:refs.current.center);
      put("direction",speed?"Referencia del régimen y velocidad simulada en RPM. El aro exterior sirve de comparación.":
        "L"+(axis+1)+" · "+fmt(abs(diff),2)+" A "+(diff<0?"por debajo":"por encima")+" de la "+(imbalance?"media actual":"referencia")+" (línea punteada).");
      el("scope").setAttribute("aria-label",speed?"Referencia y velocidad en RPM":"L1, L2 y L3 en amperios. "+phase().map(x=>fmt(x,2)).join(", "));
    }
  }
  // El dibujo se hace en unidades lógicas para conservar la escala al rotar el móvil.
  function surface(name,w,h){
    const node=el(name),scale=Math.min(3,Math.max(2,devicePixelRatio));
    node.width=Math.round(w*scale);node.height=Math.round(h*scale);
    const ctx=node.getContext("2d");
    ctx.scale(node.width/w,node.height/h);
    ctx.lineCap="round";ctx.lineJoin="round";
    return ctx;
  }
  const machine=surface("machine",340,278),plot=surface("scope",330,159);
  let g;
  function stroke(color,width=1){g.strokeStyle=color;g.lineWidth=width;g.stroke()}
  function fill(color){g.fillStyle=color;g.fill()}
  function circle(x,y,r,color,border,w=1){
    g.beginPath();g.arc(x,y,r,0,tau);if(color)fill(color);if(border)stroke(border,w);
  }
  function box(x,y,w,h,r,color,border){
    g.beginPath();g.roundRect(x,y,w,h,r);fill(color);if(border)stroke(border);
  }
  function path(points,color,w=1,bg){
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(bg)fill(bg);stroke(color,w);
  }
  function text(s,x,y,size=12,color=ink,align="center",weight=600){
    g.fillStyle=color;g.textAlign=align;g.textBaseline="middle";g.font=weight+" "+size+"px system-ui,sans-serif";g.fillText(s,x,y);
  }
  function polar(r,a){return [cos(a)*r,sin(a)*r]}
  function around(a,fn){g.save();g.rotate(a);fn();g.restore()}
  function arrow(x,y,u,v,col,w=2){
    const a=Math.atan2(v-y,u-x);
    path([[x,y],[u,v]],col,w);
    path([[u-7*cos(a-.48),v-7*sin(a-.48)],[u,v],[u-7*cos(a+.48),v-7*sin(a+.48)]],col,w);
  }
  function shaft(a,r=34){
    circle(0,0,r,"#c4d4e2",ink,1.5);
    circle(0,0,r-4,null,white,1);
    around(a,()=>box(r-12,-4,11,8,1,ink));
    path([[-8,0],[8,0]],muted);path([[0,-8],[0,8]],muted);
  }
  const a0=PI/2;
  function bearing(a,s){
    // Un contacto con el punto marcado equivale a un pulso en el oscilograma.
    const radius=78, ball=radius*ratio, cycle=turn*impactRate();
    const flash=s*max(0,1-frac(cycle)/.25);
    circle(0,0,113,"#c4d4e2",ink,1.8);
    circle(0,0,109,null,white,1.5);
    circle(0,0,radius+ball+1,"#e4edf5",muted,2);
    circle(0,0,radius,null,"#a7bbcd",14);
    circle(0,0,radius-ball-1,"#adbfce",ink,2);
    circle(0,0,52,null,white,1.5);
    shaft(a,40);
    around(a,()=>path([[43,0],[55,0]],blue,4));
    for(let i=0;i<count;i++){
      const b=a0+i*tau/count+a*cage;
      const [x,y]=polar(radius,b);
      circle(x,y,ball,white,ink,1.5);
      circle(x,y,ball-3,"#dae6ef","#b4c5d5");
      g.save();g.translate(x,y);
      around(b-a*spin,()=>{
        path([[-10,0],[10,0]],edge,2);
        circle(11,0,2.6,muted);
      });
      g.restore();
      circle(...polar(radius,b+PI/count),3.6,white,muted);
    }
    let p;
    if(key==="ball"){
      const [x,y]=polar(radius,a0+a*cage),[u,v]=polar(ball,a0+a*(cage-spin));
      p=[x+u,y+v];circle(x,y,ball-1,null,s?hot:blue,2);
    }else p=polar(key==="outer"?radius+ball:radius-ball,a0+(key==="inner"?a:0));
    if(s)circle(...p,6+flash*13,null,"rgba(206,82,22,"+flash+")",3);
    circle(...p,5,s?hot:white,s?white:blue,2);
    if(s)circle(...p,2,gold);
    text(s?"Zona de impacto":"Punto de estudio",-160,-120,12,s?hot:blue,"left");

    text(key==="ball"?"Bola":key==="inner"?"Aro móvil":"Aro fijo",160,-120,12,muted,"right");
    if(axis===2) {circle(137,84,10,null,blue,2);circle(137,84,3,blue)}
    else if(axis===1) arrow(137,53,137,98,blue);
    else arrow(111,80,157,80,blue);
    text(["X","Y","Z"][axis],137,110,12,blue);
  }
  function side(a,s){
    const tilt=key==="axial"?s*.15:0;
    const shift=key==="axial"?s*5*cos(a):0;
    text(key==="axial"?"Desfase angular":"Flexión del eje",0,-115,13);
    for(const sign of [-1,1]){
      g.save();if(sign===1)g.rotate(-tilt);
      g.translate(sign*(80+shift),0);
      box(-72,-26,144,52,4,"#bdcedd",ink);
      box(-70,-22,140,7,2,"#d9e5ee");
      path([[-65,19*sin(a)],[66,19*sin(a)]],cos(a)>0?blue:edge,2);
      box(-40,-46,33,92,5,ink);
      for(let j=-1;j<=1;j+=2)circle(-23,35*j,7,white,edge);
      box(-53,46,60,9,2,edge);
      g.restore();
    }
    if(key==="axial"){
      for(const sign of [-1,1])around(sign===1?-tilt:0,()=>{
        box(sign*(16+shift)-7,-42,14,84,2,muted,ink);
        if(s)arrow(sign*34,-69,sign*(55+8*cos(a)),-69,hot);
      });
      for(let i=-1;i<=1;i++)path([[-9-shift,30*i],[9+shift+30*i*sin(tilt),30*i-2]],s?hot:blue,5);
    }else{
      box(-22,-26,44,52,0,"#bdcedd");
      for(const h of [-26,26])path([[-22,h],[22,h]],ink);
      if(s){
        const opening=(1+cos(a))*5*s;
        path([[-opening,-26],[2,-15],[-3,-7],[0,7],[5,-8],[opening,-26]],hot,1.8,gold);
        path([[0,-33],[17,-68],[36,-68]],hot,1.5);
        text("Grieta",43,-68,12,hot,"left");
      }
    }
    text("Vista lateral · escala ampliada",0,105,12,muted);
  }
  const colors=[blue,green,"#965121"];
  function electric(a,s){
    const amps=phase(),speed=key==="velocidad",load=key==="sobrecarga";
    const rot=speed?a-offset*tau:a;
    circle(0,0,104,soft,ink,2);
    circle(0,0,98,null,edge,2);
    for(let i=0;i<6;i++){
      const j=i%3,b=-PI/2+i*tau/6;
      around(b,()=>{
        if(!speed&&j===axis)box(57,-26,39,52,9,"#fff5d5",colors[j]);
        box(61,-22,30,44,7,white,edge);
        for(let k=-1;k<=1;k++)box(66,12*k-4,20,8,3,colors[j]);
        const thick=3+max(-2,min(5,(amps[j]-refs.current.center)*6));
        path([[59,-19],[59,19]],colors[j],thick);
      });
      if(!speed&&!load)text("L"+(j+1),...polar(115,b),12,colors[j]);
    }
    circle(0,0,53,"#d3e0ea",ink,2);
    around(rot,()=>{
      for(let i=0;i<14;i++)around(i*tau/14,()=>box(35,-3,13,6,2,muted));
    });
    shaft(rot,27);
    if(speed){
      circle(0,0,114,null,edge,1);
      circle(...polar(114,a),6,muted);
      path([polar(29,rot),polar(104,rot)],blue,3);
      circle(...polar(104,rot),6,blue,white,2);
      text("Referencia", -92,-117,12,muted);text("Eje",96,-117,12,blue);
    }else if(load){
      for(const dir of [-1,1]){
        const col=dir===1?blue:hot;
        const start=dir===1?-1:PI+1;
        const p=Array.from({length:21},(_,i)=>polar(116,start+dir*i*(.05+.05*s)));
        path(p,col,3+s*2);arrow(...p[19],...p[20],col,3);
        text(dir===1?"Motor":"Carga",dir*86,-114,12,col);
      }
    }
    text(fmt(row.rpm,0)+" RPM",0,132,12,ink);
  }
  function scope(s){
    const rates={outer:[.55,1,.21],inner:[.63,1,.32],ball:[1,.77,.34],rotor:[1,.71,.15],crack:[.75,1,.27],axial:[.35,.38,1]};
    const x0=23,w=298,N=476;
    // Ventana de dos vueltas. El borde derecho coincide con la posición del mecanismo.
    for(let j=0;j<3;j++){
      const y=24+j*43,sel=j===axis;
      if(sel)path([[1,y-15],[1,y+15]],xyz[j],2);
      text(["X","Y","Z"][j],10,y,12,xyz[j]);
      path([[x0,y],[x0+w,y]],"#c8d6e2");
      g.beginPath();
      for(let i=0;i<=N;i++){
        const u=turn-2+2*i/N,b=tau*u;
        let wave;
        if(key==="rotor")wave=cos(b-j*PI/2);
        else if(key==="crack"||key==="axial")wave=(key==="axial"?.64:.3)*sin(b)+ (key==="axial"?.36:.7)*sin(2*b);
        else{
          const t=frac(u*impactRate());
          const envelope=key==="inner"?.57+.43*cos(b):key==="ball"?.63+.37*cos(b*cage):1;
          wave=cos(tau*t*4)*Math.exp(-6*t)*envelope;
        }
        const val=.075*sin(b+j)+.032*cos(7*b+j)+s*wave*rates[key][j];
        const x=x0+i*w/N,v=y-val*18;
        if(i)g.lineTo(x,v);else g.moveTo(x,v);
      }
      stroke(xyz[j],sel?2.4:1.35);
    }
    path([[x0+w,5],[x0+w,130]],hot,1.5);
    text("Ejemplo · 2 vueltas",4,147,12,muted,"left");
    text(fmt(120000/row.rpm,0)+" ms",324,147,12,muted,"right");
  }
  function compareBars(){
    const speed=key==="velocidad",imb=key==="fases";
    const vals=speed?[refs.rpm.center,row.rpm]:phase(),labels=speed?["Ref.","Eje"]:["L1","L2","L3"];
    const ref=imb?row.current_a:speed?refs.rpm.center:refs.current.center;
    const scale=202/max(...vals,ref)*.96;
    vals.forEach((v,i)=>{
      const y=25+i*(speed?70:49)+(speed?12:0),col=speed?[muted,blue][i]:colors[i];
      if(!speed&&i===axis)path([[2,y+15],[22,y+15]],col,2);
      text(labels[i],3,y,13,col,"left");
      box(40,y-8,204,16,4,soft);box(40,y-8,scale*v,16,4,col);
      text(fmt(v,speed?0:2)+(speed?"":" A"),326,y,14,ink,"right");
    });
    const x=40+scale*ref;
    g.setLineDash([3,4]);path([[x,3],[x,145]],ink,1.6);g.setLineDash([]);
  }
  function paint(){
    if(!row)return;
    const s=severity(),a=turn*tau;
    g=machine;g.clearRect(0,0,340,278);g.save();g.translate(170,138);
    if(!isMech())electric(a,s);
    else if(show3d){
      fan??=window.createFanLab(el("fan"),el("labels"),paint);
      const d=[0,0,0];
      if(key==="rotor")d[axis]=s*[.098,.085,.017][axis]*cos(a-axis*PI/2);
      else if(key==="crack"||key==="axial")d[axis]=s*(axis===cases[key].axis?.09:.035)*sin(a*cases[key].order);
      else d[axis]=s*(axis===cases[key].axis?.075:.042)*Math.exp(-5*frac(turn*impactRate()))*cos(tau*frac(turn*impactRate()));
      fan(a,d,key==="rotor"&&s>0,axis,xyz);
    }
    else if(key==="crack"||key==="axial")side(a,s);
    else bearing(a,s);
    g.restore();g=plot;g.clearRect(0,0,330,159);
    if(isMech())scope(s);else compareBars();
    motion.value=turn;
    motion.setAttribute("aria-valuetext",fmt(turn,2)+" vueltas en cámara lenta");
  }
  function tick(now){
    if(!last)last=now;
    if(now-last>=1000/32){
      const seconds=min(.075,(now-last)/1000);
      last=now;
      if(key==="velocidad")offset=frac(offset+seconds*(refs.rpm.center-row.rpm)/60/55);
      turn=(turn+seconds*(key==="velocidad"?refs.rpm.center:row.rpm)/60/55)%8;
      paint();
    }
    frame=requestAnimationFrame(tick);
  }
  function run(){
    cancelAnimationFrame(frame);last=0;
    play.textContent=playing?"Pausar giro":"Animar giro";
    if(playing&&visible&&!document.hidden&&row)frame=requestAnimationFrame(tick);
  }
  function setView(on){
    show3d=on;el("3d").hidden=!on;el("machine").hidden=on;
    el("view").hidden=key==="rotor";
    el("show").hidden=on||!isMech();
    if(on)el("fan").setAttribute("aria-label",cases[key].title+". Arrastra o usa las flechas para girar.");
    info();paint();
  }
  el("view").onclick=()=>setView(false);
  el("show").onclick=()=>setView(true);
  function change(){
    key=isMech()?part.value:scenario;
    axis=cases[key].axis??0;turn=offset=0;
    setView(key==="rotor");run();
  }
  part.addEventListener("change",change);
  axes.forEach((b,i)=>b.addEventListener("click",()=>{axis=i;info();paint()}));
  motion.addEventListener("input",()=>{playing=false;turn=motion.valueAsNumber;offset=turn*(1-row.rpm/refs.rpm.center);run();paint()});
  play.addEventListener("click",()=>{playing=!playing;run()});
  el("compare").addEventListener("click",()=>{
    const tone=level?"conforme":"pronto";
    document.querySelector("#case-levels [data-tone="+tone+"]").click();
  });
  reduced.addEventListener("change",()=>{playing=!reduced.matches;run()});
  document.addEventListener("visibilitychange",run);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;run()}).observe(panel);
  window.motorLab={update(name,reading,reference,stage){
    row=reading;refs=reference;level=stage;
    if(name!==scenario){scenario=name;panel.hidden=false;change()}
    else {info();if(!playing||!visible)paint()}
  }};
})();
