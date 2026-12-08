function responseNode(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderResponse(container, value) {
  const clean = cleanAnswer(value);
  let list;
  for (const line of clean.split('\n')) {
    if (!line.trim()) { list = null; continue; }
    const bullet = line.startsWith('• ');
    if (bullet && !list) {
      list = responseNode('ul');
      container.append(list);
    }
    if (!bullet) list = null;
    const row = responseNode(bullet ? 'li' : 'p');
    const text = bullet ? line.slice(2) : line;
    let end = 0;
    for (const match of text.matchAll(/https?:\/\/[^\s<>"·]+/gi)) {
      const label = match[0].replace(/[.,;:!?)]+$/, '');
      row.append(document.createTextNode(text.slice(end,match.index)));
      let url;
      try { url = new URL(label); } catch {}
      if (url && ['https:','http:'].includes(url.protocol) && !url.username && !url.password) {
        const link = responseNode('a',label);
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        row.append(link);
      } else row.append(document.createTextNode(label));
      end = match.index + label.length;
    }
    row.append(document.createTextNode(text.slice(end)));
    (list || container).append(row);
  }
}

function renderItinerary(container, plan, extras) {
  const iconText = (icon, label) => {
    const span = responseNode('span', '', 'lv-response-label');
    const glyph = responseNode('span',icon);
    glyph.setAttribute('aria-hidden','true');
    span.append(glyph,document.createTextNode(label));
    return span;
  };
  const page = responseNode('div','','lv-itinerary');
  page.append(responseNode('h3',cleanAnswer(plan.destination) || 'Itinerario preliminar'));
  const summary = responseNode('section','','lv-trip-summary');
  const budget = responseNode('div','','lv-trip-budget');
  budget.append(iconText('◇','Presupuesto'),
    responseNode('p', plan.budget == null ? 'Presupuesto sin indicar' : money(plan.budget)+' en total para '+plan.people+' personas'),
    responseNode('p', plan.daily == null ? '' : 'Tope orientativo: '+money(plan.daily)+' por día para el grupo · '+money(plan.perPerson)+' por persona al día. Tarifas por confirmar.'));
  if (plan.allocation?.length) {
    const items=responseNode('ul');
    for(const item of plan.allocation) items.append(responseNode('li',item.label+' · '+money(item.amount)));
    budget.append(responseNode('p','Distribución orientativa del fondo. No representa tarifas ni reservas.'+(plan.nights?' Alojamiento: '+plan.nights+' noches estimadas.':'')),items);
  }
  const mobility = responseNode('div','','lv-trip-budget');
  mobility.append(iconText('↗','Transporte'),responseNode('p',cleanAnswer(plan.transport)));
  summary.append(budget,mobility);
  page.append(summary);
  const warning = responseNode('aside','','lv-trip-warning');
  warning.append(iconText('!','Antes de viajar'));
  const checks = responseNode('ul');
  for (const item of plan.warnings) checks.append(responseNode('li',cleanAnswer(item)));
  if(plan.status==='partial') warning.append(responseNode('p','Propuesta parcial'));
  if(plan.status==='insufficient') warning.append(responseNode('p','No hay visitas verificables suficientes para programar este destino.'));
  warning.append(checks);
  page.append(warning);
  const days = responseNode('div','','lv-trip-days');
  for (const day of plan.days) {
    const card = responseNode('article','','lv-trip-day');
    card.append(responseNode('h4','Día '+day.number));
    for (const activity of day.activities) {
      const item = responseNode('section','','lv-trip-activity');
      item.append(iconText(activity.category === 'gastronomia'?'♨':'◷',cleanAnswer(activity.slot)),
        responseNode('h5',cleanAnswer(activity.title)));
      if (activity.commune) item.append(responseNode('p',cleanAnswer(activity.commune),'lv-trip-commune'));
      item.append(responseNode('p',cleanAnswer(activity.note)));
      if (activity.access) {
        const note = responseNode('p','','lv-trip-access');
        note.append(iconText('♿','Accesibilidad'),document.createTextNode(' '+cleanAnswer(activity.access)));
        item.append(note);
      }
      if (activity.source) {
        let source;
        try { source = new URL(activity.source); } catch {}
        if (source?.protocol === 'https:') {
          const link = responseNode('a','Consultar fuente ↗');
          link.href = source.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          item.append(link);
        }
      }
      card.append(item);
    }
    if(day.missing) card.append(responseNode('p',day.missing,'lv-trip-access'));
    days.append(card);
  }
  page.append(days);
  if(plan.alternatives?.length){
    const options=responseNode('section','','lv-trip-references');
    options.append(responseNode('h4','Alternativas concretas'));
    for(const item of plan.alternatives)renderResponse(options, item.title+' · '+item.commune+'\n'+item.note+'\nAccesibilidad: '+item.access+'\n'+item.source);
    page.append(options);
  }
  if (extras) {
    const details = responseNode('section','','lv-trip-references');
    renderResponse(details, extras);
    page.append(details);
  }
  container.append(page);
}