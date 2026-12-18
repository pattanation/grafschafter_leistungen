(()=>{
"use strict";
const T=window.GrafschafterTaxCore,F=window.GrafschafterFinanceCore,$=id=>document.getElementById(id);
let context=null,year="",busy=false,generation=0,dirty=false;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const value=id=>$(id).value;
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
const cell=(row,txt,cls)=>{const c=make("td",txt,cls);row.appendChild(c);return c;};
const row=body=>{const r=make("tr");body.appendChild(r);return r;};
const btn=(txt,fn,cls="small-button")=>{const b=make("button",txt,cls);b.type="button";b.addEventListener("click",fn);return b;};
const profile=()=>context.tax.profiles.find(p=>p.year===year)||T.profile(year);
function message(txt,error=false){$("taxMessage").textContent=txt;$("taxMessage").dataset.error=String(error);}
function readProfile(){
 const v={};
 for(const k of T.fields)v[k]=T.parseAmount(value("tax_"+k),T.signed.has(k));
 return {year,filing:value("taxFiling"),vat:value("taxVat"),values:v,checks:Object.fromEntries(T.checks.map(k=>[k,$("taxCheck_"+k)?.checked||false])),note:value("taxNote")};
}
function loadProfile(){
 const p=profile();$("taxFiling").value=p.filing;$("taxVat").value=p.vat;$("taxNote").value=p.note;
 for(const k of T.fields)$("tax_"+k).value=p.values[k]==null?"":(p.values[k]/100).toFixed(2);
 $("taxChildCount").value="0";
 const box=$("taxChecks");box.replaceChildren();
 for(const k of T.checks){const label=make("label"),c=make("input");c.type="checkbox";c.id="taxCheck_"+k;c.checked=!!p.checks[k];c.addEventListener("change",formChanged);label.append(c,make("span",T.checkLabels[k]));box.appendChild(label);}
 filingFields();dirty=false;
}
function filingFields(){
 const joint=value("taxFiling")==="joint";
 $("taxPartnerWageLabel").hidden=!joint;$("taxPartnerCostsLabel").hidden=!joint;
 $("tax_partnerWage").disabled=!joint;$("tax_partnerWorkCosts").disabled=!joint;$("taxChildFill").disabled=!joint;$("taxChildCount").disabled=!joint;
}
function formChanged(){if(!context||busy)return;dirty=true;filingFields();try{renderResults(readProfile());message("Vorschau – Änderungen noch nicht gespeichert. Bitte Steuerdaten speichern.");}catch(e){message(e.message,true);}}
function renderMonths(){
 const tbody=$("taxMonthRows");tbody.replaceChildren();
 for(let n=1;n<=12;n++){
  const period=year+"-"+String(n).padStart(2,"0"),t=F.totals(context.book,period),closed=context.tax.closes.find(m=>m.period===period),saved=context.tax.monthly.find(m=>m.period===period),r=row(tbody);
  cell(r,new Date(period+"-15T12:00:00").toLocaleDateString("de-DE",{month:"short",year:"numeric"}));
  for(const k of ["billed","paid","costs","profit","open"])cell(r,F.money(t[k]));
  const c=cell(r,"");
  if(closed)c.appendChild(make("span",T.same(closed,t)?"Bestätigt":"Nach Abschluss geändert",T.same(closed,t)?"ops-good":"ops-warning"));
  else c.appendChild(make("span",T.monthHasData(context.book,period)?(saved?"Laufend gespeichert":"Live berechnet"):"Keine Buchungen erfasst","fin-muted"));
  if(period<today().slice(0,7)&&(!closed||!T.same(closed,t)))c.appendChild(btn(closed?"Erneut bestätigen":"Bestätigen",()=>confirmClose(period)));
 }
}
function renderResults(p){
 const a=T.calculate(context.book,p,today());
 for(const [id,n] of Object.entries({taxBilled:a.cash.billed,taxReceipts:a.cash.paid,taxExpenses:a.cash.costs,taxCashProfit:a.cash.profit,taxAdjustedProfit:a.profit,taxForecastProfit:a.forecast,taxHealthPaid:a.cash.health,taxLedgerPaid:a.cash.taxes,taxPrivate:a.cash.withdrawals}))$(id).textContent=F.money(n);
 const rows=$("taxEurRows");rows.replaceChildren();
 const add=(label,n,cls)=>{const r=row(rows);cell(r,label,cls);cell(r,F.money(n),cls);};
 add("Erfasste Zahlungseingänge",a.cash.paid,"ops-good");add("Einnahmenkorrektur",p.values.incomeCorrection??0);add("Vorläufige Betriebseinnahmen",a.income);
 for(const c of a.category)add(c.label,c.amount);
 add("Ausgabenkorrektur",p.values.expenseCorrection??0);add("Vorläufige Betriebsausgaben",a.costs);add("Vorläufiger korrigierter Gewinn",a.profit,"ops-good");
 $("taxTariffNote").textContent=year==="2026"?"Gesetzlicher Tarif 2026. Nur Schätzung auf Basis eurer Eingaben.":year<"2026"?"Für dieses Jahr ist keine Tarifberechnung hinterlegt. Monats- und EÜR-Übersicht bleiben verfügbar.":"Planung für "+year+" mit dem aktuell hinterlegten Tarif 2026 als unverändertes Szenario. Künftige Gesetzesänderungen sind nicht berücksichtigt.";
 $("taxResultValues").hidden=!a.ready;
 $("taxMissing").textContent=a.ready?"":"Steuerprognose noch nicht möglich. Bitte alle erforderlichen Einkommens-, Kinder-, Abzugs- und Zahlungsfelder ausfüllen (0, wenn nicht zutreffend).";
 $("taxReserve").textContent=a.ready?F.money(a.shortfall):"–";
 $("taxReserveNote").textContent=a.ready?(a.churchKnown?"Nach Steuerguthaben/-zahlungen und erfasster Rücklage":"Ohne nicht erfasste Kirchensteuer"):"Erst nach Eingabe der Steuerdaten";
 if(a.ready){
  for(const [id,n] of Object.entries({taxZve:a.zve,taxEst:a.est,taxSoli:a.soli,taxIncremental:a.incremental,taxCredited:a.credited,taxBalance:a.balance,taxMonthlyReserve:a.monthlyReserve}))$(id).textContent=F.money(n);
  $("taxChildResult").textContent=a.childFavoured?"Freibeträge günstiger":"Kindergeld / kein zusätzlicher Freibetragsvorteil";
  $("taxChurchResult").textContent=a.churchKnown?F.money(a.churchDelta):"Nicht berücksichtigt";
  $("taxCalcWarning").textContent=(p.vat==="unknown"?"Umsatzsteuerstatus ungeklärt; der Brutto-Zahlungsüberschuss kann vom steuerlichen Gewinn abweichen. ":p.vat==="regular"?"Umsatzsteuer/Netto-Brutto-Abgrenzung und Vorsteuer manuell prüfen und korrigieren. ":"")+
   "Die Mehrsteuer vergleicht denselben Haushalt mit und ohne prognostizierten Betriebsgewinn bei unveränderten Abzügen. Die Rücklage ist ein Planwert für "+a.months+" verbleibende/r Planungsmonat/e, keine Zahlungsempfehlung oder amtliche Festsetzung. "+(a.churchKnown?"Manuell erfasster Kirchensteuer-Saldo einbezogen.":"Kirchensteuer kommt gegebenenfalls hinzu.");
 }
 const completed=T.checks.filter(k=>p.checks[k]).length;$("taxChecklistProgress").textContent=completed+" von "+T.checks.length+" Punkten abgeglichen.";
}
function render(){if(!context)return;$("taxHeadingYear").textContent=year;renderMonths();renderResults(dirty?readProfile():profile());}
async function mutate(fn,success){
 if(!context||busy)return false;
 const token=generation;busy=true;
 try{const next=fn(context);const updated=await context.save(next);if(token!==generation||!context)return false;context={...context,...updated};dirty=false;loadProfile();render();message(success);return true;}
 catch(e){if(token===generation)message(e.message||"Speichern fehlgeschlagen.",true);return false;}
 finally{busy=false;}
}
function saveProfile(){
 if(!context||busy)return;
 let p;try{p=readProfile();}catch(e){message(e.message,true);return;}
 return mutate(c=>T.saveProfile(c.tax,p),"Steuerdaten und Checkliste verschlüsselt gespeichert.");
}
function confirmClose(period){
 if(dirty)return message("Bitte zuerst die geänderten Steuerdaten speichern.",true);
 if(!confirm("Sind alle Rechnungen, Zahlungseingänge, Ausgaben und Belege für "+period+" abgeglichen? Monatsstand als eigene Kontrollmarkierung speichern?"))return;
 mutate(c=>T.closeMonth(c.tax,c.book,period,new Date().toISOString()),"Monatsabschluss gespeichert.");
}
$("taxYear").addEventListener("change",()=>{
 if(!context)return;const y=value("taxYear");
 if(!/^20\d{2}$/.test(y)||Number(y)<2020||Number(y)>2099){$("taxYear").value=year;return message("Bitte ein Steuerjahr zwischen 2020 und 2099 wählen.",true);}
 if(dirty&&!confirm("Ungespeicherte Eingaben verwerfen und Steuerjahr wechseln?")){$("taxYear").value=year;return;}
 year=y;loadProfile();render();message("Steuerjahr "+year+" ausgewählt.");
});
$("taxProfileForm").addEventListener("input",formChanged);
$("taxProfileForm").addEventListener("change",formChanged);
$("taxProfileForm").addEventListener("submit",e=>{e.preventDefault();saveProfile();});
$("taxChecklistSave").addEventListener("click",saveProfile);
$("taxReportRefresh").addEventListener("click",()=>{if(dirty)return message("Bitte zuerst die Steuerdaten speichern.",true);mutate(c=>T.syncMonths(c.tax,c.book,new Date().toISOString(),year),"Monatsstände aktualisiert und gespeichert.");});
$("taxChildFill").addEventListener("click",()=>{
 if(!context||value("taxFiling")!=="joint")return;
 const n=Number(value("taxChildCount"));if(!Number.isInteger(n)||n<0||n>12)return message("Bitte Anzahl der Kinder prüfen.",true);
 if(!confirm("Nur für gemeinsame Kinder mit vollem Ganzjahresanspruch beider Eltern. Orientierungswerte 2026 übernehmen und individuell prüfen?"))return;
 $("tax_childAllowance").value=String(n*9756);$("tax_childBenefit").value=String(n*3108);formChanged();
});
$("taxPrepaymentFill").addEventListener("click",()=>{
 if(!context)return;
 if(!confirm("Nur übernehmen, wenn alle in diesem Kalenderjahr erfassten ESt-Zahlungen tatsächlich auf genau das gewählte Steuerjahr anrechenbar sind. Zahlungen für andere Jahre herausrechnen."))return;
 $("tax_prepayment").value=(F.totals(context.book,year).taxes/100).toFixed(2);formChanged();
});
function exportAllowed(){if(!context)return false;if(dirty){message("Bitte zuerst Steuerdaten und Checkliste speichern.",true);return false;}return true;}
$("taxCSV").addEventListener("click",()=>{
 if(!exportAllowed()||!confirm("Unverschlüsselte CSV mit vertraulichen Finanz- und Steuerangaben erstellen? Nur sicher aufbewahren und weitergeben."))return;
 const blob=new Blob([T.reportCSV(context.book,context.tax,profile(),today())],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=make("a");a.href=url;a.download="Grafschafter_Steuerarbeitsunterlage_"+year+".csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
});
$("taxPrint").addEventListener("click",()=>{
 if(!exportAllowed()||!confirm("Vertraulichen Jahresbericht drucken oder als unverschlüsseltes PDF speichern?"))return;
 document.body.classList.add("tax-print");window.addEventListener("afterprint",()=>document.body.classList.remove("tax-print"),{once:true});
 window.print();document.body.classList.remove("tax-print");
});
window.GrafschafterTaxUI={
 show(data){generation++;context=data;year=today().slice(0,4);$("taxYear").value=year;$("taxScreen").hidden=false;$("billingScreen").hidden=true;$("financeScreen").hidden=true;$("operationsScreen").hidden=true;$("openTax").setAttribute("aria-current","page");for(const id of ["openBilling","openFinance","openOperations"])$(id).removeAttribute("aria-current");loadProfile();render();message("Jahresübersicht geladen. Monatliche Finanzdaten werden automatisch ausgewertet.");},
 clear(){generation++;context=null;dirty=false;$("taxScreen").hidden=true;$("openTax").removeAttribute("aria-current");$("taxProfileForm").reset();$("taxChecks").replaceChildren();$("taxMonthRows").replaceChildren();$("taxEurRows").replaceChildren();
 for(const id of ["taxHeadingYear","taxBilled","taxReceipts","taxExpenses","taxCashProfit","taxAdjustedProfit","taxReserve","taxReserveNote","taxHealthPaid","taxLedgerPaid","taxPrivate","taxForecastProfit","taxTariffNote","taxMissing","taxZve","taxEst","taxSoli","taxIncremental","taxCredited","taxBalance","taxChildResult","taxChurchResult","taxMonthlyReserve","taxCalcWarning","taxChecklistProgress","taxMessage"])$(id).textContent="";$("taxResultValues").hidden=true;},
 hasUnsaved(){return !!context&&dirty;}
};
})();
