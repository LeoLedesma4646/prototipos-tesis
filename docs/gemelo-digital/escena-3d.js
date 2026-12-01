"use strict";

window.escena3D = (() => {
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
    const faces=[], wires=[], pins=[];
    function face(points,color) {
      const normal=normalized(cross(subtract(points[1],points[0]),subtract(points.at(-1),points[0])));
      faces.push({points,color:material(color,.76+.35*Math.abs(dot(normal,light)))});
    }
    function box([x,y,z],[w,h,d],color) {
      const vertices=Array.from({length:8},(_,i)=>[x+(i&1?w/2:-w/2),y+(i&2?h/2:-h/2),z+(i&4?d/2:-d/2)]);
      for (const side of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]) face(side.map(i=>vertices[i]),color);
    }
    function ring([x,y,z],profile,color,segments=42) {
      const points=profile.map(([offset,r])=>Array.from({length:segments},(_,i)=>{
        const theta=tau*i/segments;
        return [x+Math.cos(theta)*r,y+Math.sin(theta)*r,z+offset];
      }));
      loft(points,color);
    }
    function loft(sections,color) {
      for(let level=1;level<sections.length;level++) {
        const a=sections[level-1], b=sections[level];
        for(let i=0;i<a.length;i++) { const j=(i+1)%a.length;face([a[i],a[j],b[j],b[i]],color); }
      }
    }
    function path(points,color,width=2,dash=[]) { wires.push({points,color,width,dash}); }
    function pin(point,id,label,color) { pins.push({point,id,label,color}); }
    return {faces,wires,pins,face,box,ring,loft,path,pin};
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
      attribute vec3 position;
      attribute vec3 color;
      varying vec3 ink;
      void main(){gl_Position=vec4(position,1.0);ink=color;}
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
    for(const [name,offset] of [["position",0],["color",12]]) {
      const location=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,3,gl.FLOAT,false,24,offset);
    }
    return function paint(faces,ctx,canvas,w,h) {
      if(gl.isContextLost())return false;
      if(surface.width!==canvas.width||surface.height!==canvas.height) {
        surface.width=canvas.width;
        surface.height=canvas.height;
      }
      gl.viewport(0,0,surface.width,surface.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const vertices=[];
      for(const {points,color} of faces) {
        const shade=color.map(channel=>channel/255);
        for(let i=1;i<points.length-1;i++) {
          for(const [x,y,z] of [points[0],points[i],points[i+1]]) {
            vertices.push(x*2/w-1,1-y*2/h,-z/18,...shade);
          }
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
      ctx.drawImage(surface,0,0,w,h);
      return true;
    };
  }

  function orbit(canvas,{initial,span,center=[0,0,0],onSelect=()=>{}}) {
    const ctx=canvas.getContext('2d');
    const layer=depthLayer();
    initial={...initial,center};
    let view={...initial}, geometry=scene(), pointer, width, height, hits=[];
    let request=0;
    function render() {
      request=0;
      const rect=canvas.getBoundingClientRect();
      width=rect.width;height=rect.height;
      if (!width||!height) return;
      const pixelRatio=Math.min(window.devicePixelRatio||1,2);
      if(canvas.width!==Math.round(width*pixelRatio)||canvas.height!==Math.round(height*pixelRatio)) {
        canvas.width=Math.round(width*pixelRatio);canvas.height=Math.round(height*pixelRatio);
      }
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.clearRect(0,0,width,height);
      const cy=Math.cos(view.yaw), sy=Math.sin(view.yaw), cp=Math.cos(view.pitch), sp=Math.sin(view.pitch);
      const scale=Math.min(width/span[0],height/span[1])*view.zoom;
      function project(point) {
        const [x,y,z]=subtract(point,view.center);
        const horizontal=cy*x+sy*z, depth=-sy*x+cy*z;
        return [width/2+horizontal*scale,height/2-(cp*y-sp*depth)*scale,sp*y+cp*depth];
      }
      function stroke(points,color,lineWidth,dash=[]) {
        ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.setLineDash(dash);
        ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);
      }
      for(const wire of geometry.wires.filter(w=>w.width<1)) stroke(wire.points.map(project),wire.color,wire.width,wire.dash);
      const faces=geometry.faces.map(({points,color})=>({points:points.map(project),color}));
      if(!layer?.(faces,ctx,canvas,width,height)) {
        for(const face of faces)face.depth=face.points.reduce((sum,p)=>sum+p[2],0)/face.points.length;
        faces.sort((a,b)=>a.depth-b.depth);
        for(const {points,color} of faces) {
          ctx.fillStyle=`rgb(${color.join(",")})`;
          ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
        }
      }
      ctx.lineJoin='round';ctx.lineCap='round';
      for(const wire of geometry.wires.filter(w=>w.width>=1)) stroke(wire.points.map(project),wire.color,wire.width,wire.dash);
      hits=geometry.pins.map(pin=>{
        const [x,y]=project(pin.point), r=pin.label?11:7;
        if(!pin.color)return {x,y,id:pin.id,radius:9};
        ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=pin.color;ctx.fill();
        ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
        if(pin.label) {
          ctx.fillStyle='#fff';ctx.font='700 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(pin.label,x,y);
        }
        return {x,y,id:pin.id,radius:16};
      });
    }
    function schedule() { if(!request)request=window.requestAnimationFrame(render); }
    function set(next) {
      view={...view,...next};
      view.pitch=Math.max(-1.36,Math.min(1.36,view.pitch));
      view.zoom=Math.max(.65,Math.min(2.3,view.zoom));
      schedule();
    }
    function zoom(factor) {set({zoom:view.zoom*factor});}
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      canvas.focus({preventScroll:true});
      pointer={id:event.pointerId,x:event.clientX,y:event.clientY,moved:0};
      canvas.classList.add('dragging');
    });
    window.addEventListener('pointermove',event=>{
      if(pointer?.id!==event.pointerId)return;
      const dx=event.clientX-pointer.x, dy=event.clientY-pointer.y;
      pointer.x=event.clientX;pointer.y=event.clientY;pointer.moved+=Math.hypot(dx,dy);
      set({yaw:view.yaw+dx*.008,pitch:view.pitch+dy*.008});
    });
    function end(event) {
      if(pointer?.id!==event.pointerId)return;
      if(event.type==='pointerup' && pointer.moved<4) {
        const rect=canvas.getBoundingClientRect();
        const nearest=hits.map(hit=>({...hit,distance:Math.hypot(hit.x-event.clientX+rect.left,hit.y-event.clientY+rect.top)}))
          .filter(hit=>hit.distance<=hit.radius).sort((a,b)=>a.distance-b.distance)[0];
        if(nearest)onSelect(nearest.id);
      }
      pointer=undefined;canvas.classList.remove('dragging');
    }
    window.addEventListener('pointerup',end);
    window.addEventListener('pointercancel',end);
    canvas.addEventListener('keydown',event=>{
      const changes={ArrowLeft:{yaw:view.yaw-.14},ArrowRight:{yaw:view.yaw+.14},ArrowUp:{pitch:view.pitch-.11},ArrowDown:{pitch:view.pitch+.11},Home:initial};
      if(changes[event.key])set(changes[event.key]);
      else if(event.key==='+'||event.key==='=')zoom(1.18);
      else if(event.key==='-')zoom(1/1.18);
      else return;
      event.preventDefault();
    });
    new ResizeObserver(schedule).observe(canvas);
    return {show(next){geometry=next;schedule();},set,zoom,reset(){set(initial);}};
  }

  return {scene,orbit};
})();
