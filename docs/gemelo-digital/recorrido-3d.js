"use strict";

window.recorrido3D=(()=>{
  const {groups,byId}=window.plantaCableado;
  const hu=groups.find(g=>g.area==="hu"),en=groups.find(g=>g.area==="en");
  const rackStart=en.right,rackEnd=rackStart+15;
  const shift=rackEnd+4-11.33;
  const head=window.trieste3D;
  const blocks=[
    ["inicio","Preparación y formado",-28.4,-14.15],
    ["pre","Presecado",groups[0].left,groups[0].right],
    ["sec","Secador",-1.15,12.85],
    ["clima","Humidificado y enfriado",hu.left,en.right],
    ["corte","Acumulado y corte",rackStart,rackEnd+4],
    ["empaque","Envasado y despacho",11.4+shift,rackEnd+19],
  ];
  // El DOP contiene 19 etapas. El SIPOC también muestra el acumulado de cañas.
  const steps=[
    ["cernido","Cernido",-28.4,-20.7,"El tamiz separa impurezas antes del transporte de sémola hacia la prensa."],
    ["mezclado","Dosificación y mezclado",-20.65,-17.45,"El ciclón descarga sémola sobre la prensa. El agua y los recortes recuperados entran en la mezcla. La altura de la cuba es ilustrativa."],
    ["amasado","Amasado",-19.2,-16.8,"La masa se homogeneiza antes de pasar al husillo. La posición de la cuba es orientativa."],
    ["prensa","Prensado",-20.65,-16.25,"Prensa automática continua PMP 218/2. El husillo impulsa la masa hacia la matriz."],
    ["extrusion","Extrusión y trafilado",-17.2,-15.9,"La matriz forma los hilos. El plano usa espagueti de 1,7 mm. El grosor de los hilos se exagera para verlos."],
    ["extendido","Extendido",-16,-14.15,"La extendedora triple cuelga la pasta en cañas. Los recortes se trituran y vuelven a la mezcla."],
    ["pre","Presecado",groups[0].left,groups[0].right,"Cinco zonas con dos MV2 y dos MV2/3 en cada una. El aire caliente retira humedad superficial antes de la cámara principal."],
    ["sec","Secado",-1.15,12.85,"En cada piso hay cuatro pares de motores. Cada par ocupa el ancho de la cámara y mueve cuatro turbinas sobre dos bandas de pasta."],
    ["hu","Humidificado",hu.left,hu.right,"El aire recircula sobre las cañas. Dos motores y la distribución de las boquillas son propuestas por validar."],
    ["en","Enfriado",en.left,en.right,"Cuatro conjuntos impulsan el aire a través de baterías frías antes de descargar las cañas al acumulador."],
    ["acumulado","Acumulador de cañas",rackStart,rackEnd,"Seis niveles independientes según la figura 80. Las hebras siguen enteras hasta el corte. La carga y descarga se realizan en extremos opuestos. La ocupación representada es ilustrativa."],
    ["peinado","Peinado",rackEnd,rackEnd+1.65,"Se ordenan los hilos para preparar su separación y corte."],
    ["sierra","Corte",rackEnd+1.65,rackEnd+4,"Se retira la pasta de las cañas, se corta a longitud y se separan los arquillos."],
    ["envasado","Envasado",11.4,12.75,"La bobina de película alimenta el envasado de las porciones de pasta."],
    ["presion","Verificación de presión",12.75,13.59,"Se comprueba la presión del envase y se separan las unidades defectuosas."],
    ["metal","Detección de metal",13.59,14.45,"El envase cruza el detector antes del control de peso."],
    ["peso","Verificación de peso",14.45,15.36,"Se controla el peso de cada unidad y se separan los envases fuera de rango."],
    ["fardo","Enfardelado",15.36,16.48,"Los paquetes se agrupan con el material de empaque secundario."],
    ["revision","Verificación del empaque",16.48,17.35,"Se revisa el fardo. Si corresponde, se devuelve a enfardelado."],
    ["paleta","Empaletado",17.35,18.67,"Se apilan los fardos en una paleta para el despacho."],
  ].map(([id,name,left,right,detail],i)=>{

    if(i>=13){left+=shift;right+=shift;}
    return {id,name,left,right,detail,index:i+1,x:(left+right)/2,width:right-left};
  });
  const step=id=>steps.find(item=>item.id===id);
  const scope=id=>blocks.find(b=>b[0]===id);
  const groupStep=g=>g.key.startsWith("S")?"sec":g.area;
  const shown=(frame,id)=>frame==="fig72"&&step(id).index>=2&&step(id).index<=10||frame==="presec"&&["pre","sec"].includes(id)||frame==="general"||frame===id||frame==="piso"&&id==="sec"||
    (scope(frame)&&step(id).x>=scope(frame)[2]&&step(id).x<=scope(frame)[3]);
  function viewGroups(frame,area){
    return groups.filter(g=>(shown(frame,groupStep(g)))&&(frame!=="piso"||area===g.area));
  }
  const steel="#b9c4c7",rail="#64777f",edge="#879ba2",dark="#455a63",light="#d4dcdc",flour="#e5dcc2",
    gold="#d7ae63",straw="#e1bd72",wrap="#a9bfbc",tube="#a87049",slate="#50636c";
  const chamberScale=window.plantaCableado.level.scale;
  const tau=2*Math.PI;
  // Revestimiento opcional. Deja una ventana de paso para las cañas.
  function enclosure(m,g){
    const {left,right,base,area}=g;
    const width=right-left,mid=(left+right)/2;
    const dryer=groupStep(g)==="sec";
    const roof=!dryer||area==="3";
    const accent=area==="hu"?"#6b898b":area==="en"?"#708799":"#78878e";
    const n=Math.max(2,Math.round(width/.73)),pitch=width/n;
    const b=(x,y,z,w,h,d,c)=>m.box([x,base+y,z],[w,h,d],c);
    for(const sign of [-1,1]){
      const z=1.555*sign;
      b(mid,.496,z,width,.99,.042,rail);
      for(let i=0;i<n;i++){
        const x=left+pitch*(i+.5);
        b(x,.499,z+.036*sign,pitch-.018,.946,.062,i%2?"#c9d2d4":"#c5cfd1");
        b(x,.085,z+.071*sign,pitch-.02,.076,.012,accent);
        for(const y of [.19,.804])b(x-pitch*.419,y,z+.081*sign,.029,.079,.029,edge);
        b(x+pitch*.375,.488,z+.085*sign,.03,.122,.032,dark);
        if(i===0||i===n-1){
          b(x,.637,z+.075*sign,.173,.166,.016,edge);
          b(x,.637,z+.086*sign,.142,.136,.012,slate);
        }
      }
      if(roof){
        for(const height of [1.198,1.34])b(mid,height,1.423*sign,width,.023,.02,rail);
        for(let i=0;i<=n;i++)b(left+pitch*i,1.174,1.423*sign,.021,.331,.022,rail);
      }
      const x=sign>0?right:left;
      b(x,.537,0,.046,.902,1.36,steel);
      b(x,.098,0,.047,.144,3.08,steel);
      b(x,.914,0,.047,.169,3.08,steel);
      for(const p of [-1.49,1.49])b(x,.48,p,.053,.925,.113,accent);
    }
    if(roof){
      b(mid,1.018,0,width,.074,3.17,light);
      b(mid,1.064,0,width,.033,.724,edge);
      for(let i=0;i<n;i++)b(left+pitch*i,1.065,0,.024,.019,2.83,rail);
      if(width>2){
        for(const sign of [-1,1]){
          b(mid,1.168,sign*.818,width*.78,.051,.059,rail);
          for(const dx of [-.39,.39])b(mid+dx*width,1.11,sign*.818,.061,.138,.061,rail);
        }
      }
    }
  }
  // Envolvente opcional ilustrativa. La figura 80 no especifica materiales ni ventanas.
  function guards(m,s){
    const high=s.id==="acumulado",n=high?5:2;
    const top=high?5.5:1.62,z=high?1.284:1.32;
    const pitch=s.width/n,rows=high?6:1,base=high?.12:.42,h=(top-base)/rows;
    for(let k=0;k<n;k++){
      const x=s.left+(k+.5)*pitch;
      m.box([x,top-.025,0],[pitch-.012,.05,2*z],"#b3bec1");
      for(const d of [-1,1])for(let j=0;j<rows;j++){
        const y=base+(j+.5)*h;
        m.box([x,y,d*z],[pitch-.01,h-.008,.045],j%2?"#c7d1d3":"#c2cccf");
        if(!j)m.box([x,base+.035,d*(z+.028)],[pitch-.012,.065,.015],rail);
      }
    }
  }
  // Cada hebra sigue una curva continua sobre la caña y tiene dos extremos libres.
  function loadedRod(m,x,y,detail,close=false){
    const r=.007;
    m.ring([x,y,0],[[-1.19,0],[-1.19,r],[1.19,r],[1.19,0]],edge,close?32:detail?8:5,.25);
    // Densidad didáctica, 2,5 veces las 16 hebras de la primera vista de detalle.
    const strands=40,per=strands/4;
    const radius=close?.0018:.0016, arc=close?12:detail?4:2, sides=close?8:3;
    for(let i=0;i<strands;i++){
      const z=-1.08+Math.floor(i/per)*.56+(i%per)*.48/(per-1);
      const bottom=y-.64+(i%3)*.003;
      if(!detail){
        // Cinta delgada en diagonal para que la hebra se vea de frente y de lado.
        const strip=(a,b,c,d)=>m.face([[a-.0015,b,z-.0015],[c-.0015,d,z-.0015],
          [c+.0015,d,z+.0015],[a+.0015,b,z+.0015]],i%2?gold:straw);
        for(const s of [-1,1]){
          strip(x+s*.0086,bottom,x+s*.0086,y);
          strip(x+s*.0086,y,x,y+.009);
        }
        continue;
      }
      const section=(angle,dy)=>Array.from({length:sides},(_,k)=>{
        const a=tau*k/sides,dist=(r+radius)/Math.cos(Math.PI/(2*arc))+radius*Math.cos(a);
        return [x+dist*Math.cos(angle),dy+dist*Math.sin(angle),z+radius*Math.sin(a)];
      });
      const tube=[section(0,bottom)];
      for(let j=0;j<=arc;j++)tube.push(section(j*Math.PI/arc,y));
      tube.push(section(Math.PI,bottom));
      m.loft(tube,i%2?straw:gold);
      if(close){m.face(tube[0],gold);m.face(tube.at(-1),gold);}
    }
  }
  // Trieste §7.2.7.1, p. 131. El paso procede del cálculo de reserva.
  // El reparto y el diámetro de caña son ilustrativos. Se deja libre el elevador.
  const rackPitch=1/39.37,defaultStock=1500;
  function rackLoads(stock=defaultStock){
    const total=Math.min(2410,Math.max(0,Math.round(stock)));
    const normal=[480,430,355,235,0,0],high=[510,510,510,510,370,0];
    const extra=total>defaultStock;
    const ratio=extra?(total-defaultStock)/(2410-defaultStock):total/defaultStock;
    let sum=0,allocated=0;
    return normal.map((base,i)=>{
      sum+=extra?base+(high[i]-base)*ratio:base*ratio;
      const n=Math.round(sum)-allocated;
      allocated+=n;
      return n;
    });
  }
  // Trieste, figura 80. Dimensiones propias del bastidor. Cada carro atiende un nivel.
  function rack(m,s,opts){
    const {left:a,right:b,x}=s, detailed=opts.frame!=="general";
    const box=(x,y,z,w,h,d,c=rail)=>m.box([x,y,z],[w,h,d],c);
    const lift="#277f82", bronze="#ab7038";
    const levels=Array.from({length:6},(_,j)=>.89+j*.866);
    const guides=[a+.41,b-.41],loads=rackLoads(opts.stock);
    for(const side of [-1,1]){
      const z=side*1.195;
      for(let j=0;j<=5;j++){
        const px=a+.10+j*2.96;
        box(px,2.77,z,.14,5.41,.11,edge);
        box(px,.065,z,.2,.13,.11,dark);
        if(detailed)box(px-.044,2.76,z+side*.06,.028,5.35,.018,light);
        if(side===1)box(px,5.42,0,.115,.13,2.49,rail);
      }
      for(const y of [.2,5.42])box(x,y,z,15,.16,.11,rail);
    }
    levels.forEach((y,j)=>{
      m.identify("banco-"+(j+1),()=>{
        for(const side of [-1,1]){
          box(x,y-.058,side*1.13,13.88,.09,.105,rail);
          box(x,y-.017,side*1.13,13.88,.024,.105,steel);
          if(detailed)for(const end of [a+.66,b-.66])box(end,y-.065,side*1.13,.15,.143,.143,bronze);
        }
        // Una cola continua hacia la descarga. El espacio libre queda junto a carga.
        if(opts.pasta)m.mark("canas",()=>m.repeatX(loads[j],-rackPitch,()=>{
          m.motion([2,rackPitch,0,4],()=>loadedRod(m,b-.82,y+.014,false));
        }));
        box(b-.78,y-.15,1.255,.245,.179,.14,dark);
        box(b-.78,y-.15,1.332,.165,.082,.02,j===2?lift:steel);
      });
      if(opts.labels&&opts.frame==="acumulado"){
        const amount=opts.pasta?(loads[j]?loads[j]+" cañas":"libre"):"";
        m.label([b-.8,y,1.3],"banco-"+(j+1),"N"+(j+1)+(amount?" · "+amount:""),4.8,slate,{minWidth:920,offsetY:12});
      }
    });
    guides.forEach((cx,j)=>m.identify(j?"descarga":"carga",()=>{
      for(const z of [-1.125,1.125]){
        for(const dx of [-.174,.174])box(cx+dx,2.787,z,.063,5.21,.095,lift);
        box(cx,levels[2]-.083,z,.41,.127,.17,bronze);
        box(cx,5.27,z,.32,.24,.20,dark);
      }
      box(cx,levels[2]-.078,0,.405,.096,2.28,lift);
      box(cx,5.26,0,.094,.094,2.4,steel);
      if(opts.labels&&opts.frame==="acumulado")m.label([cx,5.35,-1.1],j?"descarga":"carga",j?"Descarga":"Carga",j?1.32:-.3,lift);
    }));
    for(const side of [-1,1]){
      box(a+.18,.707,side*1.13,.67,.068,.12,rail);
      box(b-.19,1.183,side*1.13,.66,.068,.12,rail);
    }
    if(opts.panels)guards(m,s);
    if(opts.travel&&opts.frame!=="general")opts.arrow(m,[[a,.735,0],[guides[0],.735,0],[guides[0],levels[2],0],[guides[1],levels[2],0],[guides[1],1.21,0],[b,1.21,0]],"#96611a",[6,4]);
  }
  function drawStage(m,s,opts){
    if(s.id==="acumulado"){rack(m,s,opts);return;}
    const {x,id,width:w}=s;
    const b=(a,y,z,l,h,d,c=steel)=>m.box([x+a,y,z],[l,h,d],c);
    const cyl=(a,y,z,r,d,c=steel)=>m.ring([x+a,y,z],[[-d/2,0],[-d/2,r],[d/2,r],[d/2,0]],c,32,.4);

    const stand=(h,d=1.52)=>{
      for(const dx of [-1,1])for(const dz of [-1,1]){
        b(dx*(w/2-.096),h/2,dz*(d/2-.06),.067,h,.067,rail);
        b(dx*(w/2-.096),.035,dz*(d/2-.06),.126,.07,.126,dark);
      }
      b(0,h,0,w-.02,.08,d,edge);
      for(const z of [-1,1])b(0,.21,z*(d/2-.06),w-.095,.043,.048,rail);
    };
    const panel=(a,y,z)=>{
      b(a,y,z,.235,.31,.08,light);
      b(a,y+.044,z+.045,.177,.124,.018,dark);
      for(const i of [-1,0,1])cyl(a+i*.055,y-.077,z+.05,.018,.022,i===1?tube:rail);
    };
    const packageAt=(a,y,z,l=.39,depth=.29)=>{
      b(a,y,z,l,.106,depth,wrap);
      b(a,y+.004,z,l*.46,.115,depth+.008,light);
      b(a,y+.065,z,l*.29,.018,depth*.46,slate);
    };
    const conveyor=()=>{
      stand(.63,1.02);
      b(0,.714,0,w,.07,.874,dark);
      for(let i=-w/2+.075;i<w/2;i+=.13)cyl(i,.741,0,.05,.88,steel);
      for(const z of [-.46,.46])b(0,.773,z,w,.067,.046,rail);
    };
    if(id==="peinado"||id==="sierra"){
      stand(.39,2.61);
      for(const sign of [-1,1])b(0,.465,sign*1.58,w,.84,.54,steel);
      for(const z of [-1.237,1.237]){
        b(0,1.28,z,w,.091,.08,rail);
        for(const a of [-1,1])b(a*(w/2-.103),.859,z,.06,.915,.062,edge);
      }
      if(id==="peinado"){
        if(opts.pasta)m.mark("canas",()=>{for(let a=-.65;a<.79;a+=.215)m.motion([2,.215,0,10],()=>loadedRod(m,x+a,1.21,opts.frame!=="general"));});
        b(0,1.49,0,.123,.106,2.53,rail);
        for(let i=-1;i<=1;i+=.095)b(0,1.221,i,.031,.48,.038,edge);
      }else{
        b(0,.687,0,w,.12,2.36,rail);
        for(let a=-.96;a<1.08;a+=.15)b(a,.774,0,.08,.05,2.18,edge);
        for(const z of [-.95,-.46,0,.46,.95]){m.motion([1,x-.122,1.03,9],()=>{
          cyl(-.122,1.03,z,.24,.043,steel);cyl(-.122,1.03,z,.065,.09,dark);
          b(-.122,1.18,z+.023,.015,.127,.003,rail);
        });}
        cyl(-.122,1.03,0,.039,2.62,rail);
        if(opts.pasta)m.mark("canas",()=>{
          // Cada tramo horizontal termina antes del plano de un disco.
          const limits=[-1.1,-.95,-.46,0,.46,.95,1.1];
          for(let i=1;i<limits.length;i++){
            const z=(limits[i-1]+limits[i])/2,length=limits[i]-limits[i-1]-.058;
            m.motion([2,.098,0,14],()=>{for(let j=0;j<12;j++)b(.115+j*.049,.816+(j%2)*.008,z,.022,.033,length,j%2?straw:gold);});
          }
        });
        b(-.127,1.32,0,.465,.105,2.322,edge);
      }
      if(opts.panels)guards(m,s);
    }else if(id==="paleta"){
      for(const a of [-.468,0,.468])b(a,.068,0,.16,.136,1.269,"#a38360");
      for(let i=-.52;i<.64;i+=.205)b(0,.163,i,1.287,.062,.175,"#c9aa7a");
      for(let j=0;j<5;j++)for(const a of [-.307,.307])for(const z of [-.407,0,.407]){
        b(a,.31+j*.237,z,.597,.223,.389,wrap);
        b(a,.309+j*.237,z,.11,.226,.394,light);
      }
    }else{
      conveyor();
      if(["metal","presion","revision","fardo","envasado"].includes(id)){
        const enc=id==="fardo"||id==="envasado";
        const h=enc?1.73:1.39, l=enc?w*.67:id==="metal"?.435:.21;
        for(const z of [-.522,.522])b(0,(h+.69)/2,z,l,h-.69,.135,steel);
        b(0,h,0,l,.173,1.172,steel);
        for(const z of [-.434,.434])b(0,h-.24,z,l*.8,.356,.043,rail);
        if(id==="presion")b(0,1.153,0,.51,.08,.812,edge);
        if(enc){
          cyl(-.191,h+.302,0,.232,1.01,wrap);
          cyl(-.191,h+.302,0,.072,1.14,rail);
          b(.066,h+.148,0,.026,.317,1,light);
          for(const a of [-1,1])cyl(a*.362,1.164,0,.082,.8,edge);
        }
        panel(0,h-.077,.636);
      }else{
        b(0,.81,0,w*.75,.05,.823,rail);b(0,1.05,-.41,.07,.62,.053,rail);
        panel(0,1.358,-.386);
      }
      m.motion([2,w,0,4],()=>{
      if(["fardo","revision"].includes(id))for(const z of [-.185,.185])for(const y of [.851,.975])packageAt(.08,y,z,.55,.335);
      else packageAt(.106,.889,0);
      });
      if(id==="envasado")b(-.545,.871,0,.268,.14,.59,gold);
    }
  }
  function curtain(m,x,y,z,width,length,count) {
    m.box([x,y,z],[.034,.035,width+.079],rail);
    for(let j=0;j<count;j++){
      const p=z+width*((j+.5)/count-.5);
      const shade=j%3?straw:gold;
      // Dos tramos por hebra, a ambos lados del eje de la caña.
      for(const side of [-1,1]){
        const a=x+side*.018,b=y-length-.015;
        m.face([[a,y,p-.006],[a,b,p-.006],[a,b,p+.006],[a,y,p+.006]],shade);
        m.face([[a-.004,y,p],[a-.004,b,p],[a+.004,b,p],[a+.004,y,p]],shade);
      }
    }
  }

  // En el secador, el corte y la vista por piso comparten la misma sección vertical.
  const level=window.plantaCableado.level;
  const outlet=window.conjuntoSecador.outlet;
  function battery(m,x,y,side,w,cold,detail){
    const color=cold?"#61859b":tube;
    const b=(a,h,z,l,t,d,c)=>m.box([x+a,y+h,z*side],[l,t,d],c);
    // Aletas verticales y tubos sobre el plano horizontal. Los huecos dejan pasar el aire.
    for(const z of [.10,1.18])b(0,0,z,w,.058,.023,rail);
    for(const d of [-1,1])b(d*(w/2-.015),0,.64,.024,.062,1.094,edge);
    for(let j=0;j<7;j++){
      const z=.172+j*.155;
      b(0,0,z,w,.023,.022,color);
      if(j<6)b((j%2?-1:1)*(w/2-.043),0,z+.0775,.026,.022,.174,color);
    }
    if(detail){
      for(const z of [.172,1.102]){
        b(-w/2-.012,0,z,.079,.034,.034,color);
        b(-w/2-.056,-.023,z,.021,.087,.024,rail);
      }
    }
    const n=detail?Math.max(8,Math.round(w/.043)):6;
    for(let i=0;i<n;i++)b((i+.5)*w/n-w/2,0,.64,.009,.058,1.047,light);
  }
  function thermalBay(m,f,g,w,side,opts){
    const {area,base}=g;
    const cold=area==="en";
    const detail=opts.frame==="air"||opts.frame==="piso"||opts.frame==="pre";
    const b=(a,h,z,l,t,d,c)=>m.box([f.x+a,base+h,z*side],[l,t,d],c);
    const portX=outlet.x*chamberScale,portZ=window.conjuntoSecador.fanDepth(outlet.depth,area==="pre")*chamberScale/g.depthScale;
    const mouth=level.axis+outlet.y*chamberScale;
    const roof=mouth-.023;
    const width=w-.009,hole=.107,depth=(area==="pre"?.151:.215)/g.depthScale;
    const center=Math.abs(f.z)/g.depthScale,ports=g.paired?[center-portZ,center+portZ]:[portZ];
    // Una abertura por descarga, alineada con la voluta de cada lado del motor.
    const xa=portX-hole/2,xb=portX+hole/2;
    const sheet=(start,end,z1,z2)=>b((start+end)/2,roof,(z1+z2)/2,end-start,.009,z2-z1,steel);
    if(!opts.open){
      sheet(-width/2,xa,.084,1.199);
      sheet(xb,width/2,.084,1.199);
    }
    let edgeZ=.084;
    for(const port of ports){
      const lo=port-depth/2,hi=port+depth/2;
      if(!opts.open)sheet(xa,xb,edgeZ,lo);
      for(const z of [lo,hi])b(portX,mouth-.012,z,hole+.012,.03,.01,rail);
      for(const sign of [-1,1])b(portX+sign*hole/2,mouth-.012,port,.008,.03,depth,rail);
      edgeZ=hi;
    }
    if(!opts.open)sheet(xa,xb,edgeZ,1.199);
    for(const z of [.087,1.197])b(0,(roof+.511)/2,z,width,roof-.51,.012,edge);
    // A cada lado queda libre un canal exterior. La pantalla obliga a pasar bajo las cañas.
    const deflect=()=>{
      b(0,.27,1.199,w-.005,.375,.014,"#a6b7bc");
      b(0,.356,.092,w-.005,.209,.015,edge);
      if(detail){
        for(let i=0;i<4;i++){
          const u=i/4,v=(i+1)/4;
          const p=(pos,t)=>[f.x+pos,base+.045+.112*(1-Math.cos(t*Math.PI/2)),side*(1.296+.128*Math.sin(t*Math.PI/2))];
          m.face([p(-width/2,u),p(width/2,u),p(width/2,v),p(-width/2,v)],rail);
        }
      }
    };
    if(!opts.open)m.mark("retorno",deflect);
    if(area==="hu"){
      m.mark("humedad",()=>m.identify("hu",()=>{
        b(0,level.heat,1.095,.05,.05,.154,"#267d84");
        for(let i=0;i<5;i++)b(0,level.heat,.18+i*.187,.038,.038,.13,"#5299a0");
      }));
    }else m.mark("serpentin",()=>m.identify("serpentin",()=>battery(m,f.x,base+level.heat,side,width,cold,detail)));
    if(opts.pasta)m.mark("canas",()=>m.identify("pasta",()=>{
      const count=Math.max(2,Math.round(w/(detail?.118:.181)));
      for(let i=0;i<count;i++){
        const ax=f.x+w*((i+.5)/count-.5);
        const direction=area==="2"?-1:1;
        m.motion([2,direction*w/count,0,area==="pre"?10:area==="en"?9:6],()=>
          curtain(m,ax,base+level.rod,side*.643,.96,level.pasta,20));
      }
    }));
  }
  // Una toma por zona y un solo colector auxiliar. El extractor no es una unidad MV2.
  function extraction(m,g,opts){
    const span=g.right-g.left,mid=(g.left+g.right)/2,bay=span/5;
    const b=(x,h,z,w,t,d,c)=>m.box([x,g.base+h,z],[w,t,d],c);
    m.mark("extraccion",()=>m.identify("extractor",()=>{
      const z=-1.03;
      b(mid,1.38,z,span*.8+.16,.152,.17,steel);
      for(let j=0;j<5;j++){
        const x=g.left+bay*(j+.5);
        // El soporte transversal descansa sobre ambos largueros aun al quitar las tapas.
        b(x,.989,0,.053,.042,3.015,edge);
        b(x,1.026,z,.34,.065,.325,rail);
        b(x,1.18,z,.19,.335,.19,steel);
        b(x,1.24,z,.22,.038,.22,dark);
        b(x+.10,1.24,z+.115,.098,.065,.065,"#975628");
        b(x,1.38,z,.215,.18,.205,edge);
        if(opts.labels&&opts.frame==="pre")m.label([x,g.base+(j===2?2.09:1.44),z],g.fans[j*4].id,"Zona "+(j+1),0,slate);
      }
      b(mid,1.565,z,.202,.26,.189,rail);
      m.ring([mid,g.base+1.776,z-.15],[[0,.233],[.256,.233],[.26,.16],[.268,.16],[.268,0]],edge,32);
      m.ring([mid,g.base+1.776,z+.12],[[0,.124],[.12,.124],[.131,.087],[.131,0]],dark,22);
      b(mid+.219,1.91,z,.169,.374,.22,steel);
      b(mid+.219,2.094,z,.203,.027,.242,rail);
      if(opts.travel&&opts.frame==="pre"){
        for(const s of [-1,1])opts.arrow(m,[[mid+s*bay*2,g.base+1.07,z+.12],[mid+s*bay*2,g.base+1.38,z+.12],[mid+s*.21,g.base+1.38,z+.12]],"#476c83",[5,4]);
      }
    }));
  }
  // Cada recinto dispone de su propio control de ambiente.
  function conditioning(m,g,opts){
    const span=g.right-g.left,mid=(g.left+g.right)/2,y=g.base;
    const b=(x,h,z,w,t,d,c)=>m.box([x,y+h,z],[w,t,d],c);
    const blue="#39798a",teal="#167c71";
    if(g.area==="hu")m.mark("humedad",()=>m.identify("hu",()=>{
      for(const s of [-1,1]){
        b(mid,.65,1.155*s,span-.13,.041,.041,blue);
        for(const f of g.fans){
          b(f.x,.565,1.155*s,.037,.172,.037,teal);
          b(f.x,.473,1.155*s,.058,.053,.058,steel);
        }
      }
      b(g.left+.065,.65,0,.045,.045,2.34,blue);
      b(g.left+.065,.65,1.411,.045,.045,.52,blue);
      b(g.left+.065,.65,1.615,.118,.141,.115,teal);
      b(g.left+.065,.777,1.615,.079,.132,.079,rail);
    }));
    if(opts.frame==="air")return;
    const cx=mid,cz=1.612;
    const control="control-"+g.area;
    m.mark("ambiente",()=>m.identify(control,()=>{
      b(cx,.601,cz,.407,.435,.147,rail);
      b(cx,.601,cz+.08,.376,.392,.025,light);
      b(cx,.673,cz+.097,.236,.122,.016,dark);
      for(const s of [-1,1])b(cx+.078*s,.51,cz+.109,.043,.037,.017,s<0?blue:teal);
      for(const s of [-1,1]){
        const x=mid+s*(span/2-.148);
        b(x,.932,1.46,.052,.121,.08,rail);
        b(x,.825,1.42,.125,.165,.116,teal);
        b(x,.827,1.483,.095,.072,.019,light);
        b(x,.827,1.211,.029,.03,.321,rail);
        b(x,.827,1.044,.045,.045,.091,dark);
        if(opts.controlWires)m.path([[x,y+.908,1.42],[x,y+.956,1.42],[x,y+.956,cz],[cx+s*.087,y+.956,cz],[cx+s*.087,y+.81,cz]],teal,1.98);
        if(opts.labels&&opts.frame===g.area)
          m.label([x,y+.916,1.43],control,s<0?"T y HR · Entrada":"T y HR · Salida",s*.45,teal);
      }
      if(g.area==="hu"){
        if(opts.controlWires)m.path([[cx-.17,y+.475,cz],[cx-.17,y+.307,cz],[g.left+.065,y+.307,cz],[g.left+.065,y+.595,cz]],teal,1.85);
      }
      else{
        b(g.left+.076,.48,1.598,.113,.119,.108,blue);
        b(g.left+.076,.48,1.39,.033,.033,.432,blue);
        if(opts.controlWires)m.path([[cx-.17,y+.475,cz],[g.left+.076,y+.475,cz]],teal,1.85);
      }
    }));
  }
  function chamber(m,g,opts){
    const {left,right,base:y,area,fans}=g;
    const x=(left+right)/2,w=right-left,id=groupStep(g),dry=id==="sec";
    const isWhole=["fig72","general","presec"].includes(opts.frame),cut=opts.frame==="air";
    const full=cut||opts.frame==="piso"||opts.frame===id&&!dry||["hu","en"].includes(area)&&opts.frame==="clima";
    const b=(a,h,z,l,t,d,c=steel)=>m.box([a,y+h,z],[l,t,d],c);
    const columns=cut?1:dry?g.stations:area==="pre"?5:Math.max(2,Math.ceil(w/1.5));
    const step=w/columns,pitch=g.stations>1?(w-(g.paired?0:.25))/g.stations:w;
    // Se ajusta solo el bastidor. El eje de cada motor y el sensor conservan sus coordenadas físicas.
    const root=m,k=g.depthScale;
    if(dry)m={...root,
      box:([x,y,z],[a,b,c],...rest)=>root.box([x,y,z*k],[a,b,c*k],...rest),
      face:(points,...rest)=>root.face(points.map(([x,y,z])=>[x,y,z*k]),...rest)};
    m.identify(id,()=>{
      b(x,0,0,w,.069,3.03,steel);
      if(opts.panels)enclosure(m,g);
      for(const z of new Set(fans.map(f=>f.z)))b(x,level.axis-.123,z,w,.033,.211,dark);
      for(const side of [-1,1]){
        const z=side*1.505;
        b(x,.035,z,w,.102,.074,rail);
        b(x,.992,z,w,.066,.079,edge);
        for(let i=0;i<=columns;i++) {
          const a=left+i*step;
          b(a,.508,z,.042,1.01,.049,edge);
          if(y>.2&&y<.5){
            b(a,-.199,z,.085,.36,.096,rail);
            b(a,-.339,z,.152,.042,.14,dark);
          }
          if(side===1&&(!full||i===0||i===columns))b(a,.974,0,.038,.032,2.97,edge);
        }
        m.mark("canas",()=>{
          for(const t of [.128,1.158])b(x,level.rod-.032,t*side,w,.03,.037,rail);
        });
        for(const f of fans)if(!g.paired||f.z*side>0)thermalBay(m,f,g,pitch,side,opts);
      }
      if(area==="pre"&&!cut)extraction(m,g,opts);
      if(area==="hu"||area==="en"){
        conditioning(m,g,opts);
        if(!cut){
          // Testeros separados con ranura libre a la altura de las cañas.
          const end=area==="hu"?right:left;
          b(end,.716,0,.028,.543,2.96,area==="hu"?"#689c98":"#7496ad");
          b(end,.057,0,.028,.041,2.96,rail);
          for(const side of [-1,1])b(end,.249,side*1.345,.03,.394,.27,rail);

        }
      }
      if(!cut&&id==="sec"&&area==="1"&&opts.frame!=="piso"){
        for(const end of [left,right]){
          const xx=end+(end===left?-.076:.076);
          for(const z of [-1.16,1.16]){
            b(xx,1.5,z,.061,2.991,.068,rail);
            for(let j=0;j<12;j++)b(xx,.175+.239*j,z,.202,.042,.054,edge);
          }
        }
      }
    });
    m=root;
    if(opts.motors){
      for(const f of fans){
        const highlight=f.id===opts.currentId;
        const detail=highlight&&["ventilador","sensores"].includes(opts.layer);
        m.mark(highlight?"ventilador":"",()=>window.conjuntoSecador.build(m,[f.x,f.y,f.z],chamberScale,
          {id:f.id,compact:!detail&&!full,selected:highlight&&!detail&&!cut}));
      }
    }
    if(cut)return;
    if(opts.labels&&opts.frame==="sec")m.label([right,y+.24,-1.475],"nivel-"+area,"Piso "+area,1,slate);
    if(opts.labels&&full&&area!=="pre"&&area!=="en"&&area!=="hu"){
      if(opts.pasta&&!g.paired)m.label([x,y+level.rod,1.04],"pasta","Cañas · izquierda",-1,slate);
      if(opts.pasta&&!g.paired)m.label([x,y+level.rod,-1.04],"pasta","Cañas · derecha",1,slate);
      for(const f of fans)if(g.paired||f.id===opts.currentId)
        m.label([f.x,f.y+.17,f.z],f.id,f.id,0,f.id===opts.currentId?"#865b19":slate);
    }
    if(opts.travel&&!isWhole&&opts.frame!=="sec") {
      for(const side of [-1,1]){
        const a=[left+.13,y+level.rod,side*.67],b=[right-.13,y+level.rod,side*.67];
        opts.arrow(m,area==="2"?[b,a]:[a,b],"#997137",[5,4]);
      }
    }
  }
  function thermal(m,opts){
    const {fan:f,group:g}=byId.get(opts.currentId);
    const half=g.paired?.405:(g.fans[1]?.x-g.fans[0].x||g.right-g.left)/2;
    const section={...g,left:-half,right:half,base:0,stations:1,
      fans:g.fans.filter(item=>item.station===f.station).map(item=>({...item,x:0,y:level.axis}))};
    chamber(m,section,opts);
    const humid=g.area==="hu",hot=!humid&&g.area!=="en";
    const out=humid?"#217974":hot?"#ad5527":"#31638a",back="#456d86",xp=outlet.x*chamberScale;
    const arrow=(path,c,dash=[])=>{
      const a=path.at(-2),b=path.at(-1),dy=b[1]-a[1],dz=b[2]-a[2];
      const size=Math.min(.047,Math.hypot(dy,dz)*.52),q=size/(Math.hypot(dy,dz)||1);
      const wing=s=>[b[0],b[1]-dy*q+s*.49*dz*q,b[2]-dz*q-s*.49*dy*q];
      m.path(path,c,2.34,dash,6);
      m.path([wing(-1),b,wing(1)],c,2.34);
    };
    const offset=Math.abs(f.z)/g.depthScale;
    if(opts.labels)for(const motor of section.fans)
      m.label([0,.908,motor.z],motor.id,g.paired?motor.id:"Motor central",0,slate);
    for(const s of [1,-1]){
      const p=(h,z)=>[xp,h,s*z*g.depthScale],hole=window.conjuntoSecador.fanDepth(outlet.depth,g.area==="pre")*chamberScale/g.depthScale;
      const key=humid?"hu":"serpentin";
      if(opts.labels) {
        m.label(p(level.heat,.82),key,humid?"Humidificación":hot?"Batería de agua caliente":"Batería fría",-s*.22,slate);
        if(opts.pasta)m.label(p(.19,.98),"pasta",s===1?"Cañas · izquierda":"Cañas · derecha",-s*.60,slate);
      }
      if(opts.travel){
        m.mark("impulsion",()=>{
          if(!g.paired)arrow([p(level.axis+outlet.y*chamberScale,hole),p(.526,hole)],out);
          for(const z of g.paired?[offset-hole,offset+hole]:[.395,.85]){
            if(g.paired)arrow([p(level.axis+outlet.y*chamberScale,z),p(.422,z)],out);
            else arrow([p(.532,hole),p(.532,z),p(.422,z)],out);
            if(opts.pasta)arrow([p(.392,z),p(.135,z)],out);
          }
        });
        m.mark("retorno",()=>{
          const outer=g.paired?offset+hole:.85;
          arrow([p(opts.pasta?.129:.421,outer),p(.059,outer),p(.059,1.279),p(.156,1.359),p(.648,1.359)],back,[5,4]);
          arrow([p(.663,1.359),p(level.axis,1.359),[0,level.axis,(offset*g.depthScale+.372)*s]],back,[5,4]);
          if(g.paired){
            arrow([p(opts.pasta?.129:.421,offset-hole),p(.059,offset-hole),p(.059,.039),p(.645,.039)],back,[5,4]);
            arrow([p(.66,.039),p(level.axis,.039),[0,level.axis,s*(offset*g.depthScale-.372)]],back,[5,4]);
          }
        });
      }
    }
  }
  // Referencia humana de 1,70 m, desde la suela hasta el casco, junto al secador.
  function person(m){
    const navy="#233d55",coat="#ec9729",shoe="#283339",gloves="#d6e0df";
    const pos=(x,y,z)=>[2.38+x,y,4.12+z];
    const body=(levels,color)=>{
      const rings=levels.map(([y,rx,rz,x=0,z=0])=>Array.from({length:16},(_,i)=>{
        const a=i*Math.PI/8;
        return pos(x+rx*Math.cos(a),y,z+rz*Math.sin(a));
      }));
      m.loft(rings,color);m.face(rings[0],color);m.face(rings.at(-1),color);
    };
    for(const s of [-1,1]){
      const x=.146*s;
      body([[0,.069,.135,x,.036],[.064,.068,.136,x,.036],[.119,.059,.065,x]],shoe);
      body([[.087,.071,.076,x],[.29,.077,.085,.137*s],[.51,.075,.078,.117*s,.025],[.79,.099,.104,.1*s],[.927,.096,.11,.096*s]],navy);
      body([[.23,.079,.087,.14*s],[.26,.079,.087,.139*s]],gloves);
      body([[.856,.038,.04,.263*s,.114],[.93,.047,.052,.267*s,.094],[.997,.036,.032,.264*s,.08]],gloves);
      body([[.97,.049,.05,.264*s,.081],[1.119,.06,.065,.269*s,-.014],[1.341,.068,.075,.214*s],[1.39,.039,.06,.194*s]],navy);
    }
    body([[.879,.19,.121],[1.05,.165,.123],[1.29,.206,.135],[1.386,.213,.105],[1.431,.084,.085]],coat);
    for(const y of [1.008,1.117])body([[y,.187,.131],[y+.035,.185,.133]],gloves);
    body([[1.406,.058,.065],[1.454,.064,.065],[1.48,.082,.095,0,.015],[1.57,.094,.111],[1.632,.088,.096]],"#b18062");
    body([[1.58,.104,.116],[1.61,.103,.115]],navy);
    body([[1.607,.118,.147,0,.02],[1.624,.12,.146,0,.02],[1.627,.106,.116],[1.676,.084,.099],[1.7,.042,.057]],"#ffc42e");
  }
  function draw(m,opts){
    const {frame,area,labels,travel,arrow}=opts;
    if(frame==="hebras"){
      m.mark("canas",()=>m.identify("pasta",()=>loadedRod(m,0,.66,true,true)));
      return;
    }
    if(frame==="air"){thermal(m,opts);return;}
    if(frame==="general"&&!opts.layer){
      m.identify("persona",()=>person(m));
      if(labels||opts.dimensions)m.label([2.38,1.71,4.12],"persona","1,70 m",.1,"#865612");
    }
    const visible=steps.filter(s=>shown(frame,s.id));
    if(frame==="general"||frame==="empaque")head.packing(m,opts,rackEnd+4,step,drawStage);
    for(const s of visible){
      if(s.index>=14&&(frame==="general"||frame==="empaque"))continue;
      if(s.index<=6){
        m.identify(s.id,()=>head.forming(m,s.id,opts));
        if(labels&&frame==="inicio")head.tag(m,s);
        continue;
      }
      if(["sec","pre","hu","en"].includes(s.id))continue;
      m.identify(s.id,()=>drawStage(m,s,opts));
      if(labels&&frame!=="general"&&visible.length>1) {
        const height={acumulado:5.52,peinado:1.55,sierra:1.39}[s.id];
        const name=s.name;
        m.label([s.x,height,0],s.id,name,0,slate);
      }
    }
    if(["general","fig72","presec","pre"].includes(frame))head.divider(m,opts);
    if(opts.dimensions)head.dimensions(m,frame,step,area);
    for(const g of viewGroups(frame,area))chamber(m,g,opts);
    if(labels&&frame==="general"){
      const names=["Formado","Presecado","Secador · 3 pisos","","Acumulador","Empaque"];
      blocks.forEach(([id,,a,b],i)=>{
        if(id==="clima"){
          m.label([hu.cabinetX,4.4,0],"zona-hu","Humidificado",-.21,slate);
          m.label([en.cabinetX,1.65,0],"zona-en","Enfriado",.36,slate);
          return;
        }
        m.label([id==="corte"?rackStart+7.5:(a+b)/2,[7.28,1.38,3.49,1.39,5.49,1.81][i],0],"zona-"+id,names[i],0,slate);
      });
    }else if(labels&&frame==="clima"){
      m.label([hu.cabinetX,1.36,-1.12],"zona-hu","Humidificado",-.32,"#1f726a");
      m.label([en.cabinetX,1.36,-1.12],"zona-en","Enfriado",.32,"#466f90");
    }else if(labels&&["hu","en"].includes(frame)){
      for(const f of (frame==="hu"?hu:en).fans)m.label([f.x,f.y+.132,f.z],f.id,f.id,0,slate);
    }
    // Las guías de avance también se usan con las flechas estáticas desactivadas.
    if((travel||opts.pasta)&&(frame==="sec"||frame==="presec")){
      for(const side of [-1,1]){
        const points=frame==="presec"?[[groups[0].left,.735,side*.67]]:[];
        for(const [i,y] of window.plantaCableado.floors.entries()){
          const a=[-1.08,y+level.rod,side*.67],b=[12.79,y+level.rod,side*.67];
          points.push(...(i===1?[b,a]:[a,b]));
        }
        if(opts.pasta)m.flow=points;
        if(travel)arrow(m,points,"#996720",[6,4]);
      }
    }else if((travel||opts.pasta)&&["general","fig72","inicio"].includes(frame)){
      const path=[[-19.35,7.51,0],[-19.35,5.59,0],[-18.7,4.52,0],[-18.7,3.58,0],[-16.34,3.58,0],[-16.34,2.19,0],[-15.2,1.48,.67],[-14.15,.735,.67]];
      if(frame!=="fig72")path.unshift([-26.12,6.4,0],[-26.12,.61,0],[-22.85,.61,0],[-22.85,5.52,0],[-22,5.52,0],[-22,.94,0],[-22.51,.94,0],[-22.51,7.51,0]);
      if(frame==="inicio"){if(opts.pasta)m.flow=path;if(travel)arrow(m,path,"#996720",[6,4]);return;}
      path.push([-1.23,.735,.67]);
      for(const [i,y] of window.plantaCableado.floors.entries()) {
        const a=[-1.08,y+level.rod,0.67],b=[12.79,y+level.rod,.67];
        path.push(...(i===1?[b,a]:[a,b]));
      }
      path.push([12.85,2.795,.67],[12.85,.735,.67],[rackStart,.735,.67]);
      if(frame==="general")path.push([rackStart+.41,.735,.67],[rackStart+.41,2.622,.67],[rackEnd-.41,2.622,.67],[rackEnd-.41,1.21,.67],[rackEnd+1.3,1.21,0],[rackEnd+4,.89,0]);
      if(opts.pasta)m.flow=frame==="general"?path.concat([[rackEnd+5.28,.98,0],[rackEnd+5.28,.98,-5.45],[rackEnd+18.21,.98,-5.45]]):path;
      if(travel)arrow(m,path,"#996720",[6,4]);
    }else if(travel&&frame==="corte"){
      arrow(m,[[rackEnd,1.21,0],[rackEnd+1.45,1.21,0],[rackEnd+2.35,.88,0],[rackEnd+4,.88,0]],"#996720",[5,4]);
    }else if(travel&&visible.length>1&&frame!=="clima"&&frame!=="empaque"){
      arrow(m,[[visible[0].left,.95,.283],[visible.at(-1).right,.95,.283]],"#996720",[5,4]);
    }
  }
  function home(frame,area) {
    if(frame==="hebras")return {center:[0,.36,0],span:[2.65,1.27],yaw:-1.16,pitch:.23};
    if(head.camera[frame])return head.camera[frame];
    if(frame==="empaque")return {center:[rackEnd+11.36,1,-2.15],span:[17.9,10],yaw:-.17,pitch:.81};
    if(frame==="general")return {center:[(rackEnd+19-28.4)/2,3.65,0],span:[rackEnd+52,25],yaw:-.19,pitch:.32};
    if(frame==="acumulado"||frame==="corte"){
      const include=frame==="corte"?4:0;
      return {center:[rackStart+7.5+include/2,2.74,0],span:[17.2+include,8.68],yaw:-.44,pitch:.18};
    }
    if(frame==="presec")return {center:[-.65,1.84,0],span:[29.3,10.6],yaw:-.34,pitch:.37};
    if(frame==="pre")return {center:[groups[0].cabinetX,1.08,0],span:[14.5,6.4],yaw:-.19,pitch:.63};
    if(frame==="air")return {center:[0,.493,0],span:[3.62,1.68],yaw:-1.419,pitch:.126};
    if(frame==="sec")return {center:[5.85,1.90,0],span:[16.1,6.6],yaw:-.31,pitch:.18};
    if(frame==="piso")return {center:[5.85,groups[Number(area)].base+.57,0],span:[15.4,5.9],yaw:-.155,pitch:1.04};
    const s=step(frame),bounds=scope(frame);
    const [a,b]=bounds?bounds.slice(2):[s.left,s.right];
    const tall=b<=-5.4;
    const climate=["pre","hu","en","clima"].includes(frame);
    const sectionHeight=climate?4.06+.20*(b-a):tall?4.78:3.95;
    return {center:[(a+b)/2,tall?1.42:climate?.82:1,0],span:[b-a+2.2,sectionHeight],yaw:climate?-.29:-.49,pitch:climate?.74:.39};
  }
  return {steps,blocks,step,scope,shown,viewGroups,groupStep,draw,home,chamberScale,rackLoads,rackPitch,defaultStock};
})();
