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
    function face(points,color) {
      const normal=normalized(cross(subtract(points[1],points[0]),subtract(points.at(-1),points[0])));
      faces.push({points,color:material(color,.76+.35*Math.abs(dot(normal,light))),layer,target:target||layer});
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
    function path(points,color,width=2,dash=[],radius=0) { wires.push({points,color,width,dash,radius,layer}); }
    function pin(point,id,label,color) { pins.push({point,id,label,color,layer}); }
    return {faces,wires,pins,face,box,ring,loft,path,pin,mark,identify};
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
    initial={...initial,center,span,pan:[0,0]};
    let view={...initial}, geometry=scene(), pointer, width, height, hits=[], projected=[];
    let panMode=false, highlight="", isolate=false, selection=new Set();
    const contact=new Map();
    let touchTap, pair, pairFrame=0;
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
      const visible=element=>!isolate||prominent(element);
      const pickable=element=>prominent(element)||(selectionLayer&&!isolate);
      function drawWire(wire) {
        ctx.globalAlpha=prominent(wire)?1:.17;
        const strokeWidth=filtering&&prominent(wire)?wire.width*1.42:wire.width;
        stroke(wire.points.map(project),wire.color,strokeWidth,wire.dash,wire.radius);
        ctx.globalAlpha=1;
      }
      for(const wire of geometry.wires.filter(w=>w.width<1&&visible(w))) drawWire(wire);
      const muted=[224,235,234];
      const selectedTone=[255,199,91];
      const faces=geometry.faces.filter(visible).map(face=>({
        points:face.points.map(project),
        color:!prominent(face)
          ? face.color.map((value,index)=>Math.round(.23*value+.77*muted[index]))
          : chosen(face)
            ? face.color.map((value,index)=>Math.round(.47*value+.53*selectedTone[index]))
            : face.color,
        target:pickable(face)?face.target:"",
      }));
      projected=faces;
      if(!layer?.(faces,ctx,canvas,width,height)) {
        for(const face of faces)face.depth=face.points.reduce((sum,p)=>sum+p[2],0)/face.points.length;
        faces.sort((a,b)=>a.depth-b.depth);
        for(const {points,color} of faces) {
          ctx.fillStyle=`rgb(${color.join(",")})`;
          ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
        }
      }
      ctx.lineJoin='round';ctx.lineCap='round';
      for(const wire of geometry.wires.filter(w=>w.width>=1&&visible(w))) drawWire(wire);
      hits=geometry.pins.filter(pickable).map(pin=>{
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
    }
    function schedule() { if(!request)request=window.requestAnimationFrame(render); }
    const boundZoom=value=>Math.max(.38,Math.min(32,value));
    const pixelsAt=level=>Math.min(width/view.span[0],height/view.span[1])*level;
    function set(next) {
      view={...view,...next};
      view.pitch=Math.max(-1.36,Math.min(1.36,view.pitch));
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
      const twist=spread ? Math.atan2(previous.dx*next.dy-previous.dy*next.dx,previous.dx*next.dx+previous.dy*next.dy) : 0;
      const rect=canvas.getBoundingClientRect();
      const anchor=[previous.center[0]-rect.left-width/2,previous.center[1]-rect.top-height/2];
      if(spread&&gap!==nextGap)zoom(nextGap/gap,anchor);
      set({yaw:view.yaw+(next.center[0]-previous.center[0])*.008+twist,
        pitch:view.pitch+(next.center[1]-previous.center[1])*.008});
    }
    function modified(event) {return event.shiftKey||event.ctrlKey||event.metaKey;}
    function pick(x,y) {
      const nearest=hits.map(hit=>({...hit,distance:Math.hypot(hit.x-x,hit.y-y)}))
        .filter(hit=>hit.distance<=hit.radius).sort((a,b)=>a.distance-b.distance)[0];
      if(nearest)return nearest.id;
      let best=-Infinity, selected="";
      for(const {points,target} of projected) {
        const [ax,ay,az]=points[0];
        for(let i=1;i<points.length-1;i++) {
          const [bx,by,bz]=points[i], [cx,cy,cz]=points[i+1];
          const denominator=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
          if(Math.abs(denominator)<1e-9)continue;
          const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/denominator;
          const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/denominator;
          if(u<0||v<0||u+v>1)continue;
          const depth=u*az+v*bz+(1-u-v)*cz;
          if(depth>best) {best=depth;selected=target;}
        }
      }
      return selected;
    }
    function pickAt(event) {
      const rect=canvas.getBoundingClientRect();
      onSelect(pick(event.clientX-rect.left,event.clientY-rect.top));
    }
    function touchDown(event) {
      if(contact.size>=2)return;
      event.preventDefault();
      const position=[event.clientX,event.clientY];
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
      if(touchTap&&Math.hypot(after[0]-touchTap.position[0],after[1]-touchTap.position[1])<5)return;
      const [x,y]=touchTap?.position||before;
      touchTap=null;
      pan(after[0]-x,after[1]-y);
    }
    function touchEnd(event) {
      if(!contact.has(event.pointerId))return;
      if(pairFrame) {
        window.cancelAnimationFrame(pairFrame);
        updatePair();
      }
      contact.delete(event.pointerId);
      pair=null;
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
      show(next){geometry=next;schedule();},set,zoom,reset(){set(initial);},
      setPanMode(active){panMode=active;canvas.classList.toggle('pan-mode',active);},
      highlight(layer,alone){highlight=layer;isolate=alone;schedule();},
      select(ids){selection=new Set(ids);schedule();},
    };
  }

  function bindPan(button,view) {
    button.addEventListener("click",()=>{
      const enabled=button.getAttribute("aria-pressed")!=="true";
      button.setAttribute("aria-pressed",String(enabled));
      view.setPanMode(enabled);
    });
  }

  function bindFullscreen(button,panel) {
    const root=document.documentElement;
    let expanded=false;
    function active() {return expanded||document.fullscreenElement===panel;}
    function sync() {
      const value=active();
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
