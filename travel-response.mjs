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
    const available = new Set(places.map(place => place.id));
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
  const remaining = [...places].sort((a,b) =>
    Number(b.category === tripNorm(input.interest)) - Number(a.category === tripNorm(input.interest)));
  const byId = new Map(remaining.map(place => [place.id, place]));
  const ids = selection || remaining.slice(0,input.days).map(place => place.id);
  const warnings = [
    'Franjas sugeridas. Confirma horarios, disponibilidad y duración del trayecto antes de salir.',
    'Consulta cierres y alertas, y respeta la señalización y los protocolos locales.'
  ];
  if(input.budget===0) warnings.push('Presupuesto de $0: confirma opciones gratuitas antes de salir.');
  if (!places.length) warnings.unshift('Faltan atractivos con ubicación respaldada para este destino. Las actividades se muestran como ideas por confirmar.');
  const days = Array.from({length:input.days}, (_, index) => {
    const place = byId.get(ids[index]);
    return {number:index+1, activities:[
      {slot:'Mañana',category:place?.category || 'actividad',title:place?.title || 'Elegir una actividad local',
        commune:place?.commune || '',source:place?.source || '',
        note:place ? (place.tip || 'Consulta al administrador los horarios, cupos y condiciones de visita.') : 'Confirma una opción en la comuna y sus condiciones antes de reservar.',
        access:place?.access ? 'Referencia publicada: '+place.access+' Confirma las condiciones para la fecha de viaje.' : (input.access ? 'Accesibilidad por verificar con el recinto y en el trayecto.' : '')},
      {slot:'Almuerzo',category:'gastronomia',title:'Pausa para almorzar',note:input.budget===0?'Considera llevar comida y confirma dónde se permite consumirla.':'Revisa carta, precios y disponibilidad antes de elegir.'},
      {slot:'Tarde',category:'actividad',title:tripNorm(input.pace)==='relajado'?'Descanso cerca de la actividad principal':'Tiempo libre cerca de la actividad principal',note:tripNorm(input.pace)==='activo'?'Si queda tiempo, confirma una opción próxima y conserva margen para el regreso.':'Reserva margen para el regreso y para cambios de ruta.'}
    ]};
  });
  const daily = input.budget == null ? null : Math.floor(input.budget/input.days);
  return {destination:input.destination,people:input.people,budget:input.budget,daily,perPerson:daily == null ? null : Math.floor(daily/input.people),
    transport:'Comprueba rutas y tiempos con el punto de partida y la fecha de viaje. Se propone como máximo un atractivo identificado por día.',
    warnings,days};
}

export function itineraryText(plan) {
  const clp = n => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP'}).format(n);
  return [
    plan.destination || 'Itinerario preliminar',
    ...(plan.budget == null ? ['Presupuesto sin indicar.'] : ['Presupuesto total del grupo: '+clp(plan.budget),'Tope orientativo por día: '+clp(plan.daily)]),
    'Transporte: '+plan.transport,
    ...plan.warnings,
    ...plan.days.flatMap(day => ['','Día '+day.number,...day.activities.flatMap(activity => [
      activity.slot+': '+activity.title+(activity.commune?' · '+activity.commune:''),
      activity.note,activity.access,activity.source
    ].filter(Boolean))])
  ].join('\n');
}
