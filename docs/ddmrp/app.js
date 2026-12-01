(function(){
  'use strict';
  const core = globalThis.DDMRP;
  const get = id => document.getElementById(id);
  const key = 'tesis-ddmrp-p1-v1';
  const format = new Intl.NumberFormat('es-PE',{minimumFractionDigits:1,maximumFractionDigits:1});
  const tonnes = kg => format.format(kg/1000);
  const mass = kg => `${tonnes(kg)} t`;
  const hourText = hours => `${format.format(hours)} h`;
  const durationText = hours => hours < 1 ? (hours < 1/60 ? '<1 min' : `${Math.round(hours*60)} min`) : hourText(hours);
  const wallDate = new Intl.DateTimeFormat('es-PE',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Lima'});
  const whole = new Intl.NumberFormat('es-PE',{maximumFractionDigits:0});
  const fixed = kg => whole.format(kg);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles = {pending:'Por confirmar',confirmed:'En tránsito',received:'Recibida',declined:'Sin confirmación'};
  const stored = () => {
    try {
      const s = JSON.parse(localStorage.getItem(key));
      if (s?.silos?.length === 4 && Array.isArray(s.history) && Array.isArray(s.orders)) {
        s.silos.forEach((silo,i) => { silo.capacity = core.capacities[i]; });
        if (s.params?.handling===undefined) s.params = {...core.defaults,...s.params,external:s.params?.external===24?core.defaults.external:s.params?.external ?? core.defaults.external};
        for (const order of s.orders) if (!Number.isFinite(order.issuedWall)) order.legacy = true;
        return s;
      }
    } catch { /* First visit or storage unavailable. */ }
    const s = core.create(); core.record(s); return s;
  };
  let monitor = stored();
  let demo = false, timeline = null, cursor = 0, timer = null, receiving = false, lastLive = 0, submitHandler = null;
  let playedHours = 0, lastFrame = null, orderMarkup = null, eventMarkup = null;
  const view = () => demo ? timeline.frames[cursor] : monitor;
  const historyRows = () => demo ? timeline.history.slice(0,cursor+1) : monitor.history;
  const speed = () => Number(get('speed').value);
  function when(hour) {
    if (!demo) return `h ${format.format(hour)}`;
    const minutes = Math.round(hour * 60);
    const hh = String(Math.floor(minutes / 60) % 24).padStart(2,'0');
    const mm = String(minutes % 60).padStart(2,'0');
    return `Día ${1 + Math.floor(minutes / 1440)} · ${hh}:${mm}`;
  }
  const orderTime = (hour,wall) => Number.isFinite(wall) ? wallDate.format(wall) : when(hour);
  const expectedTime = o => orderTime(o.eta,o.expectedWall);
  function expectedAvailability(o,conservative=false) {
    const starts=o.truckAt ?? o.eta;
    const available=conservative?core.conservativeAvailability(o):starts+(o.handling || 0);
    const wall=o.truckWall ?? o.expectedWall;
    return orderTime(available,Number.isFinite(wall)?wall+(available-starts)*3600000:undefined);
  }
  function syncMonitorClock() {
    const now = Date.now();
    const minutes = Number.isFinite(monitor.wallNow) ? Math.max(0,Math.floor((now-monitor.wallNow)/60000)) : 0;
    if (minutes) monitor.hour += minutes/60;
    if (minutes || !Number.isFinite(monitor.wallNow)) monitor.wallNow = now;
    return minutes>0;
  }
  function stampMonitor() {
    syncMonitorClock();
    monitor.wallNow = Date.now();
  }
  function rebuildDemo() {
    timeline = core.demo(get('scenario').value, core.demoHours, Number(get('external-time').value),Number(get('external-handling').value));
    get('seek').max = timeline.frames.length - 1;
    const activation = timeline.frames.findIndex(frame=>frame.events.some(e=>e.title==='Solicitar reposición externa'));
    get('jump-external').hidden = activation < 0;
    get('jump-external').onclick = () => {stopPlayback();seek(activation);};
  }
  function persist() {
    try { localStorage.setItem(key,JSON.stringify(monitor)); } catch { /* The current session remains usable. */ }
  }
  function notice(message,tone='good') {
    const box = get('message');
    box.textContent = message; box.dataset.tone = tone; box.hidden = !message;
  }
  function mutate(action, message) {
    try { stampMonitor();action(); core.record(monitor); persist(); notice(message); render(); return true; }
    catch(error) { notice(error.message,'bad'); return false; }
  }
  function switchView() {
    demo = location.hash !== '#monitoreo';
    if (!location.hash) history.replaceState(null,'','#demostracion');
    if (demo && !timeline) rebuildDemo();
    if (!demo) {stopPlayback();syncMonitorClock();}
    document.body.classList.toggle('demo',demo);
    get('demo-controls').hidden = !demo;
    get('demo-story').hidden = !demo;
    get('demo-tab').setAttribute('aria-current',demo ? 'page':'false');
    get('monitor-tab').setAttribute('aria-current',demo ? 'false':'page');
    get('mode').textContent = demo ? 'Demostración · Datos sintéticos' : 'Monitoreo operativo';
    notice('');
    render();
  }
  function displaySilos(s) {
    const grid = get('silos');
    if (!grid.children.length) grid.innerHTML = s.silos.map(k => `<article class="card silo">
      <div class="title-row"><h3>Silo ${k.id}</h3><span class="chip"></span></div>
      <div class="silo-body"><div class="vessel" role="img"><div class="vessel-fill"></div></div>
      <div><strong></strong><p></p></div></div><p class="silo-note"></p></article>`).join('');
    s.silos.forEach((k,i) => {
      const percent = k.kg/k.capacity*100;
      const article = grid.children[i];
      const notes = [k.source, k.held ? `Retenido ${mass(k.held)}`:'', k.committed ? `Comprometido ${mass(k.committed)}`:''].filter(Boolean).join(' · ');
      article.querySelector('.chip').textContent = k.included?'P1':'Fuera de P1';
      article.querySelector('.vessel').setAttribute('aria-label',`${format.format(percent)} % de llenado`);
      article.querySelector('.vessel-fill').style.height = `${percent}%`;
      article.querySelector('.silo-body strong').textContent = `${format.format(percent)} %`;
      article.querySelector('.silo-body p').textContent = `${mass(k.kg)} de ${k.capacity/1000} t`;
      article.querySelector('.silo-note').textContent = notes;
    });
  }
  function displayOrders(s) {
    const markup = s.orders.length ? s.orders.map(o => {
      const late = o.status==='confirmed' && o.received===0 && o.truckAt===undefined && o.eta < s.hour;
      const external=o.source==='Proveedor externo';
      const duration = core.orderLeadTime(o);
      const repos = duration===null ? (o.status==='received'?'Sin registro':'—')
        : `<strong>${esc(durationText(duration))}</strong><span class="order-date">${orderTime(o.completedAt,o.completedWall)}</span>`;
      return `<tr>
      <td>#${o.id}</td><td>${o.source}</td><td>${mass(o.qty)}</td><td>${mass(o.confirmed)}</td><td>${mass(o.received)}</td>
      <td><span class="chip" data-tone="${o.status==='received'?'good':o.status==='declined'||late?'bad':'warn'}">${late?'En retraso':o.status==='confirmed' && (o.received>0 || o.truckAt!==undefined)?'En descarga':titles[o.status]}</span></td>
      <td>${Number.isFinite(o.eta)?expectedTime(o):'—'}${o.handling && o.status==='confirmed'?`<span class="order-date">Utilizable ${expectedAvailability(o)}</span>`:''}</td><td>${repos}</td><td>${demo?'':o.status==='pending'?`<button class="button secondary" data-confirm="${o.id}" type="button">Confirmar molino</button>`:o.status==='confirmed'?`<div class="actions">${external && o.truckAt===undefined?`<button class="button secondary" data-truck="${o.id}" type="button">Registrar camión</button>`:''}<button class="button secondary" data-receive="${o.id}" type="button">Registrar recepción</button></div>`:''}</td></tr>`;
    }).join('') : '<tr><td colspan="9" class="muted">Aún no hay órdenes emitidas.</td></tr>';
    if (markup !== orderMarkup) {get('orders').innerHTML = markup;orderMarkup=markup;}
    const stats = ['Molino','Proveedor externo'].map(source=>{
      const {count,mean,deviation}=core.leadStats(s.orders,source);
      const summary = count ? `${count} ${count===1?'recepción':'recepciones'} · media ${esc(durationText(mean))} · desv. est. ${deviation===null?'—':hourText(deviation)}` : 'Sin recepciones completas registradas';
      return `<div><strong>${source}</strong><span>${summary}</span></div>`;
    }).join('');
    if (get('order-stats').innerHTML!==stats) get('order-stats').innerHTML=stats;
  }
  function displaySupply(s,v,f) {
    const watch = core.coverageWatch(s,v,f);
    const box = get('supply-alert');
    box.hidden = !(f || watch.waiting || watch.externalOrder || watch.risk || watch.hasLate);
    box.dataset.tone = f || watch.risk || (watch.waiting && v.cover <= s.params.external) ? 'bad' : 'warn';
    get('supply-cover').textContent = hourText(v.cover);
    if (f) {
      get('supply-title').textContent = 'Solicitar reposición externa';
      get('supply-message').textContent = `${f.reason}. Pedir ${mass(f.gap)} de harina fortificada a un proveedor homologado.`;
      get('supply-deadline-label').textContent = 'Plazo desfavorable desde compra';
      get('supply-deadline').textContent = hourText(v.guard.externalHours);
    } else if (watch.waiting) {
      get('supply-title').textContent = 'Molino sin confirmar';
      get('supply-message').textContent = 'Consultar disponibilidad externa. Se compra el saldo al tocar la reserva de protección o al vencer el turno, lo que ocurra primero.';
      get('supply-deadline-label').textContent = 'Espera segura restante';
      get('supply-deadline').textContent = hourText(watch.remaining);
    } else if (watch.externalOrder) {
      const o=watch.externalOrder;
      get('supply-title').textContent = o.received>0 ? 'Recepción externa en curso' : watch.externalLate ? 'Camión demorado'
        : o.truckAt!==undefined ? 'Camión en planta' : 'Compra externa en camino';
      const routeStatus = o.received>0 ? `${mass(o.received)} ya liberadas.` : `Disponibilidad en el escenario desfavorable: ${expectedAvailability(o,true)}.`;
      get('supply-message').textContent = `${mass(o.confirmed-o.received)} pendientes. ${routeStatus}${watch.risk?' Revisar el faltante proyectado.':''}`;
      get('supply-deadline-label').textContent = o.received>0?'Estado de la descarga':'Espera conservadora';
      get('supply-deadline').textContent = o.received>0 ? 'En recepción' : watch.externalHours>0 ? hourText(watch.externalHours) : 'Plazo agotado';
    } else {
      get('supply-title').textContent = watch.risk ? 'Cobertura de harina en riesgo' : 'Orden con ETA vencida';
      get('supply-message').textContent = watch.hasLate ? 'Verificar el atraso y actualizar la llegada con Abastecimiento.' : 'El inventario utilizable puede agotarse antes de recibir la reposición.';
      get('supply-deadline-label').textContent = watch.next?'Tiempo hasta la llegada':'Plazo de referencia';
      get('supply-deadline').textContent = hourText(watch.path);
    }
    const p=s.params;
    const leadMarkup = `<dl><div><dt>Molino por tubería</dt><dd>${p.lead} h hasta harina disponible · desv. est. de ${core.internalSd} h</dd></div>
      <div><dt>Proveedor por camión</dt><dd>${p.external-p.handling} h de viaje y despacho + ${p.handling} h de descarga y liberación · desv. est. de ${p.externalSd} h</dd></div>
      <div><dt>Alerta temprana</dt><dd>${mass(v.guard.warningKg)} con un turno de hasta ${p.shift} h</dd></div></dl>
      <p>El rojo sin entrega fiable usa el plazo externo desfavorable, la gestión de compra y 2 h de margen operativo.</p>`;
    if (get('lead-times').innerHTML !== leadMarkup) get('lead-times').innerHTML=leadMarkup;
    return watch;
  }
  function drawGauge(v) {
    const cap=v.capacity;
    const red=Math.min(v.zones.red,cap);
    const yellow=Math.min(v.zones.yellow,cap);
    const position = kg=>cap ? 100*kg/cap : 0;
    get('stock-red').style.width=`${position(red)}%`;
    get('stock-yellow').style.width=`${position(yellow-red)}%`;
    get('stock-green').style.width=`${position(cap-yellow)}%`;
    get('stock-marker').style.left=`${position(Math.min(v.stock,cap))}%`;
    get('gauge-red-max').textContent=mass(red);
    get('gauge-yellow-max').textContent=mass(yellow);
    get('gauge-max').textContent=`${whole.format(cap/1000)} t`;
    get('gauge-red-label').hidden=red===0;
    get('gauge-yellow-label').hidden=yellow===red;
    get('gauge-green-label').hidden=cap===yellow;
    const limits = cap>yellow?` Rojo hasta ${mass(red)}, amarillo hasta ${mass(yellow)}, verde hasta ${mass(cap)}.`:'';
    get('stock-gauge').setAttribute('aria-label',`${mass(v.stock)} de harina utilizable de ${mass(cap)} de capacidad.${limits}`);
  }
  function drawChart(s,v) {
    const canvas = get('chart'), width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = window.devicePixelRatio || 1;
    if(canvas.width!==Math.round(width*dpr))canvas.width=Math.round(width*dpr);
    if(canvas.height!==Math.round(height*dpr))canvas.height=Math.round(height*dpr);
    const ctx = canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const history = historyRows();
    const stride = Math.max(1,Math.ceil(history.length / 650));
    const rows = history.length ? history.filter((_,i)=>i%stride===0 || i===history.length-1) : [{hour:s.hour,stock:v.stock}];
    const left=38, right=width-13, top=12, bottom=height-29;
    const thresholds=[
      {kg:v.zones.red,color:'#ad3841',label:'Umbral rojo',id:'chart-red'},
      {kg:v.zones.yellow,color:'#9c6811',label:'Umbral amarillo',id:'chart-yellow'},
    ];
    const upper = Math.max(v.capacity,v.stock,v.zones.yellow,1,...history.map(x=>x.stock));
    const start=rows[0].hour, end=demo?core.demoHours:Math.max(start+1, rows.at(-1).hour);
    const telemetry = rows.some(r=>r.timestamp);
    const x=(t,i)=>left+(telemetry ? i/Math.max(1,rows.length-1) : (t-start)/(end-start))*(right-left);
    const y=kg=>bottom-kg/upper*(bottom-top);
    ctx.font='11px "Segoe UI"';ctx.textBaseline='middle';
    for(let j=0;j<=4;j++){
      const kg=upper*j/4, yy=y(kg);
      ctx.strokeStyle='#e0ebeb';ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();
      ctx.fillStyle='#50666a';ctx.textAlign='right';ctx.fillText(Math.round(kg/1000),left-7,yy);
    }
    ctx.lineWidth=1.5;
    ctx.setLineDash([5,4]);
    for(const threshold of thresholds) {
      const yy=y(threshold.kg);
      const label=`${threshold.label} · ${mass(threshold.kg)}`;
      if(get(threshold.id).textContent!==label)get(threshold.id).textContent=label;
      ctx.strokeStyle=threshold.color;
      ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle='#08767b';ctx.lineWidth=2.5;
    ctx.beginPath();rows.forEach((r,i)=>i?ctx.lineTo(x(r.hour,i),y(r.stock)):ctx.moveTo(x(r.hour,i),y(r.stock)));ctx.stroke();
    const last=rows.at(-1);
    ctx.fillStyle='#08767b';ctx.beginPath();ctx.arc(x(last.hour,rows.length-1),y(last.stock),3.4,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#50666a';ctx.textAlign='left';ctx.fillText(demo?'Día 1':telemetry?'Primer registro':`h ${start}`,left,bottom+15);
    if (demo || telemetry || end>start+1) {ctx.textAlign='right';ctx.fillText(demo?'Día 30':telemetry?'Último registro':`h ${end}`,right,bottom+15);}
  }
  function render() {
    const s=view(), v=core.snapshot(s), f=core.fallback(s);
    const watch=displaySupply(s,v,f);
    const stockLow=v.stock<=v.zones.red, stockCaution=v.stock<=v.zones.yellow;
    const tone=stockLow||watch.risk?'bad':stockCaution?'warn':watch.status;
    get('stock-status').dataset.tone=tone;
    get('stock-state').textContent=watch.noStock?'Rojo · sin harina utilizable':watch.risk?'Rojo · riesgo de quiebre':stockLow?'Rojo · nivel bajo':watch.dependsOnReceipts?'Amarillo · depende de entregas':tone==='warn'?'Amarillo · vigilar':'Cobertura suficiente';
    get('stock-current').innerHTML=`${tonnes(v.stock)}<small>t</small>`;
    get('stock-note').textContent=watch.noStock ? 'La línea requiere harina liberada para operar.'
      : watch.gap!==null ? `${hourText(v.cover)} de cobertura actual · riesgo de faltante entre recepciones`
      : watch.risk ? `${hourText(v.cover)} de cobertura · ${hourText(watch.path)} requeridas con margen`
      : watch.dependsOnReceipts ? `${hourText(v.cover)} con harina disponible · vigilar las recepciones programadas`
      : `${hourText(v.cover)} de cobertura al consumo vigente`;
    drawGauge(v);
    get('pfn').textContent=mass(v.pfn);
    get('equation').innerHTML=`<strong>${mass(v.stock)}</strong> disponibles + <strong>${mass(v.inbound)}</strong> de pedidos confirmados − <strong>${mass(s.demand)}</strong> demanda calificada`;
    get('plan-reference').textContent=`Disparo DDMRP base ${mass(v.zones.yellow)} · objetivo base ${mass(v.zones.green)} · objetivo bajo la política de respaldo ${mass(v.policyTarget)}. Los pedidos se proyectan con el plazo desfavorable y pasan a la barra tras su recepción y liberación.`;
    get('decision-card').dataset.tone = !v.fits||f||tone==='bad'?'bad':tone==='warn'||v.pending||v.request?'warn':'good';
    get('signal').dataset.tone=get('decision-card').dataset.tone;
    get('signal').textContent = f?'Compra externa':watch.noStock?'Quiebre de harina':watch.risk?'Adelantar suministro':!v.fits?'Revisar capacidad':v.pending?'En confirmación':v.request?'Reposición activa':watch.dependsOnReceipts?'Vigilar recepciones':'Sin orden nueva';
    get('quantity').innerHTML=f?`${tonnes(f.gap)}<small>t externas</small>`:v.request?`${tonnes(v.request)}<small>t sugeridas</small>`:'<small>Sin reposición nueva</small>';
    get('advice').textContent = !v.fits ? 'El tope verde supera la capacidad de los silos asignados. Revisa el ciclo o reasigna capacidad.'
      : f ? `El molino tiene ${mass(f.gap)} pendientes de cubrir. Usar un proveedor homologado con harina fortificada.`
      : watch.risk && !v.request ? 'Priorizar el despacho de las órdenes abiertas. Solo la harina recibida y liberada está disponible para producir.'
      : v.pending ? 'Orden emitida. La cantidad se suma a la posición cuando el molino confirme su entrega.'
      : v.request ? `Solicitar ${fixed(v.request)} kg para cubrir el consumo y la reserva.`
      : watch.next?.received>0 ? `Orden #${watch.next.id} en recepción. ${mass(watch.next.confirmed-watch.next.received)} pendientes de liberar.`
      : watch.next ? `Próxima disponibilidad, escenario desfavorable: ${expectedAvailability(watch.next,true)}.` : watch.hasLate ? 'Revisar las órdenes con ETA vencida.' : 'El buffer está por encima del umbral amarillo.';
    get('issue').disabled = !v.request || v.pending || !!f || !v.fits;
    get('external').hidden = !f;
    get('cover').innerHTML=`Cobertura utilizable <strong>${hourText(v.cover)}</strong>${watch.risk?' · Riesgo antes de la próxima reposición':''}${s.lostHours>0?` · Parada acumulada ${hourText(s.lostHours)}`:''}`;
    get('policy-preview').textContent=v.capacity < v.guard.kg
      ? `La reserva de respaldo (${mass(v.guard.kg)}) supera la capacidad asignada.`
      : `Sin entrega fiable: alerta temprana a ${mass(v.guard.warningKg)} · rojo a ${mass(v.guard.kg)} (${hourText(v.guard.hours)}).`;
    get('capacity').textContent=`${core.capacities.reduce((a,b)=>a+b)/1000} t de capacidad nominal · ${mass(v.capacity)} asignadas a P1 · ${mass(v.physical)} físicas`;
    displaySilos(s);
    get('clock').textContent=when(s.hour);
    const markup=s.events.length?s.events.slice(0,4).map(e=>`<li data-tone="${e.tone}"><strong>${esc(e.title)}</strong><span class="muted">${when(e.hour)}${e.detail?' · '+esc(e.detail):''}</span></li>`).join(''):'<li class="muted">Sin movimientos registrados.</li>';
    if (markup !== eventMarkup) {get('events').innerHTML=markup;eventMarkup=markup;}
    displayOrders(s);
    if (demo) {
      get('hour').textContent=s.hour===core.demoHours?'30 días completos':when(s.hour);
      get('seek').value=cursor;
      const current=s.events[0];
      get('demo-story').hidden=!!f && current?.title==='Solicitar reposición externa';
      get('demo-story').dataset.tone=current?.tone || 'neutral';
      get('story-title').textContent=current?.title || 'Estado inicial';
      get('story-text').textContent=current?.detail || '';
      get('milestone').disabled = nextMilestone()===undefined;
    }
    get('parameters').textContent=`ADU ${fixed(s.params.adu)} kg/día · Plazo ${s.params.lead} h · Consumo ${fixed(s.params.rate)} kg/h · Revisión de confirmación ${s.params.shift} h.`;
    get('sales').disabled = v.zone!=='verde' || watch.status!=='good' || v.stock<=v.guard.warningKg;
    get('test-clock').hidden = !monitor.testHours;
    get('test-clock').textContent=monitor.testHours?`El ejercicio adelantó ${monitor.testHours} h el reloj de las alertas. El historial de órdenes conserva las fechas de registro.`:'';
    get('connection').textContent = receiving ? (lastLive ? 'Lecturas locales' : 'Esperando lecturas') : 'Registro manual';
    get('connection').dataset.tone = receiving && lastLive ? 'good':'neutral';
    get('sensor').textContent=receiving?'Desconectar lecturas':'Conectar lecturas';
    drawChart(s,v);
  }
  function stopPlayback(){
    if(timer!==null) cancelAnimationFrame(timer);
    document.body.classList.remove('playing');
    timer=null;lastFrame=null;get('play').textContent='Reproducir';
  }
  function seek(index) {
    cursor=index;playedHours=index*core.demoStep;lastFrame=null;render();
  }
  function playFrame(now) {
    if (lastFrame!==null) playedHours+=Math.min(100,now-lastFrame) / 1000 * speed();
    lastFrame=now;
    const index=Math.min(timeline.frames.length-1,Math.floor(playedHours/core.demoStep));
    if (index!==cursor) {cursor=index;render();}
    if (cursor===timeline.frames.length-1) stopPlayback();
    else timer=requestAnimationFrame(playFrame);
  }
  get('play').onclick=()=>{
    if(timer!==null){stopPlayback();return;}
    if(cursor===timeline.frames.length-1)seek(0);
    playedHours=cursor*core.demoStep;
    get('play').textContent='Pausar';
    document.body.classList.add('playing');
    timer=requestAnimationFrame(playFrame);
  };
  get('reset').onclick=()=>{stopPlayback();seek(0);};
  get('seek').oninput=e=>seek(Number(e.target.value));
  get('scenario').onchange=get('external-time').onchange=get('external-handling').onchange=()=>{stopPlayback();rebuildDemo();seek(0);};
  get('speed').onchange=()=>{get('playback-rate').textContent=`${speed()} h simuladas por segundo · 30 días en ${Math.round(core.demoHours/speed())} s.`;};
  function nextMilestone(){return timeline?.milestones.find(index=>index>cursor);}
  get('milestone').onclick=()=>{
    const next=nextMilestone();if(next===undefined)return;
    stopPlayback();seek(next);
  };
  function form(title,html,fn,button='Guardar') {
    get('dialog-title').textContent=title;get('form-content').innerHTML=html;get('form-error').hidden=true;get('submit-dialog').textContent=button;
    submitHandler=fn;get('dialog').showModal();
  }
  function field(label,name,value,min,max,step=1){
    return `<label>${label}<input type="number" name="${name}" value="${value}" min="${min}" max="${max}" step="${step}" required></label>`;
  }
  get('dialog-form').onsubmit=e=>{
    e.preventDefault();
    try{
      stampMonitor();
      const message=submitHandler(new FormData(e.currentTarget));
      get('dialog').close();core.record(monitor);persist();notice(message);render();
    } catch(error){get('form-error').textContent=error.message;get('form-error').hidden=false;}
  };
  for(const id of ['close-dialog','cancel-dialog'])get(id).onclick=()=>get('dialog').close();
  get('settings').onclick=()=>{
    const p=monitor.params;
    const split=monitor.demandParts || {overdue:0,today:monitor.demand,spike:0};
    form('Parámetros del buffer P1',`<p class="muted">Para reproducir el tope alternativo de 129 254 kg del Word, elige 12 h y la regla «Solo ciclo».</p><div class="form-grid">
      ${field('ADU · kg/día','adu',p.adu,1,500000)}${field('Plazo desacoplado · h','lead',p.lead,1,240)}${field('Ciclo de pedido · h','cycle',p.cycle,1,240)}
      ${field('Factor de plazo','leadFactor',p.leadFactor,.01,2,.01)}${field('Factor de variabilidad','variability',p.variability,0,2,.01)}${field('Consumo de línea · kg/h','rate',p.rate,1,100000)}
      ${field('Turno máximo de confirmación · h','shift',p.shift,1,24)}${field('Compra externa hasta harina utilizable · h','external',p.external,1,240)}
      ${field('Descarga y liberación externa · h','handling',p.handling,0,120,.25)}${field('Desv. est. externa · h','externalSd',p.externalSd,0,60,.25)}
      <label>Regla para el tramo verde<select name="greenMode"><option value="max" ${p.greenMode!=='cycle'?'selected':''}>Mayor entre plazo y ciclo</option><option value="cycle" ${p.greenMode==='cycle'?'selected':''}>Solo ciclo · alternativa de tesis</option></select></label></div>
      <h3>Demanda calificada</h3><div class="form-grid">${field('Vencida · kg','overdue',split.overdue,0,500000)}${field('De hoy · kg','today',split.today,0,500000)}${field('Picos calificados · kg','spike',split.spike,0,500000)}</div><p class="muted">Incluye picos dentro del horizonte definido por Planeamiento.</p>`,data=>{
        const numeric=Object.keys(core.defaults).filter(k=>k!=='greenMode');
        const next=Object.fromEntries(numeric.map(k=>[k,Number(data.get(k))]));
        if (!Object.values(next).every(Number.isFinite))throw Error('Ingresa valores numéricos válidos.');
        if(next.external-next.handling<1)throw Error('El plazo externo debe incluir al menos 1 h de despacho o viaje, además de la descarga.');
        next.greenMode=data.get('greenMode');
        monitor.demandParts=Object.fromEntries(['overdue','today','spike'].map(k=>[k,Number(data.get(k))]));
        monitor.params=next;monitor.demand=Object.values(monitor.demandParts).reduce((total,kg)=>total+kg,0);
        core.log(monitor,'Parámetros ajustados',`Tope verde ${fixed(core.buffer(next).green)} kg`);
        return 'Parámetros guardados.';
      });
  };
  get('edit-silos').onclick=()=>{
    const rows=monitor.silos.map(s=>`<fieldset class="silo-form"><legend>Silo ${s.id} · ${s.capacity/1000} t</legend><div class="form-grid">${field('Físico · kg',`kg${s.id}`,s.kg,0,s.capacity)}${field('Retenido · kg',`held${s.id}`,s.held,0,s.capacity)}${field('Comprometido · kg',`committed${s.id}`,s.committed,0,s.capacity)}</div><label><input type="checkbox" name="included${s.id}" ${s.included?'checked':''}> Disponible para P1</label></fieldset>`).join('');
    form('Registrar inventario',rows,data=>{
      const next=monitor.silos.map(s=>{
        const kg=Number(data.get(`kg${s.id}`)),held=Number(data.get(`held${s.id}`)),committed=Number(data.get(`committed${s.id}`));
        if(held+committed>kg)throw Error(`Silo ${s.id}: retenido más comprometido excede el stock físico.`);
        return {...s,kg,held,committed,included:data.has(`included${s.id}`),source:'Registro manual'};
      });
      monitor.silos=next;core.log(monitor,'Inventario conciliado','Se guardaron niveles y reservas por silo.');return 'Inventario registrado.';
    });
  };
  get('issue').onclick=()=>mutate(()=>core.issue(monitor),'Orden interna emitida. Confirma la cantidad en la tabla de órdenes.');
  get('external').onclick=()=>{
    syncMonitorClock();
    const f=core.fallback(monitor);
    if(!f)return;
    form('Confirmar compra externa',`<p>Compra de ${mass(f.gap)} para completar la orden #${f.order.id}.</p><label class="form-field"><span><input required type="checkbox"> Proveedor homologado y harina fortificada confirmados</span></label>`,()=>{
      core.external(monitor);return 'Compra externa registrada.';
    },'Confirmar compra');
  };
  get('orders').onclick=e=>{
    syncMonitorClock();
    const confirm=e.target.closest('[data-confirm]'), receive=e.target.closest('[data-receive]'), truck=e.target.closest('[data-truck]');
    if(truck){
      const o=monitor.orders.find(x=>x.id===Number(truck.dataset.truck));
      mutate(()=>core.markTruck(monitor,o),'Camión registrado. Confirma recepción cuando Calidad libere la harina.');
    }
    if(confirm){
      const o=monitor.orders.find(x=>x.id===Number(confirm.dataset.confirm));
      form(`Confirmar orden #${o.id}`,`<div class="form-grid">${field('Cantidad confirmada · kg','qty',o.qty,0,o.qty)}${field('Horas restantes desde ahora','eta',Math.max(1,o.issued+monitor.params.lead-monitor.hour),1,240)}</div>`,data=>{
        core.confirm(monitor,o,Number(data.get('qty')),Number(data.get('eta')));return 'Confirmación registrada.';
      });
    }
    if(receive){
      const o=monitor.orders.find(x=>x.id===Number(receive.dataset.receive));
      form(`Registrar recepción #${o.id}`,`<p>Quedan ${mass(o.confirmed-o.received)} por recibir.</p><label class="form-field"><span><input required type="checkbox"> Calidad liberó la harina recibida</span></label>`,()=>{
        const n=core.receive(monitor,o);return `Recepción registrada por ${mass(n)}.`;
      },'Registrar recepción');
    }
  };
  get('next-hour').onclick=()=>mutate(()=>{core.tick(monitor);monitor.testHours=(monitor.testHours || 0)+1;},'Se simuló una hora de consumo sobre el escenario de monitoreo.');
  get('sales').onclick=()=>form('Reasignar harina a ventas',`<div class="form-grid">${field('Cantidad · kg','qty',1000,1,core.capacities.reduce((a,b)=>a+b))}<label>Autorizante de Operaciones<input name="approver" required maxlength="80"></label><label>Motivo<input name="reason" required maxlength="130"></label></div><p class="muted">La operación requiere preservar la zona verde del buffer P1.</p>`,data=>{
    core.sell(monitor,Number(data.get('qty')),String(data.get('approver')),String(data.get('reason')));return 'Reasignación registrada.';
  });
  function download(rows,name) {
    const url=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a'); a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  get('export').onclick=()=>{
    const s=view();
    const rows=['hora,fecha_lectura,pfn_kg,utilizable_kg,en_transito_kg,demanda_kg,zona,parada_h,silo1_kg,silo2_kg,silo3_kg,silo4_kg',...historyRows().map(x=>[x.hour,x.timestamp || '',x.pfn,x.stock,x.inbound,x.demand,x.zone,x.lostHours.toFixed(3),...x.silos].join(','))];
    download(rows,`ddmrp-${demo?s.scenario:'monitoreo'}.csv`);
  };
  get('export-orders').onclick=()=>{
    const s=view();
    const iso=ms=>Number.isFinite(ms)?new Date(ms).toISOString():'';
    const rows=['orden,orden_interna,origen,pedido_kg,confirmado_kg,recibido_kg,estado,emision_h,eta_h,camion_en_planta_h,primera_recepcion_h,cierre_h,plazo_registrado_h,emision_utc,eta_utc,camion_en_planta_utc,primera_recepcion_utc,cierre_utc',...s.orders.map(o=>[
      o.id,o.parent,o.source,o.qty,o.confirmed,o.received,o.status,o.issued,o.eta,o.truckAt,o.firstReceivedAt,o.completedAt,core.orderLeadTime(o)?.toFixed(4),
      iso(o.issuedWall),iso(o.expectedWall),iso(o.truckWall),iso(o.firstReceivedWall),iso(o.completedWall)
    ].join(','))];
    download(rows,`ddmrp-ordenes-${demo?s.scenario:'monitoreo'}.csv`);
  };
  async function poll() {
    if (!receiving || demo) return;
    try {
      const response=await fetch('/api/telemetria',{cache:'no-store'});if(!response.ok)throw Error();
      const data=await response.json();
      if(!receiving || demo)return;
      let changed=false;
      for(const k of monitor.silos){
        const r=data.readings[String(k.id)];
        if(!r || r.seq===k.sensorSeq)continue;
        k.sensorSeq=r.seq;
        if(k.held+k.committed>r.kg){
          notice(`Silo ${k.id}: concilia retenido y comprometido antes de aplicar una lectura inferior.`, 'bad');
          continue;
        }
        k.kg=r.kg;k.source='Lectura local';lastLive=Date.now();changed=true;
      }
      if(changed){core.record(monitor,new Date(lastLive).toISOString());persist();}
      if(changed || !lastLive || Date.now()-lastLive>12000)render();
      if(lastLive && Date.now()-lastLive>12000)get('connection').textContent='Sin lecturas recientes';
    } catch {
      if(receiving)get('connection').textContent='Servidor de lectura no disponible';
    }
  }
  get('sensor').onclick=()=>{
    receiving=!receiving;lastLive=0;render();
    if(receiving){notice('Esperando lecturas calibradas del adaptador local.');poll();}
    else notice('Lecturas desconectadas.');
  };
  window.addEventListener('hashchange',switchView);
  window.addEventListener('resize',()=>drawChart(view(),core.snapshot(view())));
  setInterval(poll,1800);
  setInterval(()=>{if (!demo && syncMonitorClock()) render();},15000);
  switchView();
})();
