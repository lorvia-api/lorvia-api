import assert from 'node:assert/strict';
import test from 'node:test';
import {availableSlots, bookingCost, investigate, summarizeBudget, visitDate} from './travel-planning.mjs';
import {buildItinerary, scopedPlaces} from './travel-response.mjs';
import {destinationCatalog, publishedTravelFacts} from './travel-catalog.mjs';

test('all six pilot localities have geographically scoped, sourced named attractions',async()=>{
 for(const town of ['Pucón','Temuco','Villarrica','Cunco','Traiguén','Capitán Pastene']){
  const rows=scopedPlaces(town,destinationCatalog);
  assert.ok(rows.some(row=>row.category!=='comida'&&row.category!=='alojamiento'),town);
  assert.ok(rows.every(row=>row.source.startsWith('https://')),town);
  if(town==='Capitán Pastene')assert.ok(rows.every(row=>row.locality===town));
 }
});

test('known holidays, weekly closures, opening bounds and invalid dates never become scheduled visits',()=>{
 const traiguen=publishedTravelFacts['tr-museo'];
 assert.equal(availableSlots(traiguen,'2026-12-25',['10:00','12:15']).state,'closed');
 assert.equal(availableSlots(traiguen,'2026-12-13',['10:00','12:15']).state,'closed');
 assert.equal(availableSlots(traiguen,'2027-03-25',['10:00','12:15']).state,'closed');
 assert.deepEqual(availableSlots(traiguen,'2026-12-08',['10:00','12:15']),{state:'open',start:'11:00',end:'11:45',appointment:true});
 assert.equal(availableSlots(traiguen,'2026-12-08',['16:40','18:00']).state,'closed');
 assert.equal(visitDate('2026-02-30',0),'');
});

test('prices and missing costs never misstate a group budget',()=>{
 const meal=bookingCost({amount:10450},3);
 const inn=bookingCost({amount:30000,unit:'night'},3,2);
 assert.equal(meal.total,31350);
 assert.equal(inn.total,60000);
 assert.equal(bookingCost(null,3),null);
 assert.equal(bookingCost({amount:0},3).total,0);
 const days=[{activities:[{category:'gastronomia',cost:meal},{category:'patrimonio',cost:null}]}];
 const budget=summarizeBudget(days,{people:3,days:1,budget:40000,mode:'publico'});
 assert.equal(days[0].knownTotal,31350);
 assert.equal(budget.reserve,4000);
 assert.equal(budget.balance,4650);
 assert.equal(budget.status,'partial');
 assert.ok(budget.unknown.includes('Transporte')&&budget.unknown.includes('Entradas'));
});

test('deduplicates a complex and keeps unverified wheelchair alternatives out of the firm schedule',()=>{
 const base={commune:'Pucón',sector:'Centro',category:'naturaleza',source:'https://example.com/'};
 const rows=[{...base,id:'a',complex:'ojos',title:'Ojos del Caburgua',accessState:'confirmed'},
  {...base,id:'b',complex:'ojos',title:'Ojos Laguna Azul',accessState:'confirmed'},
  {...base,id:'c',title:'La Poza',accessState:'unknown'}];
 const result=buildItinerary({destination:'Pucón',days:2,people:2,budget:50000,access:'Silla de ruedas',essentialAccess:true},rows);
 assert.equal(result.days.flatMap(x=>x.activities).length,1);
 assert.deepEqual(result.alternatives.map(x=>x.title),['La Poza']);
 assert.equal(result.status,'partial');
});

test('web research checks multiple published sources and keeps restaurant prices tied to an actual menu item',async()=>{
 const pilot=destinationCatalog.filter(row=>row.id==='pu-focaccia');
 const requested=[];
 const [place]=await investigate(pilot,async(label,url)=>{
   requested.push(url);
   return {url,date:'2026-12-08',text:url.includes('focacciapucon.cl')?'RISOTTOS De Setas Arroz con setas 10.950':'Ficha municipal'};
 },{people:2});
 assert.equal(requested.length,3);
 assert.equal(place.cost.total,21900);
 assert.equal(place.cost.source,'https://focacciapucon.cl/landing/');
});
