/* Business operations, local only. All data stays in the existing encrypted vault. */
(function(root){
"use strict";
const F=root.GrafschafterFinanceCore;
const modes={"45b":"Entlastungsbetrag (§ 45b)","39":"Verhinderungs-/Kurzzeitpflege (§ 42a)","privat":"Privat"};
const activities=["Haushaltshilfe","Betreuung","Alltagsbegleitung","Einkauf / Besorgungen","Begleitung zu Terminen","Entlastung Angehöriger","Sonstige Leistung"];
const MAX_FILE=1_000_000,MAX_TOTAL=3_000_000;
const blank=()=>({version:1,budgets:[],charges:[],rules:[],completed:[],receipts:[]});
const txt=(x,n=120)=>typeof x==="string"?x.trim().slice(0,n):"";
const id=x=>typeof x==="string"&&x.length>0&&x.length<=200;
const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000000;
function fail(msg){throw Error(msg);}
function dayAdd(day,n){if(!F.dateOK(day))fail("Ungültiges Datum.");const dt=new Date(day+"T12:00:00Z");dt.setUTCDate(dt.getUTCDate()+n);return dt.toISOString().slice(0,10);}
const dow=day=>new Date(day+"T12:00:00Z").getUTCDay();
const monday=day=>dayAdd(day,-((dow(day)+6)%7));
function min(v){if(typeof v!=="string"||!/^\d{2}:\d{2}$/.test(v))return null;const [h,m]=v.split(":").map(Number);return h<=23&&m<=59?60*h+m:null;}
function cleanAttachment(a){
  if(!a||!Object.hasOwn({"image/jpeg":1,"image/png":1,"image/webp":1,"application/pdf":1},a.type)||!Number.isInteger(a.size)||a.size<=0||a.size>MAX_FILE||typeof a.data!=="string"||a.data.length!==4*Math.ceil(a.size/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.data))fail("Ungültige Belegdatei oder Dateigröße.");
  // Check real file signature, not just its advertised MIME type.
  const raw=atob(a.data.slice(0,Math.min(24,a.data.length)));
  const ok=a.type==="application/pdf"?raw.startsWith("%PDF-"):
    a.type==="image/jpeg"?raw.charCodeAt(0)===255&&raw.charCodeAt(1)===216&&raw.charCodeAt(2)===255:
    a.type==="image/png"?raw.startsWith("\x89PNG\r\n\x1a\n"):
    raw.slice(0,4)==="RIFF"&&raw.slice(8,12)==="WEBP";
  if(!ok)fail("Dateityp stimmt nicht mit dem Dateiinhalt überein.");
  const ext={"image/jpeg":".jpg","image/png":".png","image/webp":".webp","application/pdf":".pdf"}[a.type];
  return {name:(txt(a.name,100).replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").replace(/\.[^.]*$/,"")||"Beleg")+ext,type:a.type,size:a.size,data:a.data};
}
function normalize(input){
  if(input==null)return blank();
  if(input.version!==1||!["budgets","charges","rules","completed","receipts"].every(k=>Array.isArray(input[k])&&input[k].length<=20000))fail("Unbekanntes Organisationsarchiv.");
  const seen=new Set(),unique=x=>{if(!id(x)||seen.has(x))fail("Ungültige oder doppelte Kennung.");seen.add(x);return x;};
  const budgets=input.budgets.map(b=>{
    if(!b||!id(b.client)||!["45b","39"].includes(b.mode)||!F.dateOK(b.from)||!F.dateOK(b.until)||b.until<b.from||!money(b.amount))fail("Bitte Kunde, Budgetart, Zeitraum und bestätigten Betrag prüfen.");
    if(b.mode==="39"&&b.from.slice(0,4)!==b.until.slice(0,4))fail("Das gemeinsame Jahresbudget muss innerhalb eines Kalenderjahres liegen.");
    return {id:unique(b.id),client:b.client,mode:b.mode,from:b.from,until:b.until,amount:b.amount,note:txt(b.note,200)};
  });
  for(let i=0;i<budgets.length;i++)for(let j=i+1;j<budgets.length;j++){
    const a=budgets[i],b=budgets[j];
    if(a.client===b.client&&a.mode===b.mode&&a.from<=b.until&&b.from<=a.until)fail("Überlappende Budgetzeiträume würden doppelt zählen.");
  }
  const refSet=new Set();
  const charges=input.charges.map(c=>{
    const b=budgets.find(b=>b.id===c?.budget);
    if(!b||!F.dateOK(c.date)||c.date<b.from||c.date>b.until||!money(c.amount)||c.amount===0||!txt(c.reference))fail("Bitte Budget, Datum, Betrag und Belegreferenz prüfen.");
    const key=b.client+"|"+b.mode+"|"+txt(c.reference).toLowerCase();
    if(refSet.has(key))fail("Diese Referenz wurde für dieses Budget bereits verbucht.");
    refSet.add(key);return {id:unique(c.id),budget:c.budget,date:c.date,amount:c.amount,reference:txt(c.reference),note:txt(c.note,200)};
  });
  const rules=input.rules.map(r=>{
    if(!r||!id(r.client)||!Object.hasOwn(modes,r.mode)||!activities.includes(r.activity)||!F.dateOK(r.from)||!F.dateOK(r.until)||r.until<r.from||r.until>dayAdd(r.from,366)||min(r.start)===null||min(r.end)===null||min(r.end)<=min(r.start)||!Number.isInteger(r.pause)||r.pause<0||r.pause>=min(r.end)-min(r.start)||!txt(r.staff))fail("Bitte Kunde, Datum, Start/Ende, Pause und Einsatzkraft prüfen (max. ein Jahr).");
    if(!r.repeat&&r.until!==r.from)fail("Einzeltermin braucht genau ein Datum.");
    return {id:unique(r.id),client:r.client,mode:r.mode,activity:r.activity,from:r.from,until:r.until,start:r.start,end:r.end,pause:r.pause,staff:txt(r.staff,80),repeat:!!r.repeat};
  });
  const completed=input.completed.map(c=>{
    if(!c||!id(c.key)||!F.dateOK(c.date)||!id(c.client)||!id(c.rule)||c.key!==c.rule+"/"+c.date)fail("Ungültiger erledigter Einsatz.");
    return {key:unique(c.key),date:c.date,client:c.client,rule:c.rule};
  });
  let size=0;const expenseSet=new Set();
  const receipts=input.receipts.map(r=>{
    if(!r||!id(r.expense)||expenseSet.has(r.expense))fail("Pro Ausgabe ist eine Belegdatei vorgesehen.");
    expenseSet.add(r.expense);const attachment=cleanAttachment(r.file);size+=attachment.size;
    return {id:unique(r.id),expense:r.expense,file:attachment,added:F.dateOK(r.added)?r.added:""};
  });
  if(size>MAX_TOTAL)fail("Der lokale Belegspeicher ist voll (3 MB). Datei/Kopie sichern und Platz schaffen.");
  return {version:1,budgets,charges,rules,completed,receipts};
}
function addBudget(o,b,id){return normalize({...o,budgets:[...o.budgets,{...b,id}]});}
function editBudget(o,budget,amount,note){return normalize({...o,budgets:o.budgets.map(b=>b.id===budget?{...b,amount,note}:b)});}
function addCharge(o,c,id){if(!o.budgets.some(b=>b.id===c.budget))fail("Budget nicht gefunden.");return normalize({...o,charges:[...o.charges,{...c,id}]});}
function balance(o,id){const b=o.budgets.find(b=>b.id===id);if(!b)return null;const used=o.charges.filter(c=>c.budget===id).reduce((s,c)=>s+c.amount,0);return {initial:b.amount,used,left:b.amount-used};}
function addRule(o,r,id){return normalize({...o,rules:[...o.rules,{...r,id}]});}
function occurrences(o,from,until){
  if(!F.dateOK(from)||!F.dateOK(until)||until<from||until>dayAdd(from,62))fail("Ungültige Kalenderansicht.");
  const out=[],done=new Set(o.completed.map(c=>c.key));
  for(const r of o.rules){
    for(let d=r.from>from?r.from:from;d<=r.until&&d<=until;d=dayAdd(d,1)){
      if(r.repeat?dow(d)!==dow(r.from):d!==r.from)continue;
      const key=r.id+"/"+d;
      out.push({...r,date:d,key,duration:min(r.end)-min(r.start)-r.pause,done:done.has(key),conflict:false});
    }
  }
  out.sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.staff.localeCompare(b.staff));
  for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length&&out[j].date===out[i].date&&out[j].start<out[i].end;j++){
    if(out[i].staff.toLowerCase()===out[j].staff.toLowerCase()||out[i].client===out[j].client){out[i].conflict=true;out[j].conflict=true;}
  }
  return out;
}
function complete(o,key,today){
  const at=key.lastIndexOf("/");const date=key.slice(at+1);
  if(!F.dateOK(date)||!F.dateOK(today)||date>today)fail("Nur bereits erbrachte Termine können übernommen werden.");
  const visit=occurrences(o,date,date).find(v=>v.key===key);
  if(!visit||visit.done)fail("Termin nicht gefunden oder bereits übernommen.");
  const next=normalize({...o,completed:[...o.completed,{key,date,client:visit.client,rule:visit.id}]});
  return {next,visit};
}
function addReceipt(o,expense,attachment,date,id){return normalize({...o,receipts:[...o.receipts,{id,expense,file:attachment,added:date}]});}
const storageSize=o=>o.receipts.reduce((s,r)=>s+r.file.size,0);
root.GrafschafterOperationsCore={modes,activities,MAX_FILE,MAX_TOTAL,blank,normalize,dayAdd,monday,addBudget,editBudget,addCharge,balance,addRule,occurrences,complete,addReceipt,storageSize};
})(globalThis);
