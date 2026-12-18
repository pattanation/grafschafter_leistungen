import test from "node:test";
import assert from "node:assert/strict";
import "../finance-core.js";
import "../operations-core.js";
const O=globalThis.GrafschafterOperationsCore, F=globalThis.GrafschafterFinanceCore;
const budget={client:"test",mode:"45b",from:"2026-12-01",until:"2026-12-31",amount:13100,note:"Test"};
const plan={client:"test",mode:"45b",activity:"Haushaltshilfe",from:"2026-12-07",until:"2026-12-28",start:"09:00",end:"11:00",pause:15,staff:"Testkraft",repeat:true};
test("budgets calculate accurate rest, flag overage, and reject duplicates and overlap",()=>{
  let o=O.addBudget(O.blank(),budget,"budget");
  o=O.addCharge(o,{budget:"budget",date:"2026-12-10",amount:7700,reference:"GA-1"},"charge");
  assert.deepEqual(O.balance(o,"budget"),{initial:13100,used:7700,left:5400});
  assert.throws(()=>O.addCharge(o,{budget:"budget",date:"2026-12-11",amount:100,reference:"ga-1"},"duplicate"),/bereits/);
  assert.throws(()=>O.addCharge(o,{budget:"budget",date:"2027-01-01",amount:100,reference:"GA-2"},"outside"),/Datum/);
  assert.throws(()=>O.addBudget(o,{...budget,from:"2026-12-20"},"overlap"),/Überlappende/);
  o=O.addCharge(o,{budget:"budget",date:"2026-12-20",amount:6000,reference:"GA-2"},"overage");
  assert.equal(O.balance(o,"budget").left,-600);
  assert.throws(()=>O.addBudget(o,{...budget,mode:"39",until:"2027-06-30"},"year"),/Kalenderjahr/);
});
test("weekly rules yield correct dates and flag overlapping employee/client",()=>{
  let o=O.addRule(O.blank(),plan,"weekly");
  o=O.addRule(o,{...plan,client:"test2",from:"2026-12-14",until:"2026-12-14",start:"10:00",end:"11:30",repeat:false},"overlap");
  let list=O.occurrences(o,"2026-12-14","2026-12-20");
  assert.equal(list.length,2);assert.ok(list.every(v=>v.conflict));assert.equal(list[0].duration,105);
  assert.equal(O.occurrences(o,"2026-12-01","2026-12-31").length,5);
  assert.equal(O.monday("2026-12-20"),"2026-12-14");
});
test("only completed past appointments can be confirmed once",()=>{
  const o=O.addRule(O.blank(),plan,"weekly");
  assert.throws(()=>O.complete(o,"weekly/2026-12-14","2026-12-13"),/bereits erbrachte/);
  const {next,visit}=O.complete(o,"weekly/2026-12-14","2026-12-14");
  assert.equal(visit.duration,105);
  assert.equal(O.occurrences(next,"2026-12-14","2026-12-20")[0].done,true);
  assert.throws(()=>O.complete(next,"weekly/2026-12-14","2026-12-14"),/bereits übernommen/);
});
test("receipt file types and sizes validated, per-expense unique and backup data preserved",()=>{
  const bytes=Buffer.from("%PDF-1.4\n%%EOF");
  const file={name:"../TEST.pdf",type:"application/pdf",size:bytes.length,data:bytes.toString("base64")};
  const o=O.addReceipt(O.blank(),"expense",file,"2026-12-14","receipt");
  assert.equal(O.storageSize(o),bytes.length);
  assert.ok(!o.receipts[0].file.name.includes("/"));
  assert.equal(O.normalize(JSON.parse(JSON.stringify(o))).receipts[0].file.data,file.data);
  assert.throws(()=>O.addReceipt(o,"expense",file,"2026-12-14","other"),/Pro Ausgabe/);
  assert.throws(()=>O.addReceipt(O.blank(),"expense",{...file,type:"text/html"},"2026-12-14","file"),/Datei/);
  assert.throws(()=>O.addReceipt(O.blank(),"expense",{...file,type:"image/png"},"2026-12-14","file"),/Dateityp/);
});
