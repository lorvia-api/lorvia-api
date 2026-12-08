export function cleanAnswer(value) {
  let text = String(value ?? '').replace(/\r\n?/g, '\n');
  const entities = {lt:'<',gt:'>',amp:'&',quot:'"',apos:"'",nbsp:' '};
  for (let pass = 0; pass < 4; pass++) {
    text = text.replace(/&(#x[\da-f]+|#\d+|lt|gt|amp|quot|apos|nbsp);/gi, (match, code) => {
      if (code[0] !== '#') return entities[code.toLowerCase()];
      const number = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : '';
    });
  }
  text = text.replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/<(script|style|iframe|svg|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
    .replace(/<\/?(?:br|p|div|tr|li|h[1-6]|ul|ol|table)\b[^>]*>/gi, '\n')
    .replace(/<\/?(?:td|th)\b[^>]*>/gi, ' · ')
    .replace(/<\/?[a-z][^>\n]*(?:>|$)/gim, '')
    .replace(/^[ \t]*(?:\x60{3,}|~{3,})[^\n]*$/gm, '')
    .replace(/!?\[([^\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '$1')
    .replace(/!?\[([^\]\n]*)\]\[[^\]\n]*\]/g, '$1')
    .replace(/^[ \t]*\[[^\]\n]+\]:[ \t]+\S+.*$/gm, '')
    .replace(/^[ \t]*[| :\t-]*-{2,}[| :\t-]*$/gm, '')
    .replace(/^[ \t]*(?:>[ \t]*)+/gm, '')
    .replace(/^[ \t]*#{1,6}[ \t]*/gm, '')
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?=\S)/gm, '• ')
    .replace(/^[ \t]*[|·]+|[|·]+[ \t]*$/gm, '')
    .replace(/[ \t]*(?:\|| · )[ \t]*/g, ' · ')
    .replace(/[_~]{2,}|[*\x60]|\\(?=[\[\]#_~])/g, '')
    .replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, '$1')
    .replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

export const tripNorm = value => String(value ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');

export function tripRequest(latest, kind, form, recent=[]) {
  if (kind === 'trip') {
    const old = latest.match(/(?:itinerario[^\n]{0,120}? de )(\d+) días en (.+?), Chile, para (\d+) personas, presupuesto total (\d+) CLP, interés ([^,]+), ritmo ([^,]+), preferencias: ([^\n]*?)(?=\. Fecha|\. Distingue|$)/i);
    if (!form && old) form = {days:+old[1],destination:old[2],people:+old[3],budget:+old[4],interest:old[5],pace:old[6],access:old[7]};
    if (!form || typeof form.destination !== 'string' || !form.destination.trim() || form.destination.length > 160) return null;
    if (![form.days,form.people,form.budget].every(Number.isSafeInteger) || form.days < 1 || form.days > 21 || form.people < 1 || form.people > 40 || form.budget < 0 || form.budget > 1e9) return null;
    const field = key => typeof form[key] === 'string' ? form[key].trim().slice(0,180) : '';
    return {destination:field('destination'),days:form.days,people:form.people,budget:form.budget,interest:field('interest'),pace:field('pace'),access:field('access'),mode:field('mode'),origin:field('origin'),startDate:field('startDate'),essentialAccess:form.essentialAccess===true};
  }
  return conversationalTrip(latest,recent);
}

export function conversationalTrip(latest,recent=[]) {
  const numberWords={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,veinte:20};
  const hundreds={cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900};
  const tens={veinte:20,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
  function spokenNumber(value){
    const groups=value.trim().split(/\s+/);
    let total=0,group=0,found=false;
    for(const word of groups){
      if(word==='y')continue;
      if(word==='mil'){total+=(group||1)*1000;group=0;found=true;continue;}
      const n=numberWords[word]??hundreds[word]??tens[word]??(/^\d+$/.test(word)?Number(word):NaN);
      if(!Number.isFinite(n))return null;
      group+=n;found=true;
    }
    return found?total+group:null;
  }
  const intent=q=>/\b(?:itinerario|itinerary|roteiro|itineraire|plan de viaje|travel plan|organiza(?:me)? (?:un |mi )?viaje|planifica(?:me)? (?:un |mi )?viaje|viaje de \S+ dias|viaj(?:e|ar) a)\b/.test(q);
  const command=q=>/\b(?:quiero|haz(?:me)?|arma(?:me)?|dame|necesito|organiza(?:me)?|planifica(?:me)?|sugiere|crea|prepara|disena|make|build|create|give|prepare|propose)\b/.test(q)||/^(?:un |an |um )?(?:itinerario|itinerary|roteiro|itineraire)\b/.test(q);
  const revise=q=>/\b(?:cambia|ajusta|reduce|aumenta|agrega|anade|quita|modifica|actualiza|recalcula|somos|en vez de)\b/.test(q)&&
    /\b(?:dias?|personas?|viajeros?|presupuesto|pesos|clp|silla de ruedas|auto|transporte|itinerario|destino)\b/.test(q);
  const turns=[...recent,latest].slice(-10).map(text=>String(text).normalize('NFC'));
  let trip=null;
  for(const text of turns){
    const q=tripNorm(text);
    const plan=intent(q)&&command(q);
    if(!plan&&!(trip&&(revise(q)||(!trip.destination&&/^[\p{L}][\p{L} -]{1,55}[.!?]?$/u.test(text)))))continue;
    const amount=text.match(/(?:\$\s*(\d+(?:[.,\s]\d{3})*)|(\d+(?:[.,\s]\d{3})*)\s*(?:CLP|pesos)\b)/i);
    const spoken=q.match(/\b((?:(?:\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|mil|y)\s+){1,6})pesos\b/);
    const budget=amount?Number((amount[1]||amount[2]).replace(/[.,\s]/g,'')):spoken?spokenNumber(spoken[1]):null;
    const days=spokenNumber(q.match(/\b(\d+|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte)\s+(?:dias?|days?|jours?)\b/)?.[1]||'');
    const people=spokenNumber(q.match(/\b(\d+|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(?:personas?|viajeros?|people|pessoas?|personnes?)\b/)?.[1]||'');
    let destination=text.match(/\b(?:en|hacia|a|in|em)\s+([\p{L}][\p{L} -]*?)(?=\s+(?:con|sin|de \d|por|para|durante|y (?:tengo|quiero|necesito)|with|for)\b|[,?.!\n$]|\s+\d|$)/iu)?.[1];
    if(destination&&/^(?:vez|silla|auto|micro|transporte|pie|bicicleta|alojamiento|ese|esta)\b/.test(tripNorm(destination)))destination=null;
    if(!destination&&trip&&!trip.destination&&!plan&&!revise(q))destination=text.replace(/[.!?]$/,'');
    const accessMatch=q.match(/silla de ruedas|movilidad reducida|sin escalones|bano accesible|wheelchair|discapacidad|braille/);
    const mode=/\b(?:sin auto|transporte publico|en micro|en bus)\b/.test(q)?'publico':/\b(?:en auto|vehiculo propio)\b/.test(q)?'auto':/\ba pie\b/.test(q)?'pie':/\bbicicleta\b/.test(q)?'bici':'';
    trip={destination:destination?.trim().slice(0,160)||trip?.destination||'',days:days>=1&&days<=21?days:trip?.days||1,
      people:people>=1&&people<=40?people:trip?.people||1,budget:budget!=null&&budget<=1e9?budget:trip?.budget??null,
      interest:q.match(/\b(gastronomia|patrimonio|naturaleza|aventura|descanso|familia)\b/)?.[0]||trip?.interest||'',
      pace:'',access:accessMatch?text.slice(0,180):trip?.access||'',mode:mode||trip?.mode||'',origin:'',
      startDate:text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]||trip?.startDate||'',essentialAccess:/indispensable|solo (?:lugares|actividades) accesibles/.test(q)||trip?.essentialAccess===true};
    if(text===latest)return trip;
  }
  return null;
}

export function scopedPlaces(destination, catalog) {
  const names = tripNorm(destination).replace(/(?:,\s*|\s+)chile$/,'').split(/\s*(?:,|;|\/|\s+y\s+|\s+e\s+|\s+and\s+)\s*/).filter(Boolean);
  return catalog.filter(place =>
    names.some(name => name === tripNorm(place.title) || place.aliases?.includes(name) ||
      name === tripNorm(place.locality) || (!place.locality && place.commune.split(' / ').some(commune => name === tripNorm(commune))) || (place.locality && name === tripNorm(place.commune))));
}

export function readSelection(raw, input, places) {
  try {
    const parsed = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''));
    const available = new Set(places.filter(place=>!['comida','alojamiento'].includes(place.category)).map(place => place.id));
    const used = new Set();
    if (!Array.isArray(parsed.days) || parsed.days.length !== input.days) return null;
    for (const id of parsed.days) {
      if (id === null) continue;
      if (!available.has(id) || used.has(id)) return null;
      used.add(id);
    }
    return used.size || !places.length ? parsed.days : null;
  } catch { return null; }
}

export function buildItinerary(input, places, selection, timing) {
  const rank = {confirmed:3,partial:2,unknown:1,unavailable:0};
  const labels = {confirmed:'Confirmada para lo solicitado',partial:'Parcial',unavailable:'No accesible para lo solicitado',unknown:'Sin información suficiente'};
  const priorities = new Map((selection || []).filter(Boolean).map((id,index)=>[id,index]));
  const accessOf = place => place.accessState || 'unknown';
  const score = place =>
    (input.access ? rank[accessOf(place)]*20 : 0) +
    (place.partner ? 15 : 0) + (place.category===tripNorm(input.interest) ? 6 : 0) +
    (priorities.has(place.id) ? 3 : 0) + (place.sector==='Centro' ? 14 : 0) + (place.cost ? 5 : 0) -
    (input.mode==='pie' && place.sector!=='Centro' ? 10 : 0);
  const ranked = [...places].sort((a,b)=>(timing?.cheaper ? (a.cost?.total??Infinity)-(b.cost?.total??Infinity) : 0) || score(b)-score(a) || (priorities.get(a.id)??99)-(priorities.get(b.id)??99));
  const eligible = ranked.filter(place=>input.essentialAccess ? accessOf(place)==='confirmed' : (!input.access || accessOf(place)!=='unavailable'));
  const sights = eligible.filter(place=>!['comida','alojamiento'].includes(place.category));
  const lodging=input.days>1?eligible.find(place=>place.category==='alojamiento'):null;
  const meals = input.budget===0 ? [] : eligible.filter(place=>place.category==='comida');
  const activity = (place,slot) => ({
    slot,title:place.title,category:place.category==='comida'?'gastronomia':place.category,
    commune:[place.locality,place.commune].filter(Boolean).join(' · '),source:place.source,address:place.address,sector:place.sector,cost:place.cost,
    evidence:place.evidence,declaredHours:place.declaredHours,publishedOffers:place.publishedOffers,note:place.tip || 'Verifica horario, disponibilidad y condiciones directamente.',
    access:labels[accessOf(place)]+(place.access?' · '+place.access:'')+(accessOf(place)==='unknown'?' · Verifica el acceso antes de visitar.':'')
  });
  const days = [];
  const warnings = [
    'Las horas de las tarjetas son sugeridas. Verifica horarios de apertura, tarifas y tiempo de trayecto antes de salir.'
  ];
  const groups = place => place.sector && place.commune+' '+place.sector;
  const available = [...sights];
  const used=new Set();
  const keyFor=place=>place.complex||place.id;
  const valid=(place,date,slot)=>!used.has(keyFor(place))&&timing?.availableSlots(place.evidence,date,slot)?.state!=='closed';
  const scheduled=(place,date,slot,label)=>{
    const opening=timing?.availableSlots(place.evidence,date,slot);
    const time=opening?.state==='open'?opening.start:slot[0];
    const item=activity(place,time+' · '+label);
    if(opening?.state==='open')item.visitEnd=opening.end;
    if(opening?.appointment)item.appointment=true;
    if(opening?.state!=='open')item.schedulePending=true;
    used.add(keyFor(place));
    return item;
  };
  const availableMeals = [...meals];
  // A distinct main visit per day takes priority over filling a second slot.
  const morning=['10:00','12:15'], lunch=['13:00','14:45'], afternoon=['15:30','18:00'];
  for(let index=0;index<input.days;index++){
    const date=timing?.visitDate(input.startDate,index);
    let mainIndex=available.findIndex(place=>valid(place,date,morning)&&(!date||timing?.availableSlots(place.evidence,date,morning)?.state==='open'));
    if(mainIndex<0)mainIndex=available.findIndex(place=>valid(place,date,morning));
    if(mainIndex<0)continue;
    const main=available.splice(mainIndex,1)[0],group=groups(main);
    const day={number:index+1,date,activities:[scheduled(main,date,morning,'Visita sugerida')]};
    const mealIndex=availableMeals.findIndex(place=>valid(place,date,lunch)&&(groups(place)===group || (place.partner && place.commune===main.commune && group===main.commune+' Centro')));
    if(mealIndex>=0)day.activities.push(scheduled(availableMeals.splice(mealIndex,1)[0],date,lunch,'Almuerzo sugerido'));
    let hasAfternoon=false;
    if(group&&tripNorm(input.pace)!=='relajado'){
      const extraIndex=available.length>input.days-index-1?available.findIndex(place=>groups(place)===group&&valid(place,date,afternoon)):-1;
      if(extraIndex>=0){day.activities.push(scheduled(available.splice(extraIndex,1)[0],date,afternoon,'Visita sugerida'));hasAfternoon=true;}
    }
    const missing=[];
    if(input.budget!==0&&mealIndex<0)missing.push('local gastronómico con ubicación documentada en el sector de esta visita');
    if(day.activities.some(item=>item.schedulePending))missing.push('horario de las paradas señaladas');
    if(!hasAfternoon&&tripNorm(input.pace)!=='relajado')missing.push('tiempo de conexión o una segunda visita del mismo sector');
    if(missing.length)day.missing='Pendiente de confirmar: '+missing.join(' y ')+'.';
    days.push(day);
  }
  const partial=days.length<input.days||days.some(day=>day.missing);
  if(days.length<input.days)warnings.push('Hay visitas respaldadas para '+days.length+' de '+input.days+' días. Faltan atractivos verificables para completar el resto.');
  if(input.budget===0)warnings.push('Con un presupuesto de $0, comprueba gratuidad, transporte y dónde se permite consumir alimentos propios.');
  if(input.access&&ranked.some(place=>accessOf(place)==='unavailable'))warnings.push('Las opciones con barreras documentadas para tu solicitud se muestran solo como referencia.');
  const alternatives=[...available,...availableMeals,...ranked.filter(place=>input.essentialAccess?accessOf(place)!=='confirmed':input.access&&accessOf(place)==='unavailable')].filter((place,index,list)=>!used.has(keyFor(place))&&list.findIndex(candidate=>keyFor(candidate)===keyFor(place))===index).slice(0,5)
    .map(place=>activity(place,'Alternativa · horario por definir'));
  const daily=input.budget==null?null:Math.floor(input.budget/input.days);
  const weights=input.days>1?[30,20,15,35]:[50,30,20,0];
  const allocation=[];
  if(input.budget!=null){
    let allocated=0;
    const names=['Alimentación','Transporte','Entradas','Alojamiento'];
    for(const [i,weight] of weights.entries()){
      if(!weight)continue;
      const amount=weights.slice(i+1).some(Boolean)?Math.floor(input.budget*weight/100):input.budget-allocated;
      allocation.push({label:names[i],amount});
      allocated+=amount;
    }
  }
  return {destination:input.destination,people:input.people,budget:input.budget,daily,perPerson:daily==null?null:Math.floor(daily/input.people),
    transport:'Verifica el trayecto, el medio elegido y el tiempo entre paradas. Las actividades se agrupan por sector cuando hay ubicación documentada.',
    warnings,days,alternatives,allocation,status:days.length===0?'insufficient':partial?'partial':'complete',lodging:lodging?activity(lodging,'Alojamiento · por confirmar'):null,
    nights:Math.max(0,input.days-1)};
}

export function itineraryText(plan) {
  const clp = n => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP'}).format(n);
  return [
    plan.destination || 'Itinerario preliminar',
    ...(plan.budget == null ? ['Presupuesto sin indicar.'] : ['Presupuesto total del grupo: '+clp(plan.budget),'Tope orientativo por día: '+clp(plan.daily)]),
    ...(plan.allocation||[]).map(item=>item.label+' · reserva orientativa '+clp(item.amount)),
    ...(plan.finance?['Costos documentados: '+clp(plan.finance.subtotal),'Costo documentado por persona: '+clp(plan.finance.perPerson),...(plan.finance.reserve==null?[]:['Reserva para imprevistos: '+clp(plan.finance.reserve),'Saldo provisional: '+clp(plan.finance.balance)]),'Costos pendientes: '+plan.finance.unknown.join(', ')]:[]),
    'Transporte: '+plan.transport,
    ...plan.warnings,
    ...plan.days.flatMap(day => ['','Día '+day.number+(day.date?' · '+day.date:''),...(plan.finance?['Costo documentado del día: '+clp(day.knownTotal)]:[]),day.missing||'',...day.activities.flatMap(activity => [
      activity.slot+': '+activity.title+(activity.commune?' · '+activity.commune:''),
      activity.note,activity.address,activity.sector,activity.access,activity.source,activity.evidence?.source,
      activity.evidence?.officialHours?'Horario publicado: '+activity.evidence.officialHours+' · '+activity.evidence.checked:activity.declaredHours||'Horario oficial por confirmar',
      activity.appointment?'Requiere coordinación previa.':'',activity.schedulePending?'Franja sujeta a confirmación.':'',activity.evidence?.conflict,activity.evidence?.tariffSource,
      activity.cost?'Precio '+activity.cost.type+': '+clp(activity.cost.amount)+' · grupo '+clp(activity.cost.total)+' · '+activity.cost.label+' · '+activity.cost.checked:'Tarifa por confirmar',activity.cost?.source,
      ...(activity.publishedOffers||[]).slice(0,3).map(rate=>rate.label+' · '+clp(rate.amount)+' · '+rate.unit+' · vigencia '+rate.validUntil+' · '+(rate.conditions||''))
    ].filter(Boolean))]),
    ...(plan.lodging?['Alojamiento sugerido: '+plan.lodging.title+' · '+plan.lodging.commune+' · '+plan.lodging.access+' · '+plan.lodging.source]:[]),
    ...(plan.alternatives||[]).map(item=>'Alternativa: '+item.title+' · '+item.commune+' · '+item.access+' · '+item.source)
  ].join('\n');
}
