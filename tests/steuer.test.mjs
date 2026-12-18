import test from "node:test";
import assert from "node:assert/strict";
import "../finance-core.js";
import "../tax-core.js";
const T=globalThis.GrafschafterTaxCore,F=globalThis.GrafschafterFinanceCore;
const complete=(over={})=>({...T.profile("2026"),values:{...Object.fromEntries(T.fields.map(k=>[k,0])),...over}});
test("2026 tariff implements all statutory thresholds with whole-euro rounding and splitting",()=>{
 assert.equal(T.tariff(1234800),0);
 assert.equal(T.tariff(1234900),0); // whole euro rounding
 assert.equal(T.tariff(1779900),103400);
 assert.equal(T.tariff(6987800),1821300);
 assert.equal(T.tariff(6987900),1821300);
 assert.equal(T.tariff(27782500),10555000);
 assert.equal(T.tariff(27782600),10555100);
 assert.equal(T.taxable(8000000,"joint"),2*T.tariff(4000000));
 assert.equal(T.taxable(2469600,"joint"),0);
});
test("Soli thresholds and taper, child tax comparison uses tax reduced by allowance",()=>{
 assert.equal(T.soli(4070000,"joint"),0);
 assert.equal(T.soli(2035100,"single"),11);
 assert.equal(T.soli(10000000,"single"),550000);
 const no=T.childCalculation(4000000,"joint",1951200,621600);assert.equal(no.childFavoured,false);
 const yes=T.childCalculation(15000000,"joint",1951200,621600);assert.equal(yes.childFavoured,true);
 assert.equal(yes.estimate,yes.childReduced+621600);
});
test("cashflow differs from invoicing, months stay saved and corrections flag previously confirmed month",()=>{
 let b=F.addInvoice(F.blank(),{number:"TEST",date:"2026-10-31",serviceMonth:"2026-10",amount:100000},"i");
 b=F.payment(b,"i",{date:"2026-11-07",amount:60000},"p");
 b=F.addExpense(b,{date:"2026-11-09",amount:10000,category:"fuel"},"e");
 b=F.addExpense(b,{date:"2026-11-09",amount:45000,category:"health"},"h");
 b=F.addExpense(b,{date:"2026-11-09",amount:71000,category:"tax"},"t");
 let s=T.syncMonths(T.blank(),b,"2026-12-01T10:00:00Z");
 assert.equal(s.monthly.length,12);assert.equal(s.monthly.find(m=>m.period==="2026-10").billed,100000);
 assert.equal(s.monthly.find(m=>m.period==="2026-11").paid,60000);
 assert.equal(s.monthly.find(m=>m.period==="2026-11").profit,50000);
 s=T.closeMonth(s,b,"2026-11","2026-12-01T10:00:00Z");
 assert.throws(()=>T.closeMonth(s,b,"2026-12","2026-12-01T10:00:00Z"),/Kalendermonate/);
 b=F.payment(b,"i",{date:"2026-11-30",amount:40000},"p2");
 s=T.syncMonths(s,b,"2026-12-02T10:00:00Z");
 assert.equal(s.monthly.find(m=>m.period==="2026-11").paid,100000);
 assert.equal(s.closes[0].paid,60000);assert.equal(T.same(s.closes[0],s.monthly.find(m=>m.period==="2026-11")),false);
});
test("household tax plan applies forecast, credits only explicit year-matched payments, separates private outlays",()=>{
 let b=F.addInvoice(F.blank(),{number:"TEST",date:"2026-10-31",serviceMonth:"2026-10",amount:500000},"i");
 b=F.payment(b,"i",{date:"2026-11-07",amount:500000},"p");
 b=F.addExpense(b,{date:"2026-11-09",amount:50000,category:"fuel"},"e");
 b=F.addExpense(b,{date:"2026-11-09",amount:90000,category:"tax"},"t");
 const p=complete({partnerWage:6100000,partnerWorkCosts:0,deductions:1200000,incomeCorrection:10000,expenseCorrection:20000,forecastIncome:100000,forecastExpense:5000,childAllowance:1951200,childBenefit:621600,wageTax:100000,prepayment:50000,reserved:10000,churchEstimate:null,churchPaid:null});
 const x=T.calculate(b,p,"2026-12-18");
 assert.equal(x.ready,true);assert.equal(x.profit,440000);assert.equal(x.forecast,535000);
 assert.equal(x.wages,5977000);assert.equal(x.credited,150000);assert.equal(x.cash.taxes,90000);
 assert.equal(x.zve,5312000);assert.equal(x.churchKnown,false);assert.equal(x.months,1);
 assert.equal(x.shortfall,Math.max(0,x.balance-10000));
 assert.equal(T.calculate(b,T.profile("2026"),"2026-12-18").ready,false);
 assert.equal(T.calculate(b,{...p,year:"2025"},"2026-12-18").ready,false);
});
test("CSV has annual values and escapes formulas; invalid amounts/profile rejected",()=>{
 const p={...complete(),note:"=1+1"};const txt=T.reportCSV(F.blank(),T.blank(),p,"2026-12-18");
 assert.ok(txt.includes('"\'=1+1"'));assert.ok(txt.includes("2026-12"));assert.ok(txt.includes("Jahresübersicht"));
 assert.equal(T.parseAmount("-12,50",true),-1250);
 assert.throws(()=>T.parseAmount("-1"),/Ungültiger/);
 assert.equal(T.parseAmount(""),null);
 assert.throws(()=>T.saveProfile(T.blank(),{...p,values:{...p.values,wageTax:-1}}),/Ungültiger/);
});
