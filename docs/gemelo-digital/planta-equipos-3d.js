"use strict";

// Dimensiones exteriores W × H × D en mm. Los modelos de protección, PC y accionamiento son referencias.
const equipoMedidas={
  variador:[[.58,.81,.38],[73,173,160]],
  plc:[[.82,.56,.41],[90,100,75]],
  pt100:[[.36,.67,.33],[70,120,30]],
  vibracion:[[.38,.78,.27],[59.3,152,38.4]],
  switch:[[.75,.39,.47],[45,100,87]],
  central:[[.75,.39,.47],[80,117,109]],
  gateway:[[.49,.78,.42],[37,142,100]],
  pc:[[.88,.32,.58],[125,45,125]],
  proteccion:[[.77,.56,.38],[150,100,85]],
};
function proporcionesEquipo(id,scale) {
  const [drawing,mm]=equipoMedidas[id];
  return mm.map((value,i)=>value/(1000*scale*drawing[i]));
}
window.puertoEquipoIoT=function(id,center,port,scale) {
  const factors=proporcionesEquipo(id,scale);
  let pin=[0,0,.29];
  if(id==="pt100")pin=port==="eth"?[0,-.126,.23]:[(Number(port)-(Number(port)<4?1.5:5))*.059,Number(port)<4?.241:-.248,.23];
  if(id==="vibracion"){
    const n=port==="eth"?4:Number(port)-1;
    pin=[n%2?.081:-.081,[.19,-.02,-.25][Math.floor(n/2)],.20];
  }
  if(id==="switch"||id==="central") {
    const count=id==="central"?16:8, columns=count/2, index=Math.max(0,Number(port)-1);
    pin=[-.28+.56*((index%columns)/(columns-1)),index<columns?.035:-.094,.29];
  }
  if(id==="gateway")pin=[-.103,.133,.29];
  return center.map((value,i)=>value+pin[i]*factors[i]);
};

