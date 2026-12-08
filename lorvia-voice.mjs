export async function requestLorvia(messages, kind, trip, fetcher=fetch,inputMode='text') {
  const fail=(message,code,detail,status)=>Object.assign(new Error(message),{code,detail,status});
  const retained=messages.length>12?[...messages.slice(0,2),...messages.slice(-10)]:messages;
  const compact=retained.map(({role,content})=>({role,content:String(content).normalize('NFC').slice(0,6500)}));
  const encoder=new TextEncoder();
  const request=()=>JSON.stringify({messages:compact,kind,trip,inputMode});
  while(compact.length>1&&encoder.encode(request()).length>42000)compact.splice(compact.length>3?2:0,1);
  let response;
  try{response=await fetcher('/api/ask',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:request()});}
  catch(error){throw fail('No pude conectar con Lorvia. Revisa tu conexión e inténtalo otra vez.','network',error.name);}
  const id=response.headers.get('x-lorvia-request-id');
  let data;
  try{
    const raw=await response.text();
    if(!/^application\/(?:json|[\w.+-]+\+json)\b/i.test(response.headers.get('content-type')||''))throw new TypeError('UnexpectedContentType');
    data=JSON.parse(raw.replace(/^\uFEFF/,''));
  }catch(error){
    const message=response.redirected||response.status===401?'Tu sesión necesita renovarse. Vuelve a iniciar sesión.':
      'Lorvia recibió una respuesta incompleta. Vuelve a intentar en unos segundos.';
    throw fail(message,'response',id||error.name,response.status);
  }
  if(!response.ok){
    const safe={422:'Lorvia no puede responder a esa consulta. Prueba con otra pregunta de viaje.',400:'Revisa tu consulta e inténtalo otra vez.',401:'Tu sesión necesita renovarse. Vuelve a iniciar sesión.',403:'Tu sesión necesita renovarse. Vuelve a iniciar sesión.',413:'La consulta es muy larga. Prueba con una pregunta más breve.',429:'Hay muchas consultas o alcanzaste el límite de uso. Inténtalo más tarde.'};
    const known={internal_minute_limit:[429,'Enviaste varias consultas en poco tiempo. Espera un minuto y vuelve a intentar.'],internal_daily_limit:[429,'Alcanzaste el límite diario de tu cuenta. Vuelve a intentar tras el reinicio de la cuota.'],internal_concurrency:[503,'Lorvia está atendiendo otras consultas. Intenta nuevamente en unos segundos.'],duplicate_in_flight:[409,'Esa misma consulta ya se está procesando.']};
    const mapped=Object.hasOwn(known,data?.code)?known[data.code]:null;
    if(mapped?.[0]===response.status)throw fail(mapped[1],data.code,id,response.status);
    throw fail(safe[response.status]||'Lorvia no pudo completar la consulta. Inténtalo de nuevo en unos segundos.','http',id,response.status);
  }
  if(!data||typeof data.answer!=='string'||!data.answer.trim())throw fail('Lorvia recibió una respuesta incompleta. Inténtalo otra vez.','contract',id,response.status);
  return data;
}

