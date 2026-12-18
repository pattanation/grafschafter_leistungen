/* Finance view: consumes only the unlocked vault, does not transmit data. */
(()=>{
"use strict";
const C=window.GrafschafterFinanceCore,$=id=>document.getElementById(id);
let context=null,period="",busy=false,generation=0;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const value=id=>$(id).value;
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
const button=(txt,fn,cls="small-button")=>{const el=make("button",txt,cls);el.type="button";el.addEventListener("click",fn);return el;};
const cell=(row,txt)=>row.appendChild(make("td",txt));
const row=(body)=>{const r=make("tr");body.appendChild(r);return r;};
const blankRow=(body,span,message)=>{const r=row(body),td=make("td",message,"fin-empty");td.colSpan=span;r.appendChild(td);};
function message(txt,error=false){$("finMessage").textContent=txt;$("finMessage").dataset.error=String(error);}
function exportFile(){
  if(!context)return;
  const year=period.slice(0,4);
  if(!confirm("CSV für "+year+" exportieren? Die Datei ist unverschlüsselt. Vertraulich aufbewahren und sicher an die Steuerberatung weitergeben."))return;
  const blob=new Blob([C.csv(context.book,year)],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=make("a");a.href=url;a.download="Grafschafter_Finanzuebersicht_"+year+".csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function defaultDates(){
  $("finManualDate").value=today();$("finManualMonth").value=period;
  $("finPaymentDate").value=today();$("finExpenseDate").value=today();
}
async function change(mutator,success){
  if(!context||busy)return false;
  const old=context,token=generation;
  busy=true;
  try{
    const next=mutator(old.book);
    await old.save(next);
    if(token!==generation||!context)return false;
    context.book=next;render();message(success);return true;
  }catch(err){if(token===generation)message(err.message||"Speichern fehlgeschlagen.",true);return false;}
  finally{busy=false;}
}
function confirmDraft(d){
  if(d.issues||!d.amount)return message("Monatsakte enthält ungültige Einsätze. Bitte zuerst im Leistungsportal korrigieren.",true);
  if(!confirm("Wurde diese Rechnung tatsächlich gestellt?\n"+d.number+" · "+C.money(d.amount)+" · "+d.date+"\nBitte Betrag und Datum mit dem Original abgleichen."))return;
  change(b=>C.addInvoice(b,d,crypto.randomUUID()),"Rechnung wurde verschlüsselt erfasst.");
}
function render(){
  if(!context)return;
  const b=context.book,drafts=C.drafts(context.customers,b),t=C.totals(b,period),year=period.slice(0,4),y=C.totals(b,year);
  $("finRate").value=String(b.rate);
  const missing=drafts.filter(d=>d.serviceMonth===period&&!d.recorded);
  const estimated=missing.reduce((s,d)=>s+(d.issues?0:d.amount),0);
  for(const [id,n] of Object.entries({finBilled:t.billed,finPaid:t.paid,finCosts:t.costs,finProfit:t.profit,finReserve:t.reserve,finOpen:t.open,finEstimated:estimated,finYearProfit:y.profit,finYearReserve:y.reserve,finTaxes:t.taxes,finHealth:t.health,finWithdrawals:t.withdrawals,finService:t.service}))$(id).textContent=C.money(n);
  $("finReserveLabel").textContent=b.rate+" % des positiven Monatsüberschusses";
  const draftBody=$("finDraftRows");draftBody.replaceChildren();
  if(!missing.length)blankRow(draftBody,5,"Keine unbestätigten gespeicherten Monatsakten.");
  for(const d of missing){
    const r=row(draftBody);cell(r,d.customer||"Kundenakte");cell(r,d.number||"Keine Nummer");cell(r,C.money(d.amount));cell(r,d.issues?"Einsätze prüfen":d.date||"Datum fehlt");
    const td=cell(r,"");const act=button("Als gestellt erfassen",()=>confirmDraft(d));act.disabled=!!d.issues||!d.number||!d.date||!d.amount;td.appendChild(act);
  }
  const invoiceBody=$("finInvoiceRows");invoiceBody.replaceChildren();
  const displayed=b.invoices.filter(i=>i.date.startsWith(period)||i.serviceMonth===period||i.payments.some(p=>p.date.startsWith(period))).sort((a,b)=>b.date.localeCompare(a.date));
  if(!displayed.length)blankRow(invoiceBody,7,"Noch keine erfasste Rechnung in diesem Monat.");
  for(const i of displayed){
    const r=row(invoiceBody),paid=i.payments.reduce((s,p)=>s+p.amount,0);
    cell(r,i.number);cell(r,i.date);cell(r,i.serviceMonth);cell(r,C.money(i.amount));cell(r,C.money(paid));cell(r,i.voided?"Storniert":paid===i.amount?"Bezahlt":C.money(i.amount-paid));
    const td=cell(r,"");
    if(!i.voided&&paid<i.amount)td.appendChild(button("Zahlung",()=>{$("finPayInvoice").value=i.id;$("finPaymentAmount").value=((i.amount-paid)/100).toFixed(2);$("finPaymentDate").focus();}));
    if(!i.voided&&!i.payments.length)td.appendChild(button("Stornieren",()=>{if(confirm("Nur bei tatsächlich stornierter Rechnung bestätigen. Original und Stornobeleg separat aufbewahren."))change(b=>C.normalize({...b,invoices:b.invoices.map(x=>x.id===i.id?{...x,voided:true}:x)}),"Rechnung als storniert markiert.");},"fin-link"));
  }
  const select=$("finPayInvoice"),selected=select.value;
  select.replaceChildren(make("option","Offene Rechnung auswählen"));
  select.firstChild.value="";
  for(const i of b.invoices.filter(i=>!i.voided&&i.payments.reduce((s,p)=>s+p.amount,0)<i.amount)){
    const o=make("option",i.number+" · "+C.money(i.amount-i.payments.reduce((s,p)=>s+p.amount,0)));o.value=i.id;select.appendChild(o);
  }
  if([...select.options].some(o=>o.value===selected))select.value=selected;
  const txBody=$("finTransactionRows");txBody.replaceChildren();
  const entries=[...b.expenses.filter(e=>e.date.startsWith(period)).map(e=>({...e,label:C.categories[e.category],ref:e.reference,type:"expense"})),...b.invoices.flatMap(i=>i.payments.filter(p=>p.date.startsWith(period)).map(p=>({...p,label:"Zahlungseingang",ref:i.number,type:"payment",invoiceId:i.id})))].sort((a,b)=>b.date.localeCompare(a.date));
  if(!entries.length)blankRow(txBody,5,"Noch keine Zahlung oder Ausgabe für diesen Monat erfasst.");
  for(const e of entries){
    const r=row(txBody);cell(r,e.date);cell(r,e.label);cell(r,e.ref||"–");cell(r,C.money(e.amount));
    cell(r,"").appendChild(button("Fehleingabe entfernen",()=>{if(!confirm("Nur eine versehentliche Falscherfassung entfernen? Tatsächliche Geschäftsvorfälle und ihre Belege müssen erhalten bleiben."))return;change(b=>C.normalize(e.type==="expense"?{...b,expenses:b.expenses.filter(x=>x.id!==e.id)}:{...b,invoices:b.invoices.map(i=>i.id===e.invoiceId?{...i,payments:i.payments.filter(p=>p.id!==e.id)}:i)}),"Fehleingabe entfernt.");},"fin-link"));
  }
  const tbody=$("finYearRows");tbody.replaceChildren();
  for(let m=1;m<=12;m++){
    const p=year+"-"+String(m).padStart(2,"0"),n=C.totals(b,p),r=row(tbody);
    cell(r,new Date(p+"-15T12:00:00").toLocaleDateString("de-DE",{month:"short"}));[n.billed,n.paid,n.costs,n.profit,n.reserve].forEach(x=>cell(r,C.money(x)));
  }
}
$("finMonth").addEventListener("change",()=>{if(!C.monthOK(value("finMonth")))return;period=value("finMonth");$("finManualMonth").value=period;render();});
$("finRateForm").addEventListener("submit",e=>{e.preventDefault();const rate=Number(value("finRate"));if(value("finRate")===""||!Number.isFinite(rate)||rate<0||rate>100)return message("Bitte einen Prozentsatz zwischen 0 und 100 eingeben.",true);change(b=>C.normalize({...b,rate}),"Rücklagenquote gespeichert.");});
$("finManualForm").addEventListener("submit",async e=>{e.preventDefault();if(!confirm("Diese Rechnung wurde tatsächlich gestellt und noch nicht erfasst?"))return;const input={number:value("finManualNo"),date:value("finManualDate"),serviceMonth:value("finManualMonth"),amount:C.cents(value("finManualAmount"))};if(await change(b=>C.addInvoice(b,input,crypto.randomUUID()),"Rechnung hinzugefügt.")){e.target.reset();$("finManualDate").value=today();$("finManualMonth").value=period;}});
$("finPaymentForm").addEventListener("submit",async e=>{e.preventDefault();if(await change(b=>C.payment(b,value("finPayInvoice"),{date:value("finPaymentDate"),amount:C.cents(value("finPaymentAmount"))},crypto.randomUUID()),"Zahlung verbucht.")){$("finPaymentAmount").value="";}});
$("finExpenseForm").addEventListener("submit",async e=>{e.preventDefault();const input={date:value("finExpenseDate"),amount:C.cents(value("finExpenseAmount")),category:value("finCategory"),reference:value("finExpenseRef"),note:value("finExpenseNote")};if(await change(b=>C.addExpense(b,input,crypto.randomUUID()),"Ausgabe gespeichert.")){e.target.reset();$("finExpenseDate").value=today();}});
for(const [key,label] of Object.entries(C.categories)){const o=make("option",label);o.value=key;$("finCategory").appendChild(o);}
$("finExport").addEventListener("click",exportFile);
window.GrafschafterFinanceUI={
  show(data){generation++;context=data;period=today().slice(0,7);$("finMonth").value=period;defaultDates();render();message("Finanzdaten lokal aus dem entsperrten Tresor geladen.");$("financeScreen").hidden=false;$("billingScreen").hidden=true;$("openFinance").setAttribute("aria-current","page");$("openBilling").removeAttribute("aria-current");},
  clear(){generation++;context=null;$("financeScreen").hidden=true;$("billingScreen").hidden=false;for(const id of ["finDraftRows","finInvoiceRows","finTransactionRows","finYearRows","finPayInvoice"] )$(id).replaceChildren();for(const id of ["finBilled","finPaid","finCosts","finProfit","finReserve","finOpen","finEstimated","finYearProfit","finYearReserve","finTaxes","finHealth","finWithdrawals","finService","finReserveLabel","finMessage"])$(id).textContent="";for(const id of ["finManualForm","finPaymentForm","finExpenseForm","finRateForm"])$(id).reset();$("openBilling").setAttribute("aria-current","page");$("openFinance").removeAttribute("aria-current");}
};
})();
