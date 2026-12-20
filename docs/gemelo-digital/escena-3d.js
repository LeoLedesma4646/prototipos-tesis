"use strict";

window.escena3D = (() => {
  // Al abrir el archivo directamente no están disponibles las rutas del servidor de banco.
  if(location.protocol==="file:"&&document.querySelector('a[href="demostracion"]')) {
    document.querySelector(".brand").href="motor-ventilador.html";
    for(const link of document.querySelectorAll('a[href="demostracion"]')) {
      link.href="motor-ventilador.html";
      link.textContent="Tablero del motor";
      if(link.id==="pitch-run-link")link.hidden=true;
    }
  }
  const tau = Math.PI * 2;
  const subtract = (a,b)=>a.map((value,index)=>value-b[index]);
  const dot = (a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
  const cross = ([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const normalized = a=>a.map(value=>value/(Math.hypot(...a)||1));
  const light = normalized([-.5,.95,.68]);
  const colors = new Map();

  function material(hex,shade) {
    const key=hex+Math.round(shade*24);
    if (!colors.has(key)) {
      const rgb=[1,3,5].map(i=>Math.round(Math.min(255,parseInt(hex.slice(i,i+2),16)*shade)));
      colors.set(key,rgb);
    }
    return colors.get(key);
  }

  function scene() {
    const faces=[], wires=[], pins=[], labels=[];
    let layer="", target="";
    function mark(next,draw) {
      const previous=layer;
      layer=next;
      try {draw();} finally {layer=previous;}
    }
    function identify(id,draw) {
      const previous=target;
      target=id;
      try {draw();} finally {target=previous;}
    }
    function face(points,color,metal=0) {
      const normal=normalized(cross(subtract(points[1],points[0]),subtract(points.at(-1),points[0])));
      faces.push({points,normal,metal,color:material(color,.69+.41*Math.abs(dot(normal,light))),layer,target:target||layer});
    }
    function box([x,y,z],[w,h,d],color) {
      const vertices=Array.from({length:8},(_,i)=>[x+(i&1?w/2:-w/2),y+(i&2?h/2:-h/2),z+(i&4?d/2:-d/2)]);
      for (const side of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]) face(side.map(i=>vertices[i]),color);
    }
    function ring([x,y,z],profile,color,segments=42,metal=0) {
      const points=profile.map(([offset,r])=>Array.from({length:segments},(_,i)=>{
        const theta=tau*i/segments;
        return [x+Math.cos(theta)*r,y+Math.sin(theta)*r,z+offset];
      }));
      loft(points,color,metal);
    }
    function loft(sections,color,metal=0) {
      for(let level=1;level<sections.length;level++) {
        const a=sections[level-1], b=sections[level];
        for(let i=0;i<a.length;i++) { const j=(i+1)%a.length;face([a[i],a[j],b[j],b[i]],color,metal); }
      }
    }
    function path(points,color,width=2,dash=[],radius=0) { wires.push({points,color,width,dash,radius,layer,target}); }
    function pin(point,id,label,color) { pins.push({point,id,label,color,layer}); }
    function label(point,id,text,side=0,color="#46535b",options={}) {
      labels.push({point,id,text,side,color,layer,...options});
    }
    // Un único juego de caras para las piezas iguales de cada fila.
    function repeatX(count,dx,draw){
      if(!count)return;
      const start=faces.length,batch={count,dx};
      draw();
      for(let i=start;i<faces.length;i++)faces[i].batch=batch;
    }
    // Adjunta un solo movimiento a las caras del conjunto, sin rehacer la malla por cuadro.
    function motion(params,draw){
      const start=faces.length;
      draw();
      for(let i=start;i<faces.length;i++)faces[i].motion=params;
    }
    return {faces,wires,pins,labels,motion,face,box,ring,loft,path,pin,label,mark,identify,repeatX};
  }

  function depthLayer() {
    const surface=document.createElement("canvas");
    const gl=surface.getContext("webgl",{alpha:true,antialias:true,preserveDrawingBuffer:true});
    if(!gl)return null;
    function shader(type,source) {
      const handle=gl.createShader(type);
      gl.shaderSource(handle,source);
      gl.compileShader(handle);
      return handle;
    }
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`
      attribute vec3 position, color;
      attribute float shiftX;
      attribute vec4 surface, movement;
      uniform float seconds;
      uniform vec4 rowX, rowY, rowZ;
      varying vec3 ink;
      void main(){
        vec4 point=vec4(position.x+shiftX,position.yz,1.0);
        vec3 normal=surface.xyz;
        float kind=movement.x, a=movement.y, b=movement.z, turns=movement.w;
        if(seconds>=0.0 && kind>0.0){
          float phase=seconds*turns/12.0;
          if(kind==1.0){
            float t=phase*6.2831853;
            mat2 spin=mat2(cos(t),sin(t),-sin(t),cos(t));
            point.xy=movement.yz+spin*(point.xy-movement.yz);
            normal.xy=spin*normal.xy;
          }else if(kind==2.0){
            point.x+=a*(fract(phase+b+0.5)-0.5);
          }else if(kind==3.0){
            point.y=a+(point.y-a)*min(1.0,0.1+fract(phase+b)*1.13);
          }else if(kind==4.0){
            point.y+=a*sin(phase*6.2831853+b);
          }
        }
        gl_Position=vec4(dot(rowX,point),dot(rowY,point),dot(rowZ,point),1.0);
        vec3 eye=normalize(-rowZ.xyz);
        vec3 bisector=normalize(eye+vec3(-0.41,0.77,0.48));
        float reflection=abs(dot(normal,bisector));
        ink=color+surface.w*(0.23*pow(reflection,12.0)+0.16*pow(reflection,90.0));
      }
    `));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 ink;
      void main(){gl_FragColor=vec4(ink,1.0);}
    `));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(const [name,offset,size] of [["position",0,3],["color",12,3],["surface",24,4],["movement",40,4]]) {
      const location=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,56,offset);
    }
    const rows=["rowX","rowY","rowZ"].map(key=>gl.getUniformLocation(program,key));
    const instancing=gl.getExtension("ANGLE_instanced_arrays");
    const shifts=gl.createBuffer(),shiftX=gl.getAttribLocation(program,"shiftX");
    const clock=gl.getUniformLocation(program,"seconds");
    let previous, count=0, batches=[];
    // La geometría permanece en la GPU al girar, desplazar o acercar el modelo.
    return function paint(faces,ctx,canvas,w,h,matrix,seconds) {
      if(gl.isContextLost())return false;
      if(surface.width!==canvas.width||surface.height!==canvas.height) {
        surface.width=canvas.width;
        surface.height=canvas.height;
      }
      gl.viewport(0,0,surface.width,surface.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(previous!==faces) {
        previous=faces;
        count=faces.reduce((sum,f)=>sum+3*(f.points.length-2),0);
        const data=new Float32Array(count*14);
        let offset=0;
        batches=[];
        let lastBatch=null,start=0;
        for(const {points,color,normal,metal,batch,motion} of faces) {
          if((batch||null)!==lastBatch){
            if(offset>start)batches.push({first:start/14,n:(offset-start)/14,batch:lastBatch});
            lastBatch=batch||null;
            start=offset;
          }
          const [r,g,b]=color;
          const vertex=p=>{
            for(let k=0;k<3;k++)data[offset++]=p[k];
            data[offset++]=r/255;data[offset++]=g/255;data[offset++]=b/255;
            for(let k=0;k<3;k++)data[offset++]=normal[k];
            data[offset++]=metal;
            if(motion){data.set(motion,offset);}
            offset+=4;
          };
          for(let i=1;i<points.length-1;i++) {
            vertex(points[0]);vertex(points[i]);vertex(points[i+1]);
          }
        }
        if(offset>start)batches.push({first:start/14,n:(offset-start)/14,batch:lastBatch});
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
        if(instancing){
          const offsets=[];
          for(const item of batches)if(item.batch){
            item.shiftStart=offsets.length;
            for(let i=0;i<item.batch.count;i++)offsets.push(i*item.batch.dx);
          }
          if(offsets.length){
            gl.bindBuffer(gl.ARRAY_BUFFER,shifts);
            gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(offsets),gl.STATIC_DRAW);
          }
        }
      }
      gl.uniform1f(clock,seconds);
      rows.forEach((row,i)=>gl.uniform4fv(row,matrix[i]));
      for(const {first,n,batch,shiftStart} of batches){
        if(!batch){gl.drawArrays(gl.TRIANGLES,first,n);continue;}
        if(instancing){
          gl.bindBuffer(gl.ARRAY_BUFFER,shifts);
          gl.enableVertexAttribArray(shiftX);
          gl.vertexAttribPointer(shiftX,1,gl.FLOAT,false,4,shiftStart*4);
          instancing.vertexAttribDivisorANGLE(shiftX,1);
          instancing.drawArraysInstancedANGLE(gl.TRIANGLES,first,n,batch.count);
          instancing.vertexAttribDivisorANGLE(shiftX,0);
          gl.disableVertexAttribArray(shiftX);
        }else{
          for(let i=0;i<batch.count;i++){
            gl.vertexAttrib1f(shiftX,i*batch.dx);
            gl.drawArrays(gl.TRIANGLES,first,n);
          }
          gl.vertexAttrib1f(shiftX,0);
        }
      }
      ctx.drawImage(surface,0,0,w,h);
      return true;
    };
  }

  function orbit(canvas,{initial,span,center=[0,0,0],onSelect=()=>{}}) {
    const ctx=canvas.getContext('2d');
    const layer=depthLayer();
    initial={...initial,center,span,pan:[0,0]};
    let view={...initial}, geometry=scene(), pointer, width, height, hits=[], projected=[];
    let panMode=false, highlight="", isolate=false, selection=new Set();
    const contact=new Map();
    let touchTap, pair, pairFrame=0, resumed;
    const rotateBy=(dx,dy)=>{
      const gain=Math.min(.011,Math.PI/Math.max(310,Math.min(width,height)*1.18));
      set({yaw:view.yaw+dx*gain,pitch:view.pitch+dy*gain});
    };
    let seconds=-1;
    // Misma cinemática para selección y para la alternativa de lienzo sin WebGL.
    function moved([x,y,z],motion){
      if(seconds<0||!motion)return [x,y,z];
      const [kind,a,b,turns]=motion,p=seconds*turns/12,t=p*tau;
      const fract=u=>u-Math.floor(u);
      if(kind===1)return [a+Math.cos(t)*(x-a)-Math.sin(t)*(y-b),b+Math.sin(t)*(x-a)+Math.cos(t)*(y-b),z];
      if(kind===2)x+=a*(fract(p+b+.5)-.5);
      if(kind===3)y=a+(y-a)*Math.min(1,.1+fract(p+b)*1.13);
      if(kind===4)y+=a*Math.sin(t+b);
      return [x,y,z];
    }
    let request=0, prepared, projectForPick;
    let wireHits=[];
    canvas.addEventListener("viewer-mode",()=>{contact.clear();touchTap=null;pair=null;schedule();});
    function invalidate(){prepared=null;schedule();}
    function render() {
      request=0;
      const clean=!!canvas.closest(".immersive");
      wireHits=[];
      const rect=canvas.getBoundingClientRect();
      width=rect.width;height=rect.height;
      if (!width||!height) return;
      const pixelRatio=Math.min(Math.max(window.devicePixelRatio||1,1.5),2);
      if(canvas.width!==Math.round(width*pixelRatio)||canvas.height!==Math.round(height*pixelRatio)) {
        canvas.width=Math.round(width*pixelRatio);canvas.height=Math.round(height*pixelRatio);
      }
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.clearRect(0,0,width,height);
      const cy=Math.cos(view.yaw), sy=Math.sin(view.yaw), cp=Math.cos(view.pitch), sp=Math.sin(view.pitch);
      const scale=pixelsAt(view.zoom);
      function project(point) {
        const [x,y,z]=subtract(point,view.center);
        const horizontal=cy*x+sy*z, depth=-sy*x+cy*z;
        return [width/2+(horizontal+view.pan[0])*scale,height/2+(view.pan[1]-cp*y+sp*depth)*scale,sp*y+cp*depth];
      }
      function stroke(points,color,lineWidth,dash=[],radius=0) {
        ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.moveTo(points[0][0],points[0][1]);
        for(let i=1;i<points.length-1;i++) {
          const [x,y]=points[i], [ax,ay]=points[i-1], [bx,by]=points[i+1];
          const before=Math.hypot(ax-x,ay-y), after=Math.hypot(bx-x,by-y);
          const arc=Math.min(radius,before*.42,after*.42);
          if(arc>0) {
            ctx.lineTo(x+(ax-x)*arc/before,y+(ay-y)*arc/before);
            ctx.quadraticCurveTo(x,y,x+(bx-x)*arc/after,y+(by-y)*arc/after);
          } else ctx.lineTo(x,y);
        }
        ctx.lineTo(points.at(-1)[0],points.at(-1)[1]);
        ctx.stroke();ctx.setLineDash([]);
      }
      const selectionLayer=highlight==="seleccion";
      const filtering=highlight&&(!selectionLayer||selection.size>0);
      const chosen=element=>selection.has(element.target||element.id);
      const prominent=element=>!filtering||(selectionLayer?chosen(element):element.layer===highlight);
      const visible=element=>(!clean||element.layer!=="cotas")&&(!isolate||prominent(element));
      const pickable=element=>prominent(element)||(selectionLayer&&!isolate);
      function drawWire(wire) {
        ctx.globalAlpha=prominent(wire)?1:.17;
        const strokeWidth=filtering&&prominent(wire)?wire.width*1.42:wire.width;
        const points=wire.points.map(project);
        stroke(points,wire.color,strokeWidth,wire.dash,wire.radius);
        if(clean&&wire.target&&pickable(wire))wireHits.push({points,id:wire.target});
        ctx.globalAlpha=1;
      }
      for(const wire of geometry.wires.filter(w=>w.width<1&&visible(w))) drawWire(wire);
      const muted=[224,235,234];
      const selectedTone=[255,199,91];
      prepared??=geometry.faces.filter(visible).map(face=>({
        ...face,
        color:!prominent(face)
          ? face.color.map((value,index)=>Math.round(.23*value+.77*muted[index]))
          : chosen(face)
            ? face.color.map((value,index)=>Math.round(.47*value+.53*selectedTone[index]))
            : face.color,
        target:pickable(face)?face.target:"",
      }));
      const row=(axis,pan,factor)=>[...axis.map(x=>x*factor),(pan-dot(axis,view.center))*factor];
      const matrix=[row([cy,0,sy],view.pan[0],2*scale/width),
        row([sp*sy,cp,-sp*cy],-view.pan[1],2*scale/height),row([-cp*sy,sp,cp*cy],0,-1/80)];
      projectForPick=project;
      projected=null;
      if(!layer?.(prepared,ctx,canvas,width,height,matrix,seconds)) {
        const faces=[];
        // Sin WebGL se muestrean las cañas interiores según la escala de pantalla.
        // Se mantienen ambos extremos de la cola y el paso real en primer plano.
        for(const face of prepared){
          const batch=face.batch;
          const step=batch?Math.max(1,Math.ceil(5/(scale*Math.abs(batch.dx)))):1;
          const last=batch?batch.count-1:0;
          for(let i=0;;i=Math.min(last,i+step)){
            const dx=i*(batch?.dx||0);
            const points=face.points.map(([x,y,z])=>project(moved([x+dx,y,z],face.motion)));
            faces.push({points,color:face.color});
            if(i===last)break;
          }
        }
        for(const face of faces)face.depth=face.points.reduce((sum,p)=>sum+p[2],0)/face.points.length;
        faces.sort((a,b)=>a.depth-b.depth);
        for(const {points,color} of faces) {
          ctx.fillStyle=`rgb(${color.join(",")})`;
          ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
        }
      }
      ctx.lineJoin='round';ctx.lineCap='round';
      for(const wire of geometry.wires.filter(w=>w.width>=1&&visible(w))) drawWire(wire);
      // Marcadores del sentido del proceso en las vistas de conjunto.
      if(seconds>=0&&geometry.flow&&!isolate){
        const path=geometry.flow,dist=[0];
        for(let i=1;i<path.length;i++)dist.push(dist[i-1]+Math.hypot(...subtract(path[i],path[i-1])));
        const n=dist.at(-1)>80?7:3;
        for(let j=0;j<n;j++){
          const d=dist.at(-1)*((seconds/12+j/n)%1);
          const i=dist.findIndex(v=>v>d);
          if(i<1)continue;
          const u=(d-dist[i-1])/(dist[i]-dist[i-1]);
          const [x,y]=project(path[i].map((v,k)=>path[i-1][k]*(1-u)+v*u));
          ctx.beginPath();ctx.arc(x,y,4.4,0,tau);ctx.fillStyle="#ad5114";ctx.fill();
          ctx.strokeStyle="#fff";ctx.lineWidth=1.6;ctx.stroke();
        }
      }
      hits=clean?[]:geometry.pins.filter(pickable).map(pin=>{
        const [x,y]=project(pin.point), r=pin.label?11:7;
        if(!pin.color)return {x,y,id:pin.id,radius:9};
        const selected=chosen(pin);
        ctx.globalAlpha=prominent(pin)?1:.28;
        ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=selected?"#b06c16":pin.color;ctx.fill();
        ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
        if(pin.label) {
          ctx.fillStyle='#fff';ctx.font='700 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(pin.label,x,y);
        }
        ctx.globalAlpha=1;
        return {x,y,id:pin.id,radius:16};
      });
      if(clean)return;
      const occupied=[];
      for(const label of geometry.labels.filter(pickable)) {
        if(width<label.minWidth)continue;
        const [x,y]=project(label.point);
        if(x<0||y<0||x>width||y>height)continue;
        ctx.font=width<500?"600 11px Segoe UI, sans-serif":"600 12px Segoe UI, sans-serif";
        const bounds=ctx.measureText(label.text).width+(width<500?12:18);
        const left=Math.max(7,Math.min(width-bounds-7,x-bounds/2+label.side*(width<500?20:43)));
        const top=Math.max(7,Math.min(height-30,y-(label.offsetY??46)));
        if(occupied.some(([a,b,w])=>left<a+w+5&&left+bounds+5>a&&Math.abs(top-b)<28))continue;
        occupied.push([left,top,bounds]);
        stroke([[x,y],[left+bounds/2,top+12]],label.color,1.15);
        ctx.fillStyle=label.color;
        ctx.beginPath();ctx.arc(x,y,3.1,0,tau);ctx.fill();
        ctx.fillStyle="#ffffff";
        ctx.beginPath();ctx.roundRect(left,top,bounds,23,5);ctx.fill();
        ctx.lineWidth=1;ctx.strokeStyle="#b7c2c7";ctx.stroke();
        ctx.fillStyle=label.color;ctx.textAlign="center";ctx.textBaseline="middle";
        ctx.fillText(label.text,left+bounds/2,top+11.5);
        if(label.id)hits.push({id:label.id,x:left+bounds/2,y:top+11.5,half:bounds/2,radius:12});
      }
    }
    function schedule() { if(!request)request=window.requestAnimationFrame(render); }
    const boundZoom=value=>Math.max(.38,Math.min(32,value));
    const pixelsAt=level=>Math.min(width/view.span[0],height/view.span[1])*level;
    function set(next) {
      view={...view,...next};
      view.pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,view.pitch));
      view.zoom=boundZoom(view.zoom);
      schedule();
    }
    function zoom(factor,anchor) {
      const level=boundZoom(view.zoom*factor);
      if(!anchor) {set({zoom:level});return;}
      const scale=pixelsAt(view.zoom), targetScale=pixelsAt(level);
      if(!scale||!targetScale)return;
      set({zoom:level,pan:view.pan.map((offset,i)=>offset+anchor[i]*(1/targetScale-1/scale))});
    }
    function pan(dx,dy) {
      const scale=pixelsAt(view.zoom);
      if(!scale)return;
      set({pan:[view.pan[0]+dx/scale,view.pan[1]+dy/scale]});
    }
    function measurePair([a,b]) {
      return {center:[(a[0]+b[0])/2,(a[1]+b[1])/2],dx:b[0]-a[0],dy:b[1]-a[1]};
    }
    function updatePair() {
      pairFrame=0;
      if(!pair||contact.size!==2)return;
      const previous=pair, next=measurePair([...contact.values()]);
      pair=next;
      const gap=Math.hypot(previous.dx,previous.dy), nextGap=Math.hypot(next.dx,next.dy);
      const spread=gap>=12&&nextGap>=12;
    const dx=next.center[0]-previous.center[0],dy=next.center[1]-previous.center[1];
      const rect=canvas.getBoundingClientRect();
      const anchor=[previous.center[0]-rect.left-width/2,previous.center[1]-rect.top-height/2];
      if(spread&&gap!==nextGap)zoom(nextGap/gap,anchor);
      if(panMode)rotateBy(dx,dy);
      else pan(dx,dy);
    }
    function modified(event) {return event.shiftKey||event.ctrlKey||event.metaKey;}
    function pick(x,y) {
      if(request){window.cancelAnimationFrame(request);render();}
      if(!prepared)return "";
      const nearest=hits.map(hit=>({...hit,distance:Math.hypot(hit.x-x,hit.y-y)}))
        .filter(hit=>hit.half?Math.abs(hit.x-x)<=hit.half&&Math.abs(hit.y-y)<=hit.radius:hit.distance<=hit.radius).sort((a,b)=>a.distance-b.distance)[0];
      if(nearest)return nearest.id;
      // Las rutas de cable aisladas no siempre tienen una malla sólida.
      let nearestWire="",limit=9;
      for(const {id,points} of wireHits)for(let i=1;i<points.length;i++){
        const [a,b]=points[i-1],dx=points[i][0]-a,dy=points[i][1]-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
        const gap=Math.hypot(a+t*dx-x,b+t*dy-y);
        if(gap<limit){limit=gap;nearestWire=id;}
      }
      if(nearestWire&&(!prepared.length||limit<=3))return nearestWire;
      // Proyectar la primera caña una vez. Desplazar el punto de prueba en lugar
      // de crear cientos de miles de caras para el resto de la hilera.
      projected??=prepared.map(face=>({points:face.points.map(p=>projectForPick(moved(p,face.motion))),target:face.target,batch:face.batch}));
      const origin=projectForPick([0,0,0]),unit=subtract(projectForPick([1,0,0]),origin);
      let best=-Infinity, selected="";
      for(const {points,target,batch} of projected) {
        const dx=(batch?.dx||0)*unit[0],dy=(batch?.dx||0)*unit[1],dz=(batch?.dx||0)*unit[2];
        let first=0,last=batch?batch.count-1:0;
        if(batch){
          // Descartar de una vez las copias cuyo rectángulo no contiene el toque.
          for(const [j,c,d] of [[0,x,dx],[1,y,dy]]){
            const values=points.map(p=>p[j]),lo=c-Math.max(...values),hi=c-Math.min(...values);
            if(Math.abs(d)<1e-8){if(lo>0||hi<0)last=-1;continue;}
            first=Math.max(first,Math.ceil(Math.min(lo/d,hi/d)));
            last=Math.min(last,Math.floor(Math.max(lo/d,hi/d)));
          }
        }
        for(let copy=first;copy<=last;copy++){
          const px=x-copy*dx,py=y-copy*dy;
          const [ax,ay,az]=points[0];
          for(let i=1;i<points.length-1;i++) {
            const [bx,by,bz]=points[i], [cx,cy,cz]=points[i+1];
            const denominator=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
            if(Math.abs(denominator)<1e-9)continue;
            const u=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/denominator;
            const v=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/denominator;
            if(u<0||v<0||u+v>1)continue;
            const depth=u*az+v*bz+(1-u-v)*cz+copy*dz;
            if(depth>best) {best=depth;selected=target;}
          }
        }
      }
      return selected||nearestWire;
    }
    function pickAt(event) {
      const rect=canvas.getBoundingClientRect();
      const id=pick(event.clientX-rect.left,event.clientY-rect.top);
      onSelect(id);
      if(canvas.closest(".immersive"))canvas.dispatchEvent(new CustomEvent("viewer-tap",{
        detail:{id,left:event.clientX>rect.left+rect.width/2}
      }));
    }
    function touchDown(event) {
      if(contact.size>=2)return;
      event.preventDefault();
      const position=[event.clientX,event.clientY];
      resumed=null;
      touchTap=contact.size?null:{id:event.pointerId,position};
      contact.set(event.pointerId,position);
      if(contact.size===2)pair=measurePair([...contact.values()]);
    }
    function touchMove(event) {
      const before=contact.get(event.pointerId);
      if(!before)return;
      const after=[event.clientX,event.clientY];
      contact.set(event.pointerId,after);
      if(contact.size===2) {
        if(!pairFrame)pairFrame=window.requestAnimationFrame(updatePair);
        return;
      }
      const origin=touchTap?.position||resumed;
      if(origin&&Math.hypot(after[0]-origin[0],after[1]-origin[1])<5)return;
      const [x,y]=origin||before;
      touchTap=null;resumed=null;
      if(panMode)pan(after[0]-x,after[1]-y);
      else rotateBy(after[0]-x,after[1]-y);
    }
    function touchEnd(event) {
      if(!contact.has(event.pointerId))return;
      if(pairFrame) {
        window.cancelAnimationFrame(pairFrame);
        updatePair();
      }
      contact.delete(event.pointerId);
      pair=null;
      resumed=contact.size===1?[...contact.values()][0]:null;
      if(event.type==="pointerup"&&touchTap?.id===event.pointerId)pickAt(event);
      touchTap=null;
    }
    canvas.addEventListener('pointerdown',event=>{
      if(event.pointerType==="touch") {touchDown(event);return;}
      if(pointer||![0,1,2].includes(event.button))return;
      event.preventDefault();
      canvas.focus({preventScroll:true});
      const forceOrbit=event.button===2||(event.button===1&&event.shiftKey);
      pointer={
        id:event.pointerId,x:event.clientX,y:event.clientY,moved:0,forceOrbit,
        pan:!forceOrbit&&(event.button===1||panMode||modified(event)),click:event.button===0&&!modified(event)&&!panMode,
      };
      canvas.classList.add('dragging');
      canvas.classList.toggle('panning',pointer.pan);
    });
    window.addEventListener('pointermove',event=>{
      if(event.pointerType==="touch") {touchMove(event);return;}
      if(pointer?.id!==event.pointerId)return;
      const dx=event.clientX-pointer.x, dy=event.clientY-pointer.y;
      pointer.x=event.clientX;pointer.y=event.clientY;pointer.moved+=Math.hypot(dx,dy);
      pointer.pan=pointer.pan||(!pointer.forceOrbit&&modified(event));
      if(pointer.pan) {
        canvas.classList.add('panning');
        pan(dx,dy);
      } else set({yaw:view.yaw+dx*.008,pitch:view.pitch+dy*.008});
    });
    function end(event) {
      if(event.pointerType==="touch") {touchEnd(event);return;}
      if(pointer?.id!==event.pointerId)return;
      if(event.type==='pointerup' && pointer.click && pointer.moved<4) {
        pickAt(event);
      }
      pointer=undefined;canvas.classList.remove('dragging','panning');
    }
    window.addEventListener('pointerup',end);
    window.addEventListener('pointercancel',end);
    canvas.addEventListener('contextmenu',event=>event.preventDefault());
    canvas.addEventListener('wheel',event=>{
      if(!event.deltaY)return;
      event.preventDefault();
      const rect=canvas.getBoundingClientRect();
      const units=event.deltaMode===1?16:event.deltaMode===2?height:1;
      const change=Math.max(-150,Math.min(150,event.deltaY*units));
      zoom(Math.exp(-change*.002),[event.clientX-rect.left-width/2,event.clientY-rect.top-height/2]);
    },{passive:false});
    canvas.addEventListener('keydown',event=>{
      const changes={ArrowLeft:{yaw:view.yaw-.14},ArrowRight:{yaw:view.yaw+.14},ArrowUp:{pitch:view.pitch-.11},ArrowDown:{pitch:view.pitch+.11},Home:initial};
      const shifts={ArrowLeft:[-22,0],ArrowRight:[22,0],ArrowUp:[0,-22],ArrowDown:[0,22]};
      if(shifts[event.key]&&(panMode||modified(event)))pan(...shifts[event.key]);
      else if(changes[event.key])set(changes[event.key]);
      else if(event.key==='+'||event.key==='=')zoom(1.18);
      else if(event.key==='-')zoom(1/1.18);
      else return;
      event.preventDefault();
    });
    new ResizeObserver(schedule).observe(canvas);
    return {
      seek(time){seconds=time;schedule();},
      show(next){geometry=next;invalidate();},set,zoom,reset(){set(initial);},
      home(next){initial={...initial,pan:[0,0],zoom:1,...next};set(initial);},
      setPanMode(active){panMode=active;canvas.classList.toggle('pan-mode',active);},
      highlight(layer,alone){highlight=layer;isolate=alone;invalidate();},
      select(ids){selection=new Set(ids);invalidate();},
    };
  }

  function bindPan(button,view) {
    const guide=button.closest(".viewer-panel").querySelector(".touch-guide");
    const caption=guide?.textContent;
    const touch=matchMedia("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
    const pref="pavan.giro.dedos";
    function apply(enabled){
      button.setAttribute("aria-pressed",String(enabled));
      view.setPanMode(enabled);
      if(guide)guide.textContent=enabled?caption.replace("Un dedo gira · Dos desplazan","Un dedo desplaza · Dos giran"):caption;
      button.textContent=touch?(enabled?"Giro · 2 dedos":"Giro · 1 dedo"):(enabled?"Girar":"Panear");
      button.title=touch?(enabled?"Cambiar a giro con un dedo":"Cambiar a giro con dos dedos"):button.textContent;
    }
    function restore(){
      let enabled=false;
      try{enabled=touch&&localStorage.getItem(pref)==="2";}catch{}
      apply(enabled);
    }
    restore();
    if(touch)window.addEventListener("pageshow",restore);
    button.addEventListener("click",()=>{
      const enabled=button.getAttribute("aria-pressed")!=="true";
      apply(enabled);
      if(touch)try{localStorage.setItem(pref,enabled?"2":"1");}catch{}
    });
  }

  function bindFullscreen(button,panel) {
    const root=document.documentElement;
    let expanded=false,hideTimer;
    const canvas=panel.querySelector("canvas"),stage=canvas.parentElement;
    const landscape=matchMedia("(orientation: landscape)");
    const touch=matchMedia("(pointer: coarse)");
    const leave=document.createElement("button");
    leave.type="button";
    leave.className="leave-immersive";
    leave.setAttribute("aria-label","Salir de pantalla completa");
    leave.textContent="↙";
    leave.hidden=true;
    stage.append(leave);
    leave.addEventListener("click",()=>button.click());
    canvas.addEventListener("viewer-tap",event=>{
      const {id,left}=event.detail;
      panel.classList.toggle("inspect-left",left);
      panel.classList.toggle("inspect-tap",!!id);
      // El fondo revela la salida. Una segunda pulsación en la pieza también la muestra.
      clearTimeout(hideTimer);
      leave.hidden=!!id&&!stage.querySelector(".scene-inspector").hidden;
      if(!leave.hidden)hideTimer=setTimeout(()=>{leave.hidden=true;},4300);
    });
    function active() {return expanded||document.fullscreenElement===panel;}
    function sync() {
      const value=active();
      const clean=value&&landscape.matches&&(touch.matches||navigator.maxTouchPoints>0||innerHeight<=540);
      if(panel.classList.contains("immersive")!==clean){
        panel.classList.toggle("immersive",clean);
        panel.classList.remove("inspect-tap","inspect-left");
        leave.hidden=true;
        canvas.dispatchEvent(new Event("viewer-mode"));
        if(clean)canvas.focus({preventScroll:true});
      }
      button.setAttribute("aria-pressed",String(value));
      const label=value?"Salir de pantalla completa":"Pantalla completa";
      button.setAttribute("aria-label",label);
      button.title=label;
      button.querySelector("span").textContent=value?"↙":"⛶";
    }
    function fallback(show) {
      expanded=show;
      panel.classList.toggle("expanded-view",show);
      root.classList.toggle("viewer-expanded",show);
      sync();
    }
    button.addEventListener("click",async()=>{
      if(document.fullscreenElement===panel) {await document.exitFullscreen();return;}
      if(expanded) {fallback(false);return;}
      if(document.fullscreenEnabled&&panel.requestFullscreen) {
        try {await panel.requestFullscreen();return;} catch {/* Algunos marcos no conceden pantalla completa. */}
      }
      fallback(true);
    });
    document.addEventListener("fullscreenchange",sync);
    window.addEventListener("resize",sync);
    landscape.addEventListener("change",sync);
    document.addEventListener("keydown",event=>{
      if(event.key==="Escape"&&expanded) {
        fallback(false);
        button.focus({preventScroll:true});
      }
    });
  }

  function bindInspector(view,canvas,close) {
    const card=canvas.parentElement.querySelector(".scene-inspector");
    const settings=canvas.closest(".viewer-panel").querySelector("[data-selection-settings]");
    const add=settings.querySelector("[data-add-selection]");
    const clearButton=settings.querySelector("button");
    const count=settings.querySelector("[data-selection-count]");
    const title=card.querySelector("[data-model]");
    const purpose=card.querySelector("[data-purpose]");
    const details=card.querySelector("[data-details]");
    const selected=new Set();
    let previous="", animation;
    function update() {
      count.textContent=selected.size===1?"1 seleccionado":`${selected.size} seleccionados`;
      clearButton.disabled=selected.size===0;
      view.select(selected);
    }
    function hide() {
      previous="";
      animation?.cancel();
      card.hidden=true;
    }
    card.querySelector("button").addEventListener("click",()=>{
      close(previous);
      canvas.focus({preventScroll:true});
    });
    clearButton.addEventListener("click",()=>close());
    return {
      multi(){return !settings.hidden&&add.checked;},
      has(id){return selected.has(id);},
      remove(id){selected.delete(id);if(previous===id)hide();update();},
      mode(enabled){settings.hidden=!enabled;},
      show(id,model,role,description) {
        const replay=previous!==id;
        previous=id;
        if(settings.hidden||!add.checked)selected.clear();
        selected.add(id);
        update();
        title.textContent=model;
        purpose.textContent=role;
        details.textContent=description;
        card.hidden=false;
        if(replay&&!matchMedia("(prefers-reduced-motion: reduce)").matches) {
          animation?.cancel();
          animation=card.animate([{opacity:0,transform:"translateY(6px)"},{opacity:1,transform:"translateY(0)"}],
            {duration:155,easing:"ease-out"});
        }
      },
      clear() {
        selected.clear();
        hide();
        update();
      },
    };
  }

  return {scene,orbit,bindPan,bindFullscreen,bindInspector};
})();
