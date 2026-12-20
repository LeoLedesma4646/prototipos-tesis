"use strict";

globalThis.instalacion3D=(()=>{
  const net=globalThis.redBanner;
  const colors={iol:"#087a74",eth:"#305da0",dc:"#ae601e",cloud:"#62588c",steel:"#a5b1b7",dark:"#334851"};
  const layers={red:"Red completa",cables:"Solo cables",iol:"Ramales IO-Link",ethernet:"Ethernet",dc:"Alimentación de 24 V",
    sensores:"Sensores",maestros:"Maestros IO-Link",postes:"Tótems y gabinete",salida:"Pasarela y nube",ruta:"Ruta de un motor"};
  const control=[-1.45,1.02,2.18];
  const sw=[-1.55,1.25,2.36],ps=[-1.68,.78,2.36],gw=[-1.21,1.28,2.36];
  const modem=[-2.32,1.83,2.23],remote=[-2.36,2.86,2.17];
  const onFloor=(frame,area,m)=>frame!=="piso"||+area===m.floor;
  const plus=(p,d)=>p.map((v,i)=>v+d[i]);
  function subset(plan,frame,area,motor,layer){
    const inView=p=>frame==="general"||frame==="presec"&&(!p.area||p.area==="pre")||frame==="clima"&&["hu","en"].includes(p.area)||
      ["corte","acumulado"].includes(frame)&&p.count||frame===p.area||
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
    if(isolated&&layer==="salida")return fit([-1.82,1.95,2.26],3.65,3.22,-.28,.21);
    if(isolated&&layer==="maestros"&&modules.length===1){
      const m=modules[0];
      return fit([m.x,m.y,m.z],1.24,.89,-.35,.26);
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
      if(net.pilotMode(plan.cfg.profile))return fit([middle.x+.06,middle.y+.10,middle.z],.73,.60,-1.33,.43);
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
            cube(p.map((v,a)=>(v+q[a])/2),s.map(v=>v||.012),color);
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
        const length=a.zone?a.y+.38:1.03;
        cube(from([0,.415-length/2,-.146]),[.107,length,.115],"#88999f");
        cube(from([0,a.zone?.032-a.y:-.59,-.146]),[.44,.065,.38],"#697d82");
        cube(from([0,0,-.062]),[.804,.602,.045],"#bbc6c8");
        cube(from([0,.308,.018]),[.845,.031,.255],"#819296");
        for(const v of [-.357,.357])cube(from([v,0,-.016]),[.022,.55,.057],"#657779");
        if(layer==="postes")tag(from([0,.296,.034]),stem,"Soporte · "+(a.zone||"P"+a.floor),.6);
      });
      reveal("maestros",a.id,()=>{
        cube(orig,[.626,.296,.093],"#273a43");
        cube(from([0,0,.054]),[.535,.241,.028],"#495c62");
        cube(from([-.147,.027,.072]),[.19,.053,.008],"#dbb04a");
        cube(from([.116,.008,.072]),[.148,.080,.008],"#192c32");
        for(let i=1;i<=8;i++){
          const up=i>4?1:-1,x=-.204+((i-1)%4)*.136;
          cube(from([x,.161*up,0]),[.067,.083,.073],"#68777c");
          cube(from([x,.196*up,0]),[.078,.024,.080],"#b5bfc0");
          const mapped=a.ports.find(p=>p.port===i);
          const occupied=!!mapped;
          if(layer==="maestros"&&isolated&&labels&&focusModules.length===1){
            m.pin(from([x,.238*up,.035]),mapped?"VT-"+mapped.uid:a.id,String(i),mapped?colors.iol:"#859095");
          }
          cube(from([x,.217*up,0]),[.055,.025,.053],occupied?colors.iol:"#25363d");
          disc(from([x,.101*up,.069]),.008,.01,occupied?"#86cfac":"#839097",8);
        }
        for(const side of [-1,1])for(const dy of [-.075,.075]){
          cube(from([.332*side,dy,0]),[.061,.062,.067],"#87969a");
          cube(from([.372*side,dy,0]),[.027,.068,.071],side>0?colors.eth:colors.dc);
        }
        if(!(layer==="maestros"&&isolated&&focusModules.length===1))tag(from([0,.219,.061]),a.id,a.id+(active?" · "+a.ports.length+"/8":" · tránsito"),.68);
      });
    }
    for(const row of points){
      const a=modules.find(item=>item.id===row.master);
      const {fan,uid,side,port}=row,sign=side==="I"?1:-1;
      const origin=row.count?[fan.x,fan.y,fan.z]:plus([fan.x,fan.y,fan.z],globalThis.conjuntoSecador.mount(sign).map(u=>u*globalThis.plantaCableado.level.scale));
      const sid="VT-"+uid,cid="IO-"+uid;
      const selected=motor===fan.id;
      reveal("sensores",sid,()=>{
        if(row.count){
          cube(origin,[.105,.161,.152],colors.dark);
          cube(plus(origin,[0,0,-.08]),[.071,.091,.021],"#c39037");
          cube(plus(origin,[0,-.099,.036]),[.14,.038,.195],colors.steel);
          tag(origin,sid,row.uid==="AC-IN"?"Entrada de cañas":"Salida de cañas",.25,colors.iol);
          return;
        }
        const r=isolated&&layer==="sensores"?1.44:1;
        cube(origin,[.099*r,.045*r,.093*r],"#273d42");
        cube(plus(origin,[0,.027*r,0]),[.098*r,.016*r,.094*r],selected?"#c58c2b":colors.iol);
        cube(plus(origin,[.016*r,.038*r,0]),[.043*r,.006*r,.036*r],"#dadcd4");
        for(const dx of [-.039,.039])cube(plus(origin,[dx*r,.037*r,.034*r]),[.01,.006,.01],"#bfc9c7");
        const hint=net.pilotMode(plan.cfg.profile)&&isolated||layer==="sensores"||layer==="ruta"||frame==="piso"&&selected;
        if(hint&&(row.side==="I"||layer==="ruta"||net.pilotMode(plan.cfg.profile)))
          tag(origin,sid,row.motor+(layer==="ruta"||net.pilotMode(plan.cfg.profile)?" · "+side:""),sign*(net.pilotMode(plan.cfg.profile)?.94:.2),colors.iol);
      });
      const pinx=a.x-.204+((port-1)%4)*.136;
      const pin=[pinx,a.y+(port>4?.229:-.229),a.z];
      const height=fan.y+.153+.004*(port-1);
      const breakout=a.x+(port-4)*.055;
      const x=origin[0]+.065+sign*.017;
      // Ramales independientes por encima de las máquinas. Pasamuros de servicio agrupado.
      const route=[origin,[x,origin[1],origin[2]],[x,height,origin[2]],
        [breakout,height,origin[2]],[breakout,height,1.72],[pinx,height,1.72],
        [pinx,height,1.91],[pinx,pin[1],1.91],pin];
      if(row.count)route.splice(1,route.length-2,[fan.x,fan.y,1.72],[fan.x,1.52,1.72],[pinx,1.52,1.72],[pinx,1.52,1.91],[pinx,pin[1],1.91]);
      const tint=row.state!=="ok"?"#b34332":selected?"#00665d":["#387f77","#398b82","#549990"][(port-1)%3];
      line(route,cid,"iol",tint,selected?2.9:1.66);
      if(enable("iol")&&layer==="iol"&&labels&&selected)m.mark("iol",()=>m.label(origin,cid,row.motor+" · P"+port,sign*.32,colors.iol));
    }
    // El gabinete contiene la distribución de 24 V y la salida Ethernet de la instrumentación.
    reveal("postes","BM-OT",()=>{
      const b=(d,s,c)=>cube(plus(control,d),s,c);
      b([0,-.769,0],[.163,.80,.143],"#71858a");
      b([0,-1.014,0],[.68,.067,.563],"#4e686c");
      b([0,0,-.098],[1.019,1.127,.072],"#b8c4c6");
      for(const sign of [-1,1]){
        b([.499*sign,0,.035],[.038,1.13,.315],"#87999d");
        b([0,.54*sign,.04],[1.015,.042,.32],"#758b91");
      }
      for(const dy of [-.201,.241])b([0,dy,-.021],[.917,.067,.064],"#667c82");
      tag(plus(control,[0,.54,.03]),"BM-OT","Gabinete IoT",-.61);
    });
    const device=(key,id,o,w,h,c)=>{
      reveal(key,id,()=>{
        cube(plus(o,[0,0,-.114]),[w,h,.215],c);
        cube(plus(o,[0,0,.006]),[w*.88,h*.85,.022],"#d1d9d9");
        for(let i=0;i<5;i++)cube(plus(o,[(i-2)*w*.134,.233*h,.021]),[w*.074,.036,.009],"#516568");
        cube(plus(o,[0,-.016,.023]),[w*.71,.022,.01],id==="PS-24"?colors.dc:colors.eth);
      });
    };
    device("postes","PS-24",ps,.301,.373,"#7f8989");
    reveal("postes","F-24",()=>{
      const n=plan.masters.length;
      for(let i=0;i<n;i++){
        const p=[-1.437+i*(n>7?.034:.078),.79,2.317];
        cube(p,[n>7?.029:.067,.327,.137],"#788891");
        cube(plus(p,[0,.058,.074]),[.041,.084,.024],"#b27639");
      }
    });
    device("salida","SW-OT",sw,.376,.36,"#485966");
    reveal("salida","SW-OT",()=>{
      for(let i=0;i<(plan.switchPorts>8?16:8);i++){
        const p=plus(sw,[-.127+i%4*.085,-.07-Math.floor(i/4)*.043+(plan.switchPorts>8?.086:0),.025]);
        cube(p,[.065,.034,.034],i<plan.switchPorts?colors.eth:colors.dark);
      }
      if(layer==="salida")tag(sw,"SW-OT","Switch OT",-.85);
    });
    const swPort=i=>plus(sw,[-.127+i%4*.085,-.07-Math.floor(i/4)*.043+(plan.switchPorts>8?.086:0),.048]);
    const incoming=plan.ethernet.filter(c=>c.from==="SW-OT");
    if(plan.cfg.edge){
      device("salida","GW-OT",gw,.228,.335,"#537175");
      line(wire(plus(gw,[0,-.09,.02]),swPort(incoming.length+1),1.02,2.46),"E-GW","ethernet",colors.eth);
      if(layer==="salida")tag(gw,"GW-OT","Pasarela local",1.1);
    }
    for(const a of modules){
      const out=[-1.437+plan.masters.indexOf(a)*(plan.masters.length>7?.034:.078),.74,2.392];
      const input=[a.x-.384,a.y+.075,a.z];
      const x=input[0]-.068-a.floor*.042;
      line([out,[out[0],.41,2.392],[x,.41,2.392],[x,.41,a.z],[x,input[1],a.z],input],"P-"+a.id,"dc",colors.dc);
    }
    const aux=(to,id,dx)=>line(wire(plus(ps,[dx,.08,.02]),to,.50,2.417+dx*.15),"P-"+id,"dc",colors.dc,1.5);
    if(modules.length){
      line([plus(ps,[.1,0,.027]),[-1.424,.78,2.387]],"P-F","dc",colors.dc,1.45);
      aux(plus(sw,[-.14,.03,.02]),"SW",-.09);
      if(plan.cfg.edge)aux(plus(gw,[.06,0,.02]),"GW",-.045);
    }
    links.forEach((link,index)=>{
      const dest=mounted.find(a=>a.id===link.to);
      const src=mounted.find(a=>a.id===link.from);
      const t=[dest.x+.384,dest.y+.075,dest.z];
      const p=src?[src.x+.384,src.y-.075,src.z]:swPort(incoming.indexOf(link));
      const x=t[0]+.08+.038*(index+1),y=src?p[1]:.17+.036*index;
      const z=src?dest.z:2.49-index*.013;
      line([p,[p[0],p[1],z],[p[0],y,z],[x,y,z],[x,y,t[2]],[x,t[1],t[2]],t],"E-"+link.to,"ethernet",colors.eth);
    });
    if(!modules.length)return;
    const radio=plan.cfg.uplink==="wifi";
    device("salida","SAL-OT",modem,.312,.344,"#687780");
    line(wire(swPort(incoming.length),modem,1.71,2.55),"WAN-OT","ethernet",colors.eth);
    if(radio){
      aux(plus(modem,[0,-.13,0]),"RF",-.14);
      reveal("salida","SAL-OT",()=>{
        for(const dx of [-.11,.11])cube(plus(modem,[dx,.241,-.045]),[.026,.30,.03],"#49585e");
      });
    }
    reveal("salida","CLOUD-OT",()=>{
      for(const dy of [-.15,0,.15]){
        const p=plus(remote,[0,dy,0]);
        cube(p,[.848,.129,.417],colors.dark);
        cube(plus(p,[0,0,.216]),[.796,.087,.018],"#8291a0");
        for(let i=0;i<4;i++)disc(plus(p,[.174+i*.05,0,.233]),.009,.01,"#a4dcbf",8);
      }
      tag(plus(remote,[0,.21,.05]),"CLOUD-OT","Nube · MQTT/TLS",.28,colors.cloud);
      tag(modem,"SAL-OT",radio?"Puente Wi-Fi":"Red de planta",-.72,colors.cloud);
      m.path([plus(modem,[0,.21,.05]),plus(remote,[0,-.256,.05])],colors.cloud,2,[4,5]);
      if(layer==="salida"){
        m.path([sw,plus(sw,[0,.24,.24]),plus(modem,[.23,0,.24]),modem],colors.eth,1.7,[],5);
        if(plan.cfg.edge)m.path([sw,gw],colors.eth,1.7);
      }
    });
  }
  function detail(id,plan){
    const m=plan.masters.find(a=>a.id===id);
    if(m?.zone)return [m.zone+" · "+m.id,m.ports.length+" de 8 puertos asignados. Alimentación radial de 24 V y Ethernet al switch exterior. "+(m.id==="MA-FIN"?plan.cfg.profile==="dual"?"P1 a P4 para EN-03 y EN-04. P5 y P6 para conteo.":"P1 y P2 para humidificado, P3 a P6 para enfriado, P7 y P8 para el conteo de cañas.":""),"DXMR110-8K","Maestro IO-Link"];
    if(m)return ["Maestro · piso "+m.floor,m.ports.length+" de 8 puertos activos. Entradas clase A, alimentación de 24 V y dos puertos de red. Se monta fuera de la cámara, hasta 70 °C y sin condensación.","Banner DXMR110-8K · "+id,"Maestro IO-Link"];
    const p=plan.ports.find(a=>id==="VT-"+a.uid||id==="IO-"+a.uid);
    if(p?.count)return [p.uid,"Detector de paso IO-Link propuesto. "+p.master+" / P"+p.port+" · "+p.required.toFixed(2)+" m con reserva. "+p.message+". Validar el intervalo entre cañas y el tiempo de respuesta.",p.uid,p.uid==="AC-IN"?"Entrada al acumulador":"Salida del acumulador"];
    if(p)return [p.uid,"Apoyo "+(p.side==="I"?"izquierdo":"derecho")+" → "+p.master+" / P"+p.port+". Recorrido con reserva "+p.required.toFixed(2)+" m. "+p.message+" Verificar exposición térmica y humedad.",id.startsWith("VT-")?"Banner QM30VT3-KQP":"IO-Link · M12 A",p.motor+" · Piso "+p.floor];
    if(id.startsWith("TO-"))return ["Tótem exterior","Soporte de servicio para el maestro. Aprovechar una estructura existente si hay espacio, acceso y condiciones ambientales aptas.",id,"Montaje exterior"];
    if(id.startsWith("P-"))return ["Alimentación de 24 V CC","Ramal auxiliar protegido. Separar de la potencia de los motores. Verificar sección, corriente, caída de tensión y protección.",id,"Distribución de 24 V"];
    if(id.startsWith("E-"))return ["Ethernet industrial","Enlace de datos entre equipos. Los maestros requieren además alimentación de 24 V CC.",id,"Ethernet"];
    const names={
      "SW-OT":["Switch OT",plan.switchPorts+" bocas utilizadas según el escenario. Reutilizar capacidad disponible si la red lo admite."],
      "SAL-OT":["Salida a la red OT",plan.cfg.uplink==="wifi"?"Puente exterior al punto de acceso autorizado. Validar cobertura, alimentación y cortes.":"Enlace a la red industrial y salida autorizada por el cortafuegos."],
      "WAN-OT":["Enlace de salida","Ethernet al punto de red de planta o al puente inalámbrico exterior."],
      "GW-OT":["Pasarela local opcional","Integra otras señales y almacena muestras si se corta la comunicación. Puede ser un equipo autorizado existente."],
      "CLOUD-OT":["Servicio IoT remoto","El trazo discontinuo representa publicación MQTT con TLS a través de la red autorizada. La nube es lógica. Este visor no transmite datos."],
      "BM-OT":["Gabinete de instrumentación","Aloja la distribución de 24 V, la protección y el switch. Un gabinete existente puede cumplir esta función."],
      "F-24":["Protección de ramales","Una salida protegida por maestro más las cargas auxiliares. Dimensionamiento por personal autorizado."],
      "PS-24":["Fuente de 24 V CC",plan.extra?"Alimentaciones protegidas para los maestros. Verificar la carga adicional, la corriente de arranque y la caída de tensión.":"Los maestros y los sensores demandan "+plan.amps.toFixed(2)+" A de cálculo a 24 V. Faltan las cargas de red, las pérdidas y el margen."],
    };
    return names[id];
  }
  return {draw,home,detail,layers,subset};
})();