export function installLorviaVoice(){
  const by=id=>document.getElementById(id), status=by('lv06-voice-status');
  if(!status)return;
  const [question,form,send,mic,caption,read,repeat,pause,pauseLabel,stop,end,auto,hands,language,rate]=
    ['question','chatForm','send','lv06-mic','lv06-mic-caption','lv06-read','lv06-repeat','lv06-pause','lv06-pause-label','lv06-stop','lv06-end-session','lv06-auto','lv06-handsfree','lv06-voice-lang','lv06-rate'].map(by);
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const synth=window.speechSynthesis, canSpeak=!!(synth&&window.SpeechSynthesisUtterance);
  let active=false, waiting=false, state='paused', generation=0, rec=null, utterance=null, timer, timeout, misses=0, last='';
  let notices='';
  if(hands)hands.checked=true;
  const preferred=document.documentElement.lang.slice(0,2);
  const cookie=document.cookie.match(/(?:^|;\s*)lorvia_lang=(es|en|pt|fr)(?:;|$)/)?.[1];
  const locales={es:'es-CL',en:'en-US',pt:'pt-BR',fr:'fr-FR'};
  const locale=locales[cookie||preferred];
  if(locale&&[...language.options].some(option=>option.value===locale))language.value=locale;
  function show(next,message){
    state=next;
    const names={listening:'Escuchando',thinking:'Pensando',speaking:'Hablando',paused:'Conversación pausada'};
    status.closest('.lv06-voice').dataset.voiceState=next;
    caption.textContent=active?names[next]:'Iniciar conversación por voz';
    mic.setAttribute('aria-pressed',String(active));
    end.hidden=!active;
    stop.hidden=!utterance;
    pauseLabel.textContent=next==='paused'&&active?'Continuar':'Pausar';
    pause.setAttribute('aria-pressed',String(next==='paused'&&active));
    status.textContent=message||names[next];
  }
  function cancelSpeech(){
    utterance=null;
    clearTimeout(timeout);
    try{synth?.cancel();}catch{}
  }
  function detachMic(){
    const old=rec;rec=null;
    try{old?.abort();}catch{}
  }
  function finish(message='Conversación por voz finalizada.'){
    generation++;
    active=false;waiting=false;misses=0;
    clearTimeout(timer);
    detachMic();cancelSpeech();
    show('paused',message);
  }
  function resume(delay=380){
    clearTimeout(timer);
    if(!active||document.hidden)return;
    const id=generation;
    timer=setTimeout(()=>{if(active&&id===generation&&!document.hidden)listen();},delay);
  }
  function speechText(text,plan){
    if(plan?.days?.length){
      const preview=plan.days.slice(0,3).map(day=>'Día '+day.number+': '+day.activities.slice(0,3).map(item=>item.title).join(', ')+'.').join(' ');
      const total=plan.finance?.subtotal;
      return 'Te propongo '+plan.days.length+' días de actividades en '+plan.destination+'. '+preview+
        (Number.isFinite(total)?' Los costos encontrados suman '+new Intl.NumberFormat('es-CL').format(total)+' pesos para el grupo.':'')+
        (plan.finance?.status==='partial'||plan.status!=='complete'?' Quedan datos por confirmar.':'')+' Dejé el detalle en pantalla.';
    }
    return String(text||'').replace(/https?:\/\/\S+/gi,'').replace(/[•#*|]+/g,' ').replace(/\n{3,}/g,'\n\n').slice(0,2400).trim();
  }
  function say(text,done,replyLang){
    if(!canSpeak||!text){done?.(false);return;}
    detachMic();cancelSpeech();
    try{
      const u=new window.SpeechSynthesisUtterance(text);
      utterance=u;u.lang=locales[replyLang]||language.value||'es-CL';
      u.rate=Math.max(.75,Math.min(1.15,Number(rate.value)||.95));
      const voices=synth.getVoices().filter(v=>v.lang.slice(0,2).toLowerCase()===u.lang.slice(0,2).toLowerCase());
      const score=v=>Number(v.lang.toLowerCase()===u.lang.toLowerCase())*4+
        Number(/paulina|monica|mónica|isabel|camila|sofia|sofía|female|helena|samantha|luciana|amélie/i.test(v.name))*3+Number(v.localService);
      voices.sort((a,b)=>score(b)-score(a));
      if(voices.length)u.voice=voices[0];
      const complete=ok=>{
        if(utterance!==u)return;
        utterance=null;clearTimeout(timeout);done?.(ok);
      };
      u.onstart=()=>{if(utterance===u)show('speaking',notices||'Lorvia está hablando. Puedes interrumpirla con el botón de micrófono.');};
      u.onend=()=>complete(true);
      u.onerror=()=>complete(false);
      timeout=setTimeout(()=>{if(utterance===u){cancelSpeech();done?.(false);}},Math.max(15000,text.length*130));
      show('speaking','Preparando el audio…');
      synth.speak(u);
    }catch{cancelSpeech();done?.(false);}
  }
  function submitVoice(text){
    if(waiting)return;
    if(send.disabled){resume(700);return;}
    const draft=question.value;
    question.value=text.normalize('NFC').trim().slice(0,3000);
    waiting=true;show('thinking','Consulta enviada. Lorvia está pensando.');
    try{
      if(typeof form.requestSubmit==='function')form.requestSubmit();
      else send.click();
      if(!send.disabled&&waiting){waiting=false;show('paused','No pude enviar la consulta. Presiona Continuar para volver a escuchar.');}
    }catch(error){
      console.warn('Lorvia voz: envío',error.name);
      waiting=false;show('paused','No pude enviar la consulta. Presiona Continuar para volver a escuchar.');
    }finally{question.value=draft;}
  }
  function listen(){
    if(!active||rec||waiting||utterance||document.hidden)return;
    if(send.disabled){resume(500);return;}
    try{
      const r=new Recognition();
      rec=r;r.lang=language.value||'es-CL';r.continuous=false;r.interimResults=false;
      let finalText='',problem='';
      r.onstart=()=>{if(rec===r)show('listening','Te escucho. Al terminar de hablar enviaré la consulta.');};
      r.onresult=event=>{if(rec===r)finalText=Array.from(event.results).filter(item=>item.isFinal!==false).map(item=>item[0]?.transcript||'').join(' ').trim();};
      r.onerror=event=>{if(rec===r)problem=event.error;};
      r.onend=()=>{
        if(rec!==r)return;rec=null;
        if(problem==='not-allowed'||problem==='service-not-allowed'||problem==='audio-capture'){
          show('paused','El micrófono no está disponible. Revisa los permisos o sigue por escrito.');return;
        }
        if(finalText&&!problem){misses=0;submitVoice(finalText);return;}
        if(++misses<=2&&(problem==='no-speech'||!problem)){resume(550);return;}
        show('paused','No alcancé a escucharte. Presiona Continuar o sigue por escrito.');
      };
      r.start();
    }catch(error){
      rec=null;console.warn('Lorvia voz: reconocimiento',error.name);
      show('paused','El navegador requiere reactivar el micrófono. Presiona Continuar.');
    }
  }
  if(!Recognition||!canSpeak)mic.disabled=true;
  if(!canSpeak)for(const button of [read,repeat,stop,pause,auto])button.disabled=true;
  show('paused',mic.disabled?'La conversación por voz completa no está disponible. Puedes usar el teclado o el dictado del sistema.':'Activa el micrófono para iniciar.');
  mic.onclick=()=>{
    if(!active){
      active=true;generation++;misses=0;notices='';listen();return;
    }
    if(state==='speaking'){
      cancelSpeech();listen();return;
    }
    if(state==='paused'){misses=0;listen();return;}
    if(state==='listening'){clearTimeout(timer);detachMic();show('paused','Conversación pausada.');}
  };
  end.onclick=()=>finish();
  pause.onclick=()=>{
    if(active&&state==='paused'&&!waiting){misses=0;listen();}
    else if(active){generation++;clearTimeout(timer);detachMic();cancelSpeech();show('paused','Conversación pausada.');}
    else if(utterance){if(synth.paused)synth.resume();else synth.pause();}
  };
  stop.onclick=()=>{cancelSpeech();if(active)listen();else show('paused');};
  read.onclick=()=>{if(!last)return;if(active)finish();say(last,()=>show('paused'));};
  repeat.onclick=()=>read.click();
  document.querySelector('#chat .lc-jump')?.addEventListener('click',event=>{
    event.preventDefault();mic.scrollIntoView({block:'center'});(mic.disabled?status:mic).focus();
  });
  form.addEventListener('submit',()=>{if(active&&!waiting)finish();},true);
  by('clearChat')?.addEventListener('click',()=>{finish('');last='';});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)finish('Micrófono desactivado al salir de la página.');});
  window.addEventListener('pagehide',()=>finish(''));
  window.lorviaVoiceAnswer=(node,text,reply)=>{
    last=speechText(text,reply?.itinerary);
    const wasVoice=waiting;waiting=false;
    if(wasVoice&&active&&state!=='paused'){
      const id=generation;
      say(last,ok=>{
        if(id!==generation||!active)return;
        if(ok&&(!hands||hands.checked)){show('listening');resume();}
        else show('paused',ok?'Respuesta terminada.':'No se pudo reproducir el audio. La respuesta está en pantalla.');
      },reply?.language);
    }else if(auto.checked&&!active)say(last,()=>show('paused'));
    notices='';
    if(node&&Array.isArray(reply?.actions)){
      const links=document.createElement('div');links.className='lv06-action-links';
      for(const item of reply.actions){
        if(typeof item?.url!=='string'||!/^https:\/\/www\.pasesparques\.cl\/es(?:\/|$)/i.test(item.url))continue;
        const link=document.createElement('a');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
        link.textContent=item.label||'Consultar entradas';links.append(link);
      }
      if(links.childNodes.length)node.append(links);
    }
  };
  window.lorviaInputMode=()=>waiting?'voice':'text';
  window.lorviaVoiceError=()=>{
    const wasVoice=waiting;waiting=false;
    if(wasVoice&&active)show('paused','La consulta no se completó. Presiona Continuar para volver a escuchar.');
  };
  window.lorviaVoiceSaveNotice=()=>{if(waiting){notices='La respuesta está lista, pero no se guardó en el historial.';return true;}return false;};
}
