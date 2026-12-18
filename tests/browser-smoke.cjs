/* A real Chrome smoke test of the integrated portal, using synthetic data only. */
const {chromium}=require("playwright-core");
const {spawn}=require("node:child_process");
const assert=require("node:assert/strict");
const server=spawn("python3",["-m","http.server","8765","--bind","127.0.0.1"],{stdio:"ignore"});
(async()=>{
 let browser;
 try {
  for(let n=0;n<40;n++){try{await fetch("http://127.0.0.1:8765");break;}catch{await new Promise(r=>setTimeout(r,150));}}
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",headless:true,args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  page.on("dialog",d=>d.accept());const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8765");
  await page.locator("#vaultPassword").fill("Test-Organisation-2026!");
  await page.locator("#vaultConfirm").fill("Test-Organisation-2026!");
  await page.locator("#vaultSubmit").click();await page.locator("#vaultOverlay").waitFor({state:"hidden"});
  await page.locator("#customer").fill("Synthetischer Kunde");
  await page.locator("#kundeSpeichern").click();
  await page.waitForFunction(()=>document.querySelector("#kundenStatus").textContent==="Gespeichert");
  await page.locator("#openOperations").click();await page.locator("#operationsScreen").waitFor({state:"visible"});
  await page.locator("#opsBudgetClient").selectOption({index:1});
  await page.locator("#opsBudgetAmount").fill("131");
  await page.locator("#opsBudgetForm button[type=submit]").click();
  await page.waitForFunction(()=>document.querySelector("#opsBudgetRows").textContent.includes("131,00"));
  await page.locator("#opsChargeBudget").selectOption({index:1});
  await page.locator("#opsChargeAmount").fill("77");await page.locator("#opsChargeReference").fill("TEST-REF");
  await page.locator("#opsChargeForm button[type=submit]").click();
  await page.waitForFunction(()=>document.querySelector("#opsBudgetRows").textContent.includes("54,00"));
  await page.locator('[data-ops-tab="calendar"]').click();await page.locator("#opsScheduleClient").selectOption({index:1});
  await page.locator("#opsScheduleStaff").fill("Testkraft");
  await page.locator("#opsScheduleForm button[type=submit]").click();
  await page.waitForFunction(()=>document.querySelector("#opsWeekCount").textContent==="1");
  await page.getByRole("button",{name:"Als erbracht übernehmen"}).click();
  await page.waitForFunction(()=>document.querySelector("#opsWeekDone").textContent==="1");
  await page.locator('[data-ops-tab="receipts"]').click();await page.locator("#opsReceiptAmount").fill("20");
  await page.locator("#opsReceiptRef").fill("TEST-BELEG");
  await page.locator("#opsReceiptFile").setInputFiles({name:"test.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4\n%%EOF")});
  await page.locator("#opsReceiptForm button[type=submit]").click();
  await page.waitForFunction(()=>document.querySelector("#opsReceiptRows").textContent.includes("TEST-BELEG"));
  await page.locator("#openFinance").click();await page.locator("#financeScreen").waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector("#finCosts").textContent.includes("20,00")&&document.querySelector("#finEstimated").textContent.includes("77,00"));
  await page.locator("#openOperations").click();await page.locator("#operationsScreen").waitFor({state:"visible"});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,"mobile budget width");
  await page.locator('[data-ops-tab="calendar"]').click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,"mobile calendar width");
  await page.locator('[data-ops-tab="receipts"]').click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,"mobile receipts width");
  await page.reload();await page.locator("#vaultPassword").fill("Test-Organisation-2026!");await page.locator("#vaultSubmit").click();
  await page.locator("#vaultOverlay").waitFor({state:"hidden"});
  await page.locator("#openOperations").click();await page.waitForFunction(()=>document.querySelector("#opsBudgetRows").textContent.includes("54,00"));
  assert.deepEqual(errors,[]);
  console.log("Chrome smoke test passed: budgets, calendar transfer, receipts, finance linkage, mobile and encrypted reload.");
 }finally{if(browser)await browser.close();server.kill();}
})().catch(err=>{console.error(err);process.exitCode=1});
