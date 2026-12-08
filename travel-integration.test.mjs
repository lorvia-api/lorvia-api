import http from 'node:http';
import {createHmac} from 'node:crypto';
let handler;
let rejectUserQuota=false, userCharges=0, groqStarted, releaseGroq;
const waitGroq=new Promise(resolve=>{groqStarted=resolve;});
const holdGroq=new Promise(resolve=>{releaseGroq=resolve;});
const realFetch=globalThis.fetch;
const secret='local-travel-fixture-secret-no-production';
const email='fixture@example.test';
const token=Buffer.from(JSON.stringify({sub:'fixture',email,adult:true,exp:Date.now()+3600000})).toString('base64url');
const session=token+'.'+createHmac('sha256',secret).update('session:'+token).digest('hex');
Object.assign(process.env,{PORT:'4317',HOST:'127.0.0.1',RENDER:'false',BRUJULA_ACCESS_TOKEN:secret,
 SUPABASE_URL:'https://lorvia-fixture.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture',SUPABASE_SECRET_KEY:'fixture',GEMINI_API_KEY:'fixture',GROQ_API_KEY:'fixture'});
http.createServer=function(listener){
 handler=(req,res)=>{
  req.headers.cookie='lorvia_session='+session;
  listener(req,res);
 };
 return {listen(){}};
};
globalThis.fetch=async function(url,options){
 const target=new URL(url);
 if(target.hostname==='127.0.0.1')return realFetch(url,options);
 if(target.hostname==='lorvia-fixture.supabase.co'){
   const key=target.pathname.split('/').at(-1);
   if(key==='lorvia_security_take'&&JSON.parse(options.body).p_bucket.startsWith('ai:user:')){userCharges++;return Response.json(!rejectUserQuota);}
   const value=key==='lorvia_users'?[{email,full_name:'Prueba de interfaz',session_version:0}]:
     key==='lorvia_security_state'?[{emergency:false,invite_version:0}]:
     key==='lorvia_security_take'?true:[];
   return Response.json(value);
 }
 if(target.hostname==='generativelanguage.googleapis.com'){
   const payload=JSON.parse(options.body);
   if(payload.contents.at(-1)?.parts[0]?.text==='Prueba recuperación de voz')return Response.json({}, {status:503});
   const itinerary=payload.generationConfig.responseMimeType==='application/json';
   const message=itinerary?'{"days":["inventado",null]}':
     '# Respuesta<br>**Hola**\n| Momento | Idea |\n| --- | --- |\n| Tarde | Paseo |\n&lt;script&gt;globalThis.injected=true&lt;/script&gt;';
   return Response.json({candidates:[{content:{parts:[{text:message}]}}]});
 }
 if(target.hostname==='api.groq.com'){
   const payload=JSON.parse(options.body);
   if(payload.messages.at(-1)?.content==='Prueba recuperación de voz'){
    groqStarted();await holdGroq;
    return Response.json({choices:[{message:{content:'Respuesta completa recuperada por Groq.'}}]});
   }
   const instructions=payload.messages[0].content;
   const days=Number(instructions.match(/exactamente (\d+) elementos/)?.[1]);
   const catalog=JSON.parse(instructions.split('Lista autorizada: ')[1]);
   const chosen=Array.from({length:days},(_,i)=>catalog[i]?.id??null);
   return Response.json({choices:[{message:{content:JSON.stringify({days:chosen})}}]});
 }
 return new Response('',{status:503});
};
await import('./server.mjs');

const {Readable}=await import('node:stream');
const {default:assert}=await import('node:assert/strict');

