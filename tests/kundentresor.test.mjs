import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {webcrypto} from "node:crypto";
import vm from "node:vm";

const source=readFileSync(new URL("../kunden.js",import.meta.url),"utf8");
const clone=(value)=>JSON.parse(JSON.stringify(value));
const wait=(ms=150)=>new Promise(resolve=>setTimeout(resolve,ms));
const initialData=(period="2026-10",overrides={})=>({
  mode:"45b",direct:false,
  fields:{
    customer:"",street:"",city:"",birth:"",insured:"",care:"",payer:"",
    payerAddress:"",month:period,staff:"",rate:"38.50",extra:"0",
    extraName:"Fahrtkosten",invoiceDate:"2026-10-09",
    invoiceNo:"GA-202610-TEST",taxId:"",taxMode:"",customTax:"",
    iban:"",bic:"",dueDays:"14",...overrides
  },
  visits:[]
});

function memoryDatabase(existing){
  const store=existing??{records:new Map(),schema:false};
  const db={
    objectStoreNames:{contains(){return store.schema;}},
    createObjectStore(){store.schema=true;},
    transaction(){
      const tx={oncomplete:null,onerror:null,onabort:null,
        objectStore(){return {
          get(key){
            const req={result:undefined,onsuccess:null,onerror:null};
            setTimeout(()=>{req.result=store.records.get(key);req.onsuccess?.();},0);
            return req;
          },
          put(value,key){
            setTimeout(()=>{store.records.set(key,clone(value));tx.oncomplete?.();},0);
          }
        };}
      };
      return tx;
    }
  };
  const indexedDB={open(){
    const request={result:db,onupgradeneeded:null,onsuccess:null,onerror:null,onblocked:null};
    setTimeout(()=>{
      if(!store.schema)request.onupgradeneeded?.();
      request.onsuccess?.();
    },0);
    return request;
  }};
  return {store,indexedDB};
}

async function boot(database){
  const {store,indexedDB}=memoryDatabase(database);
  const elements=new Map();
  const body={classList:{add(){},remove(){}},appendChild(){}};
  class Element{
    constructor(id){
      this.id=id;this.value="";this.textContent="";this.innerHTML="";
      this.hidden=false;this.disabled=false;this.dataset={};this.children=[];
      this.files=[];this.handlers={};this.classList={add(){},remove(){},toggle(){}};
    }
    addEventListener(type,handler){
      (this.handlers[type]??=[]).push(handler);
    }
    async emit(type,detail={}){
      for(const handler of this.handlers[type]??[]){
        await handler({
          target:this,
          preventDefault(){},
          stopImmediatePropagation(){},
          ...detail
        });
      }
    }
    replaceChildren(...children){this.children=children;}
    focus(){}
    click(){}
    remove(){}
    querySelector(){return {textContent:""};}
    closest(){return null;}
  }
  const node=(id)=>{
    if(!elements.has(id))elements.set(id,new Element(id));
    return elements.get(id);
  };
  const document={
    getElementById:node,
    createElement:(type)=>new Element(type),
    body
  };
  let current=initialData();
  const app={
    currentMonth(){return "2026-10";},
    freshDocument:(period="2026-10",prefills={})=>initialData(period,prefills),
    restore(data){
      current=clone(data);
      node("month").value=current.fields.month;
      node("customer").value=current.fields.customer;
    },
    snapshot(){return clone(current);}
  };
  const events=new Map();
  const window={
    crypto:webcrypto,
    isSecureContext:true,
    indexedDB,
    GrafschafterApp:app,
    addEventListener(name,cb){events.set(name,cb);}
  };
  const navigator={storage:{persist:async()=>true}};
  const context=vm.createContext({
    window,document,navigator,indexedDB,TextEncoder,TextDecoder,
    URL:{createObjectURL(){return "blob:test";},revokeObjectURL(){}},
    Blob,Date,Math,JSON,Array,Set,Map,Object,Number,String,
    Promise,Error,Uint8Array,setTimeout,clearTimeout,
    queueMicrotask,console,
    btoa:(value)=>Buffer.from(value,"binary").toString("base64"),
    atob:(value)=>Buffer.from(value,"base64").toString("binary"),
    confirm:()=>true,alert:()=>{}
  });
  vm.runInContext(readFileSync(new URL("../finance-core.js",import.meta.url),"utf8"),context);
  window.GrafschafterFinanceCore=context.GrafschafterFinanceCore;
  vm.runInContext(readFileSync(new URL("../operations-core.js",import.meta.url),"utf8"),context);
  window.GrafschafterOperationsCore=context.GrafschafterOperationsCore;
  vm.runInContext(readFileSync(new URL("../tax-core.js",import.meta.url),"utf8"),context);
  window.GrafschafterTaxCore=context.GrafschafterTaxCore;
  let taxContext;
  window.GrafschafterTaxUI={show(v){taxContext=v;},clear(){taxContext=null;},hasUnsaved(){return false;}};
  let opsContext;
  window.GrafschafterOperationsUI={show(v){opsContext=v;},clear(){opsContext=null;}};
  let financeContext;
  window.GrafschafterFinanceUI={show(v){financeContext=v;},clear(){financeContext=null;}};
  vm.runInContext(source,context,{timeout:10000});
  await wait(70);
  return {
    node,app,store,events,getFinance:()=>financeContext,getOps:()=>opsContext,getTax:()=>taxContext,
    setForm(changes,visits){
      Object.assign(current.fields,changes);
      node("customer").value=current.fields.customer;
      node("month").value=current.fields.month;
      if(visits!==undefined)current.visits=clone(visits);
    },
    getForm:()=>clone(current)
  };
}

