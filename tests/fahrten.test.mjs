import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), T=require('../trips.js');
const date='2026-10-02',month='2026-10';
const customer=(id,name,street,start,end)=>({id,profile:{customer:name,street,city:'12345 Testort'},months:{[month]:{snapshot:{fields:{customer:name,street,city:'12345 Testort'},visits:[{date,start,end},{date,start,end},{date:'2099-12-01',start,end}]}}}});
const customers=[customer('b','B','B-Weg 2','11:30','13:30'),customer('a','A','A-Weg 1','08:00','10:00')];
test('sortiert und dedupliziert Monatsakten; Wegkette bzw. Einzel-Rundfahrten',()=>{let b={...T.blank(),home:'H-Weg 1'};const a=T.proposals(customers,month,b);assert.equal(a.length,3);assert.deepEqual(a.map(r=>[r.from,r.to]),[['Zuhause / Büro','A'],['A','B'],['B','Zuhause / Büro']]);assert.ok(a.every(r=>!r.confirmed&&r.km===null));assert.equal(T.proposals(customers,month,{...b,mode:'return'}).length,4);b=T.addProposals(b,a);assert.equal(T.addProposals(b,a).rows.length,3);});
test('bestätigte Summen, echte Tachostände und offene Schätzungen',()=>{const p=T.proposals(customers,month,{...T.blank(),home:'H-Weg 1'});const b=T.normalize({rows:[{...p[0],km:4.7,confirmed:true},{...p[1],kind:'odometer',odoStart:135000.1,odoEnd:135005.8,confirmed:true},{...p[2],km:3.2,confirmed:false}]});assert.equal(b.rows[1].km,5.7);assert.deepEqual(T.totals(b.rows),{count:3,confirmed:2,km:10.4,open:1});assert.equal(T.normalize({rows:[{...p[0],kind:'odometer',odoStart:5,odoEnd:2,confirmed:true}]}).rows[0].confirmed,false);});
test('Routenwert nur als unbestätigten Vorschlag übernehmen',()=>{const p=T.proposals(customers,month,{...T.blank(),home:'H-Weg 1'})[0];const a={...p,id:'past',date:'2026-09-10',km:4.2,confirmed:true};const r=T.reuseRoutes(T.normalize({rows:[a,p]}),month);assert.equal(r.rows[1].km,4.2);assert.equal(r.rows[1].confirmed,false);});
test('Dateiimport mit BOM, klarer Erkennung falscher Datei und Duplikatschutz',()=>{
 const p=T.proposals(customers,month,{...T.blank(),home:'H-Weg 1'}),incoming=T.parseImport('\uFEFF'+JSON.stringify({format:'grafschafter-trips-v1',rows:p.map((r,i)=>({...r,km:i+1,confirmed:true}))}));
 assert.ok(incoming.every(r=>!r.confirmed));
 const m=T.mergeImport(T.blank(),incoming);assert.equal(m.added,3);assert.equal(m.book.rows.length,3);assert.equal(T.draftTotals(m.book.rows,'2026-10-03').openKm,6);assert.equal(T.draftTotals(m.book.rows,'2026-10-01').plannedKm,6);
 const repeat=T.mergeImport(m.book,incoming);assert.equal(repeat.added,0);assert.equal(repeat.kept,3);assert.equal(repeat.book.rows.length,3);
 const partial=T.normalize({rows:[{...p[0],id:'existing-unconfirmed'},{...p[1],confirmed:true,km:99}]});const filled=T.mergeImport(partial,incoming);assert.equal(filled.updated,1);assert.equal(filled.kept,1);assert.equal(filled.added,1);assert.equal(filled.book.rows.find(r=>r.id==='existing-unconfirmed').km,1);assert.equal(filled.book.rows.find(r=>r.id===p[1].id).km,99);assert.equal(filled.book.rows.find(r=>r.id===p[1].id).confirmed,true);
 assert.throws(()=>T.parseImport(JSON.stringify({format:'grafschafter-route-check-v1',rows:[]})),/Adress- und Terminauszug/);assert.throws(()=>T.parseImport('broken'),/kein gültiges JSON/);
});
