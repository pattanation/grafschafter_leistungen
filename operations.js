(()=>{
"use strict";
const O=window.GrafschafterOperationsCore,F=window.GrafschafterFinanceCore,$=id=>document.getElementById(id);
let context=null,active="budget",busy=false,generation=0,selectedAttachment=null;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const value=id=>$(id).value;
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
const btn=(txt,fn,cls="small-button")=>{const el=make("button",txt,cls);el.type="button";el.addEventListener("click",fn);return el;};
const cell=(row,txt,cls)=>{const c=make("td",txt,cls);row.appendChild(c);return c;};
const row=body=>{const r=make("tr");body.appendChild(r);return r;};
const empty=(body,n,msg)=>{const c=cell(row(body),msg,"fin-empty");c.colSpan=n;};
function opt(txt,v){const el=make("option",txt);el.value=v;return el;}
function options(id,items,placeholder,keep=true){const el=$(id),old=el.value;el.replaceChildren(opt(placeholder,""),...items.map(([v,t])=>opt(t,v)));if(keep&&items.some(([v])=>v===old))el.value=old;}
const cust=id=>context?.customers.find(c=>c.id===id);
const name=id=>cust(id)?.profile?.customer||"Kundenakte nicht vorhanden";
const formatDate=d=>F.dateOK(d)?new Date(d+"T12:00:00").toLocaleDateString("de-DE"):"–";
function message(txt,error=false){$("opsMessage").textContent=txt;$("opsMessage").dataset.error=String(error);}
function selectTab(v){if(!["budget","calendar","receipts"].includes(v))return;active=v;for(const tab of document.querySelectorAll("[data-ops-tab]")){if(tab.dataset.opsTab===active)tab.setAttribute("aria-current","page");else tab.removeAttribute("aria-current");}
  for(const [key,id] of [["budget","opsBudgetPanel"],["calendar","opsCalendarPanel"],["receipts","opsReceiptsPanel"]])$(id).hidden=key!==active;
  if(context)render();
}
async function mutate(fn,success){
  if(!context||busy)return false;
  busy=true;const token=generation;try{
    const next=await fn(context);if(token!==generation||!context)return false;
    const updated=await context.save(next.ops,next.book);if(token!==generation||!context)return false;
    context={...context,...updated};render();message(success);return true;
  }catch(e){if(token===generation)message(e.message||"Speichern fehlgeschlagen.",true);return false;}finally{busy=false;}
}
async function transfer(key){
  if(!context||busy)return;
  if(!confirm("Wurde dieser Einsatz tatsächlich genau so erbracht? Nur dann in den Leistungsnachweis übernehmen. Bei abweichenden Zeiten bitte anschließend Monatsakte korrigieren."))return;
  busy=true;const token=generation;
  try{const updated=await context.transfer(key);if(token!==generation||!context)return;context={...context,...updated};render();message("Einsatz in die Monatsakte übernommen. Rechnung vor Versand prüfen.");}
  catch(e){if(token===generation)message(e.message||"Übernahme fehlgeschlagen.",true);}finally{busy=false;}
}
function renderBudgets(){
  const o=context.ops,b=context.book;
  const list=$("opsBudgetRows");list.replaceChildren();
  if(!o.budgets.length)empty(list,6,"Noch keine Budgets angelegt.");
  for(const a of [...o.budgets].sort((a,b)=>name(a.client).localeCompare(name(b.client),"de")||b.from.localeCompare(a.from))){
    const t=O.balance(o,a.id),r=row(list);cell(r,name(a.client));cell(r,O.modes[a.mode]+" · "+formatDate(a.from)+" – "+formatDate(a.until));cell(r,F.money(t.initial));cell(r,F.money(t.used));cell(r,F.money(t.left)+(t.left<0?" · überschritten":t.left===0?" · aufgebraucht":""),t.left<=0?"ops-warning":"ops-good");
    const action=cell(r,"");
    action.appendChild(btn("Verbrauch",()=>{$("opsChargeBudget").value=a.id;invoiceOptions();$("opsChargeDate").focus();}));
    action.appendChild(btn("Betrag korrigieren",()=>{const raw=prompt("Korrigierten ursprünglichen verfügbaren Betrag zum selben Stichtag in € eingeben (bereits erfasster Verbrauch bleibt erhalten).",String(a.amount/100));if(raw===null)return;const val=Number(raw.replace(",","."));if(!raw.trim()||!Number.isFinite(val)||val<0||val>100000000)return message("Ungültiger Betrag.",true);mutate(c=>({ops:O.editBudget(c.ops,a.id,F.cents(val),a.note)}),"Budgetbetrag korrigiert.");},"fin-link"));
    if(!o.charges.some(c=>c.budget===a.id))action.appendChild(btn("Entfernen",()=>{if(confirm("Unbenutztes Budget entfernen?"))mutate(c=>({ops:O.normalize({...c.ops,budgets:c.ops.budgets.filter(x=>x.id!==a.id)})}),"Budget entfernt.");},"fin-link"));
  }
  options("opsChargeBudget",o.budgets.map(a=>[a.id,name(a.client)+" · "+O.modes[a.mode]+" · "+formatDate(a.from)+"–"+formatDate(a.until)]),"Budget auswählen");
  invoiceOptions();
  const charges=$("opsChargeRows");charges.replaceChildren();if(!o.charges.length)empty(charges,6,"Noch kein bestätigter Verbrauch erfasst.");
  for(const c of [...o.charges].sort((a,b)=>b.date.localeCompare(a.date))){
    const a=o.budgets.find(b=>b.id===c.budget),r=row(charges);cell(r,formatDate(c.date));cell(r,name(a.client));cell(r,O.modes[a.mode]);cell(r,c.reference);cell(r,F.money(c.amount));cell(r,"").appendChild(btn("Fehleingabe entfernen",()=>{if(confirm("Nur versehentliche Falscherfassung entfernen? Tatsächliche Belastungen müssen erfasst bleiben."))mutate(x=>({ops:O.normalize({...x.ops,charges:x.ops.charges.filter(z=>z.id!==c.id)})}),"Falscherfassung entfernt.");},"fin-link"));
  }
  const estimate=$("opsEstimateRows");estimate.replaceChildren();const records=F.drafts(context.customers,b).filter(d=>["45b","39"].includes(cust(d.source.split("/")[0])?.months?.[d.serviceMonth]?.snapshot?.mode));
  if(!records.length)empty(estimate,5,"Noch keine passenden gespeicherten Monatsakten.");
  for(const d of records.slice().reverse().slice(0,100)){
    const c=cust(d.source.split("/")[0]),mode=c?.months?.[d.serviceMonth]?.snapshot?.mode,r=row(estimate);cell(r,d.customer);cell(r,d.serviceMonth);cell(r,O.modes[mode]);cell(r,F.money(d.amount));cell(r,d.issues?"Einsätze prüfen":d.recorded?"Rechnung erfasst":"Entwurf");
  }
}
function invoiceOptions(){
  if(!context)return;const id=value("opsChargeBudget"),a=context.ops.budgets.find(x=>x.id===id);
  const items=a?context.book.invoices.filter(i=>!i.voided&&i.source.startsWith(a.client+"/")).map(i=>[i.id,i.number+" · "+F.money(i.amount)+" · "+i.date]):[];
  options("opsChargeInvoice",items,"Manuelle Referenz");
}
function renderCalendar(){
  const o=context.ops,week=F.dateOK(value("opsWeek"))?O.monday(value("opsWeek")):O.monday(today());$("opsWeek").value=week;
  const entries=O.occurrences(o,week,O.dayAdd(week,6));$("opsWeekCount").textContent=String(entries.length);
  $("opsWeekHours").textContent=(entries.reduce((s,v)=>s+v.duration,0)/60).toLocaleString("de-DE",{maximumFractionDigits:2});$("opsWeekDone").textContent=String(entries.filter(v=>v.done).length);
  const grid=$("opsWeekGrid");grid.replaceChildren();
  for(let i=0;i<7;i++){
    const date=O.dayAdd(week,i),day=make("div",undefined,"ops-day");day.appendChild(make("h3",new Date(date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"})));
    const same=entries.filter(v=>v.date===date);if(!same.length)day.appendChild(make("span","Keine Termine","muted"));
    for(const v of same){const box=make("article",undefined,"ops-event"+(v.conflict?" conflict":"")+(v.done?" done":""));
      box.append(make("strong",v.start+"–"+v.end),make("strong",name(v.client)),make("span",v.activity),make("small",v.staff+" · "+(v.duration/60).toLocaleString("de-DE",{maximumFractionDigits:2})+" Std."));
      if(v.conflict)box.appendChild(make("small","Überschneidung","ops-warning"));
      if(v.done)box.appendChild(make("small","In Monatsakte übernommen","ops-good"));
      else if(v.date<=today()&&cust(v.client))box.appendChild(btn("Als erbracht übernehmen",()=>transfer(v.key)));
      day.appendChild(box);
    }
    grid.appendChild(day);
  }
  const rules=$("opsRuleRows");rules.replaceChildren();if(!o.rules.length)empty(rules,5,"Noch keine Termine geplant.");
  for(const rule of [...o.rules].sort((a,b)=>b.from.localeCompare(a.from))){
    const r=row(rules);cell(r,name(rule.client));cell(r,formatDate(rule.from)+(rule.repeat?" – "+formatDate(rule.until):""));cell(r,rule.start+"–"+rule.end+" · "+rule.staff);cell(r,rule.repeat?"Wöchentlich":"Einmalig");
    cell(r,"").appendChild(btn("Planregel entfernen",()=>{if(confirm("Planregel entfernen? Bereits in Monatsakten übernommene Einsätze bleiben unverändert."))mutate(c=>({ops:O.normalize({...c.ops,rules:c.ops.rules.filter(x=>x.id!==rule.id)})}),"Planregel entfernt.");},"fin-link"));
  }
}
function updateReceiptFields(){
  const show=!value("opsReceiptExpense");$("opsNewExpenseFields").hidden=!show;
  for(const id of ["opsReceiptCategory","opsReceiptDate","opsReceiptAmount","opsReceiptRef","opsReceiptNote"])$(id).disabled=!show;
}
function downloadReceipt(r){
  if(!context||!confirm("Beleg als unverschlüsselte Datei herunterladen? Bitte vertraulich und sicher ablegen."))return;
  const raw=atob(r.file.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),blob=new Blob([bytes],{type:r.file.type});
  const u=URL.createObjectURL(blob),a=make("a");a.href=u;a.download=r.file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function renderReceipts(){
  const o=context.ops,b=context.book,by=new Map(b.expenses.map(e=>[e.id,e])),attached=new Set(o.receipts.map(r=>r.expense)),filter=value("opsReceiptMonth");
  $("opsReceiptStorage").textContent=(O.storageSize(o)/1000000).toLocaleString("de-DE",{maximumFractionDigits:2})+" / 3 MB";
  const missing=b.expenses.filter(e=>!attached.has(e.id));options("opsReceiptExpense",missing.map(e=>[e.id,formatDate(e.date)+" · "+F.categories[e.category]+" · "+(e.reference||"ohne Referenz")+" · "+F.money(e.amount)]),"Neue Ausgabe mit Beleg anlegen");
  updateReceiptFields();
  const rows=$("opsReceiptRows");rows.replaceChildren();
  const receipts=o.receipts.filter(r=>!filter||!by.has(r.expense)||by.get(r.expense).date.startsWith(filter));
  if(!receipts.length)empty(rows,5,"Noch keine Belege im gewählten Zeitraum.");
  for(const r of receipts){const e=by.get(r.expense),tr=row(rows);cell(tr,e?formatDate(e.date):"–");cell(tr,e?F.categories[e.category]+" · "+(e.reference||"–"):"Ausgabe nicht mehr vorhanden");cell(tr,e?F.money(e.amount):"–");cell(tr,r.file.name+" · "+Math.ceil(r.file.size/1000)+" KB");
    const action=cell(tr,"");action.appendChild(btn("Herunterladen",()=>downloadReceipt(r)));action.appendChild(btn("Kopie entfernen",()=>{if(confirm("Nur die gespeicherte Belegkopie entfernen? Zuerst Original oder Kopie sicher archivieren. Ausgabe bleibt erhalten."))mutate(c=>({ops:O.normalize({...c.ops,receipts:c.ops.receipts.filter(x=>x.id!==r.id)})}),"Dateikopie entfernt. Ausgabe bleibt erhalten.");},"fin-link"));
  }
  const miss=$("opsMissingRows");miss.replaceChildren();const filtered=missing.filter(e=>!filter||e.date.startsWith(filter));
  if(!filtered.length)empty(miss,4,"Keine Ausgaben ohne Belegdatei im gewählten Zeitraum.");
  for(const e of filtered){const tr=row(miss);cell(tr,formatDate(e.date));cell(tr,F.categories[e.category]+" · "+(e.reference||"–"));cell(tr,F.money(e.amount));cell(tr,"").appendChild(btn("Beleg anhängen",()=>{$("opsReceiptExpense").value=e.id;updateReceiptFields();$("opsReceiptFile").focus();}));}
}
function render(){
  if(!context)return;
  const clients=context.customers.map(c=>[c.id,c.profile?.customer||"Kundenakte"]).sort((a,b)=>a[1].localeCompare(b[1],"de"));
  options("opsBudgetClient",clients,"Kunde auswählen");options("opsScheduleClient",clients,"Kunde auswählen");
  if(active==="budget")renderBudgets();else if(active==="calendar")renderCalendar();else renderReceipts();
}
async function attachment(file){
  if(!file||!file.size)throw Error("Bitte eine Belegdatei auswählen.");
  let blob=file,name=file.name;
  if(file.size>O.MAX_FILE){
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20_000_000)throw Error("Datei zu groß. PDF/Bild bitte extern sichern und eine Kopie bis 1 MB wählen.");
    if(!confirm("Das Foto ist größer als 1 MB. Eine verkleinerte JPEG-Arbeitskopie erstellen? Das Original muss separat unverändert aufbewahrt werden."))throw Error("Datei nicht gespeichert.");
    const bitmap=await createImageBitmap(file);
    try{const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=make("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.78));if(!blob||blob.size>O.MAX_FILE)throw Error("Verkleinerte Kopie ist noch zu groß.");name=file.name.replace(/\.[^.]*$/,"")+"-Kopie.jpg";
    }finally{bitmap.close();}
  }
  const bytes=new Uint8Array(await blob.arrayBuffer());let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return {name,type:blob.type,size:blob.size,data:btoa(raw)};
}
document.querySelectorAll("[data-ops-tab]").forEach(b=>b.addEventListener("click",()=>selectTab(b.dataset.opsTab)));
$("opsBudgetForm").addEventListener("submit",async e=>{e.preventDefault();const p={client:value("opsBudgetClient"),mode:value("opsBudgetMode"),from:value("opsBudgetFrom"),until:value("opsBudgetUntil"),amount:F.cents(value("opsBudgetAmount")),note:value("opsBudgetNote")};
  if(!cust(p.client))return message("Bitte vorhandenen Kunden auswählen.",true);if(value("opsBudgetAmount")===""||!Number.isFinite(Number(value("opsBudgetAmount")))||Number(value("opsBudgetAmount"))<0||Number(value("opsBudgetAmount"))>100000000)return message("Bitte gültigen bestätigten Budgetbetrag eingeben.",true);
  if(await mutate(c=>({ops:O.addBudget(c.ops,p,crypto.randomUUID())}),"Budget gespeichert."))$("opsBudgetAmount").value="";
});
$("opsChargeBudget").addEventListener("change",invoiceOptions);
$("opsChargeInvoice").addEventListener("change",()=>{const i=context?.book.invoices.find(x=>x.id===value("opsChargeInvoice"));if(i){$("opsChargeAmount").value=(i.amount/100).toFixed(2);$("opsChargeReference").value=i.number;}});
$("opsChargeForm").addEventListener("submit",async e=>{e.preventDefault();const p={budget:value("opsChargeBudget"),date:value("opsChargeDate"),amount:F.cents(value("opsChargeAmount")),reference:value("opsChargeReference"),note:value("opsChargeNote")};
  if(!context)return;const selectedInvoice=context.book.invoices.find(x=>x.id===value("opsChargeInvoice"));
  if(selectedInvoice&&p.reference.trim().toLowerCase()!==selectedInvoice.number.toLowerCase())return message("Bei ausgewählter Rechnung bitte Rechnungsnummer beibehalten, um Doppeleinträge zu vermeiden.",true);
  const b=O.balance(context.ops,p.budget);if(b&&p.amount>b.left&&!confirm("Diese Belastung überschreitet das erfasste Restbudget. Tatsächliche Belastung trotzdem dokumentieren?"))return;
  if(await mutate(c=>({ops:O.addCharge(c.ops,p,crypto.randomUUID())}),"Budgetverbrauch erfasst.")){$("opsChargeAmount").value="";$("opsChargeReference").value="";$("opsChargeNote").value="";$("opsChargeInvoice").value="";}
});
$("opsWeek").addEventListener("change",render);$("opsPreviousWeek").addEventListener("click",()=>{if(context){$("opsWeek").value=O.dayAdd(value("opsWeek"),-7);render();}});$("opsNextWeek").addEventListener("click",()=>{if(context){$("opsWeek").value=O.dayAdd(value("opsWeek"),7);render();}});
$("opsScheduleRepeat").addEventListener("change",()=>{$("opsRepeatUntilWrap").hidden=value("opsScheduleRepeat")!=="weekly";$("opsScheduleUntil").required=value("opsScheduleRepeat")==="weekly";});
$("opsScheduleForm").addEventListener("submit",async e=>{e.preventDefault();const repeat=value("opsScheduleRepeat")==="weekly",from=value("opsScheduleDate");
  const p={client:value("opsScheduleClient"),mode:value("opsScheduleMode"),activity:value("opsScheduleActivity"),staff:value("opsScheduleStaff"),from,until:repeat?value("opsScheduleUntil"):from,start:value("opsScheduleStart"),end:value("opsScheduleEnd"),pause:Number(value("opsSchedulePause")),repeat};
  if(!cust(p.client))return message("Bitte vorhandenen Kunden auswählen.",true);
  if(await mutate(c=>({ops:O.addRule(c.ops,p,crypto.randomUUID())}),"Termin gespeichert.")){$("opsWeek").value=O.monday(from);render();}
});
$("opsCameraButton").addEventListener("click",()=>$("opsReceiptCamera").click());
function chooseFile(input,other){
  const file=$(input).files?.[0];if(!file)return;
  selectedAttachment=file;$(other).value="";$("opsSelectedFile").textContent=file.name;
}
$("opsReceiptFile").addEventListener("change",()=>chooseFile("opsReceiptFile","opsReceiptCamera"));
$("opsReceiptCamera").addEventListener("change",()=>chooseFile("opsReceiptCamera","opsReceiptFile"));
function clearFile(){selectedAttachment=null;$("opsReceiptFile").value="";$("opsReceiptCamera").value="";$("opsSelectedFile").textContent="";}
$("opsReceiptExpense").addEventListener("change",updateReceiptFields);$("opsReceiptMonth").addEventListener("change",render);
$("opsReceiptForm").addEventListener("submit",async e=>{e.preventDefault();const selected=value("opsReceiptExpense"),file=selectedAttachment;
  const p={category:value("opsReceiptCategory"),date:value("opsReceiptDate"),amount:F.cents(value("opsReceiptAmount")),reference:value("opsReceiptRef"),note:value("opsReceiptNote")};
  if(await mutate(async c=>{let book=c.book,expense=selected;if(!expense){expense=crypto.randomUUID();if(book.expenses.some(x=>x.reference.toLowerCase()===p.reference.trim().toLowerCase()&&x.date===p.date&&x.amount===p.amount))throw Error("Gleiche Ausgabe bereits erfasst. Bitte vorhandene Ausgabe auswählen.");book=F.addExpense(book,p,expense);}else if(!book.expenses.some(x=>x.id===expense))throw Error("Ausgabe nicht gefunden.");
    const f=await attachment(file);return {book,ops:O.addReceipt(c.ops,expense,f,today(),crypto.randomUUID())};},"Beleg und ggf. neue Ausgabe gespeichert.")){clearFile();$("opsReceiptExpense").value="";$("opsReceiptAmount").value="";$("opsReceiptRef").value="";$("opsReceiptNote").value="";updateReceiptFields();}
});
for(const a of O.activities)$("opsScheduleActivity").appendChild(opt(a,a));
for(const [k,v] of Object.entries(F.categories))$("opsReceiptCategory").appendChild(opt(v,k));
window.GrafschafterOperationsUI={
  show(data){generation++;context=data;$("operationsScreen").hidden=false;$("billingScreen").hidden=true;$("financeScreen").hidden=true;$("openOperations").setAttribute("aria-current","page");$("openBilling").removeAttribute("aria-current");$("openFinance").removeAttribute("aria-current");
    const d=today();$("opsBudgetFrom").value=d;$("opsBudgetUntil").value=d.slice(0,4)+"-12-31";$("opsChargeDate").value=d;$("opsWeek").value=O.monday(d);$("opsScheduleDate").value=d;$("opsScheduleUntil").value=O.dayAdd(d,28);$("opsScheduleStart").value="09:00";$("opsScheduleEnd").value="11:00";$("opsSchedulePause").value="0";$("opsReceiptDate").value=d;$("opsReceiptMonth").value=d.slice(0,7);selectTab("budget");message("Lokal verschlüsselt gespeichert – Organisation bereit.");
  },
  clear(){generation++;context=null;clearFile();$("operationsScreen").hidden=true;
    for(const i of ["opsBudgetRows","opsChargeRows","opsEstimateRows","opsWeekGrid","opsRuleRows","opsReceiptRows","opsMissingRows","opsBudgetClient","opsChargeBudget","opsChargeInvoice","opsScheduleClient","opsReceiptExpense"])$(i).replaceChildren();
    for(const i of ["opsBudgetForm","opsChargeForm","opsScheduleForm","opsReceiptForm"])$(i).reset();
    $("opsMessage").textContent="";$("opsWeekCount").textContent="";$("opsWeekHours").textContent="";$("opsWeekDone").textContent="";$("opsReceiptStorage").textContent="";$("openOperations").removeAttribute("aria-current");$("opsRepeatUntilWrap").hidden=true;$("opsScheduleUntil").required=false;
  }
};
})();
