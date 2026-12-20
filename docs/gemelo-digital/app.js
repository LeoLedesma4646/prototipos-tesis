"use strict";

const $ = (id) => document.getElementById(id);
const isDemo = new URLSearchParams(location.search).get("vista") !== "monitoreo";
const channelNames = {imbalance:"Desbalance de corriente", temp: "Temperatura de carcasa", vibration: "Vibración", current: "Corriente", rpm: "Velocidad"};
const shortNames = {imbalance:"Desbalance de corriente",temp: "Temperatura", vibration: "Vibración", current: "Corriente", rpm: "RPM"};
const signalFields = {
  imbalance: ["imbalance_pct","%",2,"imbalance_pct","%",2],
  temp: ["temp_c", "°C", 1, "temp_c", "°C", 1],
  vibration: ["accel_rms_m_s2", "m/s² RMS", 3, "vibration_mm_s", "mm/s RMS", 2],
  current: ["current_ma", "mA", 1, "current_a", "A RMS", 2],
  rpm: ["rpm", "RPM", 0, "rpm", "RPM", 0],
};
const qualityNames = {
  missing: "Sin lectura", error: "Lectura inválida", stale: "Sin actualización",
  no_pulses: "Sin pulsos", missing_context: "Falta temperatura del aire",
  outside: "Aire fuera del rango entrenado", reversed: "Corriente invertida",
};
const outcomeNames = {
  crossed: "Cruce observado", missed: "Venció el plazo", interrupted: "Datos interrumpidos", intervened: "Intervención registrada",
};
const formatters = [0, 1, 2, 3].map((digits) => new Intl.NumberFormat("es-PE", {maximumFractionDigits: digits}));
const localTime = new Intl.DateTimeFormat("es-PE", {dateStyle: "short", timeStyle: "medium"});
const cards = new Map();
let demoStart;
let state;
let serial;
let connecting = false;
let refreshVersion = 0;
let reviewing;
let recordingBusy = false;
let sensorReport;
let sensorVersion = 0;
let sensorAnalysisVersion = 0;
const selectedSessions = new Set();
let pendingRemoval = null;
let removalBusy = false;

function write(id, value) {
  const node = $(id);
  if (node.textContent !== value) node.textContent = value;
}

function message(text = "", tone = "neutral", id = "message") {
  $(id).hidden = !text;
  $(id).dataset.tone = tone;
  write(id, text);
}

const request = window.twinBrowser.request;

async function refresh() {
  const version = ++refreshVersion;
  const next = await request("/api/state");
  if (version !== refreshVersion) return;
  const changed = state?.run.id !== next.run.id;
  state = next;
  render(changed);
}

function num(value, digits = 1) {
  return Number.isFinite(value) ? formatters[digits].format(value) : "—";
}

function when(ts) {
  return localTime.format(ts * 1000);
}

