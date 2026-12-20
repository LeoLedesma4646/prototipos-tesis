"use strict";

window.recorrido3D=(()=>{
  const {groups,byId}=window.plantaCableado;
  const hu=groups.find(g=>g.area==="hu"),en=groups.find(g=>g.area==="en");
  const rackStart=en.right+.15,rackEnd=rackStart+15;
  const shift=rackEnd+4-11.33;
  const inlet=groups[0].left+5.35;
  const blocks=[
    ["inicio","Preparación y formado",-11.2+inlet,-5.43+inlet],
    ["pre","Presecado",groups[0].left,groups[0].right],
    ["sec","Secador",-1.15,4.45],
    ["clima","Humidificado y enfriado",hu.left,en.right],
    ["corte","Acumulado y corte",rackStart,rackEnd+4],
    ["empaque","Envasado y despacho",11.4+shift,18.67+shift],
  ];
  // El DOP contiene 19 etapas. El SIPOC también muestra el acumulado de cañas.
  const steps=[
    ["cernido","Cernido",-11.2,-10.22,"La harina fortificada pasa por el tamiz antes de la mezcla."],
    ["mezclado","Dosificación y mezclado",-10.22,-9.18,"Se dosifican harina y agua para formar una mezcla uniforme."],
    ["amasado","Amasado",-9.18,-8.15,"El amasado da cohesión a la mezcla que entra en la prensa."],
    ["prensa","Prensado",-8.15,-7.17,"El tornillo de la prensa comprime la masa y alimenta la matriz."],
    ["extrusion","Extrusión y trafilado",-7.17,-6.48,"La matriz forma los hilos de pasta larga."],
    ["extendido","Extendido",-6.48,-5.43,"La extendedora cuelga la pasta en cañas y separa las puntillas."],
    ["pre","Presecado",groups[0].left,groups[0].right,"Cinco zonas con dos MV2 y dos MV2/3 en cada una. El aire caliente retira humedad superficial antes de la cámara principal."],
    ["sec","Secado",-1.15,4.45,"En cada piso hay cuatro pares de motores. Cada par ocupa el ancho de la cámara y mueve cuatro turbinas sobre dos bandas de pasta."],
    ["hu","Humidificado",hu.left,hu.right,"El aire recircula sobre las cañas. Dos motores y la distribución de las boquillas son propuestas por validar."],
    ["en","Enfriado",en.left,en.right,"Cuatro conjuntos impulsan el aire a través de baterías frías antes de descargar las cañas al acumulador."],
    ["acumulado","Acumulador de cañas",rackStart,rackEnd,"Seis niveles independientes según la figura 80. La carga y descarga se realizan en extremos opuestos. La ocupación representada es ilustrativa."],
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
    if(i<6){left+=inlet;right+=inlet;}
    if(i>=13){left+=shift;right+=shift;}
    return {id,name,left,right,detail,index:i+1,x:(left+right)/2,width:right-left};
  });
  const step=id=>steps.find(item=>item.id===id);
  const scope=id=>blocks.find(b=>b[0]===id);
  const groupStep=g=>g.key.startsWith("S")?"sec":g.area;
  const shown=(frame,id)=>frame==="general"||frame===id||frame==="piso"&&id==="sec"||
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
  // Trieste, figura 80. Dimensiones propias del bastidor. Cada carro atiende un nivel.
  function rack(m,s,opts){
    const {left:a,right:b,x}=s, detailed=opts.frame!=="general";
    const box=(x,y,z,w,h,d,c=rail)=>m.box([x,y,z],[w,h,d],c);
    const lift="#277f82", bronze="#ab7038";
    const levels=Array.from({length:6},(_,j)=>.89+j*.866);
    const guides=[a+.41,b-.41];
    for(const side of [-1,1]){
      const z=side*1.22;
      for(let j=0;j<=5;j++){
        const px=a+.10+j*2.96;
        box(px,2.77,z,.14,5.41,.11,edge);
        box(px,.065,z,.32,.13,.26,dark);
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
        const qty=[12,22,17,9,19,6][j];
        const step=detailed?1:2;
        if(opts.pasta)for(let k=0;k<qty;k+=step){
          const px=b-.92-.578*k;
          box(px,y+.014,0,.056,.048,2.38,edge);
          // Haces de hilos en vez de una caña por cada posición de la planta.
          for(const side of [-1,1]){
            const n=detailed?5:1;
            for(let u=0;u<n;u++)box(px,y-.335,side*(.061+(u+.5)*.995/n),.056,.638,.915/n,(u+k)%2?straw:gold);
          }
        }
        box(b-.78,y-.15,1.255,.245,.179,.14,dark);
        box(b-.78,y-.15,1.332,.165,.082,.02,j===2?lift:steel);
      });
      if(opts.labels&&opts.frame==="acumulado")m.label([b-.8,y,1.3],"banco-"+(j+1),"N"+(j+1),j%2?-.81:1.05,slate);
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
    if(opts.travel&&opts.frame!=="general")opts.arrow(m,[[a,.735,0],[guides[0],.735,0],[guides[0],levels[2],0],[guides[1],levels[2],0],[guides[1],1.21,0],[b,1.21,0]],"#96611a",[6,4]);
  }
  function drawStage(m,s,opts){
    if(s.id==="acumulado"){rack(m,s,opts);return;}
    const {x,id,width:w}=s;
    const b=(a,y,z,l,h,d,c=steel)=>m.box([x+a,y,z],[l,h,d],c);
    const cyl=(a,y,z,r,d,c=steel)=>m.ring([x+a,y,z],[[-d/2,0],[-d/2,r],[d/2,r],[d/2,0]],c,32,.4);
    const upright=(a,y,z,profile,c)=>m.loft(profile.map(([dy,r])=>Array.from({length:24},(_,i)=>[x+a+r*Math.cos(i*tau/24),y+dy,z+r*Math.sin(i*tau/24)])),c,.4);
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
    if(id==="cernido"){
      stand(.73);
      upright(0,.75,0,[[0,.10],[.35,.10],[.67,.417],[1.67,.417],[1.8,.16],[1.81,0]],steel);
      for(const y of [1.49,1.75,2.36])upright(0,y,0,[[0,.433],[.047,.433]],rail);
      b(0,2.685,0,.193,.28,.19,rail);b(.20,2.79,0,.54,.115,.13,edge);
      b(.26,1.03,0,.52,.16,.16,steel);panel(0,1,.77);
    }else if(id==="mezclado"||id==="amasado"){
      stand(.83);
      b(0,1.13,0,w-.075,.53,1.34,steel);
      b(0,1.40,0,w-.158,.04,1.21,flour);
      for(const a of [-1,1]){
        b(a*(w/2-.054),1.46,0,.042,.23,1.39,edge);
        cyl(a*.218,1.4,0,.045,1.45,rail);
        for(let z=-.5;z<=.51;z+=.24)b(a*.218,1.43,z,.22,.14,.056,rail);
      }
      cyl(0,1.12,.774,.16,.24,rail);
      if(id==="mezclado"){
        for(const a of [-.22,.22]) upright(a,1.67,0,[[0,.067],[.26,.067],[.47,.21],[.77,.21],[.79,0]],steel);
        b(0,1.66,0,.76,.09,.24,rail);
        for(const z of [-.5,.5])b(0,1.71,z,.084,.72,.072,edge);
      }
    }else if(id==="prensa"){
      stand(.8);
      b(0,1.14,0,w-.04,.53,.78,rail);
      upright(-.14,1.35,0,[[0,.13],[.22,.13],[.48,.332],[.57,.332],[.57,.28]],light);
      for(let i=-.42;i<.49;i+=.145)b(i,1.145,0,.074,.621,.91,steel);
      panel(.09,1.09,.541);
    }else if(id==="extrusion"||id==="extendido"){
      stand(.37,2.52);
      for(const z of [-1.19,1.19]){
        b(0,1.05,z,w-.047,1.36,.14,steel);panel(0,1.26,z+.085);
      }
      if(id==="extrusion"){
        b(0,1.628,0,w-.03,.38,2.42,edge);
        b(0,1.399,0,w-.088,.095,2.26,dark);
        for(let i=-1.05;i<1.07;i+=.052)b(.165,1.014,i,.035,.72,.021,gold);
      } else {
        for(const a of [-.28,.28])cyl(a,1.585,0,.137,2.31,edge);
        for(const y of [.56,.92])cyl(.07,y,0,.092,2.26,rail);
        for(const a of [-.33,-.14,.06,.26,.45])curtain(m,x+a,1.24,0,2.17,.61,14);
        b(0,.435,0,w-.089,.062,2.22,flour);
      }
    }else if(id==="peinado"||id==="sierra"){
      stand(.39,2.61);
      for(const z of [-1.237,1.237]){
        b(0,1.28,z,w,.091,.08,rail);
        for(const a of [-1,1])b(a*(w/2-.103),.859,z,.06,.915,.062,edge);
      }
      if(id==="peinado"){
        for(let a=-.65;a<.79;a+=.215)curtain(m,x+a,1.21,0,2.30,.62,17);
        b(0,1.49,0,.123,.106,2.53,rail);
        for(let i=-1;i<=1;i+=.095)b(0,1.221,i,.031,.48,.038,edge);
      }else{
        b(0,.687,0,w,.12,2.36,rail);
        for(let a=-.96;a<1.08;a+=.15)b(a,.774,0,.08,.05,2.18,edge);
        for(const z of [-.95,-.46,0,.46,.95]){cyl(-.122,1.03,z,.24,.043,steel);cyl(-.122,1.03,z,.065,.09,dark);}
        cyl(-.122,1.03,0,.039,2.62,rail);
        b(.24,.81,0,.331,.105,2.09,gold);
        b(-.127,1.32,0,.465,.105,2.322,edge);
      }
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
      if(["fardo","revision"].includes(id))for(const z of [-.185,.185])for(const y of [.851,.975])packageAt(.08,y,z,.55,.335);
      else packageAt(.106,.889,0);
      if(id==="envasado")b(-.545,.871,0,.268,.14,.59,gold);
    }
  }
  function curtain(m,x,y,z,width,length,count) {
    m.box([x,y,z],[.034,.035,width+.079],rail);
    for(let j=0;j<count;j++){
      const p=z+width*((j+.5)/count-.5);
      m.box([x,y-length/2-.015,p],[.027,length,width*.62/count],j%3?straw:gold);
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
    const portX=outlet.x*chamberScale,portZ=window.conjuntoSecador.fanDepth(outlet.depth,area==="pre")*chamberScale;
    const mouth=level.axis+outlet.y*chamberScale;
    const roof=mouth-.023;
    const width=w-.009,hole=.107,depth=area==="pre"?.151:.215;
    const center=Math.abs(f.z),ports=g.paired?[center-portZ,center+portZ]:[portZ];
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
    if(!opts.open||area==="pre")m.mark("retorno",deflect);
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
        curtain(m,ax,base+level.rod,side*.643,.96,level.pasta,detail?18:8);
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
        m.path([[x,y+.908,1.42],[x,y+.956,1.42],[x,y+.956,cz],[cx+s*.087,y+.956,cz],[cx+s*.087,y+.81,cz]],teal,1.98);
        if(opts.labels&&opts.frame===g.area)
          m.label([x,y+.916,1.43],control,s<0?"T y HR · Entrada":"T y HR · Salida",s*.45,teal);
      }
      if(g.area==="hu")m.path([[cx-.17,y+.475,cz],[cx-.17,y+.307,cz],[g.left+.065,y+.307,cz],[g.left+.065,y+.595,cz]],teal,1.85);
      else{
        b(g.left+.076,.48,1.598,.113,.119,.108,blue);
        b(g.left+.076,.48,1.39,.033,.033,.432,blue);
        m.path([[cx-.17,y+.475,cz],[g.left+.076,y+.475,cz]],teal,1.85);
      }
    }));
  }
  function chamber(m,g,opts){
    const {left,right,base:y,area,fans}=g;
    const x=(left+right)/2,w=right-left,id=groupStep(g),dry=id==="sec";
    const isWhole=opts.frame==="general",cut=opts.frame==="air";
    const full=cut||opts.frame==="piso"||opts.frame===id&&!dry||["hu","en"].includes(area)&&opts.frame==="clima";
    const b=(a,h,z,l,t,d,c=steel)=>m.box([a,y+h,z],[l,t,d],c);
    const columns=cut?1:dry?g.stations:area==="pre"?5:Math.max(2,Math.ceil(w/1.5));
    const step=w/columns,pitch=g.stations>1?(w-(area==="pre"?0:.25))/g.stations:w;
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
          if(area==="hu"&&["general","clima"].includes(opts.frame))
            for(const z of [-1.158,-.128,.128,1.158])b((en.left+right)/2,level.rod-.032,z,en.left-right,.03,.037,rail);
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
    const offset=Math.abs(f.z);
    if(opts.labels)for(const motor of section.fans)
      m.label([0,.908,motor.z],motor.id,g.paired?motor.id:"Motor central",0,slate);
    for(const s of [1,-1]){
      const p=(h,z)=>[xp,h,s*z],hole=window.conjuntoSecador.fanDepth(outlet.depth,g.area==="pre")*chamberScale;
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
          arrow([p(.663,1.359),p(level.axis,1.359),[0,level.axis,(offset+.372)*s]],back,[5,4]);
          if(g.paired){
            arrow([p(opts.pasta?.129:.421,offset-hole),p(.059,offset-hole),p(.059,.039),p(.645,.039)],back,[5,4]);
            arrow([p(.66,.039),p(level.axis,.039),[0,level.axis,s*(offset-.372)]],back,[5,4]);
          }
        });
      }
    }
  }
  function draw(m,opts){
    const {frame,area,labels,travel,arrow}=opts;
    if(frame==="air"){thermal(m,opts);return;}
    const visible=steps.filter(s=>shown(frame,s.id));
    for(const s of visible){
      if(["sec","pre","hu","en"].includes(s.id))continue;
      m.identify(s.id,()=>drawStage(m,s,opts));
      if(labels&&frame!=="general"&&visible.length>1) {
        const height={cernido:2.78,mezclado:2.42,amasado:1.57,prensa:1.84,extrusion:1.82,extendido:1.82,
          acumulado:5.52,peinado:1.55,sierra:1.39,envasado:2.29,presion:1.49,metal:1.49,peso:1.53,fardo:2.29,revision:1.55,paleta:1.50}[s.id];
        const name={mezclado:"Mezclado",extrusion:"Extrusión",presion:"Presión",metal:"Metal",peso:"Peso",revision:"Revisión"}[s.id]||s.name;
        m.label([s.x,height,0],s.id,name,0,slate);
      }
    }
    for(const g of viewGroups(frame,area))chamber(m,g,opts);
    if(labels&&frame==="general"){
      const names=["Formado","Presecado","Secador · 3 pisos","","Acumulador","Empaque"];
      blocks.forEach(([id,,a,b],i)=>{
        if(id==="clima"){
          m.label([hu.cabinetX,2.23,0],"zona-hu","Humidificado",-.42,slate);
          m.label([en.cabinetX,2.07,0],"zona-en","Enfriado",.38,slate);
          return;
        }
        m.label([id==="corte"?rackStart+7.5:(a+b)/2,[1.81,1.38,3.49,1.39,5.49,1.81][i],0],"zona-"+id,names[i],0,slate);
      });
    }else if(labels&&frame==="clima"){
      m.label([hu.cabinetX,1.36,-1.12],"zona-hu","Humidificado",-.32,"#1f726a");
      m.label([en.cabinetX,1.36,-1.12],"zona-en","Enfriado",.32,"#466f90");
    }else if(labels&&["hu","en"].includes(frame)){
      for(const f of (frame==="hu"?hu:en).fans)m.label([f.x,f.y+.132,f.z],f.id,f.id,0,slate);
    }
    if(travel&&frame==="sec"){
      for(const side of [-1,1]){
        const points=[];
        for(const [i,y] of window.plantaCableado.floors.entries()){
          const a=[-1.08,y+level.rod,side*.67],b=[4.39,y+level.rod,side*.67];
          points.push(...(i===1?[b,a]:[a,b]));
        }
        arrow(m,points,"#996720",[6,4]);
      }
    }else if(travel&&frame==="general"){
      const path=[[-10.69+inlet,2.45,0],[-10.69+inlet,1.25,0],[groups[0].left-.07,.735,.67],[-1.23,.735,.67]];
      for(const [i,y] of window.plantaCableado.floors.entries()) {
        const a=[-1.08,y+level.rod,0.67],b=[4.39,y+level.rod,.67];
        path.push(...(i===1?[b,a]:[a,b]));
      }
      path.push([4.573,2.795,.67],[4.573,.735,.67],[rackStart+.41,.735,.67],[rackStart+.41,2.622,.67],[rackEnd-.41,2.622,.67],[rackEnd-.41,1.21,.67],[rackEnd+1.3,1.21,0],[10.83+shift,.89,0],[17.82+shift,.89,0]);
      arrow(m,path,"#996720",[6,4]);
    }else if(travel&&frame==="corte"){
      arrow(m,[[rackEnd,1.21,0],[rackEnd+1.45,1.21,0],[rackEnd+2.35,.88,0],[rackEnd+4,.88,0]],"#996720",[5,4]);
    }else if(travel&&visible.length>1&&frame!=="clima"){
      arrow(m,[[visible[0].left,.95,.283],[visible.at(-1).right,.95,.283]],"#996720",[5,4]);
    }
  }
  function home(frame,area) {
    if(frame==="general")return {center:[3.735+(shift+inlet)/2,2.47,0],span:[31.4+shift-inlet,10.9+(shift-inlet)*.16],yaw:-.28,pitch:.36};
    if(frame==="acumulado"||frame==="corte"){
      const include=frame==="corte"?4:0;
      return {center:[rackStart+7.5+include/2,2.74,0],span:[16.84+include,8.98],yaw:-.35,pitch:.265};
    }
    if(frame==="pre")return {center:[groups[0].cabinetX,1.08,0],span:[8.52,4.84],yaw:-.19,pitch:.63};
    if(frame==="air")return {center:[0,.493,0],span:[3.62,1.68],yaw:-1.419,pitch:.126};
    if(frame==="sec")return {center:[1.65,1.90,0],span:[7.89,4.56],yaw:-.59,pitch:.074};
    if(frame==="piso")return {center:[1.65,groups[Number(area)].base+.57,0],span:[6.93,4.67],yaw:-.155,pitch:1.04};
    const s=step(frame),bounds=scope(frame);
    const [a,b]=bounds?bounds.slice(2):[s.left,s.right];
    const tall=b<=-5.4;
    const climate=["pre","hu","en","clima"].includes(frame);
    const sectionHeight=climate?4.06+.20*(b-a):tall?4.78:3.95;
    return {center:[(a+b)/2,tall?1.42:climate?.82:1,0],span:[b-a+2.2,sectionHeight],yaw:climate?-.29:-.49,pitch:climate?.74:.39};
  }
  return {steps,blocks,step,scope,shown,viewGroups,groupStep,draw,home,chamberScale};
})();
