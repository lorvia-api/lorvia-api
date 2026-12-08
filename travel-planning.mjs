import {publishedTravelFacts} from './travel-catalog.mjs';

const freshness=24*60*60*1000;
const checked='2026-12-08';
const memo=new Map();
const weekdays=['dom','lun','mar','mié','jue','vie','sáb'];
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
const stringTime=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

function easter(year){
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
  const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30;
  const i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const n=h+l-7*m+114;
  return Date.UTC(year,Math.floor(n/31)-1,n%31+1);
}

export function availableSlots(details, date, slot, duration=45){
  if(!details?.windows?.length) return {state:'unknown'};
  if(!date) return {state:'undated'};
  const instance=new Date(date+'T00:00:00Z');
  const holiday=((instance.getTime()-easter(instance.getUTCFullYear()))/86400000);
  if(details.closures?.includes(date.slice(5))||details.holy?.includes(holiday))return {state:'closed'};
  const [start,end]=slot;
  for(const window of details.windows){
    if(!window.days.includes(instance.getUTCDay()))continue;
    const suggested=Math.max(minutes(start),minutes(window.from));
    if(suggested+duration<=Math.min(minutes(end),minutes(window.to))){
      return {state:'open',start:stringTime(suggested),end:stringTime(suggested+duration),appointment:!!details.appointment};
    }
  }
  return {state:'closed'};
}

export function visitDate(start, index){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return '';
  const value=new Date(start+'T00:00:00Z');
  if(!Number.isFinite(+value)||value.toISOString().slice(0,10)!==start)return '';
  value.setUTCDate(value.getUTCDate()+index);
  return value.toISOString().slice(0,10);
}

export function bookingCost(tariff,group,nights=1){
  if(!tariff||!Number.isSafeInteger(tariff.amount)||tariff.amount<0)return null;
  const units={person:group,group:1,night:nights,person_night:group*nights};
  if(!Object.hasOwn(units,tariff.unit||'person'))return null;
  const total=tariff.amount*units[tariff.unit||'person'];
  return Number.isSafeInteger(total)?{...tariff,total}:null;
}

export function summarizeBudget(days,input){
  const reserve=input.budget==null?null:Math.floor(input.budget/10);
  const categories={Alimentación:0,Alojamiento:0,Transporte:0,Entradas:0,Actividades:0,Adicionales:0};
  const unknown=new Set(['Adicionales']);
  if(input.mode!=='pie'||input.origin)unknown.add('Transporte');
  if(input.days>1)unknown.add('Alojamiento');
  let subtotal=0;
  for(const day of days){
    day.knownTotal=0;
    day.unknownCosts=0;
    for(const item of day.activities){
      const category=item.category==='gastronomia'?'Alimentación':item.category==='aventura'?'Actividades':'Entradas';
      if(item.cost==null){unknown.add(category);day.unknownCosts++;continue;}
      day.knownTotal+=item.cost.total;
      categories[category]+=item.cost.total;
    }
    subtotal+=day.knownTotal;
    if(input.budget!==0&&!day.activities.some(item=>item.category==='gastronomia'))unknown.add('Alimentación');
  }
  const balance=input.budget==null?null:input.budget-subtotal-reserve;
  return {categories,subtotal,reserve,balance,perPerson:subtotal/input.people,
    unknown:[...unknown],status:balance<0?'exceeded':unknown.size||days.length<input.days?'partial':'within'};
}

function hoursLabel(facts){
  return facts?.windows?.map(w=>w.days.map(day=>weekdays[day]).join(', ')+' '+w.from+'–'+w.to).join(' · ')||'';
}

