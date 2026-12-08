import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanAnswer,tripRequest,scopedPlaces,readSelection,buildItinerary,itineraryText} from './travel-response.mjs';

const catalog = [
  {id:'pucon',title:'Parque Nacional Huerquehue',commune:'Pucón',category:'naturaleza',source:'https://example.test/pucon'},
  {id:'temuco',title:'Feria Pinto',commune:'Temuco',category:'gastronomia',accessState:'partial',access:'Baño informado por la fuente municipal.'},
  {id:'villarrica',title:'Costanera de Villarrica',commune:'Villarrica',category:'naturaleza'}
];
const form = (destination, budget = 50000) => ({destination,days:2,people:3,budget,access:'Entrada sin escalones'});
test('normalizes unsafe markup, fenced formatting and Markdown tables to readable text',()=>{
  const answer=cleanAnswer('# Plan\n| Horario | Actividad |\n| --- | :---: |\n| **Mañana** | _Paseo_ <br> Café |\n&lt;script&gt;alert(1)&lt;/script&gt;\n[Consulte](javascript:alert)\n- Cerrado');
  assert.match(answer,/Horario · Actividad/);
  assert.match(answer,/Mañana · Paseo/);
  assert.match(answer,/• Cerrado/);
  assert.doesNotMatch(answer,/[|*<>]|alert|:---:|javascript/);
  assert.equal(cleanAnswer(answer),answer);
});
test('requires approved place IDs in the requested communes and retries malformed responses',()=>{
  const input=tripRequest('', 'trip',form('Pucón'));
  const places=scopedPlaces(input.destination,catalog);
  assert.deepEqual(places.map(p=>p.id),['pucon']);
  assert.equal(readSelection('{"days":["temuco",null]}',input,places),null);
  assert.equal(readSelection('{"days":["pucon","pucon"]}',input,places),null);
  assert.equal(readSelection('{"days":["pucon"]}',input,places),null);
  assert.equal(readSelection('| Día | Actividad |',input,places),null);
  assert.deepEqual(readSelection('{"days":["pucon",null]}',input,places),['pucon',null]);
  assert.deepEqual(scopedPlaces('Pucón y Villarrica',catalog).map(p=>p.id),['pucon','villarrica']);
  assert.deepEqual(scopedPlaces('Pucón, Chile',catalog).map(p=>p.id),['pucon']);
});
test('handles multiple budgets and keeps sourced accessibility separate from unknown conditions',()=>{
  const temuco=tripRequest('', 'trip',form('Temuco',0));
  const plan=buildItinerary(temuco,scopedPlaces(temuco.destination,catalog));
  assert.equal(plan.daily,0);
  assert.match(plan.days[0].activities[0].access,/Parcial/);
  assert.equal(plan.days[0].activities.length,1);
  assert.equal(plan.status,'partial');
  const pucon=tripRequest('', 'trip',form('Pucón',50001));
  const other=buildItinerary(pucon,scopedPlaces(pucon.destination,catalog));
  assert.equal(other.daily,25000);
  assert.equal(other.perPerson,8333);
  assert.match(other.days[0].activities[0].access,/Sin información suficiente/);
  assert.doesNotMatch(itineraryText(other),/Temuco|Feria Pinto/);
  const unknown=tripRequest('', 'trip',form('Puerto Saavedra',350000));
  assert.equal(buildItinerary(unknown,[]).status,'insufficient');
  assert.equal(buildItinerary(unknown,[]).days.length,0);
  assert.equal(tripRequest('', 'trip',form('Pucón',-1)),null);
});
test('assistant itinerary intent uses the same data contract without affecting ordinary chat',()=>{
  const turn=tripRequest('Haz un itinerario de 3 días en Pucón con presupuesto de $50.000', 'chat');
  assert.equal(turn.destination,'Pucón');
  assert.equal(turn.days,3);
  assert.equal(turn.budget,50000);
  assert.equal(tripRequest('¿Cómo guardo mi itinerario?', 'chat'),null);
});