async function setupVault(app,password="Grafschafter2026!Streng"){
  app.node("vaultPassword").value=password;
  app.node("vaultConfirm").value=password;
  await app.node("vaultForm").emit("submit");
  assert.equal(app.node("vaultOverlay").hidden,true,app.node("vaultError").textContent);
}
async function unlockVault(app,password="Grafschafter2026!Streng"){
  app.node("vaultPassword").value=password;
  await app.node("vaultForm").emit("submit");
  assert.equal(app.node("vaultOverlay").hidden,true,app.node("vaultError").textContent);
}
test("encrypted saved customers survive reload; months stay independent",async()=>{
  const first=await boot();
  assert.equal(first.node("vaultOverlay").hidden,false);
  await setupVault(first);
  first.setForm({
    customer:"Maria Musterfrau",street:"Musterweg 8",city:"47443 Moers",
    insured:"A123456789",care:"2",payer:"KNAPPSCHAFT",rate:"38.50",
    taxId:"123/456/789",iban:"DE12345678901234567890"
  },[{date:"2026-10-09",start:"09:00",end:"11:30",breakMinutes:0,activity:"Haushaltshilfe"}]);
  await first.node("kundeSpeichern").emit("click");
  assert.match(first.node("kundeAktiv").textContent,/Maria Musterfrau/);
  const ciphertext=JSON.stringify(first.store.records.get("primary"));
  assert.ok(!ciphertext.includes("Maria Musterfrau"),"Kundennamen dürfen nicht im Klartext in IndexedDB stehen");
  assert.ok(!ciphertext.includes("A123456789"),"Versichertennummern dürfen nicht im Klartext in IndexedDB stehen");
  await first.node("naechsterMonat").emit("click");
  await wait(200);
  assert.equal(first.getForm().fields.month,"2026-11");
  assert.equal(first.getForm().visits.length,0);
  first.setForm({staff:"Sokayna",invoiceNo:"GA-202611-001"},
    [{date:"2026-11-10",start:"13:00",end:"16:00",breakMinutes:0,activity:"Betreuung"}]);
  await first.node("kundeSpeichern").emit("click");
  assert.match(first.node("kundeAktiv").textContent,/2 Monatsakten/);
  const second=await boot(first.store);
  assert.equal(second.node("vaultTitle").textContent,"Kundentresor entsperren");
  await unlockVault(second);
  assert.equal(second.getForm().fields.customer,"Maria Musterfrau");
  assert.equal(second.getForm().fields.month,"2026-11");
  assert.equal(second.getForm().visits[0].date,"2026-11-10");
  await second.node("monatsAkten").emit("change",{target:{value:"2026-10"}});
  assert.equal(second.getForm().fields.month,"2026-10");
  assert.equal(second.getForm().visits[0].date,"2026-10-09");
  assert.equal(second.getForm().fields.insured,"A123456789");
  await second.node("monatsAkten").emit("change",{target:{value:"2026-11"}});
  assert.equal(second.getForm().visits[0].date,"2026-11-10");
});

