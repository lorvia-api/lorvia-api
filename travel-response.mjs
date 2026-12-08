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

export function tripRequest(latest, kind, form) {
  if (kind === 'trip') {
    const old = latest.match(/(?:itinerario[^\n]{0,120}? de )(\d+) días en (.+?), Chile, para (\d+) personas, presupuesto total (\d+) CLP, interés ([^,]+), ritmo ([^,]+), preferencias: ([^\n]*?)(?=\. Fecha|\. Distingue|$)/i);
    if (!form && old) form = {days:+old[1],destination:old[2],people:+old[3],budget:+old[4],interest:old[5],pace:old[6],access:old[7]};
    if (!form || typeof form.destination !== 'string' || !form.destination.trim() || form.destination.length > 160) return null;
    if (![form.days,form.people,form.budget].every(Number.isSafeInteger) || form.days < 1 || form.days > 21 || form.people < 1 || form.people > 40 || form.budget < 0 || form.budget > 1e9) return null;
    const field = key => typeof form[key] === 'string' ? form[key].trim().slice(0,180) : '';
    return {destination:field('destination'),days:form.days,people:form.people,budget:form.budget,interest:field('interest'),pace:field('pace'),access:field('access'),mode:field('mode'),origin:field('origin')};
  }
  const query = tripNorm(latest);
  if (!/\b(itinerario|itinerary|roteiro|itineraire|plan de viaje|travel plan)\b/.test(query) ||
      !/\b(arma|crea|dame|disena|genera|prepara|planifica|haz|sugiere|quiero|necesito|recomienda|propone|make|build|create|give|suggest|prepare|monte|crie|faca|propose|fais)\b|^(?:un |an |um )?(?:itinerario|itinerary|roteiro|itineraire)\b/.test(query)) return null;
  const destination = latest.match(/\b(?:en|para|por|in|for|em|a|à)\s+([^,?.!\n]+?)(?=\s+(?:de \d|por \d|for \d|con |with |com |avec |sin |presupuesto|budget|para \d)|[,?.!\n]|$)/i)?.[1];
  const days = Number(query.match(/\b(\d+)\s*(?:dias?|days?|jours?)\b/)?.[1] || 1);
  const people = Number(query.match(/\b(\d+)\s*(?:personas?|viajeros?|people|pessoas?|personnes?)\b/)?.[1] || 1);
  const money = latest.match(/(?:\$\s*([\d.,]+)|([\d.,]+)\s*(?:CLP|pesos)\b)/i);
  const budget = money ? Number((money[1] || money[2]).replace(/[.,]/g,'')) : null;
  return {destination:destination?.trim().slice(0,160) || '',days:Math.min(21,days)||1,people:Math.min(40,people)||1,budget:budget <= 1e9 ? budget : null,interest:query.match(/\b(gastronomia|patrimonio|naturaleza|aventura|descanso|familia)\b/)?.[0] || '',pace:'',access:/accesib|silla de ruedas|movilidad reducida|wheelchair|discapacidad/.test(query) ? 'Preferencias de accesibilidad indicadas en la consulta' : '',mode:'',origin:''};
}

export function scopedPlaces(destination, catalog) {
  const names = tripNorm(destination).replace(/(?:,\s*|\s+)chile$/,'').split(/\s*(?:,|;|\/|\s+y\s+|\s+e\s+|\s+and\s+)\s*/).filter(Boolean);
  return catalog.filter(place =>
    names.some(name => name === tripNorm(place.title) || place.aliases?.includes(name) ||
      place.commune.split(' / ').some(commune => name === tripNorm(commune))));
}

export function readSelection(raw, input, places) {
  try {
    const parsed = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''));
    const available = new Set(places.filter(place=>place.category!=='comida').map(place => place.id));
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

