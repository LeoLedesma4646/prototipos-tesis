import {loadPyodide} from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

let engine;

async function start() {
  const runtimeRequest = loadPyodide();
  const archiveRequest = fetch(new URL("motor-runtime.zip?v=casos-2", import.meta.url));
  const [runtime,archive] = await Promise.all([runtimeRequest,archiveRequest]);
  if (!archive.ok) throw new Error("No se pudo cargar el modelo del motor.");
  runtime.unpackArchive(await archive.arrayBuffer(),"zip");
  await runtime.runPythonAsync("from web_client import command");
  return runtime.globals.get("command");
}

self.onmessage = async ({data:{id,path,data}}) => {
  try {
    engine ??= start();
    const command = await engine;
    postMessage({id,...JSON.parse(command(path,JSON.stringify(data ?? null)))});
  } catch {
    engine = undefined;
    postMessage({id,error:"No se pudo iniciar el modelo en el navegador. Recarga la página para intentarlo de nuevo."});
  }
};