test("incorrect passphrase does not unlock saved customers",async()=>{
  const one=await boot();
  await setupVault(one);
  one.setForm({customer:"Kunde Falschpasswort"});
  await one.node("kundeSpeichern").emit("click");
  const two=await boot(one.store);
  two.node("vaultPassword").value="falsches Passwort 0000";
  await two.node("vaultForm").emit("submit");
  assert.equal(two.node("vaultOverlay").hidden,false);
  assert.match(two.node("vaultError").textContent,/Passphrase falsch/);
  await unlockVault(two);
  assert.equal(two.getForm().fields.customer,"Kunde Falschpasswort");
});

test("deleting a customer removes the encrypted customer record",async()=>{
  const one=await boot();
  await setupVault(one);
  one.setForm({customer:"Löschkunde"});
  await one.node("kundeSpeichern").emit("click");
  await one.node("kundenLoeschen").emit("click");
  assert.match(one.node("kundeAktiv").textContent,/Neuer Kunde/);
  const two=await boot(one.store);
  await unlockVault(two);
  assert.equal(two.node("kundenAuswahl").children.length,1);
  assert.equal(two.getForm().fields.customer,"");
});


test("loading a legacy month file cannot overwrite the previously open customer",async()=>{
  const one=await boot();
  await setupVault(one);
  one.setForm({customer:"Kundin Bestand",insured:"BESTAND-123"});
  await one.node("kundeSpeichern").emit("click");
  await one.node("importFile").emit("change");
  one.setForm({customer:"Kundin Import",insured:"IMPORT-456"});
  await one.events.get("grafschafter:imported")();
  await one.node("kundeSpeichern").emit("click");
  const two=await boot(one.store);
  await unlockVault(two);
  const choices=two.node("kundenAuswahl").children;
  assert.equal(choices.length,3,"zwei Kundeneinträge und eine Auswahloption");
  const bestand=choices.find(x=>x.textContent==="Kundin Bestand");
  const neu=choices.find(x=>x.textContent==="Kundin Import");
  assert.ok(bestand);
  assert.ok(neu);
  await two.node("kundenAuswahl").emit("change",{target:{value:bestand.value}});
  assert.equal(two.getForm().fields.insured,"BESTAND-123");
  await two.node("kundenAuswahl").emit("change",{target:{value:neu.value}});
  assert.equal(two.getForm().fields.insured,"IMPORT-456");
});


test("finance records persist in the existing encrypted vault across lock and reload",async()=>{
  const one=await boot();
  await setupVault(one);
  one.setForm({customer:"Nur Test",invoiceNo:"GA-TEST-888",invoiceDate:"2026-10-09",rate:"38.50"},[{date:"2026-10-09",start:"09:00",end:"11:00",breakMinutes:0}]);
  await one.node("kundeSpeichern").emit("click");
  await one.node("registerInvoice").emit("click");
  await one.node("openFinance").emit("click");
  const ctx=one.getFinance();
  assert.equal(ctx.book.invoices.length,1);
  assert.equal(ctx.book.invoices[0].amount,7700);
  const edited=clone(ctx.book);
  edited.invoices[0].payments.push({id:"TEST-PAY",date:"2026-10-10",amount:7700});
  edited.expenses.push({id:"TEST-EXP",date:"2026-10-11",amount:3500,category:"fuel",reference:"TEST-TEST",note:""});
  await ctx.save(edited);
  assert.ok(!JSON.stringify(one.store.records.get("primary")).includes("TEST-TEST"));
  await one.node("openBilling").emit("click");
  assert.equal(one.getFinance(),null);
  const two=await boot(one.store);
  await unlockVault(two);
  await two.node("openFinance").emit("click");
  const recovered=two.getFinance().book;
  assert.equal(recovered.invoices[0].payments[0].amount,7700);
  assert.equal(recovered.expenses[0].amount,3500);
  await two.node("openBilling").emit("click");
  await two.node("registerInvoice").emit("click");
  await two.node("openFinance").emit("click");
  assert.equal(two.getFinance().book.invoices.length,1);
});


