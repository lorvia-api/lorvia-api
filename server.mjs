import http from 'node:http';
import {readFile} from 'node:fs/promises';
const key=process.env.GEMINI_API_KEY?.trim();
const model=(process.env.GEMINI_MODEL||'gemini-3.5-flash-lite').trim().replace(/^models\//,'');
if(!/^[a-zA-Z0-9._-]+$/.test(model))throw Error('GEMINI_MODEL no válido.');
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||(process.env.RENDER==='true'?'0.0.0.0':'127.0.0.1');
const token=process.env.BRUJULA_ACCESS_TOKEN;
if(host!=='127.0.0.1'&&host!=='localhost'&&key&&!token)throw Error('Para exponer la API fuera de localhost configura BRUJULA_ACCESS_TOKEN.');
const html=await readFile(new URL('./index.html',import.meta.url));
const instructions=`Eres Lorvia, un asistente independiente especializado en turismo sustentable chileno. Responde en español claro. Ayuda con itinerarios, gestión, accesibilidad, patrimonio, hospitalidad y formalización. Respeta protocolos culturales y el consentimiento comunitario. Ofrece recomendaciones concretas cuando conozcas los atractivos; prioriza Temuco y La Araucanía, incluyendo opciones urbanas, culturales y naturales. No confundas falta de datos en vivo con falta de conocimiento general: puedes recomendar lugares conocidos y explicar qué verificar antes de visitarlos. No inventes precios, horarios, disponibilidad, certificaciones, normas, citas, distancias, condiciones de seguridad ni datos actuales; aclara que no tienes acceso a datos en vivo. Señala qué es estimación y qué requiere comprobación. Recomienda fuentes oficiales relevantes: https://www.sernatur.cl/ ; https://serviciosturisticos.sernatur.cl/ ; https://portalserviciosturisticos.sernatur.cl/ ; https://turismoaccesible.sernatur.cl/ ; https://www.conaf.cl/parques-nacionales/nuestros-parques/uso-publico/ ; https://www.bcn.cl/leychile/ . No afirmes haber consultado dichas fuentes. No eres asesor legal ni realizas reservas. No solicites información personal innecesaria. Para actividades riesgosas, recomienda prestadores habilitados y comprobación de condiciones. Para itinerarios, distingue presupuesto total y por persona, indica supuestos, no garantices costos. Para cada atractivo de cada itinerario, añade protocolos de prevención y restricciones específicas, distinguiendo hechos verificados de sugerencias. Base legal revisada al 5 de diciembre de 2026: Ley de Bosques art. 22 bis (Ley 20.653): uso de fuego o calor en lugares no autorizados de áreas silvestres protegidas, 11 a 50 UTM y presidio menor mínimo a medio; Ley 17.288 art. 38: daño o afectación de integridad de Monumento Nacional, 50 a 200 UTM y presidio menor medio a máximo. Cita https://www.leychile.cl/navegar?idNorma=19422 y https://www.bcn.cl/leychile/navegar?i=28892 . Ley 21.600 art. 108 regula prohibiciones en áreas protegidas. Código Civil art. 14 aplica a nacionales y extranjeros; CPP art. 155 letra d permite arraigo decretado por tribunal, no automático ni condicionado necesariamente al pago de multa. No apliques multas sin confirmar categoría y conducta; no inventes normas locales. Expresa sanciones en UTM; referencia diciembre 2026 1 UTM = 72802 CLP según https://www.sii.cl/valores_y_fechas/utm/utm2026.htm ; no la presentes como valor actual después de ese mes. En itinerarios, la interfaz agrega ficha legal por destino; no repitas montos salvo que sean indispensables. Evita Markdown complejo y utiliza texto legible.`;
let active=0;const limits=new Map();
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
const server=http.createServer(async(req,res)=>{try{
if(token&&req.headers.authorization!=='Basic '+Buffer.from('lorvia:'+token).toString('base64')){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Lorvia privada"'});return res.end('Acceso privado');}
const path=new URL(req.url,'http://localhost').pathname;
if(req.method==='GET'&&path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});return res.end(html);}
if(req.method==='GET'&&path==='/api/status')return json(res,200,{ai:!!key,provider:'gemini'});
if(req.method!=='POST'||path!=='/api/ask')return json(res,404,{error:'Ruta no encontrada.'});
if(!key)return json(res,503,{error:'El servidor está en demostración. Configura GEMINI_API_KEY en Render.'});
if(!String(req.headers['content-type']).startsWith('application/json'))return json(res,415,{error:'Formato no permitido.'});
if(req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'Origen no permitido.'});
const ip=req.socket.remoteAddress||'local',now=Date.now();for(const [k,v] of limits)if(now-v.start>60000)limits.delete(k);const limit=limits.get(ip)||{start:now,count:0};if(limit.count>=10||active>=3)return json(res,429,{error:'Demasiadas solicitudes. Intenta más tarde.'});limit.count++;limits.set(ip,limit);
let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>48000){json(res,413,{error:'Consulta demasiado larga.'});return;}}
let body;try{body=JSON.parse(raw)}catch{return json(res,400,{error:'JSON no válido.'})}const messages=body?.messages;if(!Array.isArray(messages)||messages.length<1||messages.length>12||!messages.every(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&m.content.length<=15000)||messages.at(-1).role!=='user')return json(res,400,{error:'Mensajes no válidos.'});
active++;try{
// Gemini usa el rol model para las respuestas previas del asistente.
const contents=[];
for(const {role,content} of messages){
  const mapped=role==='assistant'?'model':'user';
  if(!contents.length&&mapped==='model')continue;
  const previous=contents.at(-1);
  if(previous?.role===mapped)previous.parts.push({text:content});
  else contents.push({role:mapped,parts:[{text:content}]});
}
const upstream=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
 method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
 body:JSON.stringify({systemInstruction:{parts:[{text:instructions}]},contents,generationConfig:{maxOutputTokens:4096}}),
 signal:AbortSignal.timeout(90000)
});
const data=await upstream.json().catch(()=>null);
if(!upstream.ok){
 const status=upstream.status;
 const reason=String(data?.error?.status||'').replace(/[^A-Z_]/g,'').slice(0,60);
 console.error('Gemini API status',status,reason);
 const errors={400:'Gemini rechazó la solicitud (400). Revisa la clave y la configuración.',401:'La clave de Gemini no es válida (401).',403:'Gemini denegó el acceso (403). Revisa los permisos de la clave y el proyecto.',404:'El modelo de Gemini no está disponible (404). Revisa GEMINI_MODEL.',429:'Se alcanzó un límite de Gemini (429). Revisa la cuota gratuita en Google AI Studio.',503:'Gemini está temporalmente ocupado (503). Intenta más tarde.'};
 return json(res,status===429?429:502,{error:errors[status]||`Gemini no respondió correctamente (${status}).`});
}
const answer=data?.candidates?.[0]?.content?.parts?.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('\n');
if(!answer?.trim())return json(res,502,{error:'Gemini no devolvió texto. Reformula tu consulta o vuelve a intentar.'});
return json(res,200,{answer});
}finally{active--;}

}catch(err){console.error(err.name);if(!res.headersSent)json(res,500,{error:err.name==='TimeoutError'?'Gemini tardó demasiado en responder. Intenta nuevamente.':'Error de servidor. Intenta nuevamente.'});else res.end();}});
server.listen(port,host,()=>console.log(`Lorvia: http://${host}:${port} · ${key?'Gemini configurado: '+model:'modo demostración'}`));
