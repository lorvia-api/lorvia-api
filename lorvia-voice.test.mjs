import test from 'node:test';
import assert from 'node:assert/strict';
import {installLorviaVoice,requestLorvia} from './lorvia-voice.mjs';
import {tripRequest} from './travel-response.mjs';

test('decodes JSON and contains the Safari exception and non-JSON responses in Spanish',async()=>{
  const messages=[{role:'user',content:'Pucón, $400.000'}];
  await assert.rejects(requestLorvia(messages,'chat',null,async()=>Response.json({code:'internal_concurrency'},{status:503})),
    error=>error.code==='internal_concurrency'&&!/límite|cuota/i.test(error.message));
  await assert.rejects(requestLorvia(messages,'chat',null,async()=>Response.json({code:'internal_daily_limit'},{status:429})),
    error=>error.code==='internal_daily_limit'&&/límite diario/.test(error.message));
  const response=await requestLorvia(messages,'chat',null,async(url,options)=>{
    assert.equal(url,'/api/ask');
    assert.equal(JSON.parse(options.body).messages[0].content,'Pucón, $400.000');
    return Response.json({answer:'Respuesta correcta'});
  });
  assert.equal(response.answer,'Respuesta correcta');
  await assert.rejects(requestLorvia(messages,'chat',null,async()=>new Response('<html>Gateway</html>',{status:502,headers:{'Content-Type':'text/html'}})),
    error=>error.code==='response'&&!/Gateway/.test(error.message));
  await assert.rejects(requestLorvia(messages,'chat',null,async()=>{throw new DOMException('The string did not match the expected pattern','SyntaxError');}),
    error=>error.code==='network'&&!/pattern/.test(error.message));
  await assert.rejects(requestLorvia(messages,'chat',null,async()=>new Response('not json',{headers:{'Content-Type':'application/json','X-Lorvia-Request-Id':'trace123'}})),
    error=>error.code==='response'&&error.detail==='trace123');
});

test('dictated and written peso values feed the same planner and revisions preserve destination',()=>{
  const initial='Quiero organizar un viaje de tres días en Pucón con cuatrocientos mil pesos para alojamiento, almuerzo y actividades';
  const trip=tripRequest(initial,'chat');
  assert.equal(trip.destination,'Pucón');
  assert.equal(trip.days,3);
  assert.equal(trip.budget,400000);
  const changed=tripRequest('Ajusta el presupuesto a $350.000; somos cuatro personas', 'chat',null,[initial]);
  assert.equal(changed.destination,'Pucón');
  assert.equal(changed.budget,350000);
  assert.equal(changed.people,4);
  assert.equal(changed.days,3);
});

test('ten automatic voice turns alternate capture and speech, support interruption and halt cleanly',()=>{
  const elements=new Map(), timers=new Map(), utterances=[], recognitions=[], sent=[];
  let next=0, playing=false, recording=false;
  const attributes=new Map();
  const container={dataset:{}};
  const get=id=>{
    if(!elements.has(id))elements.set(id,{id,value:'',checked:false,disabled:false,options:[],hidden:false,setAttribute:(key,value)=>attributes.set(id+key,value),
      addEventListener(){},closest:()=>container});
    return elements.get(id);
  };
  get('lv06-voice-lang').value='es-CL';get('lv06-voice-lang').options=[{value:'es-CL'}];get('lv06-rate').value='0.95';
  const browser={
    SpeechRecognition:class {
      start(){assert.equal(playing,false);assert.equal(recording,false);recording=true;recognitions.push(this);this.onstart();}
      abort(){recording=false;this.onend?.();}
    },
    SpeechSynthesisUtterance:class {constructor(text){this.text=text;}},
    speechSynthesis:{getVoices:()=>[{name:'Paulina',lang:'es-CL',localService:true}],
      speak(utterance){assert.equal(recording,false);playing=true;utterances.push(utterance);utterance.onstart();},
      cancel(){playing=false;}},
    addEventListener(){}
  };
  const save={window:globalThis.window,document:globalThis.document,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  Object.assign(globalThis,{window:browser,document:{getElementById:get,cookie:'',documentElement:{lang:'es'},hidden:false,querySelector:()=>null,addEventListener(){}},
    setTimeout(fn){timers.set(++next,fn);return next;},clearTimeout(id){timers.delete(id);}});
  get('chatForm').requestSubmit=()=>{sent.push(get('question').value);get('send').disabled=true;};
  try{
    installLorviaVoice();
    assert.equal(recognitions.length,0);
    get('lv06-mic').onclick();
    for(let turn=0;turn<10;turn++){
      assert.equal(container.dataset.voiceState,'listening');
      const recognizer=recognitions.at(-1);
      recognizer.onresult({results:[Object.assign([{transcript:'Consulta '+turn}],{isFinal:true})]});
      recording=false;recognizer.onend();recognizer.onend();
      assert.equal(container.dataset.voiceState,'thinking');
      get('send').disabled=false;
      browser.lorviaVoiceAnswer(null,'Respuesta **de prueba** https://example.test/pagina',{language:'es'});
      assert.equal(container.dataset.voiceState,'speaking');
      assert.doesNotMatch(utterances.at(-1).text,/https|\*|example/);
      const utterance=utterances.at(-1);
      if(turn===4){get('lv06-mic').onclick();utterance.onend();assert.equal(container.dataset.voiceState,'listening');continue;}
      playing=false;utterance.onend();
      for(const [id,fn] of [...timers]){timers.delete(id);fn();}
    }
    assert.equal(sent.length,10);
    assert.equal(recognitions.length,11);
    get('lv06-end-session').onclick();
    assert.equal(recording,false);
    assert.equal(container.dataset.voiceState,'paused');
    assert.equal(timers.size,0);
  }finally{Object.assign(globalThis,save);}
});