test("operations and receipt copies stay encrypted; completed appointment updates the actual monthly ledger",async()=>{
  const one=await boot();
  await setupVault(one);
  const d="2026-10-09";
  one.setForm({customer:"Nur Test Organisation",invoiceNo:"GA-OP-1",invoiceDate:d,rate:"38.50"},[]);
  await one.node("kundeSpeichern").emit("click");
  await one.node("openOperations").emit("click");
  let c=one.getOps();
  const client=c.customers[0].id;
  const ops=clone(c.ops);
  ops.rules.push({id:"test-plan",client,mode:"45b",activity:"Haushaltshilfe",from:d,until:d,start:"09:00",end:"11:00",pause:0,staff:"Testkraft",repeat:false});
  ops.budgets.push({id:"test-budget",client,mode:"45b",from:"2026-10-01",until:"2026-10-31",amount:13100,note:"Test-Privat-Notiz"});
  ops.charges.push({id:"test-charge",budget:"test-budget",date:d,amount:7700,reference:"proof"});
  const bytes=Buffer.from("%PDF-1.4\n%%EOF");
  ops.receipts.push({id:"test-receipt",expense:"test-expense",added:d,file:{name:"Test-Geheim.pdf",type:"application/pdf",size:bytes.length,data:bytes.toString("base64")}});
  const book=clone(c.book);
  book.expenses.push({id:"test-expense",date:d,amount:2000,category:"fuel",reference:"test-expense-ref",note:""});
  await c.save(ops,book);
  const updated=await c.transfer("test-plan/"+d);
  assert.equal(updated.ops.completed.length,1);
  assert.equal(updated.customers[0].months["2026-10"].snapshot.visits[0].start,"09:00");
  assert.equal(one.getForm().visits[0].start,"09:00","currently open editor must not overwrite transferred visit");
  await assert.rejects(()=>c.transfer("test-plan/"+d),/bereits übernommen/);
  let ciphertext=JSON.stringify(one.store.records.get("primary"));
  assert.ok(!ciphertext.includes("Test-Geheim")&&!ciphertext.includes("Test-Privat-Notiz"));
  await one.node("openBilling").emit("click");
  const two=await boot(one.store);await unlockVault(two);
  await two.node("openOperations").emit("click");
  c=two.getOps();
  assert.equal(c.ops.budgets[0].amount,13100);
  assert.equal(c.ops.receipts[0].file.data,bytes.toString("base64"));
  assert.equal(c.book.expenses[0].amount,2000);
  assert.equal(c.customers[0].months["2026-10"].snapshot.visits.length,1);
});

test("stale second tab cannot overwrite newer encrypted vault contents",async()=>{
  const one=await boot();await setupVault(one);
  const two=await boot(one.store);await unlockVault(two);
  await one.node("openOperations").emit("click");
  await two.node("openOperations").emit("click");
  const a=one.getOps(),b=two.getOps();
  await a.save(a.ops,{...a.book,rate:35});
  await assert.rejects(()=>b.save(b.ops,{...b.book,rate:40}),/anderen Tab/);
  const third=await boot(one.store);await unlockVault(third);await third.node("openOperations").emit("click");
  assert.equal(third.getOps().book.rate,35);
});


test("automatic monthly snapshots and saved tax profiles remain in encrypted vault across reload",async()=>{
  const one=await boot();await setupVault(one);
  await one.node("openFinance").emit("click");
  const ctx=one.getFinance(),book=clone(ctx.book);
  book.invoices.push({id:"test-i",number:"TEST-JAHR",date:"2026-10-10",serviceMonth:"2026-10",source:"",amount:123000,payments:[{id:"test-pay",date:"2026-11-02",amount:123000}],voided:false});
  book.expenses.push({id:"test-e",date:"2026-11-03",amount:23000,category:"fuel",reference:"test",note:""});
  await ctx.save(book);
  await one.node("openTax").emit("click");
  let c=one.getTax();
  assert.equal(c.tax.monthly.find(m=>m.period==="2026-11").profit,100000);
  const next=clone(c.tax);next.profiles.push({year:"2026",filing:"joint",vat:"unknown",values:{partnerWage:6100000},checks:{bank:true},note:"Test-Vertrauliche-Steuernotiz"});
  await c.save(next);
  assert.ok(!JSON.stringify(one.store.records.get("primary")).includes("Test-Vertrauliche-Steuernotiz"));
  const two=await boot(one.store);await unlockVault(two);await two.node("openTax").emit("click");
  c=two.getTax();assert.equal(c.tax.profiles[0].values.partnerWage,6100000);assert.equal(c.tax.profiles[0].checks.bank,true);
  assert.equal(c.tax.monthly.find(m=>m.period==="2026-11").profit,100000);
});
