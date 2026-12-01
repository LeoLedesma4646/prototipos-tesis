"use strict";

window.twinBrowser = (() => {
  let entries, worker, sequence = 0;
  const pending = new Map();

  async function json(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error("No se pudo cargar el archivo de demostración.");
    return response.json();
  }

  function connect() {
    const runtime = new Worker(new URL("./twin-worker.mjs", location.href), {type:"module"});
    runtime.onmessage = ({data}) => {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
    };
    runtime.onerror = () => {
      for (const entry of pending.values()) entry.reject(new Error("No se pudo iniciar el monitoreo en este navegador."));
      pending.clear();
      runtime.terminate();
      worker = undefined;
    };
    return runtime;
  }

  function request(path, data) {
    if (path === "/api/presentation") return json("presentacion.json");
    worker ??= connect();
    return new Promise((resolve,reject) => {
      const id = ++sequence;
      pending.set(id,{resolve,reject});
      worker.postMessage({id,path,data});
    });
  }

  async function download(link) {
    let output;
    if (link.dataset.demoCsv) {
      const kind = link.dataset.demoCsv;
      entries ??= json("descargas.json");
      try {
        const files = await entries;
        output = {type:"text/csv;charset=utf-8",name:`gemelo-demo-${kind}.csv`,content:files[kind][Number(link.dataset.demoHour || 0)]};
      } catch (error) {
        entries = undefined;
        throw error;
      }
    } else {
      output = await request(link.dataset.monitorDownload);
    }
    const target = document.createElement("a");
    target.href = URL.createObjectURL(new Blob([output.content],{type:output.type}));
    target.download = output.name;
    target.click();
    setTimeout(() => URL.revokeObjectURL(target.href),1000);
  }

  return {request,download};
})();
