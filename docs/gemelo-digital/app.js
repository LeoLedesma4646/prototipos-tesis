"use strict";

const $ = (id) => document.getElementById(id);
const isDemo = new URLSearchParams(location.search).get("vista") !== "monitoreo";
const channelNames = {temp: "Temperatura de carcasa", vibration: "Vibración", current: "Corriente", rpm: "Velocidad"};
const shortNames = {temp: "Temperatura", vibration: "Vibración", current: "Corriente", rpm: "RPM"};
const signalFields = {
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

function field(signal, plant) {
  const i = plant ? 3 : 0;
  return signalFields[signal].slice(i, i + 3);
}

function render(changed) {
  const {run, latest, runs} = state;
  const plant = run.mode === "plant";
  const bench = run.mode === "bench";
  const stale = latest && Object.values(latest.quality).every((quality) => quality === "stale");
  const mode = plant ? "Piloto en planta" : bench && run.config ? "Banco ESP32" : "Sesión anterior";
  write("mode", mode);
  write("source", plant ? "Motor del ventilador del secadero" :
    bench ? "Ventilador de banco · adquisición local por USB" : "Historial de la versión anterior");
  $("session").disabled = connecting;
  $("new-session").disabled = connecting;
  const visibleRuns = runs.filter((row) => row.mode !== "demo" || row.id === run.id);
  if ($("session").dataset.ids !== visibleRuns.map((row) => row.id).join(",")) {
    $("session").replaceChildren(...visibleRuns.map((row) => new Option(row.name + " · " + row.id, row.id)));
    $("session").dataset.ids = visibleRuns.map((row) => row.id).join(",");
  }
  $("session").value = run.id;
  $("connect").hidden = !bench;
  $("connect").disabled = connecting;
  const linked = serial?.runId === run.id;
  write("connect", connecting ? "Conectando…" : linked ? "Desconectar" : "Conectar ESP32");
  const online = latest && !stale && (plant || linked);
  const imported = plant && latest?.acquisition === "csv";
  $("link-state").dataset.tone = online && !imported ? "good" : "neutral";
  write("link-state", imported ? "Datos importados" : online ? "Recibiendo datos" :
    plant ? (stale ? "Sin datos en vivo" : "Esperando datos") :
    linked ? "USB abierto" : "USB desconectado");
  write("last-reading", latest ? "Última lectura · " + when(latest.ts) : "Esperando lecturas");

  renderIndicators(latest, plant, stale);
  renderSignals(plant, bench, changed);
  renderTraining(plant, changed);
  $("plant-input").hidden = !plant;
  if (plant && changed) renderPlantInput();
  if ($("history").open) renderHistory();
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

function renderSignals(plant, bench, changed) {
  const signals = state.run.config?.signals || ["temp", "vibration"];
  if (changed) {
    cards.clear();
    $("signals").replaceChildren();
    for (const signal of signals) {
      const fragment = $("signal-card").content.cloneNode(true);
      const card = fragment.querySelector("article");
      card.dataset.signal = signal;
      card.querySelector("h3").textContent = channelNames[signal];
      card.querySelector("canvas").setAttribute("aria-label", "Histórico de " + channelNames[signal].toLowerCase());
      cards.set(signal, card);
      $("signals").append(fragment);
    }
  }
  const latest = state.latest;
  for (const [signal, card] of cards) {
    const [key, unit, digits] = field(signal, plant || !bench);
    const quality = latest?.quality[signal] || "missing";
    const expected = latest?.references?.[key] ??
      latest?.[{temp: "expected_temp_c", vibration: bench ? "expected_accel_rms_m_s2" : "expected_vibration_mm_s"}[signal]];
    card.querySelector(".reading strong").textContent = num(quality === "stale" ? null : latest?.[key], digits);
    card.querySelector(".reading span").textContent = unit;
    card.querySelector(".reference").textContent = Number.isFinite(expected) && quality === "valid" ?
      "Referencia " + num(expected, digits) + " " + unit : "Sin referencia activa";
    const range = signal === "current" && bench && quality === "valid" ?
      "Mín. " + num(latest.current_min_ma, 1) + " · máx. " + num(latest.current_max_ma, 1) + " mA" : "";
    const status = card.querySelector(".signal-quality");
    status.textContent = qualityNames[quality] || range;
    status.dataset.tone = quality === "valid" ? "neutral" : "warn";
  }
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
    const measured = samples.map((row) => row.quality[signal] === "valid" ? row[key] : null);
    const reference = samples.map((row) => row.references?.[key]);
    const values = measured.concat(reference).filter(Number.isFinite);
    if (values.length < 2 || samples.length < 2) continue;
    const low = Math.min(...values);
    const amplitude = Math.max(...values) - low;
    const span = samples.at(-1).ts - samples[0].ts;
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
    plot(reference, "#789597", true);
    plot(measured, "#087680", false);
  }
}

function renderTraining(plant, changed) {
  const {run, latest, model, recorded_from: start, baseline} = state;
  const supported = Boolean(run.config);
  $("train-form").hidden = !supported || Boolean(model);
  $("model-download").hidden = !model;
  $("bench-progress").hidden = plant;
  $("train-quick").hidden = !baseline?.quick_required;
  $("plant-training").hidden = !plant;
  if (changed) {
    $("healthy").checked = false;
    $("healthy-from").value = "";
    $("healthy-to").value = "";
    $("healthy-from").required = plant;
    $("healthy-to").required = plant;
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
    write("train-note", start == null ? "Primero importa lecturas o conecta la adquisición en vivo." :
      "Marca el tramo sano con varios ciclos por régimen. Datos del " + when(start) + " al " + when(latest.ts) + ".");
  } else {
    $("progress").value = baseline.ready;
    $("progress").max = baseline.required;
    write("training-count", baseline.ready + " / " + baseline.required);
    write("train-note", "Estabiliza la temperatura a velocidad fija. El entrenamiento usa 36 lecturas. La prueba rápida usa " + baseline.quick_required + " lecturas (unos " + baseline.quick_required * run.period + " s).");
  }
  setTrainButton();
}

function setTrainButton() {
  if (!state) return;
  const ready = state.run.mode === "plant" ? state.recorded_from != null && $("healthy-from").value && $("healthy-to").value :
    state.baseline?.ready >= state.baseline?.required;
  const allowed = $("healthy").checked && $("train-form").dataset.busy !== "true" && !state.model;
  $("train").disabled = !(ready && allowed);
  const {baseline} = state;
  $("train-quick").disabled = !(allowed && baseline?.quick_required && baseline.ready >= baseline.quick_required);
}

function renderPlantInput() {
  const {run} = state;
  const config = run.config;
  write("plant-config", "Intervalo " + config.period + " s · horizonte hasta " + num(config.horizon_h, 2) + " h de marcha" +
    (config.ambient ? " · ajuste térmico por aire" : ""));
  write("endpoint", "Sesión local del navegador. Exporta tus datos antes de cerrar.");
  const example = {temp_c: 68.4, ambient_c: 61.2, vibration_mm_s: 2.1, current_a: 5.6, rpm: 1450};
  const reading = {ts: "AAAA-MM-DDTHH:MM:SS-05:00", regime: "Receta A · fase estable", running: true};
  for (const signal of config.signals) {
    const [key] = field(signal, true);
    reading[key] = example[key];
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

async function startDemo() {
  document.body.classList.add("demo-page");
  document.title = "Demostración · Gemelo digital";
  $("monitor-tab").removeAttribute("aria-current");
  $("demo-tab").setAttribute("aria-current", "page");
  $("demo-tab").removeAttribute("target");
  for (const id of ["session-actions", "connect", "training-setup", "monitor-downloads"]) $(id).hidden = true;
  for (const id of ["demo-controls", "demo-downloads", "demo-legend", "demo-pitch"]) $(id).hidden = false;
  $("history").open = true;
  write("mode", "Demostración · Datos sintéticos");
  write("source", "Motor del ventilador del secadero");
  write("demo-legend", "Trazo continuo con interpolación entre lecturas simuladas. Trazo discontinuo para la referencia aprendida.");
  write("link-state", "Cargando reproducción…");

  try {
    const scenarios = [14, 20, 26];
    const entries = await Promise.all(scenarios.map(angle => request("/api/presentation?angulo=" + angle)));
    const byAngle = new Map(entries.map(entry => [entry.angle, entry]));
    const angleSelect = $("demo-angle");
    const requestedAngle = Number(new URLSearchParams(location.search).get("angulo"));
    let angle = byAngle.has(requestedAngle) ? requestedAngle : 20;
    angleSelect.value = angle;
    const total = byAngle.get(angle).readings.length - 1 - byAngle.get(angle).initial_index;
    const play = $("demo-play");
    const reset = $("demo-reset");
    const slider = $("demo-hour");
    const downloads = document.querySelectorAll("[data-demo-csv]");
    let progress = 0, frame = null, previousFrame = null, lastPaint = -Infinity;
    let lastHour = -1, lastAngle;
    const fieldKeys = ["temp_c", "ambient_c", "vibration_mm_s", "current_a", "rpm"];
    const mm = value => value.toLocaleString("es-PE", {minimumFractionDigits:2,maximumFractionDigits:2});
    const lerp = (a,b,f) => Number.isFinite(a) && Number.isFinite(b) ? a + (b-a)*f : a;

    function between(a,b,f) {
      if(!b || !f || a.regime!==b.regime || !a.continuous || !b.continuous)return a;
      const row = {...a, ts:lerp(a.ts,b.ts,f), references:{...a.references}};
      for(const key of fieldKeys) {
        row[key]=lerp(a[key],b[key],f);
        row.references[key]=lerp(a.references?.[key],b.references?.[key],f);
      }
      if(a.driver===b.driver && (a.health>=50)===(b.health>=50) && (a.score>=1)===(b.score>=1)) {
        row.health=lerp(a.health,b.health,f);
      }
      if(a.forecast?.confirmed && b.forecast?.confirmed && a.forecast.driver===b.forecast.driver) {
        row.forecast={...a.forecast};
        for(const key of ["seconds","low_s","high_s"])row.forecast[key]=lerp(a.forecast[key],b.forecast[key],f);
      }
      return row;
    }

    function renderProgress() {
      const {run, model, readings, alerts, condition_forecasts: forecasts, initial_index: first} = byAngle.get(angle);
      demoStart = readings[first].ts;
      const hour = Math.floor(progress);
      const index = first + hour;
      const reading = readings[index];
      const changed = hour!==lastHour || angle!==lastAngle;
      if(changed) {
        const visibleAlerts = alerts.filter(alert => alert.opened <= reading.ts)
          .map(alert => alert.closed > reading.ts ? {...alert, closed: null} : alert);
        const visibleForecasts = forecasts.filter(forecast => forecast.issued <= reading.ts)
          .map(forecast => forecast.settled > reading.ts ? {...forecast, outcome: null, settled: null, lead_s: null} : forecast);
        state = {run, model, latest:reading, readings:[], alerts:visibleAlerts,condition_forecasts:visibleForecasts};
        lastHour=hour;
        lastAngle=angle;
        for (const link of downloads) {
          link.href = "/api/presentation/" + link.dataset.demoCsv + ".csv?hora=" + hour + "&angulo=" + angle;
          link.dataset.demoHour = hour;
          link.dataset.demoAngle = angle;
        }
        const reference = model.references[reading.regime]?.vibration;
        if(reference)write("demo-threshold","Referencia "+mm(reference.center)+" mm/s · Umbral "+mm(reference.center+reference.limit)+" mm/s");
        $("demo-fan-link").href = "ventilador.html?angulo=" + angle;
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
    angleSelect.addEventListener("change", () => {
      pause();
      angle = Number(angleSelect.value);
      renderProgress();
    });
    slider.max = total;
    slider.step = "any";
    for (const control of [play, reset, slider, angleSelect]) control.disabled = false;
    renderProgress();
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
          message("Carga el firmware M302Banco de cuatro señales y vuelve a conectar.", "bad");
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

$("new-session").addEventListener("click", () => {
  message("", "neutral", "session-error");
  $("session-dialog").showModal();
});
$("session-mode").addEventListener("change", () => {
  const plant = $("session-mode").value === "plant";
  $("plant-options").hidden = !plant;
  write("session-note", plant ? "Registra los datos del motor por receta o fase de secado." : "Usa el firmware de cuatro señales del ESP32.");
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
    ambient: $("plant-ambient").checked, horizon_h: $("plant-horizon").valueAsNumber,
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
  if (state.run.mode === "plant") {
    data.from = new Date($("healthy-from").value).getTime() / 1000;
    data.to = new Date($("healthy-to").value).getTime() / 1000 + .999;
    data.limits = Object.fromEntries([...$("limit-fields").querySelectorAll("input")]
      .filter((input) => input.value).map((input) => [input.dataset.limit, input.valueAsNumber]));
  }
  $("train-form").dataset.busy = "true";
  setTrainButton();
  try {
    await request("/api/train", data);
    await refresh();
    message(data.quick ? "Referencia rápida lista para la prueba de banco." : "Referencia entrenada. El tablero evalúa las lecturas nuevas.");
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
    const result = await request("/api/plant/import", {run_id: runId, csv: await file.text()});
    await refresh();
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
