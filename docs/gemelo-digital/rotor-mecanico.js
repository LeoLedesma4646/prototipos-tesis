// El mismo conjunto doble del secador, sin las volutas para descubrir los rodetes.
// La orientación local es X horizontal, Y vertical y Z paralela al eje.
window.createFanLab = function(canvas,overlay,redraw){
  const model=escena3D.scene();
  conjuntoSecador.build(model,[0,0,0],1,{cutaway:true});
  // Corte opcional. El eje atraviesa dos aros interiores y la jaula gira a 0,375×.
  let cut=false;
  const cutButton=document.getElementById("mech-cut");
  cutButton.onclick=()=>{cut=!cut;cutButton.textContent=cut?"Motor":"Ver eje";redraw()};
  function revolve([x,y,z],profile,n,color,metal){
    const sections=profile.map(([dz,r])=>Array.from({length:n},(_,i)=>{
      const theta=i*2*Math.PI/n;
      return [x+r*Math.cos(theta),y+r*Math.sin(theta),z+dz];
    }));
    for(let h=1;h<sections.length;h++){
      for(let j=0;j<n;j++){
        const b=(j+1)%n,lo=sections[h-1],hi=sections[h];
        model.face([lo[j],lo[b],hi[b],hi[j]],color,metal);
      }
    }
  }
  for(const sign of [-1,1]){
    const z=sign*.49;
    const race=(layer,inside,outside,color)=>model.mark(layer,()=>revolve([0,0,z],
      [[-.048,inside],[-.048,outside],[.048,outside],[.048,inside],[-.048,inside]],48,color,.7));
    race("interior",.084,.1275,"#bf8c42");
    race("exterior",.2125,.251,"#657981");
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      model.mark("jaula",()=>revolve([.17*Math.cos(a),.17*Math.sin(a),z],
        Array.from({length:9},(_,i)=>[-.042*Math.cos(Math.PI*i/8),.042*Math.sin(Math.PI*i/8)]),12,"#ccd4d8",.9));
    }
  }
  model.mark("interior",()=>revolve([0,0,0],[[-.275,0],[-.275,.199],[.275,.199],[.275,0]],48,"#82969e",.6));
  model.mark("masa",()=>model.box([.59,0,1.68],[.11,.17,.25],"#e39a17"));
  const gl=canvas.getContext("webgl",{antialias:true,alpha:false,preserveDrawingBuffer:true});
  const hud=overlay.getContext("2d");
  let yaw=1.02,pitch=.34,drag,zoom=1;
  const home=()=>{yaw=1.02;pitch=.34;zoom=1;document.getElementById("mech-zoom").textContent="Acercar";redraw()};
  const spin=f=>["izquierdo","derecho","eje","masa","interior"].includes(f.layer);
  const {sin,cos}=Math;
  const view=(dx,dy)=>{
    yaw+=dx*.012;pitch=Math.max(-1.35,Math.min(1.35,pitch+dy*.012));redraw();
  };
  canvas.addEventListener("pointerdown",e=>{drag=[e.pointerId,e.clientX,e.clientY]});
  canvas.addEventListener("pointermove",e=>{
    if(drag?.[0]!==e.pointerId)return;
    view(e.clientX-drag[1],e.clientY-drag[2]);drag=[e.pointerId,e.clientX,e.clientY];
  });
  for(const type of ["pointerup","pointercancel","pointerleave"])canvas.addEventListener(type,()=>{drag=null});
  canvas.addEventListener("keydown",e=>{
    const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
    if(d[e.key]){e.preventDefault();view(...d[e.key])}
    if(e.key==="Home")home();
  });
  document.getElementById("mech-home").onclick=home;
  document.getElementById("mech-zoom").onclick=e=>{zoom=zoom===1?1.45:1;e.currentTarget.textContent=zoom===1?"Acercar":"Alejar";redraw()};
  let draw;
  if(gl){
    const shader=(type,src)=>{
      const obj=gl.createShader(type);gl.shaderSource(obj,src);gl.compileShader(obj);
      if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
      return obj;
    };
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`
      attribute vec3 pos,norm,col;
      attribute float group;
      uniform mat3 camera;
      uniform vec2 spin,scale,cage;
      uniform float section;
      uniform vec3 displacement;
      varying vec3 tint;
      void main(){
        mat3 r=mat3(spin.x,spin.y,0.,-spin.y,spin.x,0.,0.,0.,1.);
        vec3 p=pos,n=norm;
        if((section>.5&&group < -1.5)||(section<.5&&group>1.5)){gl_Position=vec4(2.,2.,2.,1.);tint=vec3(0.);return;}
        if(group>3.5){
          mat3 bearing=mat3(cage.x,cage.y,0.,-cage.y,cage.x,0.,0.,0.,1.);
          p=bearing*p+displacement*.6;n=bearing*n;
        }else if(group>2.5)p+=displacement*.24;
        else if(group>0.5){p=r*p+displacement;n=r*n;}
        else if(group<-.5)p+=displacement*.24;
        vec3 q=camera*p;
        gl_Position=vec4(q.xy*scale,-q.z*.25,1.);
        vec3 v=camera*n;
        if(v.z<0.)v=-v;
        float l=max(dot(v,normalize(vec3(-.55,.85,.52))),0.);
        float spec=pow(max(dot(v,normalize(vec3(-.28,.47,1.))),0.),32.);
        tint=col*(.61+.55*l)+vec3(.31*spec);
      }
    `));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
      precision mediump float;varying vec3 tint;
      void main(){gl_FragColor=vec4(tint,1.);}
    `));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);gl.clearColor(1,1,1,1);
    const data=[];let baseCount=0;
    for(const f of model.faces){
      const vertex=v=>data.push(...v,...f.normal,...f.color.map(x=>x/244),({interior:2,exterior:3,jaula:4,motor:-2,caja:-2})[f.layer]??(spin(f)?1:0));
      for(let j=2;j<f.points.length;j++){vertex(f.points[0]);vertex(f.points[j-1]);vertex(f.points[j])}
      if(f.layer!=="masa")baseCount=data.length/10;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(const [i,k] of ["pos","norm","col","group"].entries()){
      const loc=gl.getAttribLocation(program,k);gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,i===3?1:3,gl.FLOAT,false,40,12*i);
    }
    const uniform=k=>gl.getUniformLocation(program,k);
    const section=uniform("section"),cage=uniform("cage"),cam=uniform("camera"),rot=uniform("spin"),size=uniform("scale"),offset=uniform("displacement");
    draw=(matrix,a,d,mass)=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(cam,false,matrix.flat());
      gl.uniform1f(section,cut?1:0);gl.uniform2f(cage,cos(a*.375),sin(a*.375));gl.uniform2f(rot,cos(a),sin(a));gl.uniform3fv(offset,d);
      gl.uniform2f(size,.425*zoom,.425*zoom*canvas.width/canvas.height);
      gl.drawArrays(gl.TRIANGLES,0,mass?data.length/10:baseCount);
    };
  }else{
    // Alternativa sin GPU. Proyectar las mismas caras y ordenar por profundidad.
    const ctx=canvas.getContext("2d");
    draw=(m,a,d,mass)=>{
      const k=canvas.width*.2125*zoom;
      ctx.clearRect(0,0,canvas.width,canvas.height);
      const faces=model.faces.filter(f=>(mass||f.layer!=="masa")&&!(cut?["motor","caja"]:["interior","exterior","jaula"]).includes(f.layer)).map(f=>{
        const points=f.points.map(([x,y,z])=>{
          if(f.layer==="jaula")[x,y]=[x*cos(a*.375)-y*sin(a*.375),x*sin(a*.375)+y*cos(a*.375)];
          if(spin(f))[x,y,z]=[x*cos(a)-y*sin(a)+d[0],x*sin(a)+y*cos(a)+d[1],z+d[2]];
          return [0,1,2].map(j=>m[0][j]*x+m[1][j]*y+m[2][j]*z);
        });
        return {points,color:f.color,z:points.reduce((t,p)=>t+p[2],0)/points.length};
      });
      for(const f of faces.sort((a,b)=>a.z-b.z)){
        ctx.fillStyle="rgb("+f.color.join(",")+")";ctx.beginPath();
        f.points.forEach(([x,y])=>ctx.lineTo(canvas.width/2+x*k,canvas.height/2-y*k));ctx.fill();
      }
    };
  }
  return (a,d,mass,active,colors,camera)=>{
    if(camera)[yaw,pitch,zoom,cut]=camera;
    const c=cos(yaw),s=sin(yaw),p=cos(pitch),q=sin(pitch);
    const basis=[[c,s*q,-s*p],[0,p,q],[s,-c*q,c*p]];
    draw(basis,a,d,mass);
    hud.setTransform(2,0,0,2,0,0);hud.clearRect(0,0,380,250);
    hud.textBaseline="middle";hud.textAlign="center";hud.font="bold 13px system-ui";
    // Las tres flechas siguen la cámara. No confundir con X/Y/Z físicos del sensor.
    const ox=sin(yaw)>=0?331:48,oy=49;
    basis.forEach(([x,y],i)=>{
      const b=Math.atan2(-y,x),u=ox+31*x,v=oy-31*y;
      hud.strokeStyle=hud.fillStyle=colors[i];hud.lineWidth=i===active?3.4:1.8;
      hud.beginPath();hud.moveTo(ox,oy);hud.lineTo(u,v);hud.stroke();
      hud.beginPath();hud.moveTo(u,v);
      for(const t of [-.54,.54])hud.lineTo(u-8*cos(b+t),v-8*sin(b+t));
      hud.fill();hud.fillText("XYZ"[i],u+10*cos(b),v+10*sin(b));
    });
    hud.fillStyle="#334f68";hud.font="12px system-ui";hud.textAlign="right";
    hud.fillText("Giro lento · movimiento ampliado",372,237);
  };
};