export async function investigate(places, getSource, input) {
  const scheduledSources=new Set();
  return Promise.all(places.map(async place=>{
    const facts=publishedTravelFacts[place.id]||(place.registry?{pages:[place.source],registry:true}:null);
    const urls=[...new Set([...(facts?.pages||[]),place.source])].filter(Boolean).slice(0,3);
    const cacheKey=urls.join('|');
    let entry=memo.get(cacheKey);
    if(!entry||Date.now()-entry.at>freshness){
      if(memo.size>=256)memo.delete(memo.keys().next().value);
      const pending=Promise.allSettled(urls.map(url=>{
        if(!scheduledSources.has(url)&&scheduledSources.size>=18)return null;
        scheduledSources.add(url);
        return getSource(place.title,url);
      }));
      entry={at:Date.now(),pending};
      memo.set(cacheKey,entry);
    }
    const results=await entry.pending;
    const snapshots=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
    if(!snapshots.length&&Date.now()-entry.at>600000)memo.delete(cacheKey);
    const registry=snapshots.find(page=>page.url===facts?.pages?.[0]&&facts.registry);
    const registryFee=registry?.text.match(/valor entrada\s*(?:ingreso\s+)?(?:gratuito|entrada liberada)\b/i);
    let tariff=place.tariff || facts?.price;
    if(place.id==='pu-focaccia'){
      const menu=snapshots.find(page=>page.url==='https://focacciapucon.cl/landing/');
      const dish=menu?.text.match(/risottos.{0,400}?De Setas.{0,100}?([1-9]\d{0,2}\.\d{3})/i);
      if(dish)tariff={amount:Number(dish[1].replace('.','')),source:menu.url,checked:menu.date,type:'referencial',label:'Risotto de setas de la carta · uno por persona'};
    }
    if(registryFee&&!facts?.conflict&&(!facts?.price||facts.price.amount===0))tariff={amount:0,source:registry.url,checked:registry.date,type:'oficial',label:'Ingreso gratuito publicado'};
    const registryHours=registry?.text.match(/horario de visita\s+(.{4,360}?)(?=valor entrada|fechas de cierre|contactar)/i)?.[1];
    const changedSchedule=registryHours&&facts?.windows?.some(window=>[window.from,window.to].some(time=>!registryHours.includes(time.replace(/^0/,''))));
    const evidence={
      checked:registry?.date||checked,readSources:snapshots.map(({url,date})=>({url,date})),
      source:registry?.url||facts?.pages?.[0]||place.source,
      officialHours:hoursLabel(facts)||registryHours||'',conflict:facts?.conflict,tariffSource:facts?.tariffSource,
      ...(facts||{}),...(changedSchedule?{windows:[],officialHours:registryHours,conflict:'El horario publicado cambió. Confirma el nuevo detalle antes de fijar la visita.'}:{})
    };
    return {...place,evidence,cost:bookingCost(tariff?{checked,...tariff}:null,input.people)};
  }));
}

const atlas='https://idepat.patrimoniocultural.gob.cl/server/rest/services/Geodatabase_corporativa/Museos/FeatureServer/0';
let atlasCache;
export async function discoverMuseums(destination, scope, fetchPage=fetch){
  if(!destination.trim())return [];
  if(!atlasCache||Date.now()-atlasCache.at>6*freshness){
    const url=new URL(atlas+'/query');
    url.search=new URLSearchParams({where:'1=1',outFields:'aid_rmc,nombre,comuna,direccion,web_rmc,lat,long',
      returnGeometry:'false',resultRecordCount:'1000',orderByFields:'OBJECTID_1',f:'json'});
    const pending=(async()=>{
      try{
        const response=await fetchPage(url,{signal:AbortSignal.timeout(4500),redirect:'error'});
        if(!response.ok)return [];
        const data=await response.json();
        return Array.isArray(data.features)?data.features.slice(0,1000).flatMap(({attributes:a})=>{
          if(!a?.nombre||!a.comuna||!Number.isSafeInteger(a.aid_rmc)||a.aid_rmc<=0)return [];
          const source='https://www.registromuseoschile.cl/663/w3-article-'+a.aid_rmc+'.html';
          return [{id:'rmc-'+a.aid_rmc,title:a.nombre,commune:a.comuna,address:a.direccion,source,registry:true,
            category:'patrimonio',tip:'Ficha georreferenciada de IDE Patrimonio. Verifica condiciones de la visita.',rangeEvidence:atlas}];
        }):[];
      }catch{return [];}
    })();
    const entry={at:Date.now(),pending};
    atlasCache=entry;
    pending.then(rows=>{if(!rows.length&&atlasCache===entry)entry.at=Date.now()-6*freshness+300000;});
  }
  return scope(destination,await atlasCache.pending).slice(0,6);
}
