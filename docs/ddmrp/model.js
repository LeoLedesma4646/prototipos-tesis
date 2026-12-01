(function (root) {
  'use strict';
  const capacities = [100000, 100000, 25000, 25000];
  const demoHours = 30 * 24;
  const demoStep = .25;
  const hourMs = 3600000;
  const defaults = { adu: 48050, lead: 24, cycle: 24, leadFactor: .7, variability: .7, rate: 2073, shift: 12, external: 36, handling: 6, externalSd: 6, greenMode: 'max' };
  const internalSd = 3;
  const purchaseHours = 1.5;
  const reactionHours = 2;
  const triangularLimit = Math.sqrt(6);
  function protection(p) {
    const externalHours = p.external + triangularLimit*p.externalSd;
    const hours = externalHours + purchaseHours + reactionHours;
    return {hours,externalHours,kg:Math.ceil(hours*p.rate),warningKg:Math.ceil((hours+p.shift)*p.rate)};
  }
  const availableEta = o => o.eta + (o.handling || 0);
  const conservativeAvailability = o=>o.truckAt!==undefined ? o.truckAt+(o.handling || 0)
    : availableEta(o)+triangularLimit*(o.deliverySd ?? internalSd);
  const unloadRate = o=>o.source==='Molino'?48000:o.handling===3?30000:16000;
  function buffer(p) {
    const base = p.adu * (p.lead / 24);
    // The thesis presents the red zone truncated to an integer kilogram.
    const red = Math.floor(base * p.leadFactor * (1 + p.variability) + 1e-8);
    const yellow = red + Math.round(base);
    const cycle = p.adu * p.cycle / 24;
    const green = p.greenMode === 'cycle' ? cycle : Math.max(base * p.leadFactor, cycle);
    return { red, yellow, green: yellow + Math.round(green) };
  }
  function create(scenario = 'normal') {
    const kg = { normal: [62000, 41000, 19000, 15000], delayed: [29000, 23000, 18000, 15000], quality: [58000, 50000, 18000, 9000] }[scenario];
    return { scenario, hour: 0, params: { ...defaults }, silos: capacities.map((capacity, i) => ({id: i + 1, capacity, kg: kg[i], held: 0, committed: 0, included: true, source: 'Ejemplo', sensorSeq: 0})),
      demand: scenario === 'delayed' ? 10500 : 4800, orders: [], events: [], history: [], lostHours: 0, consumed: 0, delivered: 0, nextId: 1 };
  }
  function usable(s) { return s.included ? Math.max(0, s.kg - s.held - s.committed) : 0; }
  function snapshot(s) {
    const zones = buffer(s.params);
    const stock = s.silos.reduce((n, silo) => n + usable(silo), 0);
    const physical = s.silos.reduce((n, silo) => n + silo.kg, 0);
    const held = s.silos.reduce((n, silo) => n + (silo.included ? silo.held : 0), 0);
    const committed = s.silos.reduce((n, silo) => n + (silo.included ? silo.committed : 0), 0);
    const capacity = s.silos.reduce((n, silo) => n + (silo.included ? silo.capacity : 0), 0);
    const inbound = s.orders.reduce((n, o) => n + (o.status === 'confirmed' ? o.confirmed - o.received : 0), 0);
    const pfn = stock + inbound - s.demand;
    const zone = pfn <= zones.red ? 'roja' : pfn <= zones.yellow ? 'amarilla' : pfn <= zones.green ? 'verde' : 'sobre tope';
    const guard = protection(s.params);
    const halfDay= Math.ceil(s.params.adu/2);
    const trigger = Math.max(guard.warningKg,Math.min(capacity-halfDay,guard.kg+Math.ceil((s.params.lead+triangularLimit*internalSd)*s.params.rate)));
    const policyTarget = Math.max(zones.green,Math.min(capacity,trigger+halfDay));
    const protective = stock+inbound<=trigger;
    const request = pfn <= zones.yellow || protective ? Math.max(0,Math.ceil(policyTarget-pfn)) : 0;
    const pending = s.orders.some(o => o.status === 'pending');
    const next = s.orders.filter(o => o.status === 'confirmed').sort((a,b) => a.eta-b.eta)[0];
    return { zones, stock, physical, held, committed, capacity, inbound, pfn, zone, request, pending, next, guard, policyTarget, protective,
      cover: stock / s.params.rate, fits: zones.green <= capacity };
  }
  function log(s, title, detail = '', tone = 'neutral') {
    s.events.unshift({ hour: s.hour, title, detail, tone });
    if (s.events.length > 300) s.events.pop();
  }
  function record(s, timestamp = '', limit = 500) {
    const v = snapshot(s);
    const point = { hour: s.hour, timestamp, pfn: v.pfn, stock: v.stock, inbound: v.inbound, demand: s.demand, zone: v.zone, lostHours: s.lostHours, silos: s.silos.map(k => k.kg) };
    if (!timestamp && !s.history.at(-1)?.timestamp && s.history.at(-1)?.hour === s.hour) s.history[s.history.length - 1] = point;
    else s.history.push(point);
    if (s.history.length > limit) s.history.shift();
    return v;
  }
  function issue(s) {
    const v = snapshot(s);
    if (!v.request || v.pending || fallback(s)) throw Error('No hay una nueva reposición disponible para emitir.');
    if (!v.fits) throw Error('Ajusta el buffer o la capacidad asignada antes de emitir.');
    const o = { id: s.nextId++, source: 'Molino', qty: v.request, confirmed: 0, received: 0, issued: s.hour, eta: null, status: 'pending' };
    if (Number.isFinite(s.wallNow)) o.issuedWall = s.wallNow;
    s.orders.unshift(o);
    log(s, 'Orden interna emitida', `#${o.id} · ${o.qty} kg · ${v.protective?'protección de cobertura · ':''}confirmar antes del límite seguro`, 'warn');
    return o;
  }
  function confirm(s, o, kg, hours = Math.max(1, o.issued + s.params.lead - s.hour)) {
    if (o.status !== 'pending' || !Number.isInteger(kg) || kg < 0 || kg > o.qty || !Number.isFinite(hours) || hours < 1) throw Error('Revisa la cantidad y el plazo de confirmación.');
    o.confirmed = kg;
    o.status = kg ? 'confirmed' : 'declined';
    o.eta = kg ? s.hour + hours : null;
    if (kg && Number.isFinite(s.wallNow)) o.expectedWall = s.wallNow + hours * hourMs;
    log(s, kg ? 'Molino confirmó suministro' : 'Molino sin disponibilidad', `#${o.id} · ${kg} kg confirmados`, kg === o.qty ? 'good' : 'warn');
  }
  function fallback(s, v = snapshot(s)) {
    for (const o of s.orders) {
      if (o.source !== 'Molino' || s.orders.some(k => k.parent === o.id)) continue;
      const turnExpired = s.hour-o.issued>=s.params.shift;
      if (o.status === 'pending' && !turnExpired && v.stock>v.guard.kg) continue;
      if (o.qty > o.confirmed) return { order: o, gap: o.qty - o.confirmed,
        reason: o.status === 'pending' ? (o.fallbackReason || (turnExpired?'Venció el turno sin confirmación del molino':'Se alcanzó la reserva de protección sin confirmación del molino'))
          : o.confirmed ? 'El molino confirmó solo parte del pedido' : 'El molino informó que no puede abastecer' };
    }
    return null;
  }
  function coverageWatch(s, v = snapshot(s), f = fallback(s,v)) {
    const waiting = s.orders.find(o => o.status === 'pending' && o.source === 'Molino');
    const confirmed = s.orders.filter(o=>o.status==='confirmed');
    const external = confirmed.filter(o=>o.source==='Proveedor externo');
    const externalOrder = external.find(o=>o.received>0) ?? external.find(o=>o.truckAt!==undefined) ?? external.at(-1);
    const safeWait = Math.max(0,(v.stock-v.guard.kg)/s.params.rate);
    const remaining = waiting ? Math.min(safeWait,Math.max(0,waiting.issued+s.params.shift-s.hour)) : 0;
    const externalHours = externalOrder ? Math.max(0,conservativeAvailability(externalOrder)-s.hour) : v.guard.externalHours;
    const overdue = o=>o.received===0 && conservativeAvailability(o)+reactionHours<s.hour;
    const externalLate = !!externalOrder && externalOrder.truckAt===undefined && externalOrder.eta<s.hour && !externalOrder.received;
    const hasLate = confirmed.some(overdue);
    const arrivals = confirmed.filter(o=>!overdue(o)).map(o=>{
      const kg=o.confirmed-o.received;
      const starts=o.received>0?s.hour:Math.max(s.hour,conservativeAvailability(o));
      return {order:o,kg,at:starts+kg/unloadRate(o)};
    }).sort((a,b)=>a.at-b.at);
    const next = arrivals[0]?.order;
    const nextHours = next ? arrivals[0].at-s.hour+reactionHours : null;
    const path = f ? Math.min(v.guard.hours,nextHours ?? Infinity) : nextHours ?? v.guard.hours;
    let projected = v.stock, previous = s.hour, gap = null;
    for (const {kg,at} of arrivals) {
      const cover = projected/s.params.rate;
      if (cover<=at-previous+reactionHours) {
        gap = Math.max(0,previous-s.hour+cover);
        break;
      }
      projected += kg-(at-previous)*s.params.rate;
      previous=at;
    }
    const noStock = v.stock <= 0;
    const risk = noStock || gap!==null || v.cover<=path || (!next && v.stock<=v.guard.kg);
    const earlyCheck = !f && !next && v.stock<=v.guard.warningKg;
    const dependsOnReceipts = !!next && v.stock<=v.guard.warningKg;
    const status = risk ? 'bad' : hasLate || earlyCheck || dependsOnReceipts ? 'warn' : 'good';
    return { waiting, externalOrder, remaining, externalHours, externalLate, hasLate, next, path, gap, noStock, risk, earlyCheck, dependsOnReceipts, status };
  }
  function external(s) {
    const f = fallback(s);
    if (!f) throw Error('La compra externa se habilita al alcanzar el límite seguro, al vencer el turno o cuando el molino no cubre el pedido.');
    if (f.order.status === 'pending') f.order.status = 'declined';
    const transit = s.params.external-s.params.handling;
    const o = {id:s.nextId++, parent:f.order.id, source:'Proveedor externo', qty:f.gap, confirmed:f.gap, received:0, issued:s.hour, eta:s.hour+transit, handling:s.params.handling, deliverySd:s.params.externalSd, status:'confirmed'};
    if (Number.isFinite(s.wallNow)) {
      o.issuedWall = s.wallNow;
      o.expectedWall = s.wallNow + transit * hourMs;
    }
    s.orders.unshift(o);
    log(s, 'Compra externa confirmada', `#${o.id} · ${o.qty} kg · camión en ${transit} h · harina utilizable en ${s.params.external} h`, 'warn');
    return o;
  }
  function markTruck(s,o) {
    if (o.status!=='confirmed' || o.source!=='Proveedor externo' || o.truckAt!==undefined) throw Error('Selecciona una orden externa con camión pendiente.');
    o.truckAt=s.hour;
    if (Number.isFinite(s.wallNow)) o.truckWall=s.wallNow;
    log(s,'Camión en planta',`#${o.id} · quedan ${o.handling || 0} h previstas de descarga y liberación`,'warn');
  }
  function receive(s, o, limit = Infinity) {
    if (o.status !== 'confirmed') throw Error('Selecciona una orden confirmada.');
    if (o.source==='Proveedor externo' && o.handling>0 && o.truckAt===undefined) throw Error('Registra la llegada del camión antes de ingresar la harina.');
    const opening = o.received === 0;
    let remaining = Math.min(o.confirmed - o.received, limit);
    const eligible = s.silos.filter(k => k.included).sort((a,b) => b.capacity-a.capacity || a.kg/a.capacity-b.kg/b.capacity);
    let accepted = 0;
    for (const silo of eligible) {
      const qty = Math.min(remaining, silo.capacity-silo.kg);
      silo.kg += qty; remaining -= qty; accepted += qty;
      if (qty) silo.source = 'Movimiento calculado';
    }
    if (!accepted) throw Error('No queda capacidad física en los silos asignados a P1.');
    o.received += accepted; s.delivered += accepted;
    if (opening) {
      o.firstReceivedAt = s.hour;
      if (Number.isFinite(s.wallNow)) o.firstReceivedWall = s.wallNow;
    }
    const pending = o.confirmed - o.received;
    if (!pending) {
      o.status = 'received';
      o.completedAt = s.hour;
      if (Number.isFinite(s.wallNow)) o.completedWall = s.wallNow;
    }
    if (!pending || limit === Infinity || opening) {
      const title = !pending ? 'Recepción liberada' : limit === Infinity ? 'Recepción parcial' : 'Comienza la descarga';
      log(s, title, `#${o.id} · ${Math.round(o.received)} kg recibidos${pending ? ` · ${Math.round(pending)} kg pendientes` : ''}`, 'good');
    }
    return accepted;
  }
  function orderLeadTime(o) {
    if (!Number.isFinite(o.completedAt) || o.legacy) return null;
    if (Number.isFinite(o.issuedWall) && Number.isFinite(o.completedWall)) return (o.completedWall-o.issuedWall) / hourMs;
    return o.completedAt - o.issued;
  }
  function leadStats(orders, source) {
    const values = orders.filter(o=>o.source===source).map(orderLeadTime).filter(n=>n!==null);
    const count = values.length;
    const mean = count ? values.reduce((sum,n)=>sum+n,0) / count : null;
    const deviation = count > 1 ? Math.sqrt(values.reduce((sum,n)=>sum+(n-mean)**2,0)/(count-1)) : null;
    return {count,mean,deviation};
  }
  function randomStream(seed) {
    return () => {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function scheduleArrival(o, now, spread, random) {
    const deviation = Math.sqrt(6)*spread*(random()-random());
    const arrival = Math.round((o.eta+deviation)/demoStep)*demoStep;
    o.scheduledArrival = Math.max(now+demoStep,arrival);
  }
  function withdraw(s, amount, production = false) {
    let left = amount;
    const small = s.silos.filter(k => k.id >= 3 && k.included);
    const silos = production && small.length ? small : [...s.silos].reverse();
    for (const silo of silos) {
      const kg = Math.min(left, usable(silo));
      silo.kg -= kg; left -= kg;
      if (kg) silo.source = 'Movimiento calculado';
    }
    return amount - left;
  }
  function refillDaySilos(s, step) {
    for (const day of s.silos.filter(k => k.id >= 3 && k.included)) {
      if (usable(day) <= day.capacity * .38) day.refilling = true;
      const targetKg = Math.round(day.capacity * .82);
      if (day.kg >= targetKg) day.refilling = false;
      if (!day.refilling) continue;
      let target = Math.min(targetKg - day.kg, 10000 * step);
      for (const main of s.silos.filter(k => k.id <= 2 && k.included)) {
        const move = Math.min(target, usable(main));
        day.kg += move; main.kg -= move; target -= move;
        if (move) {day.source = 'Movimiento calculado'; main.source = 'Movimiento calculado';}
      }
    }
  }
  function sell(s, amount, approver, reason) {
    const v = snapshot(s);
    if (v.zone !== 'verde' || !Number.isInteger(amount) || amount <= 0 || amount > v.stock || v.pfn - amount <= v.zones.yellow) throw Error('La reasignación requiere zona verde antes y después del retiro.');
    const after = coverageWatch(s,{...v,stock:v.stock-amount,cover:(v.stock-amount)/s.params.rate});
    if (after.status!=='good' || v.stock-amount<=v.guard.warningKg) throw Error('Conserva harina suficiente para cubrir la reserva y las entregas pendientes.');
    if (!approver.trim() || !reason.trim()) throw Error('Registra el autorizante de Operaciones y el motivo.');
    withdraw(s, amount);
    log(s, 'Harina reasignada a ventas', `${amount} kg · ${approver.trim()} · ${reason.trim()}`, 'warn');
  }
  function tick(s, simulate = false, step = 1, draws) {
    s.hour += step;
    if (simulate) {
      const retention = s.scenario === 'quality' && [8, 254, 506].includes(s.hour);
      const release = s.scenario === 'quality' && [28, 278, 530].includes(s.hour);
      if (retention) { const bulk = s.silos.slice(0,2).sort((a,b)=>b.kg-a.kg)[0]; bulk.held = Math.min(18000, bulk.kg); log(s, 'Lote retenido por Calidad', 'El stock físico se conserva y disminuye el utilizable.', 'warn'); }
      if (release) { for (const silo of s.silos) silo.held = 0; log(s, 'Lote liberado por Calidad', 'La harina vuelve al disponible de P1.', 'good'); }
      const peak = s.scenario === 'quality' && [[10,28],[255,278],[506,530]].some(([a,b])=>s.hour>=a && s.hour<b);
      s.demand = peak ? 18500 : s.scenario === 'delayed' ? 10500 : 4800;
      for (const o of s.orders.filter(x => x.status === 'confirmed' && (x.scheduledArrival ?? x.eta) <= s.hour)) {
        if(o.source==='Proveedor externo' && o.truckAt===undefined) markTruck(s,o);
        if(o.truckAt!==undefined && s.hour<o.truckAt+(o.handling || 0)) continue;
        try { receive(s, o, unloadRate(o) * step); } catch { /* Stays open until capacity is available. */ }
      }
    }
    refillDaySilos(s, step);
    const needed = s.params.rate * step;
    const used = withdraw(s, needed, true);
    s.consumed += used;
    if (used < needed) {
      const lost = (needed - used) / s.params.rate;
      if (!s.inShortage) log(s, 'Quiebre de harina', 'La línea agotó el suministro disponible en los silos de proceso.', 'bad');
      s.inShortage = true;
      s.lostHours += lost;
    } else s.inShortage = false;
    if (simulate) {
      for (const o of s.orders.filter(x => x.status === 'pending')) {
        if (s.hour < o.issued + 2) continue;
        const noReply = s.scenario === 'delayed' && (o.id === 1 || (o.issued >= 220 && o.issued < 260));
        const partial = s.scenario === 'delayed' && o.issued >= 470 && o.issued < 520;
        if (!noReply) {
          confirm(s, o, partial ? Math.floor(o.qty * .55) : o.qty);
          if (draws) scheduleArrival(o,s.hour,internalSd,draws.internal);
        }
      }
      const f = fallback(s);
      if (f && f.order.fallbackAt === undefined) {
        f.order.fallbackAt = s.hour;
        f.order.fallbackReason = f.reason;
        log(s, 'Solicitar reposición externa', `${f.reason}. Saldo de ${Math.round(f.gap)} kg por cubrir.`, 'bad');
      }
      if (f && s.hour >= f.order.fallbackAt + purchaseHours) {
        const o = external(s);
        if (draws) scheduleArrival(o,s.hour,o.deliverySd,draws.external);
      }
      const v = snapshot(s);
      const preceding = s.history.at(-1)?.zone;
      if (v.zone !== preceding && (v.zone === 'roja' || v.zone === 'amarilla')) {
        log(s, `El buffer entra en zona ${v.zone}`, `Posición de flujo neto: ${Math.round(v.pfn)} kg.`, v.zone === 'roja' ? 'bad' : 'warn');
      }
      if (v.request && !v.pending && v.fits && !fallback(s)) issue(s);
    }
    record(s, '', simulate ? Infinity : 500);
  }
  function demo(scenario, length = demoHours, externalHours = defaults.external, handling = defaults.handling, seed = 173) {
    const s = create(scenario);
    s.params.external = externalHours-defaults.handling+handling;
    s.params.handling = handling;
    s.params.externalSd = externalHours>defaults.external?12:6;
    const guard=protection(s.params);
    const opening=Math.ceil(scenario==='delayed'?guard.kg+6*s.params.rate:Math.max(137000,guard.warningKg+(scenario==='quality'?22000:8000)));
    const bulk=opening-s.silos[2].kg-s.silos[3].kg;
    s.silos[0].kg=Math.ceil(bulk/2);
    s.silos[1].kg=Math.floor(bulk/2);
    const draws = {internal:randomStream(seed),external:randomStream(seed+446)};
    for (const k of s.silos) k.source = 'Sensor simulado';
    log(s, 'Comienza la demostración', 'Inventario inicial simulado.');
    record(s);
    const frames = [], milestones = [];
    function frame() {
      const {history, ...state} = s;
      if (frames.length && s.events[0] !== frames.at(-1).events[0]) milestones.push(frames.length);
      frames.push({...state, silos:s.silos.map(k=>({...k})), events:s.events.slice(), orders:s.orders.map(o=>({...o}))});
    }
    frame();
    for (let hour=demoStep;hour<=length;hour+=demoStep) {
      tick(s, true, demoStep, draws);
      for (const k of s.silos) k.source = 'Sensor simulado';
      frame();
    }
    return {frames, history:s.history, milestones};
  }
  root.DDMRP = { capacities, defaults, demoHours, demoStep, internalSd, protection, conservativeAvailability, buffer, create, usable, snapshot, record, issue, confirm, fallback, coverageWatch, external, markTruck, receive, orderLeadTime, leadStats, sell, tick, demo, log };
})(globalThis);