function dateInput(ts) {
  if (!Number.isFinite(ts)) return "";
  const date = new Date(ts * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function inputTime(id) {
  return new Date($(id).value).getTime() / 1000;
}

function field(signal, plant) {
  const i = plant ? 3 : 0;
  return signalFields[signal].slice(i, i + 3);
}

function render(changed) {
  const {run, runs, readings} = state;
  const imported = state.latest?.acquisition === "csv";
  const latest = imported ? readings.at(-1) : state.latest;
  const plant = run.mode === "plant";
  const bench = run.mode === "bench";
  const stale = latest && Object.values(latest.quality).every((quality) => quality === "stale");
  const mode = plant ? "Piloto en planta" : bench && run.config ? "Banco ESP32" : "Sesión anterior";
  write("mode", mode);
  write("source", plant ? (window.twinBrowser?"Sesión en el navegador · Importa un CSV y exporta antes de cerrar.":"Motor del ventilador del secadero") :
    bench ? "Ventilador de banco · adquisición local por USB" : "Historial de la versión anterior");
  $("session").disabled = connecting;
  $("new-session").disabled = connecting;
  $("manage-sessions").disabled = connecting;
  const visibleRuns = runs.filter((row) => row.mode !== "demo" || row.id === run.id);
  if ($("session").dataset.ids !== visibleRuns.map((row) => row.id).join(",")) {
    $("session").replaceChildren(...visibleRuns.map((row) => new Option(sessionLabel(row), row.id)));
    $("session").dataset.ids = visibleRuns.map((row) => row.id).join(",");
  }
  $("session").value = run.id;
  $("connect").hidden = !bench;
  $("connect").disabled = connecting;
  const linked = serial?.runId === run.id;
  write("connect", connecting ? "Conectando…" : linked ? "Desconectar" : "Conectar ESP32");
  const online = latest && !stale && (plant || linked);
  $("link-state").dataset.tone = online && !imported ? "good" : "neutral";
  write("link-state", imported ? "Datos importados" : online ? "Recibiendo datos" :
    plant ? (stale ? "Sin datos en vivo" : "Esperando datos") :
    linked ? "USB abierto" : "USB desconectado");
  const readingLabel = imported ? "Última lectura del CSV" : latest?.preview ? "Vista previa" : "Última lectura";
  write("last-reading", latest ? readingLabel + " · " + when(latest.ts) : "Esperando lecturas");

  renderRecording();
  $("jump-import").hidden=!run.config;
  renderIndicators(latest, plant, stale);
  renderSignals(plant, bench, changed, latest);
  renderTraining(plant, changed);
  $("plant-input").hidden = !run.config;
  if (changed) renderDataInput(plant);
  $("sensor-evidence").hidden = !run.config;
  if (changed) {
    sensorReport = null;
    sensorVersion++;
    resetSensorAnalysis();
    $("sensor-mode").replaceChildren();
    if (run.config && $("sensor-evidence").open) refreshSensors();
  }
  if ($("history").open) renderHistory();
  if ($("manage-dialog").open) renderSessionManager();
}

function renderRecording() {
  const {recording, recorded_to: saved, latest, run} = state;
  $("recording-setup").hidden = !recording || Boolean(window.twinBrowser && run.mode==="plant");
  if (!recording) return;
  const paused = recording.phase === "paused";
  $("record-start").hidden = !paused;
  $("record-pause").hidden = paused;
  $("record-start").disabled = recordingBusy || (run.mode === "bench" && serial?.runId !== run.id);
  $("record-pause").disabled = recordingBusy;
  const status = paused ? "Registro en pausa. Las lecturas en vista previa son temporales." :
    (recording.phase === "baseline" ? "Registrando tramo estable desde " : "Guardando seguimiento desde ") + when(recording.changed) + ".";
  write("recording-note", status + (saved == null ? "" : " Última guardada: " + when(saved) + "."));
}

function renderIndicators(latest, plant, stale) {
  const {run, model} = state;
  const health = stale ? null : latest?.health;
  const limitFor = (driver) => model?.references?.[latest?.regime]?.[driver];
  const gaugeTone = health == null ? "neutral" : latest.score >= 1 ? "bad" : health >= 50 && !latest.partial ? "good" : "warn";
  $("gauge").dataset.tone = gaugeTone;
  $("gauge").setAttribute("aria-label", health == null ? "Salud sin estimar" : "Salud " + health + " de 100");
  $("gauge-fill").setAttribute("stroke-dasharray", (health || 0) + " 100");
  write("health-value", num(health, 0));
  let healthState = "Sin referencia";
  let healthDetail = plant ? "Registra ciclos sanos por régimen de operación." : "Registra un tramo sano a velocidad fija.";
  if (stale) {
    healthState = "Sin lecturas recientes";
    healthDetail = "La evaluación se reanuda al recibir datos.";
  } else if (latest?.state === "stopped") {
    healthState = plant ? "Motor detenido" : "Sin pulsos";
    healthDetail = plant ? "La referencia se evalúa durante la marcha." : "Verifica que el ventilador gire y el TCRT5000 detecte la marca.";
  } else if (latest?.state === "outside") {
    healthState = "Régimen sin referencia";
    healthDetail = latest.regime;
  } else if (health != null) {
    healthState = latest.score >= 1 ? "Umbral alcanzado" : health >= 50 ? "Dentro de referencia" : "Desviación alta";
    healthDetail = (plant ? latest.regime + " · " : "") + shortNames[latest.driver] + " con mayor desviación";
    if (latest.partial) healthDetail += " · evaluación parcial";
  } else if (latest?.preview) {
    healthState = "Vista previa de sensores";
    healthDetail = "Autoriza el registro cuando el motor esté estable.";
  } else if (model?.references && latest) {
    healthState = "Señales insuficientes";
    healthDetail = "Comprueba la calidad de las lecturas.";
  }
  write("health-state", healthState);
  write("health-detail", healthDetail);

  const forecast = stale ? null : latest?.forecast;
  const exceeded = health != null && latest.score >= 1;
  const approved = limitFor(exceeded ? latest.driver : forecast?.driver)?.approved;
  let etaState = "Sin estimación";
  let etaDetail = health == null ? healthState + "." : "El modelo espera una tendencia sostenida.";
  let value = "—";
  let unit = "";
  let tone = "neutral";
  if (exceeded) {
    const active = state.alerts.find((alert) => alert.closed === null && alert.driver === latest.driver);
    value = "0";
    unit = plant ? "h de marcha" : "s";
    tone = "bad";
    etaState = active ? "Desviación persistente" : "Umbral medido";
    etaDetail = shortNames[latest.driver] + (active ? " · revisa el historial de alertas." : " · confirmando persistencia.");
  } else if (forecast?.confirmed) {
    const divisor = plant ? 3600 : forecast.seconds >= 90 ? 60 : 1;
    const digits = divisor === 1 ? 0 : 1;
    value = num(forecast.seconds / divisor, digits);
    unit = plant ? "h de marcha" : divisor === 60 ? "min" : "s";
    tone = forecast.low_s <= (plant ? run.config.review_h * 3600 : 30) ? "bad" : "good";
    etaState = tone === "bad" ? "Revisión prioritaria" : "Margen para revisar";
    etaDetail = shortNames[forecast.driver] + " · " + num(forecast.low_s / divisor, digits) +
      " a " + num(forecast.high_s / divisor, digits) + " " + unit + (isDemo ? " · estimación simulada" : plant ? " · estimación preliminar" : "");
    if (latest.partial) etaDetail += " · parcial";
  }
  $("eta").dataset.tone = tone;
  write("eta-heading", plant ? (approved || isDemo ? "Tiempo hasta el umbral de intervención" : "Tiempo hasta el umbral de condición") : "Tiempo hasta el umbral de prueba");
  write("eta-value", value);
  write("eta-unit", unit);
  write("eta-state", etaState);
  write("eta-detail", etaDetail);
}

function renderSignals(plant, bench, changed, latest = state.latest) {
  const enabled=state.run.config?.signals||["vibration"];
  const signals=["vibration","current","rpm"].filter(s=>enabled.includes(s));
  if(plant&&enabled.includes("current"))signals.push("imbalance");
  $("phase-panel").hidden=!signals.includes("imbalance");
  $("signals").style.setProperty("--count",Math.max(1,signals.filter(s=>s!=="imbalance").length));
  if (changed) {
    cards.clear();
    $("signals").replaceChildren();
    $("phase-detail").replaceChildren();
    for (const signal of signals) {
      const fragment = $("signal-card").content.cloneNode(true);
      const card = fragment.querySelector("article");
      card.dataset.signal = signal;
      card.querySelector("h3").textContent = channelNames[signal];
      card.querySelector("canvas").setAttribute("aria-label", "Histórico de " + channelNames[signal].toLowerCase());
      cards.set(signal, card);
      $(signal==="imbalance"?"phase-detail":"signals").append(fragment);
      if(signal==="current"&&plant){
        const link=document.createElement("button");
        link.id="phase-link";
        link.type="button";
        link.setAttribute("aria-controls","phase-panel");
        link.addEventListener("click",()=>{
          $("phase-panel").open=true;
          $("phase-panel").querySelector("summary").focus({preventScroll:true});
          $("phase-panel").scrollIntoView({block:"center"});
        });
        card.append(link);
      }
    }
  }
  for (const [signal, card] of cards) {
    const [key, unit, digits] = field(signal, plant || !bench);
    const stale=latest&&Object.values(latest.quality||{}).every(q=>q==="stale");
    const quality=signal==="imbalance"?(stale?"stale":Number.isFinite(latest?.imbalance_pct)?"valid":"missing"):latest?.quality?.[signal]||"missing";
    const expected = latest?.references?.[key] ??
      latest?.[{temp: "expected_temp_c", vibration: bench ? "expected_accel_rms_m_s2" : "expected_vibration_mm_s"}[signal]];
    card.querySelector(".reading strong").textContent = num(quality === "stale" ? null : latest?.[key], digits);
    card.querySelector(".reading span").textContent = unit;
    card.querySelector(".reference").textContent = Number.isFinite(expected) && quality === "valid" ?
      "Referencia " + num(expected, digits) + " " + unit : "Sin referencia activa";
    const range = signal === "current" && bench && quality === "valid" && Number.isFinite(latest.current_min_ma) ?
      "Mín. " + num(latest.current_min_ma, 1) + " · máx. " + num(latest.current_max_ma, 1) + " mA" : "";
    const status = card.querySelector(".signal-quality");
    status.textContent = qualityNames[quality] || range;
    status.dataset.tone = quality === "valid" ? "neutral" : "warn";
    if(signal==="current"&&plant)card.querySelector("h3").textContent=phaseKeys.every(k=>Number.isFinite(latest?.[k]))?"Corriente media":"Corriente";
    if(signal==="imbalance"){
      card.querySelector(".reference").textContent=quality==="valid"?"Máxima desviación":latest?.current_a===0?"Media nula":"Se requieren tres fases";
      status.textContent=stale?"Lectura antigua":"";
      const valid=quality==="valid";
      $("phase-link").textContent=valid?"Desbalance "+num(latest.imbalance_pct,2)+" %  ›":"Ver detalle por fase  ›";
    }
    if(!latest)status.textContent="";
  }
  renderPhases(latest);
  drawSignals();
}

function drawSignals() {
  for (const [signal, card] of cards) {
    const [key] = field(signal, state.run.mode !== "bench");
    const canvas = card.querySelector("canvas");
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) continue;
    const scale = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if(canvas.width!==pixelWidth)canvas.width=pixelWidth;
    if(canvas.height!==pixelHeight)canvas.height=pixelHeight;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.setLineDash([]);
    ctx.strokeStyle = "#e0ebeb";
    ctx.beginPath();
    ctx.moveTo(0, height - 4);
    ctx.lineTo(width, height - 4);
    ctx.stroke();

    const samples = state.readings.slice(-100);
    const measured = samples.map(row=>signal==="imbalance"?row[key]:row.quality?.[signal]==="valid"?row[key]:null);
    const reference = samples.map((row) => row.references?.[key]);
    const values = measured.concat(reference).filter(Number.isFinite);
    if (values.length < 2 || samples.length < 2) continue;
    // Mantener una escala mínima para no magnificar el ruido normal de marcha.
    const bottom=Math.min(...values),top=Math.max(...values);
    const limit=state.model?.references?.[state.latest?.regime]?.[signal]?.limit;
    const amplitude=Math.max(top-bottom,Number.isFinite(limit)?limit:0);
    const low=(top+bottom-amplitude)/2;
    const span = samples.at(-1).ts - samples[0].ts || 1;
    function plot(series, color, dashed) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.55;
      ctx.setLineDash(dashed ? [4, 3] : []);
      series.forEach((value, index) => {
        if (!Number.isFinite(value)) return;
        const row = samples[index];
        const fraction = state.run.mode === "plant" ? (row.ts - samples[0].ts) / span : index / (samples.length - 1);
        const x = 2 + (width - 4) * fraction;
        const y = amplitude ? height - 5 - (height - 10) * (value - low) / amplitude : height / 2;
        if (!index || !Number.isFinite(series[index - 1]) || row.continuous === false) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    plot(reference, "#a1a9b6", true);
    plot(measured, signal==="imbalance"?"#975a28":"#286294", false);
  }
  if(!$("phase-panel").hidden)drawPhases();
}

$("phase-panel").addEventListener("toggle",()=>{
  if($("phase-panel").open&&state?.run)drawSignals();
});
const phaseKeys=["current_l1_a","current_l2_a","current_l3_a"];
const colors=["#245da6","#b65c1d","#7947a3"];
function renderPhases(row){
  if($("phase-panel").hidden)return;
  const old=row&&Object.values(row.quality||{}).every(q=>q==="stale");
  const a=phaseKeys.map(k=>old?null:row?.[k]);
  $("phase-values").querySelectorAll("b").forEach((b,i)=>b.textContent=Number.isFinite(a[i])?num(a[i],3)+" A":"—");
  const n=a.filter(Number.isFinite).length;
  let detail=old?"Sin lectura reciente. Se conserva el histórico.":n===0?"Importa las columnas current_l1_a, current_l2_a y current_l3_a para comparar las tres fases.":n<3?"Lectura incompleta. El desbalance queda pendiente.":"Corriente media nula. El porcentaje no está definido.";
  if(n===3&&row.current_a>0){
    const delta=a.map(v=>v-row.current_a);
    const max=Math.max(...delta.map(Math.abs));
    const i=delta.findIndex(v=>Math.abs(v)===max);
    detail=max<.0005?"Las tres fases coinciden.":"Mayor desviación en L"+(i+1)+" · "+(delta[i]>0?"+":"−")+num(max,3)+" A respecto a la media.";
  }
  write("phase-status",detail);
}
function drawPhases(){
  const chart=$("phase-chart"), ctx=chart.getContext("2d"), w=chart.clientWidth,h=chart.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(2,devicePixelRatio||1);
  if(chart.width!==Math.round(w*ratio)||chart.height!==Math.round(h*ratio)){
    chart.width=Math.round(w*ratio);chart.height=Math.round(h*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  const rows=state.readings.slice(-100);
  const points=rows.flatMap(row=>phaseKeys.map(k=>row[k])).filter(Number.isFinite);
  $("phase-empty").hidden=points.length>0;
  if(!points.length){
    write("phase-empty","Sin lecturas de fase");
    return;
  }
  const min=Math.min(...points),max=Math.max(...points),pad=Math.max(.025,(max-min)*.16);
  const lo=Math.max(0,min-pad),hi=max+pad;
  const first=rows[0].ts,end=rows.at(-1).ts;
  const x=t=>first===end?w/2:57+(w-78)*(t-first)/(end-first), y=v=>11+(h-40)*(hi-v)/(hi-lo);
  ctx.font="11px Segoe UI, sans-serif";
  ctx.lineWidth=1;ctx.fillStyle="#586676";ctx.textAlign="right";ctx.strokeStyle="#e4e9ef";
  for(let j=0;j<4;j++){
    const v=lo+(hi-lo)*j/3;
    ctx.fillText(num(v,3)+" A",50,y(v)+4);ctx.beginPath();ctx.moveTo(57,y(v));ctx.lineTo(w-18,y(v));ctx.stroke();
  }
  const tick=t=>isDemo?num((t-demoStart)/3600,1)+" h":new Date(t*1000).toLocaleTimeString("es-PE",{hour12:false});
  const ticks=first===end?[first]:w<460?[first,end]:[first,(first+end)/2,end];
  for(const t of ticks){ctx.textAlign=t===end?"right":t===first?"left":"center";ctx.fillText(tick(t),x(t),h-5);}
  phaseKeys.forEach((key,i)=>{
    ctx.strokeStyle=ctx.fillStyle=colors[i];ctx.lineWidth=2;ctx.lineJoin="round";ctx.beginPath();
    let prev=false;
    rows.forEach((row,j)=>{
      const v=row[key];
      if(!Number.isFinite(v)){prev=false;return;}
      const a=x(row.ts),b=y(v);
      if(prev&&row.continuous!==false)ctx.lineTo(a,b);else ctx.moveTo(a,b);
      if(j===rows.length-1||!prev||row.continuous===false)ctx.fillRect(a-2,b-2,4,4);
      prev=true;
    });
    ctx.stroke();
  });
}
$("jump-import").onclick=()=>{
  $("plant-input").open=true;
  $("plant-input").scrollIntoView({block:"center"});
  $("plant-file").focus({preventScroll:true});
};

function renderTraining(plant, changed) {
  const {run, model, recorded_from: start, recorded_to: end, baseline} = state;
  const supported = Boolean(run.config);
  $("train-form").hidden = !supported || Boolean(model);
  $("model-download").hidden = !model;
  $("bench-progress").hidden = plant;
  $("train-quick").hidden = !baseline?.quick_required;
  $("plant-training").hidden = !plant;
  if (changed) {
    $("healthy").checked = false;
    $("healthy-from").value = dateInput(start);
    $("healthy-to").value = dateInput(end);
    const choices = plant ? [["4 semanas (recomendado)", 2419200], ["1 semana (prueba)", 604800], ["Rango de fechas", "range"]] :
      [["5 minutos (recomendado)", 300], ["72 segundos (estándar)", "standard"], ["15 minutos", 900], ["Rango de fechas", "range"]];
    $("train-duration").replaceChildren(...[...choices, ["Personalizar", "custom"]].map(([name, value]) => new Option(name, value)));
    $("custom-duration").value = "";
    $("custom-duration").min = plant ? String(run.period / 3600) : "0.4";
    $("custom-duration").max = plant ? "2160" : String((baseline?.max_duration_s || 3600) / 60);
    write("custom-duration-label", plant ? "Duración en horas" : "Duración en minutos");
    $("plant-training").open = false;
    $("limit-fields").replaceChildren();
    if (plant) {
      for (const signal of run.config.signals) {
        const [_, unit] = field(signal, true);
        const label = document.createElement("label");
        const input = document.createElement("input");
        label.textContent = shortNames[signal] + " (" + unit + ")";
        input.type = "number";
        input.min = ".001";
        input.step = "any";
        input.dataset.limit = signal;
        label.append(input);
        $("limit-fields").append(label);
      }
    }
  }
  if (model) {
    const regimes = Object.keys(model.references || {});
    const counts = model.training_samples ? model.training_samples + " lecturas de ajuste y " + model.calibration_samples + " de calibración." : "Referencia archivada.";
    const referenceName = model.training_mode === "quick" ? "Referencia rápida de prueba" : "Referencia activa";
    write("train-note", regimes.length ? referenceName + " · " + regimes.join(", ") + " · " + counts : counts);
  } else if (!supported) {
    write("train-note", "Crea una sesión para usar el firmware de cuatro señales.");
  } else if (plant) {
    write("train-note", start == null ? "Sube un CSV o autoriza el registro para reunir un tramo sano." :
      "Selecciona un tramo sano con varios ciclos por régimen. Histórico del " + when(start) + " al " + when(end) + ".");
  } else {
    write("train-note", "Usa las señales seleccionadas con el ventilador estabilizado. Entrenar rápido usa " + baseline.quick_required + " lecturas (unos " + baseline.quick_required * run.period + " s).");
  }
  setTrainButton();
}

function trainingDuration() {
  const choice = $("train-duration").value;
  if (choice === "range" || choice === "standard") return null;
  if (choice !== "custom") return Number(choice);
  const seconds = $("custom-duration").valueAsNumber * (state.run.mode === "plant" ? 3600 : 60);
  return $("custom-duration").validity.valid ? Math.round(seconds) : NaN;
}

function setTrainButton() {
  if (!state) return;
  const {run, baseline, model, recorded_from: first, recorded_to: last} = state;
  const plant = run.mode === "plant";
  const choice = $("train-duration").value;
  const duration = trainingDuration();
  const fromCsv = state.readings.at(-1)?.acquisition === "csv";
  const hasDates = plant || choice === "range" || (fromCsv && Number.isFinite(duration));
  $("custom-duration-field").hidden = choice !== "custom";
  $("custom-duration").disabled = choice !== "custom";
  $("training-range").hidden = !hasDates;
  $("healthy-to-field").hidden = choice !== "range";
  $("healthy-from").required = hasDates;
  $("healthy-to").required = choice === "range";
  if (first != null && hasDates && !$("healthy-from").value) $("healthy-from").value = dateInput(first);
  if (last != null && choice === "range" && !$("healthy-to").value) $("healthy-to").value = dateInput(last);
  const start = inputTime("healthy-from");
  const end = inputTime("healthy-to");
  const consecutive = baseline?.consecutive ?? baseline?.ready ?? 0;
  const count = Number.isFinite(duration) && duration ? Math.ceil(duration / run.period) : baseline?.required || 0;
  if (!plant && baseline) {
    $("progress").max = count;
    $("progress").value = Math.min(consecutive, count);
    write("training-count", Math.min(consecutive, count) + " / " + count);
    $("bench-progress").hidden = hasDates;
  }
  const validWindow = choice === "range" ? end >= start : Number.isFinite(duration) && start + duration <= last + run.period;
  const ready = hasDates ? first != null && Number.isFinite(start) && validWindow : !Number.isNaN(duration) && consecutive >= count;
  const allowed = $("healthy").checked && $("train-form").dataset.busy !== "true" && !model;
  $("train").disabled = !(ready && allowed);
  $("train-quick").disabled = !(allowed && baseline?.quick_required && consecutive >= baseline.quick_required);
}

function renderDataInput(plant) {
  const {run} = state;
  const config = run.config;
  $("plant-live").hidden = !plant;
  $("csv-template").dataset.monitorDownload = plant ? "/api/plant/template" : "/api/bench/template";
  write("input-heading", plant ? "Subir datos de entrenamiento y conectar planta" : "Subir datos de entrenamiento");
  if (!plant) {
    write("plant-config", "Importa un CSV del banco o vuelve a cargar el histórico exportado. Usa el intervalo de 2 s del ESP32.");
    return;
  }
  write("plant-config", "Intervalo " + config.period + " s · horizonte hasta " + num(config.horizon_h, 2) + " h de marcha" +
    (config.ambient ? " · ajuste térmico por aire" : ""));
  write("endpoint", "Sesión local del navegador. Exporta tus datos antes de cerrar.");
  const example = {vibration_mm_s:2.1,rpm:1450};
  const reading = {ts: "AAAA-MM-DDTHH:MM:SS-05:00", regime: "Receta A · fase estable", running: true};
  for (const signal of config.signals) {
    const [key] = field(signal, true);
    if(signal==="current")Object.assign(reading,{current_l1_a:5.63,current_l2_a:5.51,current_l3_a:5.66});
    else reading[key] = example[key];
  }
  if (config.ambient) reading.ambient_c = example.ambient_c;
  write("plant-example", JSON.stringify({run_id: run.id, reading}, null, 2));
}

function renderHistory() {
  const {run, alerts, condition_forecasts: forecasts} = state;
  const fingerprint = JSON.stringify([run.id, alerts, forecasts]);
  if ($("records").dataset.fingerprint === fingerprint) return;
  $("records").dataset.fingerprint = fingerprint;
  const target = $("records");
  target.replaceChildren();
  if (!alerts.length && !forecasts.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Aún no hay alertas ni preavisos en esta sesión.";
    target.append(empty);
    return;
  }
  function appendRecords(heading, rows, isForecast) {
    if (!rows.length) return;
    const title = document.createElement("h3");
    title.className = "records-heading";
    title.textContent = heading;
    target.append(title);
    for (const row of rows.slice(0, 12)) {
      const article = document.createElement("article");
      article.className = "record";
      const body = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = shortNames[row.driver] || (row.driver === "temperature" ? "Temperatura" : "Condición");
      const date = document.createElement("time");
      const ts = isForecast ? row.issued : row.opened;
      date.dateTime = new Date(ts * 1000).toISOString();
      date.textContent = isDemo ? "Hora " + demoHour(ts) : when(ts);
      const note = document.createElement("p");
      note.className = "muted";
      if (isForecast) {
        const plant = run.mode === "plant";
        const hours = (seconds) => num(seconds / (plant ? 3600 : 1), plant ? 1 : 0) + (plant ? " h de marcha" : " s");
        note.textContent = hours(row.estimated_s) + " estimadas · " + (outcomeNames[row.outcome] || "Pendiente");
        if (row.lead_s != null) note.textContent += " · " + hours(row.lead_s) + " de anticipación";
      } else {
        note.textContent = (row.closed ? "Cerrada" : "Abierta") +
          (row.verdict ? (row.verdict === "confirmed" ? " · hallazgo confirmado" : " · hallazgo descartado") : "");
      }
      if (row.work_order) note.textContent += " · OT " + row.work_order;
      if (row.note) note.textContent += " · " + row.note;
      body.append(name, date, note);
      article.append(body);
      if (!isDemo && (isForecast ? !row.outcome : !row.verdict)) {
        const button = document.createElement("button");
        button.className = "button secondary";
        button.type = "button";
        button.textContent = isForecast ? "Registrar intervención" : "Revisar";
        button.addEventListener("click", () => openReview(row, isForecast));
        article.append(button);
      }
      target.append(article);
    }
  }
  appendRecords("Alertas de condición", alerts, false);
  appendRecords("Preavisos de cruce", forecasts, true);
}

function demoHour(ts) {
  return (ts - demoStart) / 3600;
}

// Comparación manual de informes. No se almacena ni se emplea en el pronóstico.
$("ir-compare").addEventListener("input",()=>{
  const [base,last]=["ir-base","ir-last"].map(id=>$(id).valueAsNumber);
  const valid=[base,last].every(n=>Number.isFinite(n)&&n>0);
  const delta=(last-base)/base*100;
  write("ir-change",valid&&Number.isFinite(delta)
    ? "Cambio relativo "+(delta>0?"+":"")+num(delta,2)+" % · Revisar con mantenimiento y el criterio del fabricante."
    : "Sin evaluación · Introduce dos mediciones positivas y comparables.");
});

// Bandas de presentación. No alteran los avisos ni la evaluación del monitoreo.
const demoLevels=[
  ["conforme","Conforme","Mantener el seguimiento."],
  ["planificar","Programar mantenimiento","Planificar una revisión."],
  ["pronto","Mantenimiento pronto","Priorizar la inspección."],
  ["urgente","Urgente","Avisar de inmediato a mantenimiento."]
];
const caseNotes={
  rodamiento:["La vibración aumenta a velocidad estable. Explora distintas causas y compara la dirección de la vibración y la frecuencia de los impactos.",{vibration:"Aumento de vibración RMS",rpm:"Giro estable"}],
  fases:["L1 sube y L2 baja. La corriente media puede permanecer estable y ocultar la diferencia entre fases.",{imbalance:"Diferencia entre las fases",current:"Media casi estable"}],
  sobrecarga:["Las tres fases consumen más corriente mientras el giro cae ligeramente. Contrasta la carga con el régimen de referencia.",{current:"Aumento en las tres fases",rpm:"Caída leve de velocidad"}],
  velocidad:["La velocidad cae y la corriente aumenta moderadamente. Comprueba la consigna de giro y la carga antes de atribuir una causa.",{rpm:"Pérdida de velocidad",current:"Mayor demanda de corriente",vibration:"Aumento leve de vibración"}]
};
function levelFor(row){
  return row.score>=1?3:row.health<40?2:row.health<70?1:0;
}
function annotateDemo(demo,row){
  const level=levelFor(row),[tone,title,action]=demoLevels[level];
  const gauge=$("gauge");
  gauge.dataset.tone=$("eta").dataset.tone=tone;
  gauge.closest(".health").dataset.tone=tone;
  gauge.setAttribute("aria-label",title+" · Salud "+Math.round(row.health)+" de 100");
  write("health-state",title);
  write("health-detail",action+" "+(level?shortNames[row.driver]+" determina el nivel.":"Señales dentro del margen inicial."));
  if(demo.scenario==="fases"&&level<3)write("eta-detail","Se evalúa el desbalance actual sin proyectar una fecha.");
  if(level===3)write("eta-detail",shortNames[row.driver]+" alcanzó el límite simulado.");
  for(const [i,b] of Array.from($("case-levels").children).entries())b.setAttribute("aria-pressed",String(i===level));
  for(const [key,card] of cards){
    const label=caseNotes[demo.scenario][1][key];
    const dominant=level>0&&(row.driver===key||key==="current"&&row.driver==="imbalance");
    card.dataset.tone=dominant?tone:"neutral";
    card.classList.toggle("driver",dominant&&key===row.driver);
    card.classList.toggle("phase-alert",dominant&&key==="current"&&row.driver==="imbalance");
    const status=card.querySelector(".signal-quality");
    status.textContent=label?(row.ts<=demoStart+5*3600?"Referencia inicial":label):"";
    status.dataset.tone=card.dataset.tone;
  }
}

async function startDemo() {
  document.body.classList.add("demo-page");
  document.title = "Demostración · Gemelo digital";
  $("monitor-tab").removeAttribute("aria-current");
  $("demo-tab").setAttribute("aria-current", "page");
  $("demo-tab").removeAttribute("target");
  for (const id of ["session-actions", "connect", "training-setup", "monitor-downloads"]) $(id).hidden = true;
  for (const id of ["demo-controls", "demo-downloads", "demo-legend", "demo-info"]) $(id).hidden = false;
  $("history").open = true;
  write("mode", "Demostración · Datos sintéticos");
  write("source", "Motor de secado · Valores y límites ilustrativos");
  write("demo-legend", "Línea continua · señal simulada   /   Línea discontinua · referencia aprendida");
  write("link-state", "Cargando reproducción…");

  try {
    const cases=await request("/api/presentation");
    const selector=$("case-select");
    let demo=cases[selector.value];
    const total=demo.readings.length-1-demo.initial_index;
    const play = $("demo-play");
    const reset = $("demo-reset");
    const slider = $("demo-hour");
    const downloads = document.querySelectorAll("[data-demo-csv]");
    let progress = 0, frame = null, previousFrame = null, lastPaint = -Infinity;
    let lastHour=-1;
    const fieldKeys=["vibration_mm_s","current_a","rpm",...phaseKeys];
    const mm = value => value.toLocaleString("es-PE", {minimumFractionDigits:2,maximumFractionDigits:2});
    const lerp = (a,b,f) => Number.isFinite(a) && Number.isFinite(b) ? a + (b-a)*f : a;

    function between(a,b,f) {
      if(!b || !f || a.regime!==b.regime || !a.continuous || !b.continuous)return a;
      const row = {...a, ts:lerp(a.ts,b.ts,f), references:{...a.references}};
      for(const key of fieldKeys) {
        row[key]=lerp(a[key],b[key],f);
        row.references[key]=lerp(a.references?.[key],b.references?.[key],f);
      }
      const amps=phaseKeys.map(k=>row[k]);
      row.imbalance_pct=amps.every(Number.isFinite)&&row.current_a>0?100*Math.max(...amps.map(a=>Math.abs(a-row.current_a)))/row.current_a:null;
      if(a.driver===b.driver && (a.health>=50)===(b.health>=50) && (a.score>=1)===(b.score>=1)) {
        row.health=Math.round(lerp(a.health,b.health,f));
        row.score=lerp(a.score,b.score,f);
      }
      if(a.forecast?.confirmed && b.forecast?.confirmed && a.forecast.driver===b.forecast.driver) {
        row.forecast={...a.forecast};
        for(const key of ["seconds","low_s","high_s"])row.forecast[key]=lerp(a.forecast[key],b.forecast[key],f);
      }
      return row;
    }

    function renderProgress() {
      const {run, model, readings, alerts, condition_forecasts: forecasts, initial_index: first} = demo;
      demoStart = readings[first].ts;
      const hour = Math.floor(progress);
      const index = first + hour;
      const reading = readings[index];
      const changed = hour!==lastHour;
      if(changed) {
        const visibleAlerts = alerts.filter(alert => alert.opened <= reading.ts)
          .map(alert => alert.closed > reading.ts ? {...alert, closed: null} : alert);
        const visibleForecasts = forecasts.filter(forecast => forecast.issued <= reading.ts)
          .map(forecast => forecast.settled > reading.ts ? {...forecast, outcome: null, settled: null, lead_s: null} : forecast);
        state = {run, model, latest:reading, readings:[], alerts:visibleAlerts,condition_forecasts:visibleForecasts};
        lastHour=hour;

        for (const link of downloads) {
          link.dataset.scenario=demo.scenario;
          link.href = "/api/presentation/" + link.dataset.demoCsv + ".csv?hora=" + hour+"&escenario="+demo.scenario;
          link.dataset.demoHour = hour;

        }
        const refs=model.references[reading.regime];
        const threshold={
          rodamiento:"Vibración · "+mm(refs.vibration.center)+" → "+mm(refs.vibration.center+refs.vibration.limit)+" mm/s",
          fases:"Desbalance · "+demo.phase_limit+" % de la media",
          sobrecarga:"Corriente media · "+mm(refs.current.center)+" → "+mm(refs.current.center+refs.current.limit)+" A",
          velocidad:"Velocidad · "+num(refs.rpm.center,0)+" → "+num(refs.rpm.center-refs.rpm.limit,0)+" RPM"
        };
        write("demo-threshold","Límite simulado · "+threshold[demo.scenario]);

      }
      const latest = between(reading,readings[index+1],progress-hour);
      state.latest = latest;
      state.readings = readings.slice(0,index+1);
      if(latest!==reading)state.readings.push(latest);
      slider.value = progress;
      const clock = hour+":"+String(Math.min(59,Math.floor((progress-hour)*60))).padStart(2,"0");
      slider.setAttribute("aria-valuetext","Hora simulada "+clock+" de "+total);
      write("demo-clock",clock+" / "+total+" h");
      write("demo-play",frame!==null?"Pausar":"Reproducir");
      write("link-state",frame!==null?"En reproducción":progress===total?"Reproducción completa":progress?"Pausada":"Lista para reproducir");
      $("link-state").dataset.tone = frame!==null ? "good" : "neutral";
      write("last-reading","Marcha simulada · "+clock);
      renderIndicators(latest, true, false);
      renderSignals(true, false, !cards.size);
      annotateDemo(demo,latest);
      window.motorLab?.update(demo.scenario, latest, model.references[reading.regime], levelFor(latest));
      if (changed && $("history").open) renderHistory();
    }

    function pause() {
      if(frame!==null)window.cancelAnimationFrame(frame);
      frame=null;
      previousFrame=null;
    }

    function tick(now) {
      if(previousFrame!==null)progress=Math.min(total,progress+Math.min(100,now-previousFrame)/1000);
      previousFrame=now;
      if(progress===total) {
        pause();
        renderProgress();
        return;
      }
      if(now-lastPaint>=45) {
        renderProgress();
        lastPaint=now;
      }
      frame=window.requestAnimationFrame(tick);
    }
    play.addEventListener("click", () => {
      if(frame!==null)pause();
      else {
        if(progress===total)progress=0;
        frame=window.requestAnimationFrame(tick);
      }
      renderProgress();
    });
    reset.addEventListener("click", () => {
      pause();
      progress=0;
      renderProgress();
    });
    slider.addEventListener("input", () => {
      pause();
      progress=slider.valueAsNumber;
      renderProgress();
    });

    function selectCase(){
      pause();
      demo=cases[selector.value];
      lastHour=-1;
      write("case-note",caseNotes[demo.scenario][0]);
      $("case-levels").replaceChildren(...demoLevels.map(([tone,title],i)=>{
        const button=document.createElement("button");
        const samples=demo.readings.slice(demo.initial_index).map((row,hour)=>({row,hour}))
          .filter(({row})=>levelFor(row)===i);
        const hour=i===0?0:samples[Math.floor(samples.length/2)]?.hour;
        button.type="button";
        button.dataset.tone=tone;
        button.textContent=title;
        button.title="Ver hora "+hour;
        button.disabled=!samples.length;
        button.addEventListener("click",()=>{pause();progress=hour;renderProgress()});
        return button;
      }));
      renderProgress();
    }
    selector.addEventListener("change",selectCase);
    selector.disabled=false;
    $("case-panel").hidden=false;
    slider.max = total;
    slider.step = "any";
    for (const control of [play, reset, slider]) control.disabled = false;
    selectCase();
  } catch {
    write("link-state", "Reproducción sin cargar");
    message("Recarga esta pestaña para volver a intentar la reproducción.", "bad");
  }
}

function openReview(row, forecast) {
  reviewing = {id: row.id, runId: state.run.id, forecast};
  $("review-form").reset();
  $("verdict-field").hidden = forecast;
  $("work-order").required = true;
  $("review-note").required = !forecast;
  write("review-title", forecast ? "Registrar intervención" : "Registrar hallazgo");
  message("", "neutral", "review-error");
  $("review-dialog").showModal();
}

function sensorParams() {
  const params = new URLSearchParams({run: state.run.id});
  if ($("sensor-mode").value) params.set("mode", $("sensor-mode").value);
  return params;
}

function resetSensorAnalysis() {
  sensorAnalysisVersion++;
  $("sensor-analysis").hidden = true;
  $("sensor-analyze").disabled = false;
}

async function analyzeSensors() {
  const version = ++sensorAnalysisVersion;
  const params = sensorParams();
  params.set("stat", "1");
  $("sensor-analyze").disabled = true;
  $("sensor-analysis").hidden = false;
  $("sensor-analysis-method").hidden = true;
  $("sensor-analysis-results").hidden = true;
  $("sensor-analysis-status").dataset.tone = "neutral";
  write("sensor-analysis-status", "Analizando preavisos y fallas confirmadas…");
  write("sensor-analysis-scope", "");
  try {
    const report = await request("/api/sensors?" + params);
    if (version === sensorAnalysisVersion) renderSensorAnalysis(report, params.has("mode"));
  } catch (error) {
    if (version === sensorAnalysisVersion) write("sensor-analysis-status", error.message);
  } finally {
    if (version === sensorAnalysisVersion) $("sensor-analyze").disabled = false;
  }
}

function renderSensorAnalysis(report, filtered) {
  const {status, pairs, eligible_failures: eligible, registered_failures: registered, min_pairs: minimum,
    horizon_s: horizon, margin_s: margin, signals} = report;
  const guidance = {
    training: "Entrena una referencia sana para evaluar sus preavisos.",
    window: "El horizonte de la sesión debe ser mayor que el margen para intervenir.",
    no_failures: "Registra fallas confirmadas " + (filtered ? "del modo seleccionado." : "en esta sesión."),
  };
  if (status !== "evaluated" || !pairs) {
    write("sensor-analysis-status", "Evidencia insuficiente.");
    write("sensor-analysis-scope", guidance[status] || (eligible ?
      "Faltan tramos sin falla registrada del mismo régimen para comparar." :
      "Las fallas registradas requieren lecturas completas y continuas del mismo régimen durante el horizonte previo."));
    return;
  }
  const supported = signals.filter((row) => row.supported).map((row) => shortNames[row.signal]);
  $("sensor-analysis-status").dataset.tone = supported.length ? "good" : "neutral";
  write("sensor-analysis-status", supported.length ? "Señales con evidencia predictiva: " + supported.join(", ") + "." : "Evidencia insuficiente.");
  const bench = state.run.mode === "bench";
  const divisor = bench ? 1 : 3600;
  const unit = bench ? " s" : " h de marcha";
  const scope = "Preavisos entre " + num(margin / divisor, 2) + " y " + num(horizon / divisor, 2) + unit +
    " antes de cada falla o del fin del tramo de control.";
  write("sensor-analysis-scope", pairs + " de " + registered + " fallas emparejadas. " + scope +
    (pairs < minimum ? " Con estas señales se necesitan al menos " + minimum + " pares para detectar una diferencia al 5 %." : ""));
  $("sensor-analysis-rows").replaceChildren(...signals.map((row) => {
    const tr = document.createElement("tr");
    const p = row.adjusted_p < .001 ? "< " + num(.001, 3) : num(row.adjusted_p, 3);
    for (const value of [shortNames[row.signal], row.failure_warnings + " / " + pairs, row.control_warnings + " / " + pairs,
      row.lead_s == null ? "—" : num(row.lead_s / divisor, 2) + unit, p,
      row.supported ? "Con evidencia" : "Evidencia insuficiente"]) {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    }
    if (row.supported) tr.lastElementChild.dataset.tone = "good";
    return tr;
  }));
  $("sensor-analysis-results").hidden = false;
  $("sensor-analysis-method").hidden = false;
}

async function refreshSensors() {
  if (!state?.run.config) return;
  const version = ++sensorVersion;
  const params = sensorParams();
  write("sensor-status", "Comparando preavisos con las fallas registradas…");
  try {
    const report = await request("/api/sensors?" + params);
    if (version !== sensorVersion) return;
    sensorReport = report;
    $("sensor-mode").replaceChildren(new Option("Todos los modos", ""), ...report.modes.map((mode) => new Option(mode, mode)));
    $("sensor-mode").value = params.get("mode") || "";
    renderSensors();
  } catch (error) {
    if (version === sensorVersion) write("sensor-status", error.message);
  }
}

function renderSensors() {
  if (!sensorReport) return;
  const {eligible_failures: eligible, excluded_failures: excluded, horizon_s: horizon, margin_s: margin,
    groups, candidate, failures} = sensorReport;
  const visible = eligible > 0;
  $("sensor-compare-controls").hidden = !state.model;
  $("sensor-results").hidden = !visible;
  $("sensor-candidate").hidden = !candidate;
  $("failure-events").hidden = !failures.length;
  const bench = state.run.mode === "bench";
  const divisor = bench ? 1 : 3600;
  const unit = bench ? " s" : " h de marcha";
  const scope = num(margin / divisor, 2) + " a " + num(horizon / divisor, 2) + unit + " para anticipar.";
  const status = !state.model ? "Entrena el modelo para comparar sus preavisos con las fallas registradas." :
    !visible ? "Faltan fallas confirmadas con lecturas completas después del entrenamiento." :
      eligible + (eligible === 1 ? " falla evaluable. " : " fallas evaluables. ") + scope;
  write("sensor-status", status + (excluded ? " Fallas sin cobertura suficiente: " + excluded + "." : ""));
  const signalList = (row) => row.signals.map((signal) => shortNames[signal]).join(" + ");
  if (candidate) write("sensor-candidate", "Menor conjunto en esta muestra: " + signalList(candidate) +
    ". Anticipó las mismas " + candidate.hits + " fallas que el conjunto completo. Valídalo en otros ventiladores antes de comprar.");
  const size = Number($("sensor-size").value);
  $("sensor-rows").replaceChildren(...(visible ? groups : []).filter((row) => !size || row.signals.length === size).map((row) => {
    const tr = document.createElement("tr");
    for (const value of [signalList(row), row.hits, row.misses, row.unmatched,
      row.lead_s == null ? "—" : num(row.lead_s / divisor, 2) + unit]) {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    }
    return tr;
  }));
  $("failure-list").replaceChildren(...failures.map((failure) => {
    const record = document.createElement("div");
    record.className = "record";
    const info = document.createElement("p");
    info.textContent = failure.mode + " · " + failure.regime + " · " + when(failure.observed) + " · OT " + failure.work_order;
    const remove = document.createElement("button");
    remove.className = "button quiet";
    remove.type = "button";
    remove.textContent = "Quitar";
    remove.addEventListener("click", async () => {
      if (!window.confirm("¿Quitar la falla de la orden " + failure.work_order + "?")) return;
      try {
        await request("/api/failures/remove", {run_id: state.run.id, id: failure.id});
        resetSensorAnalysis();
        await refreshSensors();
      } catch (error) {
        write("sensor-status", error.message);
      }
    });
    record.append(info, remove);
    return record;
  }));
}

$("sensor-evidence").addEventListener("toggle", () => {
  if ($("sensor-evidence").open) refreshSensors();
});
$("sensor-refresh").addEventListener("click", refreshSensors);
$("sensor-analyze").addEventListener("click", analyzeSensors);
$("sensor-mode").addEventListener("change", () => {
  resetSensorAnalysis();
  refreshSensors();
});
$("sensor-size").addEventListener("change", renderSensors);
$("failure-add").addEventListener("click", () => {
  $("failure-form").reset();
  $("failure-observed").value = dateInput(state.recorded_to);
  $("failure-regime").value = state.run.mode === "bench" ? "Banco" : state.readings.at(-1)?.regime || "";
  message("", "neutral", "failure-error");
  $("failure-dialog").showModal();
});
$("failure-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("failure-save").disabled = true;
  try {
    await request("/api/failures", {run_id: state.run.id, observed: inputTime("failure-observed"),
      regime: $("failure-regime").value, mode: $("failure-mode").value, work_order: $("failure-order").value});
    $("failure-dialog").close();
    resetSensorAnalysis();
    await refreshSensors();
  } catch (error) {
    message(error.message, "bad", "failure-error");
  } finally {
    $("failure-save").disabled = false;
  }
});

async function changeRecording(action) {
  recordingBusy = true;
  renderRecording();
  try {
    await request("/api/recording", {run_id: state.run.id, action, stable: action === "start"});
    message();
    await refresh();
  } catch (error) {
    message(error.message, "bad");
  } finally {
    recordingBusy = false;
    renderRecording();
  }
}

$("record-start").addEventListener("click", () => changeRecording("start"));
$("record-pause").addEventListener("click", () => changeRecording("pause"));

async function stopSerial() {
  const link = serial;
  if (!link) return;
  link.stopping = true;
  try {
    await link.reader?.cancel();
  } catch {
    // El puerto puede haberse desconectado físicamente.
  }
  await link.done;
}

async function readSerial(link) {
  let reader;
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    reader = link.port.readable.getReader();
    link.reader = reader;
    while (!link.stopping) {
      const {value, done} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split("\n");
      buffer = lines.pop();
      if (buffer.length > 8192) buffer = "";
      for (const line of lines) {
        if (link.stopping) break;
        let reading;
        try {
          reading = JSON.parse(line.trim());
        } catch {
          continue;
        }
        if (reading?.device === "m302-bench-v1") {
          message("Carga el firmware MotorBanco de cuatro señales y vuelve a conectar.", "bad");
          return;
        }
        if (reading?.device !== "m302-bench-v2") continue;
        await request("/api/telemetry", {run_id: link.runId, reading});
        if (!link.received) {
          link.received = true;
          message();
          await refresh();
        }
      }
    }
    if (!link.stopping) message("Se perdió el USB. Vuelve a conectar el ESP32.", "bad");
  } catch (error) {
    if (!link.stopping) message(error.message || "Se perdió el USB.", "bad");
  } finally {
    reader?.releaseLock();
    await link.port.close().catch(() => {});
    if (serial === link) serial = null;
    await request("/api/recording", {run_id: link.runId, action: "pause"}).catch(() => {});
    await refresh().catch(() => {});
  }
}

$("connect").addEventListener("click", async () => {
  if (serial) {
    await stopSerial();
    return;
  }
  if (!navigator.serial) {
    message("Abre el tablero local en Chrome o Edge para usar el puerto USB.", "bad");
    return;
  }
  connecting = true;
  message();
  render(false);
  let port;
  let opened = false;
  try {
    port = await navigator.serial.requestPort();
    await port.open({baudRate: 115200});
    opened = true;
    if (!state.run.config) {
      await request("/api/bench", {updated: true});
      await refresh();
    }
    const link = {port, runId: state.run.id, stopping: false};
    serial = link;
    link.done = readSerial(link);
    window.setTimeout(() => {
      if (serial === link && !link.received) message("El puerto está abierto. Verifica que el ESP32 envíe tramas a 115200 baudios.");
    }, 6000);
  } catch (error) {
    if (opened && !serial) await port.close().catch(() => {});
    if (error.name !== "NotFoundError") message(error.message || "No se pudo abrir el puerto. Cierra el monitor serie.", "bad");
  } finally {
    connecting = false;
    render(false);
  }
});

$("session").addEventListener("change", async () => {
  const runId = Number($("session").value);
  try {
    message();
    await stopSerial();
    await request("/api/runs/select", {run_id: runId});
    await refresh();
  } catch (error) {
    message(error.message, "bad");
  }
});

function sessionLabel(run) {
  return run.name + " · " + run.id;
}

function renderSessionManager() {
  const list = $("manage-list");
  const {run, runs, playing} = state;
  const available = runs.map((row) => ({...row,
    busy: row.recording_phase !== "paused" || serial?.runId === row.id || (playing && row.id === run.id),
    current: row.id === run.id,
  }));
  const selectable = new Set(available.filter((row) => !row.busy).map((row) => row.id));
  for (const id of selectedSessions) {
    if (!selectable.has(id)) selectedSessions.delete(id);
  }
  const fingerprint = JSON.stringify(available);
  if (list.dataset.fingerprint !== fingerprint) {
    list.dataset.fingerprint = fingerprint;
    const scroll = list.scrollTop;
    const focused = document.activeElement?.value;
    list.replaceChildren(...available.map((row) => {
      const item = document.createElement("label");
      item.className = "session-row";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = row.id;
      input.disabled = row.busy;
      input.setAttribute("aria-label", "Seleccionar " + sessionLabel(row));
      const title = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = sessionLabel(row);
      const status = document.createElement("span");
      status.className = "muted";
      status.textContent = row.busy ? "En uso · pausa el registro o desconecta el ESP32" : row.current ? "Sesión actual" : "";
      title.append(name, status);
      item.append(input, title);
      return item;
    }));
    list.scrollTop = scroll;
    if (focused) list.querySelectorAll("input").forEach((input) => {
      if (input.value === focused && !input.disabled) input.focus({preventScroll: true});
    });
  }
  for (const input of list.querySelectorAll("input")) input.checked = selectedSessions.has(Number(input.value));
  const count = selectedSessions.size;
  write("selection-count", count === 1 ? "1 seleccionada" : count + " seleccionadas");
  $("remove-review").disabled = !count || removalBusy;
  $("manage-picker").hidden = !!pendingRemoval;
  $("remove-confirm").hidden = !pendingRemoval;
  $("remove-session").disabled = removalBusy || !pendingRemoval || pendingRemoval.some((id) => !selectable.has(id));
  $("remove-cancel").disabled = removalBusy;
  $("manage-close").disabled = removalBusy;
}

$("manage-list").addEventListener("change", (event) => {
  const input = event.target;
  const id = Number(input.value);
  if (input.checked) selectedSessions.add(id);
  else selectedSessions.delete(id);
  message("", "neutral", "manage-message");
  renderSessionManager();
});
$("manage-sessions").addEventListener("click", () => {
  message("", "neutral", "manage-message");
  renderSessionManager();
  $("manage-dialog").showModal();
});
$("remove-review").addEventListener("click", () => {
  if (!selectedSessions.size || removalBusy) return;
  const sessions = state.runs.filter((row) => selectedSessions.has(row.id));
  pendingRemoval = sessions.map((row) => row.id);
  const count = sessions.length;
  write("remove-description", (count === 1 ? "Se eliminará 1 sesión" : "Se eliminarán " + count + " sesiones") +
    " con su historial y modelo. El borrado es permanente.");
  $("remove-list").replaceChildren(...sessions.map((row) => {
    const item = document.createElement("li");
    item.textContent = sessionLabel(row);
    return item;
  }));
  renderSessionManager();
  $("remove-cancel").focus();
});
$("remove-cancel").addEventListener("click", () => {
  pendingRemoval = null;
  message("", "neutral", "manage-message");
  renderSessionManager();
  $("remove-review").focus();
});
$("manage-dialog").addEventListener("cancel", (event) => {
  if (removalBusy || pendingRemoval) event.preventDefault();
  if (pendingRemoval && !removalBusy) $("remove-cancel").click();
});
$("manage-dialog").addEventListener("close", () => {
  pendingRemoval = null;
  selectedSessions.clear();
});
$("remove-session").addEventListener("click", async () => {
  if (!pendingRemoval || $("remove-session").disabled) return;
  const ids = pendingRemoval;
  removalBusy = true;
  renderSessionManager();
  try {
    const result = await request("/api/runs/remove", {run_ids: ids});
    $("manage-dialog").close();
    const count = result.ids.length;
    message(count === 1 ? "Se eliminó 1 sesión." : "Se eliminaron " + count + " sesiones.");
    await refresh().catch(() => {});
  } catch (error) {
    message(error.message, "bad", "manage-message");
  } finally {
    removalBusy = false;
    renderSessionManager();
  }
});

$("new-session").addEventListener("click", () => {
  message("", "neutral", "session-error");
  $("session-dialog").showModal();
});
$("session-mode").addEventListener("change", () => {
  const plant = $("session-mode").value === "plant";
  $("plant-options").hidden = !plant;
  write("session-note", plant ? "Registra los datos del motor por receta o fase de secado." : "Selecciona el banco para conectar el ESP32 por USB.");
});
$("plant-horizon").addEventListener("input", () => {
  const horizon = $("plant-horizon").valueAsNumber;
  if (Number.isFinite(horizon)) {
    $("plant-review").max = horizon;
    if ($("plant-review").valueAsNumber > horizon) $("plant-review").value = horizon;
  }
});
$("session-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("create-session").disabled = true;
  const plant = $("session-mode").value === "plant";
  const data = plant ? {
    name: $("plant-name").value, period: $("plant-period").valueAsNumber,
    signals: [...document.querySelectorAll('input[name="channel"]:checked')].map((input) => input.value),
    ambient: false, horizon_h: $("plant-horizon").valueAsNumber,
    review_h: $("plant-review").valueAsNumber,
  } : {updated: true};
  try {
    await stopSerial();
    await request(plant ? "/api/plant" : "/api/bench", data);
    $("session-dialog").close();
    message();
    await refresh();
    if (plant) $("plant-input").open = true;
  } catch (error) {
    message(error.message, "bad", "session-error");
  } finally {
    $("create-session").disabled = false;
  }
});

$("train-form").addEventListener("input", setTrainButton);
$("train-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = {run_id: state.run.id, healthy: $("healthy").checked};
  if (event.submitter === $("train-quick")) data.quick = true;
  if (!data.quick) {
    const choice = $("train-duration").value;
    const duration = trainingDuration();
    if (duration !== null) data.duration_s = duration;
    if (!$("training-range").hidden) data.from = inputTime("healthy-from");
    if (choice === "range") data.to = inputTime("healthy-to") + .999;
  }
  if (state.run.mode === "plant") {
    data.limits = Object.fromEntries([...$("limit-fields").querySelectorAll("input")]
      .filter((input) => input.value).map((input) => [input.dataset.limit, input.valueAsNumber]));
  }
  $("train-form").dataset.busy = "true";
  setTrainButton();
  try {
    await request("/api/train", data);
    resetSensorAnalysis();
    await refresh();
    message(data.quick ? "Referencia rápida lista para la prueba de banco." : "Referencia entrenada. El tablero evalúa las lecturas nuevas.");
    if ($("sensor-evidence").open) refreshSensors();
  } catch (error) {
    message(error.message, "bad");
  } finally {
    $("train-form").dataset.busy = "false";
    setTrainButton();
  }
});

$("import-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("import-button").disabled = true;
  const runId = state.run.id;
  try {
    const file = $("plant-file").files[0];
    const result = await request("/api/import", {run_id: runId, csv: await file.text()});
    if (result.imported && state.run.id === runId) resetSensorAnalysis();
    await refresh();
    if (state.run.id === runId && result.imported && !state.model) {
      if ($("train-duration").value === "range") $("healthy-to").value = dateInput(state.recorded_to);
      setTrainButton();
    }
    message(result.imported ? "Lecturas importadas: " + result.imported + "." : "El CSV no contiene lecturas posteriores a la última guardada.");
    $("plant-file").value = "";
  } catch (error) {
    message(error.message, "bad");
  } finally {
    $("import-button").disabled = false;
  }
});

