/* Jahresplanung. §32a EStG 2026 (Stand 18.12.2026), §31/32 EStG, §3/4 SolzG.
 * All money in integer cents. No ELSTER submission or individual tax assessment. */
(function(root){
"use strict";
const F=root.GrafschafterFinanceCore;
const TARIF_YEAR="2026";
const years=y=>typeof y==="string"&&/^20\d{2}$/.test(y);
const blank=()=>({version:1,profiles:[],monthly:[],closes:[]});
const fields=["ownerWage","partnerWage","ownerWorkCosts","partnerWorkCosts","otherIncome","deductions","incomeCorrection","expenseCorrection","forecastIncome","forecastExpense","childAllowance","childBenefit","wageTax","soliPaid","prepayment","churchEstimate","churchPaid","reserved"];
const labels={ownerWage:"Eigener Jahresbruttolohn",partnerWage:"Jahresbruttolohn Ehepartner",ownerWorkCosts:"Eigene Werbungskosten",partnerWorkCosts:"Werbungskosten Ehepartner",otherIncome:"Weitere steuerpflichtige Einkünfte",deductions:"Abzugsfähige Vorsorge-/Sonderausgaben",incomeCorrection:"Einnahmenkorrektur",expenseCorrection:"Ausgabenkorrektur",forecastIncome:"Erwartete weitere Einnahmen",forecastExpense:"Erwartete weitere Ausgaben",childAllowance:"Kinderfreibeträge",childBenefit:"Kindergeldanspruch",wageTax:"Einbehaltene Lohnsteuer",soliPaid:"Einbehaltener Soli",prepayment:"Anrechenbare Vorauszahlungen",churchEstimate:"Geschätzte Kirchensteuer",churchPaid:"Anrechenbare Kirchensteuerzahlungen",reserved:"Bereits gesparte Rücklage"};
const signed=new Set(["otherIncome","incomeCorrection","expenseCorrection"]);
const optional=new Set(["churchEstimate","churchPaid"]);
const moneyOK=(v,limit=10000000000)=>Number.isSafeInteger(v)&&Math.abs(v)<=limit;
const keys=["billed","service","paid","open","costs","taxes","health","withdrawals","profit","reserve"];
const fail=m=>{throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
const text=(x,max=200)=>typeof x==="string"?x.trim().slice(0,max):"";
const checks=["allPayments","allExpenses","originals","bank","vat","asset","private","insurance","wages","children","prepayments","reconcile"];
const checkLabels={allPayments:"Alle Zahlungseingänge und Rechnungen des Jahres abgeglichen",allExpenses:"Alle Betriebsausgaben erfasst, Nachträge geprüft",originals:"Originale, Rechnungen und Belege gesichert",bank:"Geschäftliche und private Kontobewegungen abgegrenzt",vat:"Umsatzsteuerstatus und ggf. Erklärung geprüft",asset:"Fahrzeug, Arbeitszimmer, Abschreibungen und Anlagevermögen geprüft",private:"Privatentnahmen, Einlagen und nicht abzugsfähige Kosten geprüft",insurance:"Kranken-/Pflege- und Rentenversicherungsnachweise vorliegend",wages:"Lohnsteuerbescheinigungen und Werbungskosten vorliegend",children:"Kinder, Kindergeld und Freibeträge geprüft",prepayments:"Anrechenbare Vorauszahlungen des richtigen Steuerjahrs geprüft",reconcile:"Besondere Sachverhalte, Verlustvorträge und steuerliche Korrekturen geprüft"};
function profile(year){
  if(!years(year))fail("Ungültiges Steuerjahr.");
  return {year,filing:"joint",vat:"unknown",values:Object.fromEntries(fields.map(k=>[k,null])),checks:{},note:""};
}
function cleanProfile(p){
  if(!p||!years(p.year)||!["joint","single"].includes(p.filing)||!["unknown","exempt","small","regular"].includes(p.vat))fail("Ungültiges Steuerprofil.");
  const values={};
  for(const k of fields){
    const v=p.values?.[k];
    if(v==null){values[k]=null;continue;}
    if(!moneyOK(v)||!signed.has(k)&&v<0)fail("Ungültiger Betrag im Steuerprofil: "+k);
    values[k]=v;
  }
  return {year:p.year,filing:p.filing,vat:p.vat,values,checks:Object.fromEntries(checks.map(k=>[k,!!p.checks?.[k]])),note:text(p.note,500)};
}
function metric(m){
  if(!m||!F.monthOK(m.period)||typeof m.updatedAt!=="string"||!Number.isFinite(Date.parse(m.updatedAt)))fail("Ungültiger Monatsstand.");
  const out={period:m.period,updatedAt:m.updatedAt};
  for(const k of keys){if(!moneyOK(m[k],1e14)||k!=="profit"&&m[k]<0)fail("Ungültiger Monatsbetrag.");out[k]=m[k];}
  return out;
}
function normalize(x){
  if(x==null)return blank();
  if(x.version!==1||!["profiles","monthly","closes"].every(k=>Array.isArray(x[k])&&x[k].length<2000))fail("Ungültiges Steuerarchiv.");
  const profiles=x.profiles.map(cleanProfile),monthly=x.monthly.map(metric),closes=x.closes.map(metric);
  for(const [a,k] of [[profiles,"year"],[monthly,"period"],[closes,"period"]])if(new Set(a.map(x=>x[k])).size!==a.length)fail("Doppelter Steuer- oder Monatsstand.");
  return {version:1,profiles,monthly,closes};
}
function saveProfile(state,p){p=cleanProfile(p);return normalize({...state,profiles:[...state.profiles.filter(x=>x.year!==p.year),p]});}
function same(a,b){return !!a&&keys.every(k=>a[k]===b[k]);}
function dataYears(book){
 const out=new Set();
 for(const i of book.invoices){out.add(i.date.slice(0,4));out.add(i.serviceMonth.slice(0,4));for(const p of i.payments)out.add(p.date.slice(0,4));}
 for(const e of book.expenses)out.add(e.date.slice(0,4));
 return [...out].filter(years).sort();
}
function syncMonths(state,book,now,extraYear){
 const ys=new Set([...dataYears(book),...state.monthly.map(m=>m.period.slice(0,4)),...state.closes.map(m=>m.period.slice(0,4)),...state.profiles.map(p=>p.year)]);
 if(years(extraYear))ys.add(extraYear);
 const old=new Map(state.monthly.map(m=>[m.period,m])),monthly=[];
 for(const y of [...ys].sort())for(let n=1;n<=12;n++){
  const period=y+"-"+String(n).padStart(2,"0"),t=F.totals(book,period),previous=old.get(period);
  monthly.push({period,updatedAt:same(previous,t)?previous.updatedAt:now,...t});
 }
 return normalize({...state,monthly});
}
function closeMonth(state,book,period,now){
 if(!F.monthOK(period)||period>=now.slice(0,7))fail("Nur abgeschlossene Kalendermonate können bestätigt werden.");
 const m={period,updatedAt:now,...F.totals(book,period)};
 return normalize({...state,closes:[...state.closes.filter(x=>x.period!==period),m]});
}
function monthHasData(book,period){return book.invoices.some(i=>i.date.startsWith(period)||i.serviceMonth===period||i.payments.some(p=>p.date.startsWith(period)))||book.expenses.some(e=>e.date.startsWith(period));}
// Formula §32a EStG 2026, input cents; statutory rounding to whole euros.
function tariff(zveCents){
 const x=Math.floor(Math.max(0,zveCents)/100);
 let tax=0;
 if(x<=12348)return 0;
 if(x<=17799){const y=(x-12348)/10000;tax=(914.51*y+1400)*y;}
 else if(x<=69878){const z=(x-17799)/10000;tax=(173.10*z+2397)*z+1034.87;}
 else if(x<=277825)tax=.42*x-11135.63;
 else tax=.45*x-19470.38;
 return Math.floor(Math.max(0,tax))*100;
}
const taxable=(v,filing)=>filing==="joint"?2*tariff(Math.floor(Math.max(0,v)/2)):tariff(v);
function soli(childReducedTax,filing){
 const threshold=(filing==="joint"?40700:20350)*100;
 return Math.max(0,Math.floor(Math.min(childReducedTax*55/1000,(childReducedTax-threshold)*119/1000)));
}
function childCalculation(zve,filing,childAllowance,childBenefit){
 const standard=taxable(zve,filing),reduced=taxable(Math.max(0,zve-childAllowance),filing);
 const benefit=standard-reduced>childBenefit;
 return {ordinary:standard,childReduced:reduced,childFavoured:benefit,estimate:benefit?reduced+childBenefit:standard,soli:soli(reduced,filing)};
}
function incomeWages(gross,costs){return gross-Math.min(gross,Math.max(123000,costs));}
function annual(book,p){
 const t=F.totals(book,p.year),v=p.values;
 const income=t.paid+(v.incomeCorrection??0),costs=t.costs+(v.expenseCorrection??0);
 const profit=income-costs,forecast=profit+(v.forecastIncome??0)-(v.forecastExpense??0);
 const category=Object.keys(F.categories).filter(F.operating).map(k=>({key:k,label:F.categories[k],amount:book.expenses.filter(e=>e.category===k&&e.date.startsWith(p.year)).reduce((s,e)=>s+e.amount,0)}));
 return {cash:t,income,costs,profit,forecast,category};
}
function calculate(book,p,now){
 p=cleanProfile(p);const a=annual(book,p),v=p.values;
 if(p.year<TARIF_YEAR)return {...a,ready:false,missing:["Tarif erst ab 2026 unterstützt"]};
 const needed=["ownerWage","ownerWorkCosts","otherIncome","deductions","childAllowance","childBenefit","wageTax","soliPaid","prepayment","reserved"];
 if(p.filing==="joint")needed.push("partnerWage","partnerWorkCosts");
 const missing=needed.filter(k=>v[k]===null);
 if(missing.length)return {...a,ready:false,missing};
 const wages=incomeWages(v.ownerWage,v.ownerWorkCosts)+(p.filing==="joint"?incomeWages(v.partnerWage,v.partnerWorkCosts):0);
 // No carryforward or other deductions inferred. User explicitly supplies confirmed amounts.
 const base=wages+v.otherIncome-v.deductions;
 const zve=Math.max(0,base+a.forecast);
 const current=childCalculation(zve,p.filing,v.childAllowance,v.childBenefit),without=childCalculation(Math.max(0,base),p.filing,v.childAllowance,v.childBenefit);
 const credited=v.wageTax+v.soliPaid+v.prepayment;
 const balance=current.estimate+current.soli-credited;
 const churchKnown=v.churchEstimate!==null&&v.churchPaid!==null;
 const churchDelta=churchKnown?v.churchEstimate-v.churchPaid:null;
 const totalBalance=churchKnown?balance+churchDelta:balance;
 const shortfall=Math.max(0,totalBalance-v.reserved);
 const months=p.year>now.slice(0,4)?12:p.year<now.slice(0,4)?1:Math.max(1,13-Number(now.slice(5,7)));
 return {...a,ready:true,zve,wages,base,tariff:current.ordinary,est:current.estimate,soli:current.soli,childFavoured:current.childFavoured,childTax:current.childReduced,credited,balance,churchKnown,churchDelta,totalBalance,incremental:Math.max(0,current.estimate+current.soli-without.estimate-without.soli),shortfall,months,monthlyReserve:Math.ceil(shortfall/months)};
}
function parseAmount(raw,allowNegative=false){
 if(typeof raw!=="string"||!raw.trim())return null;
 const n=Number(raw.replace(",","."));
 if(!Number.isFinite(n)||Math.abs(n)>100000000||!allowNegative&&n<0)fail("Ungültiger Eurobetrag.");
 return Math.round(n*100);
}
function csvCell(v){let s=String(v??"");if(/^\s*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
const eur=n=>(n/100).toFixed(2).replace(".",",");
function reportCSV(book,state,p,now){
 const a=calculate(book,p,now),rows=[["Grafschafter · Jahresübersicht und Steuerplanung",p.year,"Arbeitsunterlage, keine Steuererklärung"],["Monat","Rechnungen EUR","Zahlungseingänge EUR","Betriebsausgaben EUR","Vorläufiger Überschuss EUR","Offen am Monatsende EUR","Rücklagenziel EUR","Monatsstand"]];
 for(let n=1;n<=12;n++){const period=p.year+"-"+String(n).padStart(2,"0"),t=F.totals(book,period),closed=state.closes.find(m=>m.period===period);rows.push([period,eur(t.billed),eur(t.paid),eur(t.costs),eur(t.profit),eur(t.open),eur(t.reserve),closed?(same(closed,t)?"Bestätigt":"Nach Bestätigung geändert"):"Nicht bestätigt"]);}
 rows.push([],["Betriebseinnahmen (Zahlungen)",eur(a.cash.paid)],["Aufgezeichnete Betriebsausgaben",eur(a.cash.costs)],...a.category.map(c=>[c.label,eur(c.amount)]),["Einnahmenkorrektur",eur(p.values.incomeCorrection??0)],["Ausgabenkorrektur",eur(p.values.expenseCorrection??0)],["Vorläufiger korrigierter Gewinn",eur(a.profit)],["Prognosegewinn",eur(a.forecast)],["Einkommensteuerzahlungen im Kalenderjahr (nicht automatisch anrechenbar)",eur(a.cash.taxes)],["Private Kranken-/Pflegeversicherung (Zahlungen, nicht automatisch abzugsfähig)",eur(a.cash.health)],["Privatentnahmen",eur(a.cash.withdrawals)],["Umsatzsteuerstatus",p.vat],["Veranlagung",p.filing]);
 if(a.ready){rows.push(["Vereinfachtes zu versteuerndes Einkommen",eur(a.zve)],["ESt-Schätzung (Tarif 2026)",eur(a.est)],["Soli-Schätzung",eur(a.soli)],["Anrechenbare Zahlungen ESt und Soli",eur(a.credited)],["Voraussichtlicher Saldo ESt/Soli",eur(a.balance)],["Kirchensteuer bekannt",a.churchKnown?"Ja":"Nein"],["Rücklagenbedarf (nur Schätzung)",eur(a.shortfall)]);}
 rows.push([],["Steuerprofil (Beträge EUR)"],...fields.map(k=>[labels[k],p.values[k]===null?"nicht erfasst":eur(p.values[k])]),[],["Checkliste","Erledigt"],...checks.map(k=>[checkLabels[k],p.checks[k]?"Ja":"Nein"]),["Notiz",p.note]);
 return "\uFEFF"+rows.map(r=>r.map(csvCell).join(";")).join("\r\n");
}
root.GrafschafterTaxCore={TARIF_YEAR,fields,signed,optional,checks,checkLabels,blank,profile,normalize,saveProfile,syncMonths,closeMonth,same,monthHasData,dataYears,tariff,taxable,soli,childCalculation,calculate,annual,parseAmount,reportCSV};
})(globalThis);
