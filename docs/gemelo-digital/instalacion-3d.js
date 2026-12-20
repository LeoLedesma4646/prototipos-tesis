"use strict";

globalThis.instalacion3D=(()=>{
  const net=globalThis.redBanner;
  const colors={iol:"#087a74",eth:"#305da0",dc:"#ae601e",cloud:"#62588c",steel:"#a5b1b7",dark:"#334851"};
  const layers={red:"Red completa",cables:"Solo cables",iol:"Ramales IO-Link",ethernet:"Ethernet",dc:"Alimentación de 24 V",
    sensores:"Sensores",maestros:"Maestros IO-Link",postes:"Tótems y gabinete",salida:"Pasarela y nube",ruta:"Ruta de un motor"};
  const control=[-1.45,1.02,2.18];
  // Metros. Las caras posteriores de los equipos DIN coinciden con el carril.
  const ps=[-1.55,.91,2.1665],gw=[-1.36,1.15,2.212];
  const modem=[-1.82,1.48,2.22],remote=[-1.89,2.12,2.17];
  const portX=i=>-.0375+((i-1)%4)*.025;
  const portY=i=>i>4?.04555:-.04555;
  const onFloor=(frame,area,m)=>frame!=="piso"||+area===m.floor;
  const plus=(p,d)=>p.map((v,i)=>v+d[i]);
  function subset(plan,frame,area,motor,layer){
    const inView=p=>frame==="general"||frame==="presec"&&(!p.area||p.area==="pre")||frame==="clima"&&["hu","en"].includes(p.area)||
      frame===p.area||
      !p.area&&(frame==="sec"||frame==="piso"&&p.floor===+area);
    const points=plan.ports.filter(p=>inView(p)&&(layer!=="ruta"||p.motor===motor));
    const modules=plan.masters.filter(m=>points.some(p=>p.master===m.id));
    const links=[...new Set(modules.flatMap(m=>net.routeFor(plan,m.id)))];
    const chain=plan.masters.filter(m=>links.includes(m.network));
    return {modules,chain,points,links};
  }
  function home(plan,frame,area,motor,layer,isolated){
    const {chain,modules,points}=subset(plan,frame,area,motor,layer);
    const floor=frame==="piso"||modules.length===1;
    const fit=(center,x,y,yaw=-.36,pitch=.31)=>({center,span:[x,y],yaw,pitch});
    if(isolated&&layer==="salida")return fit([-1.66,1.62,2.19],1.43,1.63,-.28,.21);
    if(isolated&&layer==="maestros"&&modules.length===1){
      const m=modules[0];
      return fit([m.x,m.y,m.z],.278,.232,-.28,.17);
    }
    if(plan.extra&&modules.some(m=>m.zone)){
      if(!isolated)return globalThis.recorrido3D.home(frame,area);
      const close=["iol","sensores","maestros"].includes(layer);
      const xs=[...points.map(p=>p.fan.x),...modules.map(m=>m.x)];
      if(!close)xs.push(-2.55);
      const a=Math.min(...xs),b=Math.max(...xs);
      return fit([(a+b)/2,close?1.49:1.76,1.08],Math.max(b-a+2.35,4.6),close?4.26:5.71,-.19,close?.62:.34);
    }
    if(isolated&&layer==="maestros"&&modules.length){
      return fit([5.85,(modules[0].y+modules.at(-1).y)/2,2.03],
        modules.some(m=>m.bank===1)?9.5:2, floor?1.48:3.74,-.19,.17);
    }
    if(isolated&&layer==="sensores"&&points.length){
      const middle=points[0].fan;
      if(net.pilotMode(plan.cfg.profile))return fit([middle.x,middle.y+.077,middle.z],.39,.25,-1.12,.51);
      return fit([5.85,floor?middle.y+.06:1.95,0],14.5,floor?2.54:4.18,-.21,floor?.79:.26);
    }
    if(isolated&&["dc","ethernet","postes"].includes(layer))
      return fit([4.12,1.82,2.01],14.75,4.24,-.31,.205);
    if(isolated&&layer==="iol"&&modules.length)
      return fit([5.85,floor?modules[0].y+.12:2.16,.61],14.75,floor?3.92:4.95,-.36,floor?.78:.40);
    if(isolated&&layer==="red"&&modules.length===1&&points.length<=2){
      const end=Math.max(modules[0].x,...points.map(p=>p.fan.x));
      return fit([(end-2.5)/2,1.76,1],end+4.4,5.05,-.30,.31);
    }
    if(isolated&&layer==="ruta"&&points.length){
      const max=Math.max(...points.map(p=>p.fan.x),...chain.map(m=>m.x));
      return fit([(max-2.38)/2,1.92,.92],max+4.03,4.98,-.29,.29);
    }
    if(frame==="general"&&!isolated)return globalThis.recorrido3D.home(frame,area);
    return fit([5.1,1.82,isolated?1.02:.58],17.55,isolated?4.89:5.98,-.39,.30);
  }
  function draw(m,plan,{frame,area,motor,layer="",labels=true,isolated=false}){
    const {modules,points,chain,links}=subset(plan,frame,area,motor,layer);
    const whole=!Object.hasOwn(layers,layer)||layer==="red"||layer==="ruta";
    const enable=key=>whole||layer===key||layer==="cables"&&["iol","dc","ethernet"].includes(key);
    const reveal=(key,id,fn)=>{if(enable(key))m.mark(key,()=>m.identify(id,fn));};
    const tag=(p,id,title,side=0,color=colors.dark)=>{if(labels)m.label(p,id,title,side,color);};
    const cube=(p,s,c)=>m.box(p,s,c);
    const disc=(p,r,l,c,n=12)=>m.ring(p,[[0,0],[0,r],[l,r],[l,0]],c,n);
    const line=(path,id,kind,color,width=2.1)=>{
      if(!enable(kind))return;
      m.mark(kind,()=>m.identify(id,()=>{
        m.path(path,color,width,[],5);
        // El sólido se puede seleccionar también con el visor WebGL.
        for(let i=1;i<path.length;i++){
          const p=path[i-1],q=path[i],s=q.map((v,a)=>Math.abs(v-p[a]));
          if(s.filter(a=>a>.00001).length===1){
            cube(p.map((v,a)=>(v+q[a])/2),s.map(v=>v||(kind==="iol"?.0048:.006)),color);
          }
        }
      }));
    };
    const wire=(p,q,y,z)=>[p,[p[0],p[1],z],[p[0],y,z],[q[0],y,z],[q[0],q[1],z],q];
    const mounted=chain.length?chain:modules;
    const focusModules=layer==="maestros"?modules:mounted;
    for(const a of focusModules){
      const orig=[a.x,a.y,a.z],from=d=>plus(orig,d);
      const active=modules.includes(a);
      const stem="TO-"+a.id.slice(3);
      if(active)reveal("postes",stem,()=>{
        const length=a.zone?a.y+.115:.69;
        cube(from([0,.115-length/2,-.036]),[.04,length,.04],"#88999f");
        cube(from([0,.123-length,-.036]),[.165,.016,.135],"#697d82");
        cube(from([0,0,-.012]),[.224,.175,.008],"#bbc6c8");
        cube(from([0,.115,.013]),[.235,.006,.117],"#819296");
        if(layer==="postes")tag(from([0,.115,.034]),stem,"Soporte · "+(a.zone||"P"+a.floor),.6);
      });
      reveal("maestros",a.id,()=>{
        // DXMR110-8K, plano Banner p. 9. Espesor aproximado de 16 mm.
        cube(from([0,0,-.0015]),[.11,.06,.013],"#273a43");
        cube(from([0,0,.00575]),[.102,.053,.0015],"#495c62");
        cube(from([0,.006,.00725]),[.024,.009,.0015],"#e9b138");
        cube(from([0,-.006,.00725]),[.024,.009,.0015],"#192c32");
        for(const side of [-1,1]){
          disc(from([.02*side,0,.0065]),.0045,.001,"#bac4ca",16);
          disc(from([.02*side,0,.0075]),.00225,.0005,"#1b2a33",12);
        }
        for(let i=1;i<=8;i++){
          const up=i>4?1:-1,x=portX(i);
          cube(from([x,.035*up,0]),[.013,.01,.013],"#68777c");
          cube(from([x,.042*up,0]),[.015,.004,.015],"#b5bfc0");
          const mapped=a.ports.find(p=>p.port===i);
          const occupied=!!mapped;
          if(layer==="maestros"&&isolated&&labels&&focusModules.length===1){
            m.pin(from([x,.056*up,.007]),mapped?"VT-"+mapped.uid:a.id,String(i),mapped?colors.iol:"#859095");
          }
          cube(from([x,.044775*up,0]),[.012,.00155,.012],occupied?colors.iol:"#25363d");
          disc(from([x,.021*up,.0065]),.0016,.0015,occupied?"#86cfac":"#839097",8);
        }
        for(const side of [-1,1])for(const dy of [-.0125,.0125]){
          cube(from([.061*side,dy,0]),[.012,.012,.012],"#87969a");
          cube(from([.06975*side,dy,0]),[.0055,.014,.014],side>0?colors.eth:colors.dc);
        }
        if(!(layer==="maestros"&&isolated&&focusModules.length===1))tag(from([0,.058,.01]),a.id,a.id+(active?" · "+a.ports.length+"/8":" · tránsito"),.68);
      });
    }
    for(const row of points){
      const a=modules.find(item=>item.id===row.master);
      const {fan,uid,side,port}=row,sign=side==="I"?1:-1;
      const origin=plus([fan.x,fan.y,fan.z],globalThis.conjuntoSecador.mount(sign).map(u=>u*globalThis.plantaCableado.level.scale));
      const sid="VT-"+uid,cid="IO-"+uid;
      const selected=motor===fan.id;
      reveal("sensores",sid,()=>{

        // QM30VT3-KQP de aluminio. Mismo volumen en vistas generales y aisladas.
        cube(plus(origin,[0,.005,0]),[.03,.01,.03],"#273d42");
        cube(plus(origin,[0,.0115,0]),[.03,.003,.03],selected?"#c58c2b":colors.iol);
        cube(plus(origin,[0,.013125,0]),[.019,.00025,.012],"#dadcd4");
        for(const dx of [-.0127,.0127])for(const dz of [-.0127,.0127])
          cube(plus(origin,[dx,.0127,dz]),[.0027,.001,.0027],"#bfc9c7");
        const hint=net.pilotMode(plan.cfg.profile)&&isolated||layer==="sensores"||layer==="ruta"||frame==="piso"&&selected;
        if(hint&&(row.side==="I"||layer==="ruta"||net.pilotMode(plan.cfg.profile)))
          tag(origin,sid,row.motor+(layer==="ruta"||net.pilotMode(plan.cfg.profile)?" · "+side:""),sign*(net.pilotMode(plan.cfg.profile)?.94:.2),colors.iol);
      });
      const pinx=a.x+portX(port);
      const pin=[pinx,a.y+portY(port),a.z];
      const height=fan.y+.153+.004*(port-1);
      const breakout=a.x+(port-4)*.055;
      const x=origin[0]+.065+sign*.017;
      // Ramales independientes por encima de las máquinas. Pasamuros de servicio agrupado.
      const start=plus(origin,[.015,.0066,0]),exit=pin[1]+Math.sign(portY(port))*.046;
      const route=[start,[x,start[1],origin[2]],[x,height,origin[2]],
        [breakout,height,origin[2]],[breakout,height,1.72],[pinx,height,1.72],
        [pinx,height,2.062],[pinx,exit,2.062],[pinx,exit,a.z],pin];

      const tint=row.state!=="ok"?"#b34332":selected?"#00665d":["#387f77","#398b82","#549990"][(port-1)%3];
      line(route,cid,"iol",tint,selected?2.9:1.66);
      if(enable("iol")&&layer==="iol"&&labels&&selected)m.mark("iol",()=>m.label(origin,cid,row.motor+" · P"+port,sign*.32,colors.iol));
    }
    // El gabinete contiene la distribución de 24 V y la salida Ethernet de la instrumentación.
    reveal("postes","BM-OT",()=>{
      const b=(d,s,c)=>cube(plus(control,d),s,c);
      b([0,-.65,0],[.075,.74,.075],"#71858a");
      b([0,-1.005,0],[.35,.03,.31],"#4e686c");
      b([0,0,-.098],[.5,.60,.016],"#b8c4c6");
      for(const sign of [-1,1]){
        b([.244*sign,0,.019],[.012,.6,.25],"#87999d");
        b([0,.294*sign,.019],[.5,.012,.25],"#758b91");
      }
      for(const dy of [-.11,.13])b([0,dy,-.079],[.45,.035,.022],"#667c82");
      tag(plus(control,[0,.3,.03]),"BM-OT","Gabinete IoT",-.61);
    });
    const device=(key,id,o,w,h,d,c)=>{
      reveal(key,id,()=>{
        cube(plus(o,[0,0,-(d+.002)/2]),[w,h,d-.002],c);
        cube(plus(o,[0,0,-.0015]),[w*.93,h*.9,.001],"#d1d9d9");
        for(let i=0;i<5;i++)cube(plus(o,[(i-2)*w*.134,.38*h,-.0005]),[w*.074,.004,.001],"#516568");
        cube(plus(o,[0,-.32*h,-.0005]),[w*.71,.005,.001],id==="PS-24"?colors.dc:colors.eth);
      });
    };
    device("postes","PS-24",ps,.07,.09,.0545,"#7f8989");
    const fuse=i=>[-1.46+i*.007,.91,2.1676];
    reveal("postes","F-24",()=>{
      for(let i=0;i<plan.masters.length;i++){
        const p=fuse(i);
        cube(plus(p,[0,0,-.0288]),[.0062,.1058,.0536],"#788891");
        cube(plus(p,[0,.018,-.001]),[.005,.012,.002],"#b27639");
      }
    });
    const wide=plan.switchPorts>8,sw=[-1.55,1.15,2.112+(wide?.109:.087)];
    const cols=wide?4:2;
    const swPort=i=>plus(sw,[(i%cols-(cols-1)/2)*.017,.026-Math.floor(i/cols)*.017,0]);
    device("salida","SW-OT",sw,wide?.08:.045,wide?.117:.1,wide?.109:.087,"#485966");
    reveal("salida","SW-OT",()=>{
      for(let i=0;i<cols*4;i++){
        cube(plus(swPort(i),[0,0,-.0005]),[.014,.012,.001],i<plan.switchPorts?colors.eth:colors.dark);
      }
      if(layer==="salida")tag(sw,"SW-OT","Switch OT",-.85);
    });
    const incoming=plan.ethernet.filter(c=>c.from==="SW-OT");
    if(plan.cfg.edge){
      device("salida","GW-OT",gw,.037,.142,.1,"#537175");
      line(wire(plus(gw,[0,-.03,0]),swPort(incoming.length+1),1.02,2.28),"E-GW","ethernet",colors.eth);
      if(layer==="salida")tag(gw,"GW-OT","Pasarela local",1.1);
    }
    for(const a of modules){
      const out=plus(fuse(plan.masters.indexOf(a)),[0,-.038,0]);
      const input=[a.x-.0725,a.y+.0125,a.z];
      const x=input[0]-.068-a.floor*.042;
      line([out,[out[0],out[1],2.26],[out[0],.59,2.26],[x,.59,2.26],[x,.59,a.z],[x,input[1],a.z],input],"P-"+a.id,"dc",colors.dc);
    }
    const aux=(to,id,dx)=>line(wire(plus(ps,[dx,.028,0]),to,1.01,2.28+dx),"P-"+id,"dc",colors.dc,1.5);
    if(modules.length){
      line(wire(plus(ps,[.024,0,0]),plus(fuse(0),[0,.038,0]),.976,2.205),"P-F","dc",colors.dc,1.45);
      aux(plus(sw,[0,-.04,0]),"SW",-.016);
      if(plan.cfg.edge)aux(plus(gw,[0,.05,0]),"GW",-.008);
    }
    links.forEach((link,index)=>{
      const dest=mounted.find(a=>a.id===link.to);
      const src=mounted.find(a=>a.id===link.from);
      const t=[dest.x+.0725,dest.y+.0125,dest.z];
      const p=src?[src.x+.0725,src.y-.0125,src.z]:swPort(incoming.indexOf(link));
      const x=t[0]+.08+.038*(index+1),y=src?p[1]:.17+.036*index;
      const z=src?dest.z:2.49-index*.013;
      line([p,[p[0],p[1],z],[p[0],y,z],[x,y,z],[x,y,t[2]],[x,t[1],t[2]],t],"E-"+link.to,"ethernet",colors.eth);
    });
    if(!modules.length)return;
    const radio=plan.cfg.uplink==="wifi";
    device("salida","SAL-OT",modem,.11,.14,.054,"#687780");
    line(wire(swPort(incoming.length),modem,1.38,2.38),"WAN-OT","ethernet",colors.eth);
    if(radio){
      aux(plus(modem,[0,-.046,0]),"RF",.018);
      reveal("salida","SAL-OT",()=>{
        for(const dx of [-.037,.037])cube(plus(modem,[dx,.123,-.024]),[.009,.106,.009],"#49585e");
      });
    }
    reveal("salida","CLOUD-OT",()=>{
      for(const dy of [-.15,0,.15]){
        const p=plus(remote,[0,dy,0]);
        cube(p,[.49,.105,.195],colors.dark);
        cube(plus(p,[0,0,.102]),[.446,.074,.009],"#8291a0");
        for(let i=0;i<4;i++)disc(plus(p,[.076+i*.035,0,.107]),.006,.006,"#a4dcbf",8);
      }
      tag(plus(remote,[0,.21,.05]),"CLOUD-OT","Nube · MQTT/TLS",.28,colors.cloud);
      tag(plus(remote,[0,.21,.05]),"CLOUD-OT","Nube · símbolo sin escala",.28,colors.cloud);
      tag(modem,"SAL-OT",radio?"Puente Wi-Fi":"Red de planta",-.72,colors.cloud);
      m.path([plus(modem,[0,.07,0]),plus(remote,[0,-.202,0])],colors.cloud,2,[4,5]);
      if(layer==="salida"){
        m.path([sw,plus(sw,[0,.24,.24]),plus(modem,[.23,0,.24]),modem],colors.eth,1.7,[],5);
        if(plan.cfg.edge)m.path([sw,gw],colors.eth,1.7);
      }
    });
  }
  function detail(id,plan){
    const m=plan.masters.find(a=>a.id===id);
    if(m?.zone)return [m.zone+" · "+m.id,"145 × 91,1 mm con conectores. "+m.ports.length+" de 8 puertos asignados. Alimentación radial de 24 V y Ethernet al switch exterior. "+(m.id==="MA-FIN"?plan.cfg.profile==="dual"?"P1 a P4 para EN-03 y EN-04. P5 a P8 libres.":"P1 y P2 para humidificado, P3 a P6 para enfriado, P7 y P8 libres.":""),"DXMR110-8K","Maestro IO-Link"];
    if(m)return ["Maestro · piso "+m.floor,"145 × 91,1 mm con conectores. "+m.ports.length+" de 8 puertos activos. Entradas clase A, alimentación de 24 V y dos puertos de red. Se monta fuera de la cámara, hasta 70 °C y sin condensación.","Banner DXMR110-8K · "+id,"Maestro IO-Link"];
    const p=plan.ports.find(a=>id==="VT-"+a.uid||id==="IO-"+a.uid);

    if(p)return [p.uid,"Apoyo "+(p.side==="I"?"izquierdo":"derecho")+" → "+p.master+" / P"+p.port+". Recorrido con reserva "+p.required.toFixed(2)+" m. Sensor de 30 × 30 × 13,25 mm. "+p.message+" Verificar exposición térmica y humedad.",id.startsWith("VT-")?"Banner QM30VT3-KQP":"IO-Link · M12 A",p.motor+" · Piso "+p.floor];
    if(id.startsWith("TO-"))return ["Tótem exterior","Soporte de servicio para el maestro. Aprovechar una estructura existente si hay espacio, acceso y condiciones ambientales aptas.",id,"Montaje exterior"];
    if(id.startsWith("P-"))return ["Alimentación de 24 V CC","Ramal auxiliar protegido. Separar de la potencia de los motores. Verificar sección, corriente, caída de tensión y protección.",id,"Distribución de 24 V"];
    if(id.startsWith("E-"))return ["Ethernet industrial","Enlace de datos entre equipos. Los maestros requieren además alimentación de 24 V CC.",id,"Ethernet"];
    const names={
      "SW-OT":["Switch OT",(plan.switchPorts>8?"XB116 · 80 × 117 × 109 mm. ":"XB008 · 45 × 100 × 87 mm. ")+plan.switchPorts+" bocas utilizadas según el escenario. Reutilizar capacidad disponible si la red lo admite."],
      "SAL-OT":["Salida a la red OT",plan.cfg.uplink==="wifi"?"Puente exterior al punto de acceso autorizado. Validar cobertura, alimentación y cortes.":"Enlace a la red industrial y salida autorizada por el cortafuegos."],
      "WAN-OT":["Enlace de salida","Ethernet al punto de red de planta o al puente inalámbrico exterior."],
      "GW-OT":["Pasarela local opcional","Referencia SIMATIC IOT2050 de 37 × 142 × 100 mm. Integra otras señales y almacena muestras si se corta la comunicación. Puede ser un equipo autorizado existente."],
      "CLOUD-OT":["Servicio IoT remoto","El trazo discontinuo representa publicación MQTT con TLS a través de la red autorizada. La nube es lógica. Este visor no transmite datos."],
      "BM-OT":["Gabinete de instrumentación","Envolvente propuesta de 500 × 600 × 250 mm. Aloja la distribución de 24 V, la protección y el switch. Un gabinete existente puede cumplir esta función."],
      "F-24":["Protección de ramales","Una salida protegida por maestro más las cargas auxiliares. Dimensionamiento por personal autorizado."],
      "PS-24":["Fuente de 24 V CC",plan.extra?"Alimentaciones protegidas para los maestros. Verificar la carga adicional, la corriente de arranque y la caída de tensión.":"Los maestros y los sensores demandan "+plan.amps.toFixed(2)+" A de cálculo a 24 V. Faltan las cargas de red, las pérdidas y el margen."],
    };
    return names[id];
  }
  return {draw,home,detail,layers,subset};
})();