export function buildItinerary(input, places, selection) {
  const rank = {confirmed:3,partial:2,unknown:1,unavailable:0};
  const labels = {confirmed:'Confirmada para lo solicitado',partial:'Parcial',unavailable:'No accesible para lo solicitado',unknown:'Sin información suficiente'};
  const priorities = new Map((selection || []).filter(Boolean).map((id,index)=>[id,index]));
  const accessOf = place => place.accessState || 'unknown';
  const score = place =>
    (input.access ? rank[accessOf(place)]*20 : 0) +
    (place.partner ? 15 : 0) + (place.category===tripNorm(input.interest) ? 6 : 0) +
    (priorities.has(place.id) ? 3 : 0) + (place.sector==='Centro' ? 4 : 0) -
    (input.mode==='pie' && place.sector!=='Centro' ? 10 : 0);
  const ranked = [...places].sort((a,b)=>score(b)-score(a) || (priorities.get(a.id)??99)-(priorities.get(b.id)??99));
  const eligible = ranked.filter(place=>!input.access || accessOf(place)!=='unavailable');
  const sights = eligible.filter(place=>place.category!=='comida');
  const meals = input.budget===0 ? [] : eligible.filter(place=>place.category==='comida');
  const activity = (place,slot) => ({
    slot,title:place.title,category:place.category==='comida'?'gastronomia':place.category,
    commune:place.commune,source:place.source,note:place.tip || 'Verifica horario, disponibilidad y condiciones directamente.',
    access:labels[accessOf(place)]+(place.access?' · '+place.access:'')+(accessOf(place)==='unknown'?' · Verifica el acceso antes de visitar.':'')
  });
  const days = [];
  const warnings = [
    'Las horas de las tarjetas son sugeridas. Verifica horarios de apertura, tarifas y tiempo de trayecto antes de salir.'
  ];
  const groups = place => place.sector && place.commune+' '+place.sector;
  const available = [...sights];
  const availableMeals = [...meals];
  // A distinct main visit per day takes priority over filling a second slot.
  const mainVisits = available.splice(0,input.days);
  for(let index=0;index<mainVisits.length;index++){
    const main=mainVisits[index], group=groups(main);
    const day={number:index+1,activities:[activity(main,'10:00 · Visita sugerida')]};
    const mealIndex=availableMeals.findIndex(place=>groups(place)===group || (place.partner && place.commune===main.commune && group===main.commune+' Centro'));
    if(mealIndex>=0)day.activities.push(activity(availableMeals.splice(mealIndex,1)[0],'13:00 · Almuerzo sugerido'));
    let hasAfternoon=false;
    if(group&&tripNorm(input.pace)!=='relajado'){
      const extraIndex=available.findIndex(place=>groups(place)===group);
      if(extraIndex>=0){day.activities.push(activity(available.splice(extraIndex,1)[0],'15:30 · Visita sugerida'));hasAfternoon=true;}
    }
    const missing=[];
    if(input.budget!==0&&mealIndex<0)missing.push('local gastronómico con ubicación documentada en el sector de esta visita');
    if(!hasAfternoon&&tripNorm(input.pace)!=='relajado')missing.push('tiempo de conexión o una segunda visita del mismo sector');
    if(missing.length)day.missing='Pendiente de confirmar: '+missing.join(' y ')+'.';
    days.push(day);
  }
  const partial=days.length<input.days||days.some(day=>day.missing);
  if(days.length<input.days)warnings.push('Hay visitas respaldadas para '+days.length+' de '+input.days+' días. Faltan atractivos verificables para completar el resto.');
  if(input.budget===0)warnings.push('Con un presupuesto de $0, comprueba gratuidad, transporte y dónde se permite consumir alimentos propios.');
  if(input.access&&ranked.some(place=>accessOf(place)==='unavailable'))warnings.push('Las opciones con barreras documentadas para tu solicitud se muestran solo como referencia.');
  const alternatives=[...available,...availableMeals,...ranked.filter(place=>input.access&&accessOf(place)==='unavailable')].slice(0,5)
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
    warnings,days,alternatives,allocation,status:days.length===0?'insufficient':partial?'partial':'complete',
    nights:Math.max(0,input.days-1)};
}

export function itineraryText(plan) {
  const clp = n => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP'}).format(n);
  return [
    plan.destination || 'Itinerario preliminar',
    ...(plan.budget == null ? ['Presupuesto sin indicar.'] : ['Presupuesto total del grupo: '+clp(plan.budget),'Tope orientativo por día: '+clp(plan.daily)]),
    ...(plan.allocation||[]).map(item=>item.label+' · reserva orientativa '+clp(item.amount)),
    'Transporte: '+plan.transport,
    ...plan.warnings,
    ...plan.days.flatMap(day => ['','Día '+day.number,day.missing||'',...day.activities.flatMap(activity => [
      activity.slot+': '+activity.title+(activity.commune?' · '+activity.commune:''),
      activity.note,activity.access,activity.source
    ].filter(Boolean))]),
    ...(plan.alternatives||[]).map(item=>'Alternativa: '+item.title+' · '+item.commune+' · '+item.access+' · '+item.source)
  ].join('\n');
}
