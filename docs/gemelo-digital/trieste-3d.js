"use strict";

// Coordenadas en metros. Las cotas están en las figuras 72 y 80. El interior
// de la prensa, los soportes y los recorridos de las tuberías son esquemáticos.
window.trieste3D=(()=>{
  const steel="#bac6c9",light="#dbe2e2",dark="#455d67",edge="#758d96",blue="#297978",gold="#d1a456";
  const view=(x,y,w,h,yaw=-.46,pitch=.32)=>({center:[x,y,0],span:[w,h],yaw,pitch});
  const camera={
    fig72:view(-.65,3.9,44,15,-.12,.22),inicio:view(-21.2,3.85,16.8,11.4,-.32,.21),
    cernido:view(-24.48,3.51,10.4,9.8),mezclado:view(-19.2,6.5,5.6,4.7),
    amasado:view(-18.1,4.55,4.4,3.1),prensa:view(-18.4,2.55,8,6.8),
    extrusion:view(-16.4,2.8,4.8,3.3,-.91,.23),extendido:view(-15.1,1.59,5.8,4.6,-.85,.28)
  };
  const tags={cernido:[-22,4.2,"Cernido"],mezclado:[-19.35,8,"Ciclón y mezclado"],
    amasado:[-18,4.8,"Amasado"],prensa:[-19.6,3.65,"PMP 218/2"],
    extrusion:[-16.35,3.67,"Matriz"],extendido:[-15,2.27,"Extendedora triple"]};
  function tag(m,s){
    const [x,y,title]=tags[s.id];
    m.label([x,y,0],"zona-"+s.id,title,s.id==="prensa"?-1:s.id==="extrusion"?1:0,dark);
  }
  function forming(m,id,opts){
    const box=(x,y,z,w,h,d,c=steel)=>m.box([x,y,z],[w,h,d],c);
    const roll=(x,y,z,r,d,c=dark)=>m.ring([x,y,z],[[-d/2,0],[-d/2,r],[d/2,r],[d/2,0]],c,20);
    function turn(x,z,profile,c=steel){
      m.loft(profile.map(([h,r])=>Array.from({length:28},(_,j)=>[x+r*Math.cos(j*Math.PI/14),h,z+r*Math.sin(j*Math.PI/14)])),c,.32);
    }
    function legs(x,y,w,d){
      for(const a of [-1,1])for(const s of [-1,1]){
        box(x+a*w/2,y/2,s*d/2,.12,y,.12,edge);
        box(x+a*w/2,.07,s*d/2,.24,.14,.24,dark);
      }
    }
    if(id==="cernido"){
      // Fig. 91. Trazado compacto para no confundir las longitudes de tubería con la huella de la sala.
      m.identify("silos",()=>{
        for(const x of [-27.25,-24.99]){
          legs(x,3.31,1.52,1.52);
          turn(x,0,[[2.08,.13],[2.29,.13],[3.29,1.02],[6.45,1.02],[6.67,.25],[6.69,0]]);
          for(const h of [3.28,5.23,6.36])turn(x,0,[[h,1.034],[h+.061,1.034]],edge);
          roll(x,2.04,0,.18,.54,blue);
          box(x,6.87,0,.14,.45,.14,dark);
        }
        box(-26.12,7.07,0,2.4,.14,.14,dark);
        box(-26.12,1.75,0,2.96,.43,.79,steel);
        box(-26.12,1.32,0,2.87,.36,.69,edge);
        for(let j=0;j<11;j++)box(-27.35+.245*j,1.31,.36,.13,.21,.035,light);
        roll(-25,.86,0,.27,.68,blue);
        box(-23.92,.6,0,2.23,.095,.095,blue);
        box(-22.85,3.05,0,.095,4.99,.095,blue);
        box(-22.45,5.52,0,.89,.095,.095,blue);
        turn(-22,0,[[4.3,.12],[4.6,.12],[5.27,.43],[5.77,.43],[5.77,.11],[6,.11]]);
        box(-22,5.99,-.88,.12,.12,1.82,edge);
        box(-22,3.31,-1.77,.12,5.44,.12,edge);
        box(-22,.32,-1.77,1.48,.64,.91,dark);
        for(const x of [-22.33,-21.67])roll(x,.76,-1.77,.36,.87,blue);
        if(opts.labels&&opts.frame!=="general")m.label([-26.12,7.12,0],"silos","Silos de sémola",0,dark);
      });
      legs(-22,2.25,1.7,1.7);
      box(-22,2.22,0,2.1,.2,2.1,dark);
      m.motion([4,.022,0,32],()=>{for(let j=0;j<6;j++)box(-22,2.45+.21*j,0,1.84,.175,1.8,j%2?steel:light);});
      turn(-22,0,[[3.6,.66],[4.03,.21],[4.43,.21],[4.43,0]]);
      turn(-22,0,[[.96,.17],[1.12,.17],[2.16,.8]]);
      box(-22.6,.91,0,1.47,.16,.16,edge);
      return;
    }
    if(id==="mezclado"){
      m.identify("ciclon",()=>{
        turn(-19.35,0,[[5.82,.13],[6.12,.13],[7.08,.49],[7.8,.49],[7.8,.14],[8,.14],[8,0]]);
        for(const y of [7.06,7.74])turn(-19.35,0,[[y,.51],[y+.044,.51]],edge);
        box(-19.97,7.55,-.34,1.34,.14,.14,blue);
        box(-18.65,7.9,0,1.4,.16,.16,edge);
        if(opts.frame==="inicio"||opts.frame==="general"){
          box(-21.58,7.55,-.34,1.86,.14,.14,blue);
          box(-22.51,4.26,-.34,.14,6.7,.14,blue);
        }
      });
      box(-19.15,5.36,0,2.7,.85,1.34);
      box(-19.15,5.8,0,2.73,.1,1.39,edge);
      for(let j=0;j<9;j++)box(-20.27+j*.28,5.39,.68,.14,.21,.04,blue);
      box(-18.21,6.18,-.32,.132,.81,.13,blue);
      box(-17.9,6.57,-.32,.71,.13,.13,blue);
      box(-18.7,4.86,0,.54,.25,.55,dark);
      return;
    }
    if(id==="amasado"){
      box(-18.05,4.45,0,2.23,.59,1.16);
      box(-18.05,4.76,0,2.16,.045,1.09,"#dbc494");
      for(let j=0;j<5;j++){
        const x=-18.92+j*.43;
        m.motion([1,x,4.66,j%2?3:-3],()=>{
          roll(x,4.66,0,.16,1.27,edge);
          box(x,4.66,.638,.247,.026,.009,light);
        });
      }
      box(-18.7,4.04,0,.49,.24,.52,dark);
      return;
    }
    if(id==="prensa"){
      legs(-18.62,3.14,3.65,3.71);
      box(-18.45,3.08,0,4.4,.22,4.5,edge);
      for(const s of [-1,1]){
        for(let j=0;j<6;j++)box(-20.52+j*.8,3.68,s*2.15,.052,1,.052,dark);
        for(const y of [3.69,4.17])box(-18.5,y,s*2.15,4.23,.05,.05,dark);
        for(const x of [-20.38,-17.91])box(x,4.07,s*.79,.1,1.85,.09,edge);
      }
      for(let i=0;i<13;i++)box(-20.4+i*.305,.123+i*.237,1.37,.33,.075,.77,steel);
      box(-19.78,3.59,0,1.38,.78,1.18,blue);
      for(let i=0;i<10;i++)box(-19.04+.249*i,3.56,0,.215,.74,.81,i%3?steel:edge);
      box(-19.86,2.05,1.89,1.11,1.5,.39,light);
      box(-19.86,2.37,2.1,.76,.51,.08,dark);
      return;
    }
    if(id==="extrusion"){
      box(-16.42,3.53,0,.88,.68,2.83,edge);
      box(-16.42,3.1,0,.79,.24,2.66);
      box(-16.42,2.945,0,.69,.09,2.51,dark);
      if(opts.pasta)m.motion([3,2.925,.92,4],()=>{
        for(let j=0;j<39;j++)box(-16.24,2.52,-1.14+j*.06,.032,.81,.026,gold);
      });
      return;
    }
    legs(-15.17,2.33,1.69,2.86);
    // Bastidor abierto para ver los tres rodillos y la caída de las hebras.
    for(const side of [-1,1])box(-15.17,2.3,side*1.43,1.81,.06,.07,edge);
    for(let j=0;j<3;j++){
      const x=-15.94+.61*j,y=2.03-.438*j;
      for(const side of [-1,1]){
        const z=side*1.43;
        box(-15.17,y-.09,z,1.69,.045,.05,steel);
        box(x,y-.02,z,.118,.138,.073,edge);
        roll(x,y,side*1.395,.035,.17,dark);
      }
      m.motion([1,x,y,-3],()=>{
        roll(x,y,0,.18,2.64,edge);
        box(x,y,1.325,.28,.032,.015,light);
      });
      if(opts.pasta)m.motion([3,y+.033,.78-j*.14,4],()=>{
        for(let k=0;k<25;k++)box(x+.16,y-.297,-1.08+k*.09,.032,.66,.031,gold);
      });
    }
    for(const side of [-1,1])box(-15.25,.61,side*1.2,2.18,.16,.14,dark);
    m.motion([2,.31,0,4],()=>{
      for(let j=0;j<6;j++){
        const cx=-15.91+j*.31;
        roll(cx,.735,0,.034,2.46);
        if(opts.pasta)for(let h=0;h<25;h++)for(const side of [-1,1])
          box(cx+side*.034,.455,-1.08+h*.09,.012,.56,.014,gold);
      }
    });
  }
  function divider(m,opts){
    m.identify("separador",()=>{
      for(const s of [-1,1]){
        m.box([-1.65,.71,s*1.31],[.94,1.38,.12],edge);
        m.box([-1.65,.697,s*1.09],[1,.057,.07],dark);
      }
      for(const x of [-2.03,-1.3]){
        m.box([x,1.08,0],[.12,.565,2.58],steel);
        m.box([x,.43,0],[.12,.09,2.58],blue);
      }
      m.box([-1.65,1.38,0],[1,.07,2.77],edge);
      if(opts.labels&&opts.frame==="pre")m.label([-1.65,1.37,0],"separador","Separación",0,blue);
    });
  }
  const notes={
    fig72:"40 m de largo · 4,5 m de ancho · 8 m de alto. Desde la prensa hasta el enfriador.",
    general:"40 m hasta el enfriador. Después se añaden el acumulador de 15 m y el conjunto de corte de 4 m.",
    inicio:"La envolvente de la línea mide 4,5 m de ancho y 8 m de alto. Las alturas individuales son aproximadas.",
    pre:"Presecador L.85G de 12 m. El módulo de separación queda fuera de esta medida.",
    presec:"Presecador de 12 m y secador TAS de 14 m. La longitud del separador se ha estimado.",
    sec:"Secador TAS de 14 × 2,5 m con tres pisos. La separación vertical es ilustrativa.",
    piso:"14 × 2,5 m por piso. La ubicación de los motores se propone para el gemelo.",
    hu:"Humidificador de 2,5 m de largo.",en:"Enfriador de 4 m de largo.",
    clima:"Humidificador de 2,5 m seguido del enfriador de 4 m.",
    acumulado:"Acumulador de 15 × 2,5 × 5,5 m. Seis niveles según la figura 80.",
    corte:"Acumulador de 15 × 2,5 × 5,5 m y conjunto de descañado y corte de 4 × 3,7 m."
  };
  function dimensions(m,frame,step,area){
    const ink="#126769",highlight="#234b70";
    function dim(id,a,b,label,axis,side=0,c=ink){
      m.mark("cotas",()=>{
      m.path([a,b],c,1.5);
      for(const p of [a,b])m.path([-.15,.15].map(v=>p.map((x,j)=>j===axis?x+v:x)),c,1.8);
      m.label(a.map((v,j)=>(v+b[j])/2),"zona-"+id,label,side,c);
      });
    }
    const all=frame==="general"||frame==="fig72";
    if(all)dim("fig72",[-20.65,8.65,0],[19.35,8.65,0],"40 m · prensa a enfriador",1,0,highlight);
    if(frame==="inicio"||frame==="fig72"){
      dim("inicio",[-20.65,0,-2.25],[-20.65,8,-2.25],"8 m",0,-.52);
      dim("inicio",[-18.45,3.08,-2.25],[-18.45,3.08,2.25],"4,5 m",0,.43);
    }
    for(const [id,name,y] of [["pre","12 m",2.97],["sec","14 m",4.01],["hu","2,5 m",1.92],["en","4 m",1.92],["acumulado","15 m",5.95]]){
      const dryer=id==="sec",rack=id==="acumulado";
      if(!(frame===id||all&&!rack||frame==="general"||rack&&frame==="corte"||
        dryer&&frame==="piso"||frame==="presec"&&(id==="pre"||dryer)||frame==="clima"&&["hu","en"].includes(id)))continue;
      const s=step(id),h=frame==="piso"?plantaCableado.floors[Number(area)-1]+1.22:y;
      dim(id,[s.left,h,0],[s.right,h,0],(frame==="fig72"||frame==="presec"||frame==="clima"?s.name+" · ":"")+name,1,id==="hu"?-.7:id==="en"?.7:0);
      if((dryer||rack)&&!all){
        dim(id,[s.right,h-.48,-1.25],[s.right,h-.48,1.25],"2,5 m",0,-.25);
        if(rack)dim(id,[s.left,0,0],[s.left,5.5,0],"5,5 m",0,.38);
      }
    }
    if(frame==="corte"||frame==="general"){
      const x=step("sierra").right;
      dim("corte",[x-4,2.2,0],[x,2.2,0],"4 m",1);
      if(frame==="corte")dim("corte",[x,.65,-1.85],[x,.65,1.85],"3,7 m",0);
    }
  }
  // Fig. 81. Un alimentador común y dos cintas de salida. Las posiciones no están acotadas.
  function packing(m,opts,x,step,draw){
    const detailed=opts.frame==="empaque";
    const box=(a,y,z,w,h,d,c)=>m.box([x+a,y,z],[w,h,d],c);
    const machine=(id,a,z,target=id)=>{
      const s=step(id);
      m.identify(target,()=>draw({...m,
        box:([u,v,w],...args)=>m.box([x+a+u-s.x,v,w+z],...args),
        ring:([u,v,w],...args)=>m.ring([x+a+u-s.x,v,w+z],...args)},s,opts));
    };
    const belt=(a,b,z,d)=>{
      box((a+b)/2,.69,(z+d)/2,Math.abs(b-a)+.52,.16,Math.abs(d-z)+.52,edge);
      for(const [u,v] of [[a,z],[b,d]])box(u,.31,v,.1,.62,.38,dark);
    };
    const tag=(a,z,id,t,y=2.22)=>{if(detailed&&opts.labels)m.label([x+a,y,z],id,t,0,dark);};
    m.identify("envasado",()=>{
      belt(.25,8.43,0,0);
      m.motion([2,.31,0,14],()=>{for(let j=0;j<27;j++)box(.31+j*.31,.819,0,.19,.12,.49,light);});
      for(let j=0;j<4;j++){
        const a=1.28+1.66*j;
        machine("envasado",a,0);
        belt(a,a,-.36,j===0?-5.45:-3.18);
        box(a,1.85,.67,.31,.1,.08,j===3?"#c99342":blue);
      }
      machine("envasado",8.43,0,"cpl5");
      box(8.43,.8,.99,1.05,.11,.92,edge);
      box(8.43,.99,.99,.71,.28,.44,"#d6ba85");
      tag(3.65,0,"envasado","4 CPL 85 · 3 activas");
      tag(8.43,0,"cpl5","5 kg · manual");
    });
    for(const [j,z] of [-5.45,-3.18].entries()){
      m.identify("fardo",()=>{
        belt(j?2.94:1.28,j?10.2:12.05,z,z);
        if(j){belt(10.2,10.2,z,-.73);belt(10.2,11.85,-.73,-.73);}
      });
      machine("presion",6.98,z);
      machine("metal",7.92,z);
      machine("peso",8.89,z);
      machine("fardo",11.87,j?-.73:z,j?"cajas":"fardo");
      machine("revision",12.98,j?-.73:z);
      machine("paleta",14.21,j?-.73:z);
      if(opts.travel)opts.arrow(m,[[x+.32,.98,0],[x+1.28+j*1.66,.98,0],[x+1.28+j*1.66,.98,z],[x+10.2,.98,z],[x+10.2,.98,j?-.73:z],[x+14,.98,j?-.73:z]],"#996720",[5,4]);
    }
    tag(8.16,-5.45,"metal","Metal y peso",1.52);
    tag(11.87,-5.45,"fardo","Termorretráctil");
    tag(11.87,-.73,"cajas","Encajado");
  }
  return {camera,tag,forming,divider,dimensions,notes,packing};
})();