window.dibujarEquipoIoT=function(model,id,[x,y,z],selected,scale) {
  const [sx,sy,sz]=proporcionesEquipo(id,scale);
  const box=(dx,dy,dz,w,h,d,color)=>model.box([x+dx*sx,y+dy*sy,z+dz*sz],[w*sx,h*sy,d*sz],color);
  const ring=(dx,dy,dz,profile,color,n=18)=>model.loft(profile.map(([offset,radius])=>Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n;
    return [x+(dx+radius*Math.cos(a))*sx,y+(dy+radius*Math.sin(a))*sy,z+(dz+offset)*sz];
  })),color);
  const face="#293b41", grey="#67777b", light="#a9b9ba", panel="#d3dad8", green="#64cb85";
  const indicator=(dx,dy,dz)=>box(dx,dy,dz,.038,.027,.016,green);
  const jack=(dx,dy,dz,w,h,color=light)=>{
    box(dx,dy,dz,w,h,.035,color);
    box(dx,dy,dz+.023,w*.75,h*.61,.019,"#203037");
  };
  const terminals=(cx,cy,cz,count,pitch)=>{
    box(cx,cy,cz,count*pitch+.035,.09,.075,face);
    for(let i=0;i<count;i++)box(cx+(i-(count-1)/2)*pitch,cy,cz+.042,.041,.040,.019,light);
  };
  const fins=(cx,cy,cz,count,pitch,h,d,color)=>{
    for(let i=0;i<count;i++)box(cx+(i-(count-1)/2)*pitch,cy,cz,.024,h,d,color);
  };
  const m12=(dx,dy,dz,color)=>{
    ring(dx,dy,dz,[[0,.077],[.034,.077],[.034,.058],[.016,.058]],color);
    ring(dx,dy,dz+.015,[[0,0],[0,.056]],face);
    for(const d of [-.021,.021]) {
      for(const a of [-.021,.021])box(dx+d,dy+a,dz+.024,.013,.013,.009,"#c6b288");
    }
  };

  if(selected)box(0,-.47,0,.88,.023,.52,"#efb954");
  switch(id) {
    case "variador":
      box(0,0,0,.58,.81,.38,"#404450");
      box(0,.235,.195,.41,.235,.036,"#222e35");
      box(0,.257,.218,.22,.071,.019,"#c2ddbd");
      for(const [dx,dy] of [[-.105,.15],[0,.15],[.105,.15],[0,.087]]) {
        ring(dx,dy,.225,[[0,0],[0,.028],[.012,.028],[.012,0]],"#9baaae",12);
      }
      fins(0,-.09,.209,7,.052,.18,.038,"#213038");
      terminals(0,-.328,.215,6,.075);
      indicator(-.188,.27,.224);
      break;
    case "plc":
      box(0,0,0,.82,.56,.41,"#53626a");
      box(-.18,-.026,.217,.377,.335,.037,"#a5aeaf");
      box(.21,-.026,.222,.29,.335,.042,"#68777b");
      terminals(0,.213,.205,10,.061);
      terminals(0,-.215,.205,10,.061);
      box(-.28,.09,.242,.11,.032,.011,"#1a9fa4");
      for(const dx of [.13,.2,.27])indicator(dx,.105,.25);
      jack(.205,-.082,.245,.121,.08);
      break;
    case "pt100":
      box(0,0,0,.36,.67,.33,face);
      box(0,.016,.174,.282,.389,.025,grey);
      ring(0,.056,.187,[[0,0],[0,.104],[.026,.104],[.026,0]],"#b6c8c4",22);
      box(0,.056,.224,.092,.045,.013,"#427d83");
      terminals(0,.241,.177,4,.059);
      terminals(0,-.248,.177,3,.059);
      jack(0,-.126,.202,.12,.076);
      indicator(.091,-.093,.209);
      break;
    case "vibracion":
      box(0,0,0,.38,.78,.27,"#d86e2a");
      box(0,0,.143,.30,.68,.033,"#e98b36");
      for(const cy of [.19,-.02]) {
        for(const cx of [-.081,.081])m12(cx,cy,.163,"#b6c1b8");
      }
      for(const cx of [-.081,.081])m12(cx,-.25,.163,"#7f9c9d");
      indicator(-.086,.322,.169);
      break;
    case "switch":
    case "central": {
      const columns=id==="central"?8:4;
      box(0,0,0,.75,.39,.47,"#405462");
      box(0,-.025,.246,.69,.29,.027,"#546b73");
      for(let i=0;i<columns;i++) {
        const dx=-.28+.56*i/(columns-1);
        for(const h of [.035,-.094])jack(dx,h,.27,.54/columns,.088);
        indicator(dx,.13,.276);
      }
      fins(0,.19,.013,8,.077,.04,.365,"#809495");
      break;
    }
    case "gateway":
      box(0,0,0,.49,.78,.42,"#b1bdc1");
      fins(.167,0,-.137,6,.053,.70,.37,"#7d9098");
      box(-.062,0,.225,.355,.70,.052,"#377e93");
      box(-.118,.276,.259,.151,.052,.015,"#379ca7");
      indicator(.027,.271,.264);
      jack(-.103,.133,.262,.124,.095);
      jack(.057,.133,.262,.124,.095);
      jack(-.087,-.004,.262,.139,.063);
      jack(-.087,-.102,.262,.139,.063);
      jack(-.045,-.224,.262,.26,.095);
      box(-.061,-.31,.268,.129,.045,.024,"#67a486");
      break;
    case "pc":
      box(0,-.044,0,.88,.32,.58,"#323b47");
      box(0,.11,0,.84,.053,.55,"#435463");
      fins(0,.143,0,9,.07,.012,.40,"#23323a");
      jack(-.209,-.062,.297,.124,.07,"#598fac");
      jack(-.042,-.062,.297,.124,.07,"#598fac");
      jack(.124,-.062,.297,.093,.053);
      ring(.299,-.061,.321,[[0,0],[0,.038],[.017,.038],[.017,0]],"#72ab94",14);
      break;
    case "proteccion":
      box(0,0,0,.77,.56,.38,"#8fa0a4");
      box(-.17,0,.211,.365,.48,.047,"#d6dddb");
      fins(-.17,.071,.241,5,.057,.123,.023,grey);
      jack(-.161,-.106,.243,.167,.076,"#5b9a87");
      for(const dx of [.12,.247]) {
        box(dx,.02,.235,.106,.43,.092,panel);
        box(dx,.046,.291,.069,.089,.037,"#475761");
        indicator(dx,.141,.289);
      }
      break;
  }
};
