/* Fahrtkostenaufstellung – ausschließlich im verschlüsselten lokalen Tresor. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const clean = (x, n=240) => String(x ?? '').trim().slice(0,n);
  const dayOK = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
  const today = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const amount = (v,max=100000) => v === null || v === '' || v === undefined ? null : Number.isFinite(Number(v)) && Number(v)>=0 && Number(v)<=max ? Math.round(Number(v)*10)/10 : null;
  const dateSort = (a,b) => a.date.localeCompare(b.date)||a.order-b.order||a.id.localeCompare(b.id);
  function blank(){return {home:'',mode:'chain',vehicle:'unknown',rows:[]};}
  function normalRow(r){
    if(!r || !dayOK(r.date))return null;
    const id=clean(r.id,250),from=clean(r.from),to=clean(r.to),fromAddress=clean(r.fromAddress),toAddress=clean(r.toAddress);
    if(!id||!from||!to)return null;
    const kind=['route','odometer','other'].includes(r.kind)?r.kind:'route';
    const odoStart=amount(r.odoStart,2000000),odoEnd=amount(r.odoEnd,2000000);
    const km=kind==='odometer' ? odoStart!==null && odoEnd!==null && odoEnd>=odoStart ? Math.round((odoEnd-odoStart)*10)/10:null:amount(r.km);
    return {id,date:r.date,order:Number.isSafeInteger(r.order)?r.order:0,from,to,fromAddress,toAddress,time:clean(r.time,8),km,kind,odoStart:kind==='odometer'?odoStart:null,odoEnd:kind==='odometer'?odoEnd:null,confirmed:r.confirmed===true && km!==null && r.date<=today(),source:clean(r.source,300),note:clean(r.note,500),created:clean(r.created,40),updated:clean(r.updated,40)};
  }
  function normalize(v){const b=blank();if(!v||typeof v!=='object')return b;
    b.home=clean(v.home); b.mode=v.mode==='return'?'return':'chain';b.vehicle=['private','business'].includes(v.vehicle)?v.vehicle:'unknown';
    const seen=new Set();for(const raw of Array.isArray(v.rows)?v.rows.slice(0,15000):[]){const r=normalRow(raw);if(r&&!seen.has(r.id)){seen.add(r.id);b.rows.push(r);}}
    return b;
  }
  function visits(customers,period){const out=[]; const seen=new Set();
    for(const c of customers||[])for(const [month,entry] of Object.entries(c.months||{})){
      if(!month.startsWith(period))continue;const s=entry?.snapshot;if(!s)continue;
      const p={...c.profile,...s.fields};const name=clean(p.customer||c.profile?.customer);if(!name)continue;
      for(const v of Array.isArray(s.visits)?s.visits:[]){if(!v||!dayOK(v.date)||!v.date.startsWith(month)||!/^\d{2}:\d{2}$/.test(v.start||'')||!/^\d{2}:\d{2}$/.test(v.end||'')||v.start>=v.end)continue;
        const key=[c.id,v.date,v.start,v.end].join('|');if(seen.has(key))continue;seen.add(key);
        out.push({key,date:v.date,start:v.start,end:v.end,name,address:[p.street,p.city].map(x=>clean(x)).filter(Boolean).join(', ')});
      }
    }
    return out.sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.key.localeCompare(b.key));
  }
  function proposals(customers,period,settings){const byDate={};for(const v of visits(customers,period)){if(v.date<=today())(byDate[v.date]??=[]).push(v);}
    const home={key:'home',name:'Zuhause / Büro',address:settings.home};const result=[];
    for(const [date,vs] of Object.entries(byDate)){
      const points=[home];vs.forEach((v,i)=>{points.push(v);if(settings.mode==='return' || i===vs.length-1)points.push(home);});
      for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(a.key===b.key)continue;
        result.push(normalRow({id:['auto',date,a.key,b.key].join('/'),date,order:i,from:a.name,to:b.name,fromAddress:a.address,toAddress:b.address,time:b.start||a.end||'',kind:'route',km:null,source:'Gespeicherte Monatsakte – Fahrt und Reihenfolge prüfen',created:new Date().toISOString()}));
      }
    }return result.filter(Boolean);
  }
  function totals(rows){const confirmed=rows.filter(r=>r.confirmed&&r.km!==null);return {count:rows.length,confirmed:confirmed.length,km:Math.round(confirmed.reduce((s,r)=>s+r.km,0)*10)/10,open:rows.length-confirmed.length};}
  // Import is staged before the user's explicit save. No browser confirmation dialog is needed.
  function parseImport(raw){
    let data;try{data=JSON.parse(String(raw??'').replace(/^\uFEFF/,''));}catch(_){throw Error('Die Datei enthält kein gültiges JSON. Bitte die fertige Importdatei erneut herunterladen.');}
    if(data?.format==='grafschafter-route-check-v1')throw Error('Das ist der Adress- und Terminauszug, nicht die berechnete Fahrten-Importdatei. Bitte die Datei mit „Import“ im Namen auswählen.');
    if(data?.format!=='grafschafter-trips-v1'||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>15000)throw Error('Keine gültige Fahrten-Importdatei.');
    const incoming=data.rows.map(r=>normalRow({...r,confirmed:false}));
    if(incoming.some(r=>!r)||new Set(incoming.map(r=>r.id)).size!==incoming.length)throw Error('Ungültige oder doppelte Zeilen in der Datei.');
    return incoming;
  }
  function mergeImport(book,incoming){
    const b=normalize(book),map=new Map(b.rows.map(r=>[r.id,r]));
    const key=r=>[r.date,r.order,r.from,r.to].join('|');const keys=new Map(b.rows.map(r=>[key(r),r.id]));
    let added=0,updated=0,kept=0;
    for(const src of incoming){const r=normalRow({...src,confirmed:false});if(!r)throw Error('Ungültiger Fahrtentwurf.');
      const existingId=map.has(r.id)?r.id:keys.get(key(r));
      if(existingId){const old=map.get(existingId);if(old.confirmed||old.km!==null){kept++;continue;}
        map.set(existingId,{...r,id:existingId});keys.delete(key(old));keys.set(key(r),existingId);updated++;continue;}
      if(map.size>=15000)throw Error('Zu viele Fahrten. Keine Daten wurden übernommen.');map.set(r.id,r);keys.set(key(r),r.id);added++;
    }
    return {book:normalize({...b,rows:[...map.values()]}),added,updated,kept};
  }
  const sumKm=rows=>Math.round(rows.reduce((s,r)=>s+(r.km??0),0)*10)/10;
  function draftTotals(rows,day=today()){return {openKm:sumKm(rows.filter(r=>!r.confirmed&&r.date<=day)),plannedKm:sumKm(rows.filter(r=>!r.confirmed&&r.date>day))};}
  const sameRoute=(a,b)=>a.fromAddress&&a.toAddress&&a.fromAddress.toLowerCase()===b.fromAddress.toLowerCase()&&a.toAddress.toLowerCase()===b.toAddress.toLowerCase();
  function addProposals(book,rows){const known=new Set(book.rows.map(r=>r.id));const occupied=new Set(book.rows.map(r=>r.date)); const dates=new Set(rows.filter(r=>!occupied.has(r.date)).map(r=>r.date));return normalize({...book,rows:[...book.rows,...rows.filter(r=>dates.has(r.date)&&!known.has(r.id))]});}
  function reuseRoutes(book,month){const known=book.rows.filter(r=>r.kind==='route'&&r.km!==null&&r.confirmed);return normalize({...book,rows:book.rows.map(r=>{if(!r.date.startsWith(month)||r.km!==null)return r;const values=[...new Set(known.filter(x=>sameRoute(x,r)).map(x=>x.km))];return values.length===1?{...r,km:values[0],source:'Übernommener Routenwert – tatsächliche Fahrt prüfen',confirmed:false}:r;})});}
  if(typeof module==='object'&&module.exports){module.exports={blank,normalize,visits,proposals,totals,addProposals,reuseRoutes,parseImport,mergeImport,draftTotals};return;}
  window.GrafschafterTripsCore={blank,normalize,visits,proposals,totals,addProposals,reuseRoutes,parseImport,mergeImport,draftTotals};
  let context=null,editing=null,saving=false,generation=0,pendingImport=null,importRevision=0;
  const kmText=n=>n.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1});
  const money=n=>n.toLocaleString('de-DE',{style:'currency',currency:'EUR'});
  function msg(txt,error=false){$('tripMessage').textContent=txt;$('tripMessage').dataset.error=String(error);}
  const val=id=>$(id).value;
  function text(tag,s){const e=document.createElement(tag);e.textContent=s;return e;}
  function button(label,fn){const b=text('button',label);b.type='button';b.className='small-button';b.addEventListener('click',fn);return b;}
  function current(){return context.book.rows.filter(r=>r.date.startsWith(val('tripMonth'))).sort(dateSort);}
  function clearForm(){editing=null;$('tripEdit').reset();$('tripDate').value=today();$('tripKind').value='route';$('tripSource').value='Routenberechnung';$('tripFormHeading').textContent='Fahrt erfassen';syncKind();}
  function syncKind(){const isOdo=val('tripKind')==='odometer';$('tripOdoFields').hidden=!isOdo;$('tripKmWrap').hidden=isOdo;$('tripKm').disabled=isOdo;$('tripOdoStart').disabled=!isOdo;$('tripOdoEnd').disabled=!isOdo;}
  function edit(r){editing=r.id;for(const [k,v] of Object.entries({tripDate:r.date,tripFrom:r.from,tripTo:r.to,tripFromAddress:r.fromAddress,tripToAddress:r.toAddress,tripTime:r.time,tripKm:r.km??'',tripKind:r.kind,tripOdoStart:r.odoStart??'',tripOdoEnd:r.odoEnd??'',tripSource:r.source,tripNote:r.note}))$(k).value=v;$('tripConfirmed').checked=r.confirmed;$('tripFormHeading').textContent='Fahrt bearbeiten';syncKind();$('tripFormHeading').scrollIntoView({block:'start',behavior:'smooth'});}
  function render(){if(!context)return;const b=context.book,m=val('tripMonth'),rows=current(),t=totals(rows),year=totals(b.rows.filter(r=>r.date.startsWith(m.slice(0,4))));
    const draft=draftTotals(rows),draftYear=draftTotals(b.rows.filter(r=>r.date.startsWith(m.slice(0,4))));$('tripDraftMonthKm').textContent=kmText(draft.openKm)+' km';$('tripDraftYearKm').textContent=kmText(draftYear.openKm)+' km';$('tripPlannedKm').textContent=kmText(draft.plannedKm)+' km';$('tripOpenCount').textContent=t.open;$('tripMonthKm').textContent=kmText(t.km)+' km';$('tripYearKm').textContent=kmText(year.km)+' km';$('tripExpense').textContent=b.vehicle==='private'?money(t.km*.30):'—';$('tripExpenseLabel').textContent=b.vehicle==='private'?'Möglicher Ansatz Privat-Pkw (0,30 €/km)':'Fahrzeugzuordnung zuerst prüfen';
    const body=$('tripRows');body.replaceChildren();if(!rows.length){const tr=document.createElement('tr');const td=text('td','Noch keine Fahrten in diesem Monat.');td.colSpan=7;tr.append(td);body.append(tr);}
    for(const r of rows){const tr=document.createElement('tr');const routeFrom=text('td',r.from);routeFrom.append(text('small',r.fromAddress||'Adresse fehlt'));const routeTo=text('td',r.to);routeTo.append(text('small',r.toAddress||'Adresse fehlt'));
      const actions=document.createElement('td');actions.append(button('Bearbeiten',()=>edit(r)),button('Entfernen',()=>{if(confirm('Diese Fahrt entfernen?'))change(b=>({...b,rows:b.rows.filter(x=>x.id!==r.id)}),'Fahrt entfernt.');}));
      tr.append(text('td',r.date.split('-').reverse().join('.')+(r.time?' '+r.time:'')),routeFrom,routeTo,text('td',r.km===null?'—':kmText(r.km)),text('td',r.kind==='odometer'?'Tachostand':r.kind==='other'?'Sonstiger Nachweis':'Route (Schätzung)'),text('td',r.confirmed?'Bestätigt':r.date>today()?'Geplant':r.km===null?'Kilometer fehlen':'Prüfen'),actions);body.append(tr);
    }
    const options=$('tripCustomerNames');options.replaceChildren();const h=document.createElement('option');h.value='Zuhause / Büro';options.append(h);for(const c of context.customers){const o=document.createElement('option');o.value=clean(c.profile?.customer);if(o.value)options.append(o);}
  }
  async function change(fn,success){if(!context||saving)return false;const token=generation;saving=true;try{const next=normalize(fn(context.book));await context.save(next);if(token!==generation||!context)return false;context.book=next;render();msg(success);return true;}catch(e){if(token===generation)msg(e.message||'Speichern fehlgeschlagen.',true);return false;}finally{saving=false;}}
  function download(name,data,type){const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
  const csvCell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  $('tripSettings').addEventListener('submit',async e=>{e.preventDefault();await change(b=>({...b,home:val('tripHome'),mode:val('tripMode'),vehicle:val('tripVehicle')}),'Einstellungen gespeichert. Bestehende Fahrten bleiben unverändert.');});
  $('tripMonth').addEventListener('change',()=>{if(context)render();});
  $('tripKind').addEventListener('change',syncKind);
  $('tripReset').addEventListener('click',clearForm);
  for(const [nameId,addressId] of [['tripFrom','tripFromAddress'],['tripTo','tripToAddress']])$(nameId).addEventListener('change',()=>{if(!context)return;const name=val(nameId);if(name==='Zuhause / Büro')$(addressId).value=context.book.home;else{const c=context.customers.find(x=>clean(x.profile?.customer)===name);if(c)$(addressId).value=[c.profile?.street,c.profile?.city].map(x=>clean(x)).filter(Boolean).join(', ');}});
  $('tripGenerate').addEventListener('click',async()=>{if(!context)return;if(!context.book.home)return msg('Bitte zuerst die Startadresse speichern.',true);const p=proposals(context.customers,val('tripMonth'),context.book),n=addProposals(context.book,p).rows.length-context.book.rows.length;if(!n)return msg('Keine neuen vergangenheitsbezogenen Einsatztage gefunden. Tage mit vorhandenen Fahrten werden nicht überschrieben.');if(!confirm(n+' Fahrtentwürfe aus gespeicherten Einsätzen erzeugen? Die tatsächlichen Fahrten, Reihenfolge und Kilometer müssen noch bestätigt werden.'))return;await change(b=>addProposals(b,p),n+' Fahrtentwürfe angelegt.');});
  $('tripReuse').addEventListener('click',()=>{if(confirm('Bereits bestätigte Routenwerte gleicher Adressen als unbestätigte Vorschläge übernehmen?'))change(b=>reuseRoutes(b,val('tripMonth')),'Routenwerte ergänzt. Neue Fahrten bleiben zu prüfen.');});
  $('tripEdit').addEventListener('submit',async e=>{e.preventDefault();if(!context)return;const old=context.book.rows.find(r=>r.id===editing);const now=new Date().toISOString();const r=normalRow({id:editing||crypto.randomUUID(),date:val('tripDate'),order:old?.order??999,from:val('tripFrom'),to:val('tripTo'),fromAddress:val('tripFromAddress'),toAddress:val('tripToAddress'),time:val('tripTime'),kind:val('tripKind'),km:val('tripKm'),odoStart:val('tripOdoStart'),odoEnd:val('tripOdoEnd'),confirmed:$('tripConfirmed').checked,source:val('tripSource'),note:val('tripNote'),created:old?.created||now,updated:now});if(!r)return msg('Bitte Datum und Ziele prüfen.',true);if(r.kind==='odometer'&&r.km===null)return msg('Gültige tatsächliche Tachostände erforderlich.',true);if($('tripConfirmed').checked&&(!r.confirmed||!r.source||!r.fromAddress||!r.toAddress))return msg('Bestätigen erst nach Fahrt: Kilometer, beide Adressen und Nachweis erforderlich.',true);
    if(await change(b=>({...b,rows:[...b.rows.filter(x=>x.id!==r.id),r]}),'Fahrt verschlüsselt gespeichert.')){ $('tripMonth').value=r.date.slice(0,7);clearForm();render();}
  });
  $('tripExportVisits').addEventListener('click',()=>{if(!context||!confirm('Minimalen Adress- und Terminauszug für den Routenabgleich lokal herunterladen? Die Datei ist unverschlüsselt, enthält keine Pflege- oder Abrechnungsdaten und ist vertraulich.'))return;const year=val('tripMonth').slice(0,4);const payload={format:'grafschafter-route-check-v1',year,home:context.book.home,mode:context.book.mode,visits:visits(context.customers,year),customers:context.customers.map(c=>({name:clean(c.profile?.customer),address:[c.profile?.street,c.profile?.city].map(x=>clean(x)).filter(Boolean).join(', ')})),rows:context.book.rows.filter(r=>r.date.startsWith(year))};download('Grafschafter_Routenabgleich_'+year+'.json',JSON.stringify(payload,null,2),'application/json');});
  function importStatus(message,error=false){$('tripImportStatus').textContent=message;$('tripImportStatus').dataset.error=String(error);}
  function resetImport(){pendingImport=null;importRevision++;$('tripImportCommit').disabled=true;$('tripImportFile').value='';$('tripImportText').value='';importStatus('Noch keine Datei ausgewählt.');}
  function stageImport(raw){pendingImport=parseImport(raw);const months=[...new Set(pendingImport.map(r=>r.date.slice(0,7)))].sort();const d=draftTotals(pendingImport);$('tripImportCommit').disabled=false;importStatus(`${pendingImport.length} Einträge erkannt (${months.join(', ')}). ${kmText(d.openKm)} km zur Prüfung, ${kmText(d.plannedKm)} km zukünftig geplant. Jetzt „Fahrten übernehmen“ drücken.`);}
  function importError(e){pendingImport=null;$('tripImportCommit').disabled=true;importStatus(e.message||'Die Importdatei konnte nicht gelesen werden.',true);}
  $('tripImport').addEventListener('click',()=>{$('tripImportFile').scrollIntoView({block:'center',behavior:'smooth'});$('tripImportFile').focus();});
  $('tripImportFile').addEventListener('change',async e=>{
    const f=e.target.files?.[0],token=generation,rev=++importRevision;pendingImport=null;$('tripImportCommit').disabled=true;
    if(!context||!f){importStatus('Keine Datei ausgewählt.');return;}
    importStatus('Datei wird gelesen …');
    try{if(f.size>4000000)throw Error('Datei ist zu groß.');const raw=typeof f.text==='function'?await f.text():await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Datei konnte nicht gelesen werden.'));reader.readAsText(f);});if(token!==generation||rev!==importRevision||!context)return;stageImport(raw);}
    catch(err){if(token===generation&&rev===importRevision)importError(err);}finally{if(token===generation&&rev===importRevision)e.target.value='';}
  });
  $('tripImportPaste').addEventListener('click',()=>{if(!context)return;importRevision++;pendingImport=null;$('tripImportCommit').disabled=true;try{const raw=val('tripImportText');if(raw.length>4000000)throw Error('Text ist zu groß.');stageImport(raw);}catch(err){importError(err);}});
  $('tripImportCommit').addEventListener('click',async()=>{if(!context||!pendingImport||saving)return;const data=pendingImport;let merged;try{merged=mergeImport(context.book,data);}catch(err){importError(err);return;}const token=generation;$('tripImportCommit').disabled=true;importStatus('Fahrten werden verschlüsselt gespeichert …');
    const message=`Import abgeschlossen: ${merged.added} neu, ${merged.updated} ergänzt, ${merged.kept} bereits vorhanden. Bestätigte Fahrten bleiben unverändert.`;
    if(await change(()=>merged.book,message)){if(token!==generation)return;pendingImport=null;$('tripImportText').value='';const months=[...new Set(data.map(r=>r.date.slice(0,7)))].sort();if(!months.includes(val('tripMonth')))$('tripMonth').value=months.filter(m=>m<=today().slice(0,7)).at(-1)||months[0];render();importStatus(message);}
    else if(token===generation&&context){$('tripImportCommit').disabled=false;importStatus($('tripMessage').textContent||'Speichern fehlgeschlagen. Bitte erneut versuchen.',true);}
  });
  $('tripExportCsv').addEventListener('click',()=>{if(!context||!confirm('Vertrauliche Fahrtkostenübersicht für das ausgewählte Steuerjahr als unverschlüsselte CSV exportieren? Nur bestätigte Zeilen sind in der Summe enthalten.'))return;const year=val('tripMonth').slice(0,4),rows=context.book.rows.filter(r=>r.date.startsWith(year)).sort(dateSort);const header=['Datum','Zeit','Von','Startadresse','Nach','Zieladresse','km','Methode','Tacho Start','Tacho Ende','Status','Quelle','Anmerkung','Erfasst','Geändert'];const body=rows.map(r=>[r.date,r.time,r.from,r.fromAddress,r.to,r.toAddress,r.km===null?'':String(r.km).replace('.',','),r.kind,r.odoStart,r.odoEnd,r.confirmed?'Bestätigt':'Offen',r.source,r.note,r.created,r.updated]);download('Grafschafter_Fahrten_'+year+'.csv','\uFEFF'+[header,...body].map(row=>row.map(csvCell).join(';')).join('\r\n'),'text/csv;charset=utf-8');});
  window.GrafschafterTripsUI={show(data){generation++;context=data;$('tripMonth').value=today().slice(0,7);$('tripHome').value=data.book.home;$('tripMode').value=data.book.mode;$('tripVehicle').value=data.book.vehicle;$('tripScreen').hidden=false;for(const id of ['billingScreen','financeScreen','operationsScreen','taxScreen'])$(id).hidden=true;for(const id of ['openBilling','openFinance','openOperations','openTax'])$(id).removeAttribute('aria-current');$('openTrips').setAttribute('aria-current','page');clearForm();resetImport();render();msg('Fahrten werden im lokalen verschlüsselten Tresor gespeichert.');},clear(){generation++;context=null;editing=null;$('tripScreen').hidden=true;$('openTrips').removeAttribute('aria-current');$('tripRows').replaceChildren();$('tripCustomerNames').replaceChildren();$('tripEdit').reset();$('tripSettings').reset();resetImport();for(const id of ['tripDraftMonthKm','tripDraftYearKm','tripPlannedKm','tripOpenCount','tripMonthKm','tripYearKm','tripExpense','tripExpenseLabel','tripMessage'])$(id).textContent='';}};
})();