$("verdict").addEventListener("change", () => {
  $("work-order").required = $("verdict").value === "confirmed";
});
$("review-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const {id, runId, forecast} = reviewing;
  const data = {run_id: runId, work_order: $("work-order").value, note: $("review-note").value};
  if (!forecast) data.verdict = $("verdict").value;
  $("save-review").disabled = true;
  try {
    await request(forecast ? "/api/forecasts/" + id + "/intervention" : "/api/alerts/" + id + "/review", data);
    if (forecast) resetSensorAnalysis();
    $("review-dialog").close();
    await refresh();
  } catch (error) {
    message(error.message, "bad", "review-error");
  } finally {
    $("save-review").disabled = false;
  }
});

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => $(button.dataset.close).close());
});
$("history").addEventListener("toggle", () => {
  if (state && $("history").open) renderHistory();
});
window.addEventListener("resize", () => {
  if (state) drawSignals();
});

async function poll() {
  try {
    await refresh();
  } catch (error) {
    message(error.message || "No se pudo iniciar la sesión del navegador.", "bad");
  } finally {
    if (location.protocol !== "file:") window.setTimeout(poll, 1200);
  }
}
document.querySelectorAll("[data-demo-csv], [data-monitor-download]").forEach(link => {
  link.addEventListener("click", async event => {
    event.preventDefault();
    try { await window.twinBrowser.download(link); }
    catch (error) { message(error.message, "bad"); }
  });
});
if (isDemo) {
  startDemo();
} else {
  poll();
}
