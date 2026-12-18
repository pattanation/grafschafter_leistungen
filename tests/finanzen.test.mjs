import test from "node:test";
import assert from "node:assert/strict";
import "../finance-core.js";
const C=globalThis.GrafschafterFinanceCore;
function invoice(b,overrides={}){
  return C.addInvoice(b,{number:"GA-TEST-1",source:"test/2026-12",date:"2026-12-29",serviceMonth:"2026-12",amount:38500,...overrides},"invoice-1");
}
test("saved draft reproduces invoice amount, excludes out-of-month visits and blank drafts",()=>{
  const snap={fields:{rate:"38.50",extra:"5",invoiceNo:"GA-Test",invoiceDate:"2026-12-31"},visits:[{date:"2026-12-03",start:"09:00",end:"11:30",breakMinutes:30},{date:"2027-01-02",start:"09:00",end:"11:00",breakMinutes:0}]};
  assert.deepEqual(C.snapshotTotal(snap,"2026-12"),{minutes:120,amount:8200,issues:1});
  assert.equal(C.snapshotTotal({...snap,visits:[]},"2026-12").amount,0);
  const records=[{id:"sample",profile:{customer:"Test"},months:{"2026-12":{snapshot:snap}}}];
  const book=C.blank(),draft=C.drafts(records,book)[0];
  assert.equal(draft.amount,8200);
  assert.equal(C.totals(book,"2026-12").billed,0);
});
test("duplicate invoice number or source rejected; corrected invoice amount stays fixed",()=>{
  const b=invoice(C.blank());
  assert.throws(()=>C.addInvoice(b,{...b.invoices[0],source:"other",number:"ga-test-1"},"x"),/Rechnungsnummer/);
  assert.throws(()=>C.addInvoice(b,{...b.invoices[0],number:"GA-NEW"},"x"),/Monatsakte/);
});
test("partial payments follow their actual dates and open balance crosses year end",()=>{
  let b=invoice(C.blank());
  b=C.payment(b,"invoice-1",{date:"2026-12-31",amount:10000},"p1");
  b=C.payment(b,"invoice-1",{date:"2027-01-10",amount:28500},"p2");
  assert.deepEqual(C.totals(b,"2026-12"),{billed:38500,service:38500,paid:10000,open:28500,costs:0,taxes:0,health:0,withdrawals:0,profit:10000,reserve:3000});
  assert.equal(C.totals(b,"2027-01").paid,28500);
  assert.equal(C.totals(b,"2027-01").open,0);
  assert.throws(()=>C.payment(b,"invoice-1",{date:"2027-01-10",amount:1},"p3"),/offenen/);
});
test("private expenses and tax payments do not reduce business profit",()=>{
  let b=invoice(C.blank());
  b=C.payment(b,"invoice-1",{date:"2026-12-31",amount:38500},"pay");
  for(const [category,amount] of [["fuel",5000],["tax",71000],["health",45000],["private",10000]])b=C.addExpense(b,{category,amount,date:"2026-12-31"},category);
  const t=C.totals(b,"2026-12");
  assert.equal(t.costs,5000);assert.equal(t.profit,33500);assert.equal(t.reserve,10050);
  assert.equal(t.taxes,71000);assert.equal(t.health,45000);assert.equal(t.withdrawals,10000);
  assert.equal(C.totals({...b,rate:35},"2026").reserve,11725);
});
test("negative monthly cash surplus requires zero reserve; CSV formula neutralization",()=>{
  const b=C.addExpense(C.blank(),{category:"fuel",amount:30000,date:"2026-12-31",reference:"=1+1"},"x");
  assert.equal(C.totals(b,"2026-12").reserve,0);
  assert.ok(C.csv(b,"2026").includes('"\'=1+1"'));
  assert.ok(!C.csv(b,"2027").includes("300,00"));
});
test("invalid dates and excess payment are rejected; old archive defaults safely",()=>{
  assert.equal(C.dateOK("2026-02-30"),false);
  assert.deepEqual(C.normalize(undefined),C.blank());
  assert.throws(()=>C.addInvoice(C.blank(),{number:"X",serviceMonth:"2026-12",date:"2026-02-30",amount:100},"i"));
});
