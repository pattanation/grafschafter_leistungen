/* Local financial planning. Monetary records use integer cents. No network. */
(function(root){
"use strict";
const monthOK=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
function dateOK(x){
  if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
  const d=new Date(x+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===x;
}
const cents=x=>{const n=Number(x);return Number.isFinite(n)&&n>=0&&n<=100000000?Math.round(n*100):0;};
const amountOK=x=>Number.isSafeInteger(x)&&x>0&&x<=10000000000;
const clean=(x,max=160)=>typeof x==="string"?x.trim().slice(0,max):"";
const categories={
  fuel:"Tanken / Fahrzeug",car:"Kfz-Versicherung",partner:"Kooperation",marketing:"Werbung",office:"Büro / Software",advisor:"Steuerberatung",staff:"Personal",other:"Sonstige Betriebsausgabe",tax:"Einkommensteuer / Vorauszahlung",health:"Private Kranken-/Pflegeversicherung",private:"Privatentnahme"
};
const operating=x=>Object.hasOwn(categories,x)&&!["tax","health","private"].includes(x);
const blank=()=>({version:1,rate:30,invoices:[],expenses:[]});
function normalize(value){
  if(value==null)return blank();
  if(value.version!==1||!Array.isArray(value.invoices)||!Array.isArray(value.expenses))throw Error("Finanzarchiv hat ein unbekanntes Format.");
  const numberSet=new Set(),idSet=new Set();
  const id=x=>typeof x==="string"&&x.length>0&&x.length<=200;
  const invs=value.invoices.map(i=>{
    if(!i||!id(i.id)||idSet.has(i.id)||!clean(i.number)||numberSet.has(clean(i.number).toLowerCase())||!monthOK(i.serviceMonth)||!dateOK(i.date)||!amountOK(i.amount)||!Array.isArray(i.payments))throw Error("Ungültige Rechnung im Finanzarchiv.");
    idSet.add(i.id);numberSet.add(clean(i.number).toLowerCase());
    const payments=i.payments.map(p=>{
      if(!p||!id(p.id)||idSet.has(p.id)||!dateOK(p.date)||!amountOK(p.amount))throw Error("Ungültiger Zahlungseingang.");
      idSet.add(p.id);return {id:p.id,date:p.date,amount:p.amount};
    });
    if(payments.reduce((s,p)=>s+p.amount,0)>i.amount||i.voided&&payments.length)throw Error("Zahlungen überschreiten Rechnungsbetrag.");
    return {id:i.id,number:clean(i.number),source:clean(i.source,200),serviceMonth:i.serviceMonth,date:i.date,amount:i.amount,payments,voided:!!i.voided};
  });
  const expenses=value.expenses.map(e=>{
    if(!e||!id(e.id)||idSet.has(e.id)||!dateOK(e.date)||!amountOK(e.amount)||!Object.hasOwn(categories,e.category))throw Error("Ungültiger Ausgabenbeleg.");
    idSet.add(e.id);return {id:e.id,date:e.date,amount:e.amount,category:e.category,reference:clean(e.reference),note:clean(e.note,200)};
  });
  const rate=Number(value.rate);
  return {version:1,rate:Number.isFinite(rate)&&rate>=0&&rate<=100?rate:30,invoices:invs,expenses};
}
function time(x){
  if(typeof x!=="string"||!/^\d{2}:\d{2}$/.test(x))return null;
  const [h,m]=x.split(":").map(Number);return h<=23&&m<=59?h*60+m:null;
}
function snapshotTotal(snapshot,month){
  const f=snapshot?.fields;if(!f||!Array.isArray(snapshot.visits)||!monthOK(month))return {minutes:0,amount:0,issues:0};
  let minutes=0,issues=0;
  for(const v of snapshot.visits){
    if(!v||!(v.date||v.start||v.end))continue;
    const s=time(v.start),e=time(v.end),pause=Math.max(0,Number(v.breakMinutes)||0);
    if(!dateOK(v.date)||v.date.slice(0,7)!==month||s===null||e===null||e-s<=pause){issues++;continue;}
    minutes+=e-s-pause;
  }
  const rate=Math.max(0,Number(f.rate)||0),extra=Math.max(0,Number(f.extra)||0);
  return {minutes,amount:minutes?cents(minutes/60*rate+extra):0,issues};
}
function drafts(customers,book){
  const out=[];
  for(const c of customers||[])for(const [month,record] of Object.entries(c.months||{})){
    if(!monthOK(month)||!record?.snapshot?.fields)continue;
    const f=record.snapshot.fields,t=snapshotTotal(record.snapshot,month);
    if(!t.amount&&!t.issues)continue;
    const source=String(c.id)+"/"+month,number=clean(f.invoiceNo);
    const match=book.invoices.find(i=>!i.voided&&(i.source===source||i.number.toLowerCase()===number.toLowerCase()));
    out.push({source,number,serviceMonth:month,date:dateOK(f.invoiceDate)?f.invoiceDate:"",amount:t.amount,minutes:t.minutes,issues:t.issues,customer:clean(f.customer||c.profile?.customer),recorded:!!match});
  }
  return out.sort((a,b)=>a.serviceMonth.localeCompare(b.serviceMonth)||a.customer.localeCompare(b.customer,"de"));
}
function totals(book,period,asOf){
  const match=d=>d.startsWith(period);
  const invoices=book.invoices.filter(i=>!i.voided);
  const billed=invoices.filter(i=>match(i.date)).reduce((s,i)=>s+i.amount,0);
  const service=invoices.filter(i=>match(i.serviceMonth)).reduce((s,i)=>s+i.amount,0);
  const paid=invoices.flatMap(i=>i.payments).filter(p=>match(p.date)).reduce((s,p)=>s+p.amount,0);
  const cutoff=asOf|| (period.length===4?period+"-12-31":period+"-31");
  const open=invoices.filter(i=>i.date<=cutoff).reduce((s,i)=>s+i.amount-i.payments.filter(p=>p.date<=cutoff).reduce((t,p)=>t+p.amount,0),0);
  const exp=book.expenses.filter(e=>match(e.date));
  const costs=exp.filter(e=>operating(e.category)).reduce((s,e)=>s+e.amount,0);
  const taxes=exp.filter(e=>e.category==="tax").reduce((s,e)=>s+e.amount,0);
  const health=exp.filter(e=>e.category==="health").reduce((s,e)=>s+e.amount,0);
  const withdrawals=exp.filter(e=>e.category==="private").reduce((s,e)=>s+e.amount,0);
  const profit=paid-costs,reserve=Math.round(Math.max(0,profit)*book.rate/100);
  return {billed,service,paid,open,costs,taxes,health,withdrawals,profit,reserve};
}
function addInvoice(book,input,id){
  const number=clean(input.number),source=clean(input.source,200);
  if(!number||!dateOK(input.date)||!monthOK(input.serviceMonth)||!amountOK(input.amount))throw Error("Bitte Rechnungsnummer, Datum, Leistungsmonat und gültigen Betrag eingeben.");
  if(book.invoices.some(i=>i.number.toLowerCase()===number.toLowerCase()))throw Error("Rechnungsnummer existiert bereits – keine doppelte Erfassung.");
  if(source&&book.invoices.some(i=>i.source===source&&!i.voided))throw Error("Diese Monatsakte ist bereits als Rechnung erfasst.");
  return normalize({...book,invoices:[...book.invoices,{id,number,source,serviceMonth:input.serviceMonth,date:input.date,amount:input.amount,payments:[],voided:false}]});
}
function payment(book,invoiceId,input,id){
  const target=book.invoices.find(i=>i.id===invoiceId&&!i.voided);
  if(!target||!dateOK(input.date)||!amountOK(input.amount))throw Error("Bitte Rechnung, Zahlungsdatum und Betrag prüfen.");
  if(input.amount>target.amount-target.payments.reduce((s,p)=>s+p.amount,0))throw Error("Betrag übersteigt den noch offenen Rechnungsbetrag.");
  return normalize({...book,invoices:book.invoices.map(i=>i===target?{...i,payments:[...i.payments,{id,date:input.date,amount:input.amount}]}:i)});
}
function addExpense(book,input,id){
  if(!dateOK(input.date)||!amountOK(input.amount)||!Object.hasOwn(categories,input.category))throw Error("Bitte Datum, Betrag und Kategorie prüfen.");
  return normalize({...book,expenses:[...book.expenses,{id,date:input.date,amount:input.amount,category:input.category,reference:clean(input.reference),note:clean(input.note,200)}]});
}
const money=x=>(x/100).toLocaleString("de-DE",{style:"currency",currency:"EUR"});
// Neutralize spreadsheet formula injection. CSV carries no customer/patient names.
const field=x=>{let s=String(x??"");if(/^[\s]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
function csv(book,year){
  const rows=[["Datum","Art","Rechnungs-/Belegnummer","Leistungsmonat","Kategorie","Betrag EUR","Hinweis"]];
  const eur=n=>(n/100).toFixed(2).replace(".",",");
  for(const i of book.invoices){
    if(i.date.startsWith(year))rows.push([i.date,i.voided?"Stornierte Rechnung":"Rechnung",i.number,i.serviceMonth,"",eur(i.amount),"Nicht als Zahlung zählen"]);
    for(const p of i.payments)if(p.date.startsWith(year))rows.push([p.date,"Zahlungseingang",i.number,i.serviceMonth,"",eur(p.amount),""]);
  }
  for(const e of book.expenses)if(e.date.startsWith(year))rows.push([e.date,operating(e.category)?"Betriebsausgabe":"Private/steuerliche Zahlung",e.reference,"",categories[e.category],eur(e.amount),e.note]);
  return "\uFEFF"+rows.map(r=>r.map(field).join(";")).join("\r\n");
}
root.GrafschafterFinanceCore={blank,normalize,monthOK,dateOK,cents,snapshotTotal,drafts,totals,addInvoice,payment,addExpense,money,csv,categories,operating};
})(globalThis);
