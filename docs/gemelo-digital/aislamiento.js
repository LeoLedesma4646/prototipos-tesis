"use strict";
// Un motor y un protocolo por archivo. El objetivo es el siguiente ensayo, no la vida útil.
(() => {
  const columns="motor,fecha,protocolo,regimen,vibracion_mm_s,rpm,corriente_media_a,desbalance_pct,r30_mohm,r60_mohm,r600_mohm,r60_corregida_mohm";
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const fmt=x=>Number(x.toPrecision(4)).toLocaleString("es-PE",{maximumSignificantDigits:4});
  const requireValue=(ok,msg)=>{if(!ok)throw new Error(msg)};
  const positive=x=>Number.isFinite(x)&&x>0;
  function parseCSV(source){
    const [header,...lines]=source.trim().split(/\r?\n/);
    requireValue(header===columns,"Utiliza los encabezados de la plantilla y separa las columnas con comas.");
    let key,previous=-Infinity;
    return lines.map((line,i)=>{
      const label="Fila "+(i+2)+" · ";
      const cells=line.split(",").map(x=>x.trim());
      const [motor,date,protocol,regime,...raw]=cells;
      const group=[motor,protocol,regime].join(",");
      requireValue(cells.length===12&&motor&&protocol&&regime,label+"Faltan campos o el formato no coincide.");
      key??=group;
      requireValue(group===key,label+"Separa motores, protocolos y regímenes distintos.");
      const time=Date.parse(date+"T00:00:00Z");
      requireValue(Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date&&time>previous,
        label+"Ordena las fechas AAAA-MM-DD sin repetirlas.");
      previous=time;
      const numbers=raw.map(t=>/^\d+(?:\.\d+)?$/.test(t)?Number(t):NaN);
      const signals=numbers.slice(0,4);
      requireValue(signals.every(Number.isFinite)&&signals[0]>=0&&signals[1]>0&&signals[2]>0&&signals[3]>=0&&signals[3]<=200,
        label+"Revisa vibración, RPM, corriente y desbalance durante la marcha.");
      const pending=raw.slice(4).every(x=>!x);
      if(pending){
        requireValue(i===lines.length-1,label+"Solo el último corte puede estar pendiente.");
        return {date,time,signals};
      }
      const [r30,r60,r600,r]=numbers.slice(4);
      requireValue([r30,r60,r600,r,r60/r30,r600/r60].every(positive),label+"Completa el ensayo con resistencias positivas en MΩ. No uses lecturas fuera de escala.");
      return {date,time,signals,r,dar:r60/r30,ip:r600/r60};
    });
  }

  // Regresión ridge sobre el cambio logarítmico. Estandarización solo con entrenamiento.
  function fit(train){
    const ys=train.map(r=>r.y),base=mean(ys);
    const stats=train[0].x.map((_,i)=>{
      const a=train.map(r=>r.x[i]),m=mean(a);
      return [m,Math.sqrt(mean(a.map(v=>(v-m)**2)))];
    });
    const scale=x=>x.map((v,j)=>stats[j][1]>1e-9?(v-stats[j][0])/stats[j][1]:0);
    const z=train.map(r=>scale(r.x));
    const cols=stats.map((_,i)=>z.map(a=>a[i]));
    const a=cols.map((col,i)=>[...cols.map((other,j)=>dot(col,other)+(i===j?1:0)),dot(col,ys.map(y=>y-base))]);
    for(let j=0;j<a.length;j++){
      const pivot=a[j][j];
      a[j]=a[j].map(v=>v/pivot);
      for(let i=0;i<a.length;i++)if(i!==j){
        const ratio=a[i][j];
        a[i]=a[i].map((v,k)=>v-ratio*a[j][k]);
      }
    }
    const weights=a.map(row=>row.at(-1));
    return row=>base+dot(scale(row.x),weights);
  }

  function report(source){
    const rows=parseCSV(source);
    const pending=rows.length&&!rows.at(-1).r?rows.pop():null;
    const last=rows.at(-1);
    const out=[rows.length+" ensayos completos · "+(pending?"Corte pendiente "+pending.date:"Sin corte pendiente")];
    if(last)out.push("Último ensayo · "+last.date+" · "+fmt(last.r)+" MΩ corregidos · DAR "+fmt(last.dar)+" · IP "+fmt(last.ip));
    if(rows.length<27)return [...out,"Sin estimación. Hay "+rows.length+" de 27 ensayos comparables requeridos para la partición piloto."];
    function pair(row,i){
      const prev=rows[i];
      return {x:[Math.log(prev.r),Math.log(prev.dar),Math.log(prev.ip),(row.time-prev.time)/86400000,...row.signals],
        ref:prev.r,y:row.r?Math.log(row.r)-Math.log(prev.r):null};
    }
    const pairs=rows.slice(1).map(pair);
    const nTest=Math.max(5,Math.floor(pairs.length*.2)),nCal=Math.max(9,Math.floor(pairs.length*.25));
    const train=pairs.slice(0,-nCal-nTest),cal=pairs.slice(-nCal-nTest,-nTest),test=pairs.slice(-nTest);
    const predict=fit(train);
    const error=row=>Math.abs(row.y-predict(row));
    const radius=cal.map(error).sort((a,b)=>a-b)[Math.ceil(.90*(nCal+1))-1];
    const mae=mean(test.map(r=>Math.abs(Math.exp(r.y)-Math.exp(predict(r)))*r.ref));
    const naive=mean(test.map(r=>Math.abs(Math.exp(r.y)-1)*r.ref));
    const hits=test.filter(r=>error(r)<=radius).length;
    requireValue([mae,naive,radius].every(Number.isFinite),"Revisa las unidades y magnitudes del archivo.");
    out.push("Pares en orden temporal · "+train.length+" para ajuste, "+nCal+" para calibración y "+nTest+" para prueba.");
    out.push("Error absoluto medio · Modelo "+fmt(mae)+" MΩ · Repetir última medición "+fmt(naive)+" MΩ.");
    out.push("Cobertura observada · "+hits+" de "+nTest+" ensayos dentro del intervalo. Objetivo experimental del 90 %.");
    if(!pending)return [...out,"Para estimar, añade una fila final con las señales recientes y las cuatro resistencias en blanco."];
    if(mae>=naive||hits/nTest<.9)return [...out,"Estimación retenida. El modelo no supera la referencia o la cobertura observada queda por debajo del objetivo."];
    const target=pair(pending,rows.length-1);
    if(target.x.some((v,j)=>{
      const xs=train.map(t=>t.x[j]);
      return v<Math.min(...xs)||v>Math.max(...xs);
    }))return [...out,"Sin estimación. Hay variables fuera del rango de entrenamiento."];
    const mid=predict(target),[low,point,high]=[mid-radius,mid,mid+radius].map(v=>Math.exp(v)*last.r);
    requireValue([low,point,high].every(positive),"Predicción no finita. Revisa el archivo.");
    out.push("R60 corregida estimada · "+fmt(point)+" MΩ · Intervalo experimental "+fmt(low)+" a "+fmt(high)+" MΩ.");
    out.push(high<last.r?"Intervalo por debajo del último ensayo. Contrastar con una nueva prueba.":low>last.r?"Intervalo por encima del último ensayo. Confirmar con una nueva prueba.":"El intervalo incluye la medición anterior. La dirección del cambio es incierta.");
    return out;
  }
  if(typeof module!=="undefined"){module.exports={columns,report};return}
  const file=document.getElementById("ir-file"),panel=document.getElementById("ir-result");
  document.getElementById("ir-template").href="data:text/csv;charset=utf-8,"+encodeURIComponent(columns+"\r\n");
  let request=0;
  file.addEventListener("change",async()=>{
    const id=++request;
    panel.replaceChildren();
    const f=file.files[0];
    if(!f)return;
    try{
      requireValue(f.size<=1024*1024,"El archivo supera 1 MB. Usa un solo motor.");
      const lines=report(await f.text());
      if(id!==request)return;
      for(const line of lines){
        const p=document.createElement("p");
        p.textContent=line;
        panel.append(p);
      }
    }catch(err){if(id===request)panel.textContent=err.message}
  });
})();