const vm=await import('node:vm');
function request(url,body){
 return new Promise(resolve=>{
  const req=Readable.from(body?[JSON.stringify(body)]:[]);
  Object.assign(req,{url,method:body?'POST':'GET',headers:{host:'localhost','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}});
  const res={status:200,setHeader(){},writeHead(status){this.status=status;this.headersSent=true;},end(payload){this.writableEnded=true;resolve({status:this.status,payload});}};
  handler(req,res);
 });
}
const home=await request('/');
assert.equal(home.status,200);
assert.match(home.payload,/function renderItinerary/);
for(const match of home.payload.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))new vm.Script(match[1]);
const ask=(text,form,kind='trip')=>request('/api/ask',{kind,messages:[{role:'user',content:text}],trip:form}).then(x=>{assert.equal(x.status,200,x.payload);return JSON.parse(x.payload)});
const form=(destination,budget,access='')=>({destination,budget,access,days:2,people:2,interest:'Naturaleza'});
const pucon=await ask('Dos días en Pucón. Necesito entrada sin escalones.',form('Pucón',60000,'Entrada sin escalones'));
assert.equal(pucon.source,'groq');
assert.match(pucon.answer,/Huerquehue|Pucón/);
assert.doesNotMatch(pucon.answer,/Temuco|inventado/);
assert.equal(pucon.itinerary.daily,30000);
const central=await ask('Dos días en Pucón, ritmo equilibrado',form('Pucón',120000));
assert.equal(central.itinerary.status,'partial');
assert.equal(central.itinerary.finance.status,'partial');
assert.equal(central.itinerary.finance.reserve,12000);
assert.equal(central.itinerary.finance.balance,120000-central.itinerary.finance.subtotal-12000);
assert.ok(central.itinerary.finance.subtotal>0);
const activities=central.itinerary.days.flatMap(day=>day.activities);
assert.equal(activities.length,6);
assert.equal(new Set(activities.map(activity=>activity.title)).size,6);
assert.equal(activities.filter(activity=>activity.category==='gastronomia').length,2);
assert.ok(activities.every(activity=>/^\d{2}:\d{2}/.test(activity.slot)&&activity.source.startsWith('https://')));
assert.equal(central.itinerary.allocation.reduce((total,item)=>total+item.amount,0),120000);
assert.doesNotMatch(central.answer,/Elegir una actividad local|Pausa para almorzar|Tiempo libre cerca|Temuco/);
const temuco=await ask('Sin vehículo, necesito baño accesible',form('Temuco',0,'Baño accesible'));
assert.equal(temuco.itinerary.budget,0);
const villarrica=await ask('Viaje en Villarrica',form('Villarrica',350000));
assert.match(villarrica.answer,/Villarrica/);
assert.doesNotMatch(villarrica.answer,/Pucón|Temuco/);
const unknown=await ask('Viaje en destino sin referencias',form('Puerto Saavedra',350000));
assert.equal(unknown.source,'local');
assert.equal(unknown.itinerary.status,'insufficient');
assert.deepEqual(unknown.itinerary.days,[]);
const chat=await ask('Hola, ¿cómo estás?',undefined,'chat');
assert.equal(chat.source,'gemini');
assert.match(chat.answer,/Momento · Idea/);
assert.doesNotMatch(chat.answer,/[|<>*]|injected/);
const chatPlan=await ask('Haz un itinerario de 2 días en Pucón con $45.000',undefined,'chat');
assert.equal(chatPlan.itinerary.destination,'Pucón');
const voice={kind:'chat',inputMode:'voice',messages:[{role:'user',content:'Prueba recuperación de voz'}]};
const before=userCharges;
const first=request('/api/ask',voice);
await waitGroq;
const duplicate=await request('/api/ask',voice);
assert.equal(duplicate.status,409);
assert.equal(JSON.parse(duplicate.payload).code,'duplicate_in_flight');
assert.equal(userCharges,before+1);
releaseGroq();
const recovered=await first;
assert.equal(recovered.status,200);
assert.equal(JSON.parse(recovered.payload).source,'groq');
assert.equal(JSON.parse(recovered.payload).answer,'Respuesta completa recuperada por Groq.');
assert.equal(JSON.parse(recovered.payload).saved,true);
rejectUserQuota=true;
const daily=await request('/api/ask',{...voice,messages:[{role:'user',content:'Otra consulta simulada'}]});
assert.equal(daily.status,429);
assert.equal(JSON.parse(daily.payload).code,'internal_daily_limit');
