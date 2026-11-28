(()=>{
const local=new Set(['localhost','127.0.0.1','[::1]']);
const API='';const SITE=location.origin;let GCID=null;
let TOKEN=null,ME=null,VIEW='today',ADMIN=null,SEL=null;
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,opt={}){
  const h={'Content-Type':'application/json'};if(TOKEN)h['X-Session']=TOKEN;if(ADMIN)h['X-Admin-Key']=ADMIN;
  let r;try{r=await fetch(API+path,{...opt,headers:h,credentials:'same-origin'})}catch(e){throw new Error('Could not reach the server. Check your connection — nothing was saved.')}
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok){if(r.status===401&&TOKEN&&!ADMIN){TOKEN=null;ME=null;renderLogin('Your session ended. Please sign in again.')}throw new Error(j.detail||'Something went wrong')}
  return j}
function toast(m,bad){const t=$('#toast');t.textContent=m;t.className=bad?'bad':'';t.hidden=false;clearTimeout(t._t);t._t=setTimeout(()=>t.hidden=true,3200)}
const L=(en,ur)=>`<span class="en">${en}</span>${ur?`<span class="ur" lang="ur" dir="rtl">${ur}</span>`:''}`;

const RESEARCH=`<div class="research" role="note"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4A1.5 1.5 0 0 0 19 19l-5-10V3"/><path d="M7.5 15h9"/></svg><div><b>For research purposes</b><p>This tracker is used for research purposes. Your answers are collected by the research team to understand how families experience the 28-day practice and to improve future resources.</p><span class="ur" lang="ur" dir="rtl">یہ ٹریکر تحقیقی مقاصد کے لیے استعمال ہوتا ہے۔</span></div></div>`;
/* ---------- field definitions ---------- */
const C=(id,en,ur,opts,o={})=>({id,en,ur,type:'choice',opts,...o});
const N=(id,en,ur,o={})=>({id,en,ur,type:'number',...o});
const T=(id,en,ur,o={})=>({id,en,ur,type:'text',...o});
const S=(id,en,ur,min,max,o={})=>({id,en,ur,type:'scale',min,max,...o});
const ACTS=Object.values(ACTIVITIES).flat();
const DAILY=[
 {sec:"Today's practice",ur:"آج کی مشق"},
 C('tried','Did you try today\'s practice?','کیا آپ نے آج کی مشق کی؟',['Yes','Partly','No','Not suitable','Prefer not to answer']),
 S('manageable','How manageable was it?','یہ کتنا آسان تھا؟',1,5,{lo:'Very hard',hi:'Very easy',na:true}),
 {sec:"Ammi's screen numbers",ur:"امی کے اسکرین نمبرز"},
 N('screen','Total screen time today (hours)','روزانہ کل گھنٹے',{step:0.1,min:0,max:24,ph:'e.g. 4.5'}),
 C('source','Where is this number from?','یہ نمبر کہاں سے؟',['Phone dashboard','Estimate','Unknown']),
 N('pickups','Phone pick-ups','فون کتنی بار اٹھایا',{min:0,max:999,ph:'optional'}),
 T('apps','Top 3 apps','سب سے زیادہ وقت لینے والی 3 ایپس',{ph:'e.g. WhatsApp, Instagram, YouTube'}),
 T('first','First touch in the morning','صبح سب سے پہلے کیا چھوا؟',{ph:'e.g. phone at Fajr / Qur\'an / kettle'}),
 T('last','Last touch before sleep','رات سب سے آخر میں کیا چھوا؟',{ph:'e.g. Instagram in bed'}),
 C('adhan','Phone away between Adhan and Iqamah?','کیا اذان اور اقامت کے درمیان فون دور تھا؟',['Yes','No','Prefer not to answer']),
 {sec:"Today's challenge",ur:"آج کا مشکل لمحہ"},
 C('difficult','Did a difficult screen moment happen?','کیا کوئی مشکل لمحہ آیا؟',['Yes','No','N/A','Prefer not to answer']),
 C('when','When?','کب؟',['Bedtime','Meals','After school','My own phone use','Other'],{if:['difficult','Yes']}),
 S('difficulty','How difficult did it feel?','کتنا مشکل لگا؟',0,10,{lo:'Calm',hi:'Very hard',if:['difficult','Yes']}),
 C('displaced','What did screens displace today?','آج اسکرین نے کیا چھینا؟',['Sleep','Movement','Face-to-face','Worship & stillness','Boredom / creativity','Nothing noticed'],{multi:true}),
 {sec:"What you tried",ur:"آپ نے کیا آزمایا"},
 C('script','Script used','کون سا جملہ استعمال کیا',[...SCRIPTS.map(s=>s[0]),'None'],{select:true}),
 C('activity','Boredom Jar activity','بوریت جار سرگرمی',[...ACTS,'None'],{select:true}),
 C('boundary','Was your boundary kept?','کیا حد قائم رہی؟',['Yes','Partly','No','No boundary yet']),
 C('repair','Did anyone need to repair after a slip?','کیا معافی اور نئی شروعات کی ضرورت پڑی؟',['Yes — repaired','Yes — not yet','No']),
 T('note','What helped, or what got in the way?','کس چیز نے مدد کی یا رکاوٹ بنی؟',{long:true,ph:'Optional. Please avoid names or identifying details.'})];
const BASELINE=[
 C('language','Preferred language','پسندیدہ زبان',['English','Urdu','Both']),
 C('moment','Main challenge moment','سب سے مشکل لمحہ',['Bedtime','Meals','After school','My own phone use','Other']),
 C('ages','Child age bands at home','گھر میں بچوں کی عمریں',['0–2','3–7','8–14','15+'],{multi:true}),
 T('routine','What usually happens at that moment now?','ابھی اس وقت عموماً کیا ہوتا ہے؟',{long:true}),
 S('confidence','Confidence handling that moment','اس لمحے کو سنبھالنے کا اعتماد',0,10,{lo:'Not at all',hi:'Very'}),
 S('diffdays','Days in the last 7 that moment felt difficult','پچھلے 7 دنوں میں کتنے دن مشکل لگے',0,7,{lo:'0',hi:'7'}),
 N('screen','My average daily screen time (hours)','میرا روزانہ اوسط اسکرین وقت',{step:0.1,min:0,max:24}),
 C('source','Source of that number','یہ نمبر کہاں سے؟',['Phone dashboard','Estimate','Unknown']),
 T('first','First touch of the phone after waking','صبح سب سے پہلے کیا چھوا؟'),
 T('last','Last touch before sleep','رات سب سے آخر میں کیا چھوا؟'),
 C('adhan','Phone away between Adhan & Iqamah (usually)?','اذان اور اقامت کے درمیان فون؟',['Yes','Sometimes','No','Prefer not to answer']),
 T('hope','What I hope will change','میں کیا بدلنا چاہتی ہوں',{long:true}),
 T('support','Support I would like','مجھے کس مدد کی ضرورت ہے',{long:true})];
const WEEKLY=[
 T('calmer','What felt calmer or happier at home this week?','اس ہفتے گھر میں کیا زیادہ پرسکون لگا؟',{long:true}),
 T('hard','Which boundary felt too difficult, and how can we adjust it?','کون سی حد مشکل لگی، کیسے بدلیں؟',{long:true}),
 T('best','Our best screen-free moment together','ہمارا بہترین اسکرین فری لمحہ',{long:true}),
 T('notfit','What did not fit our family?','کیا ہمارے گھر کے لیے مناسب نہیں تھا؟',{long:true}),
 T('burden','Did anything feel burdensome, uncomfortable, or judgmental?','کیا کچھ بوجھ یا ناگوار لگا؟',{long:true}),
 {sec:'The 5 Human Essentials',ur:'پانچ بنیادی ضروریات'},
 C('e_sleep','Sleep — bedtime calmer?','نیند',['Yes','Mostly','Sometimes','No']),
 C('e_move','Movement — outdoor play?','جسمانی حرکت',['Yes','Mostly','Sometimes','No']),
 C('e_face','Face-to-face — a 15-minute talk?','آمنے سامنے گفتگو',['Yes','Mostly','Sometimes','No']),
 C('e_worship','Worship — Salah & Qur\'an protected?','عبادت و سکون',['Yes','Mostly','Sometimes','No']),
 C('e_bored','Boredom — unscheduled quiet time?','تخلیقی بوریت',['Yes','Mostly','Sometimes','No']),
 {sec:'Next week',ur:'اگلا ہفتہ'},
 C('plan','My boundary for next week','اگلے ہفتے کی حد',['Keep','Simplify','Change','Choose one']),
 T('nextsupport','Support I want next week','اگلے ہفتے کس مدد کی ضرورت ہے',{long:true})];
const FINAL=[
 S('confidence','Confidence handling my main moment now','اب اعتماد',0,10,{lo:'Not at all',hi:'Very'}),
 S('diffdays','Days in the last 7 that moment felt difficult','پچھلے 7 دنوں میں مشکل دن',0,7,{lo:'0',hi:'7'}),
 N('screen','My average daily screen time now (hours)','اب روزانہ اوسط اسکرین وقت',{step:0.1,min:0,max:24}),
 T('useful','Most useful part of the kit','کٹ کا سب سے مفید حصہ',{long:true}),
 T('confusing','Most confusing part','سب سے الجھا دینے والا حصہ',{long:true}),
 T('remove','What should we remove?','ہمیں کیا ہٹانا چاہیے؟',{long:true}),
 T('keepb','Boundary I will continue','جو حد میں جاری رکھوں گی'),
 T('keepa','Two scripts or activities I will keep','دو جملے یا سرگرمیاں جو رکھوں گی'),
 T('unsuitable','Anything uncomfortable or unsuitable?','کچھ ناگوار یا نامناسب؟',{long:true}),
 C('again','Would you use this again?','کیا آپ اسے دوبارہ استعمال کریں گی؟',['Yes','Maybe','No']),
 T('next','Support I want next (next two weeks)','اگلے دو ہفتوں کے لیے مدد',{long:true}),
 C('quote','May the research team quote your words anonymously?','کیا ہم آپ کے الفاظ گمنام طور پر استعمال کر سکتے ہیں؟',['Yes','No'])];

/* ---------- form engine ---------- */
function formHTML(fields,vals={},ro=false){
  return fields.map(f=>{
    if(f.sec)return `<h3 class="sec">${L(f.sec,f.ur)}</h3>`;
    const v=vals[f.id];const cond=f.if?` data-if="${f.if[0]}" data-eq="${f.if[1]}"`:'';
    let inner='';
    if(f.type==='choice'&&f.select){inner=`<select name="${f.id}" ${ro?'disabled':''}><option value="">— choose —</option>${f.opts.map(o=>`<option ${v===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`}
    else if(f.type==='choice'){const arr=f.multi?(v||[]):[v];inner=`<div class="chips" role="group">${f.opts.map(o=>`<label class="chip"><input type="${f.multi?'checkbox':'radio'}" name="${f.id}" value="${esc(o)}" ${arr.includes(o)?'checked':''} ${ro?'disabled':''}><span>${esc(o)}</span></label>`).join('')}</div>`}
    else if(f.type==='scale'){const opts=[];for(let i=f.min;i<=f.max;i++)opts.push(String(i));if(f.na)opts.push('N/A');inner=`<div class="scale" role="group">${opts.map(o=>`<label class="dot"><input type="radio" name="${f.id}" value="${o}" ${String(v)===o?'checked':''} ${ro?'disabled':''}><span>${o}</span></label>`).join('')}</div>${f.lo?`<div class="ends"><span>${f.lo}</span><span>${f.hi}</span></div>`:''}`}
    else if(f.type==='number'){inner=`<input type="number" inputmode="decimal" name="${f.id}" value="${esc(v)}" step="${f.step||1}" min="${f.min??''}" max="${f.max??''}" placeholder="${esc(f.ph||'')}" ${ro?'disabled':''}>`}
    else if(f.long){inner=`<textarea name="${f.id}" rows="3" maxlength="800" placeholder="${esc(f.ph||'')}" ${ro?'disabled':''}>${esc(v)}</textarea>`}
    else inner=`<input type="text" name="${f.id}" maxlength="160" value="${esc(v)}" placeholder="${esc(f.ph||'')}" ${ro?'disabled':''}>`;
    return `<div class="field"${cond}><div class="q">${L(f.en,f.ur)}</div>${inner}</div>`}).join('')}
function readForm(form,fields){const o={};for(const f of fields){if(f.sec)continue;
  if(f.type==='choice'&&f.multi){o[f.id]=[...form.querySelectorAll(`[name="${f.id}"]:checked`)].map(x=>x.value)}
  else if(f.type==='choice'&&!f.select||f.type==='scale'){const x=form.querySelector(`[name="${f.id}"]:checked`);o[f.id]=x?x.value:''}
  else o[f.id]=(form.querySelector(`[name="${f.id}"]`)?.value||'').trim();
  if(f.type==='number'&&o[f.id]!==''){const n=Number(o[f.id]);if(isNaN(n)||(f.min!=null&&n<f.min)||(f.max!=null&&n>f.max))throw new Error(`${f.en}: enter a number between ${f.min} and ${f.max}`)}}
  for(const f of fields){if(f.if){const d=form.querySelector(`[data-if][data-if="${f.if[0]}"]`);if(o[f.if[0]]!==f.if[1])o[f.id]=''}}
  return o}
function bindCond(form){const upd=()=>form.querySelectorAll('[data-if]').forEach(el=>{const x=form.querySelector(`[name="${el.dataset.if}"]:checked`);el.hidden=!(x&&x.value===el.dataset.eq)});form.addEventListener('change',upd);upd()}
async function submitForm(form,fields,path,btn){btn.disabled=true;const old=btn.textContent;btn.textContent='Saving…';
  try{const data=readForm(form,fields);await api(path,{method:'PUT',body:JSON.stringify(data)});await refresh();toast('Saved securely ✓  محفوظ ہو گیا');return true}
  catch(e){toast(e.message,true);return false}finally{btn.disabled=false;btn.textContent=old}}

/* ---------- auth ---------- */
function renderLogin(msg){$('#nav').hidden=true;
  app.innerHTML=`<section class="hero"><p class="eyebrow">Research Pilot · Invitation Only</p>
  <h1>Balance Lab</h1><p class="lede">Your 28-Day Digital Balance Practice</p><p class="ur big" lang="ur" dir="rtl">بیلنس لیب — 28 روزہ ڈیجیٹل توازن کی مشق</p>
  <blockquote>“The screen is not the enemy; the unexamined screen is.”</blockquote></section>${RESEARCH}
  <form class="card narrow" id="login"><h2>${L('Sign in','سائن اِن')}</h2>${msg?`<p class="warn">${esc(msg)}</p>`:''}
  <div id="gwrap" class="gwrap"><p class="small"><b>Easiest:</b> sign in with the Gmail address you gave the research team.</p><div id="gbtn"></div><p class="small" id="gnote"></p></div>
  <div class="ordiv"><span>or use your code &amp; PIN</span></div>
  <label class="lbl">Participant code<input name="code" autocomplete="username" placeholder="PH-001-AB" required></label>
  <label class="lbl">6-digit PIN<input name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" required></label>
  <button class="btn">Enter my journey</button><p class="small">Your code and PIN were given to you by the research team. Lost them? Contact the team for a new PIN.</p></form>
  <p class="adminlink"><a href="#admin">Researcher access</a></p>`;
  $('#login').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;
    try{const r=await api('/api/login',{method:'POST',body:JSON.stringify({code:f.code.value,pin:f.pin.value})});TOKEN=r.token;await refresh();VIEW='today';render()}
    catch(err){toast(err.message,true)}finally{b.disabled=false}};
  initGoogle()}
async function initGoogle(){const note=$('#gnote');try{if(!GCID){const c=await api('/api/config');GCID=c.google_client_id}
  if(!GCID){$('#gwrap').hidden=true;return}
  let n=0;while(!(window.google&&google.accounts&&google.accounts.id)&&n<50){await new Promise(r=>setTimeout(r,100));n++}
  if(!window.google||!$('#gbtn')){if(note)note.textContent='Google sign-in could not load here. Please use your code and PIN.';return}
  google.accounts.id.initialize({client_id:GCID,callback:onGoogle,ux_mode:'popup',context:'signin'});
  google.accounts.id.renderButton($('#gbtn'),{theme:'outline',size:'large',shape:'pill',text:'signin_with',width:Math.min(320,$('#gbtn').clientWidth||300)})}
  catch(e){if(note)note.textContent='Google sign-in is unavailable right now. Please use your code and PIN.'}}
async function onGoogle(resp){try{const r=await api('/api/login/google',{method:'POST',body:JSON.stringify({credential:resp.credential})});TOKEN=r.token;await refresh();VIEW='today';render()}catch(err){toast(err.message,true)}}
async function refresh(){ME=await api('/api/me')}

/* ---------- participant views ---------- */
const stageOf=d=>STAGES[Math.min(3,Math.floor((d-1)/7))];
function render(){
  if(!ME)return renderLogin();
  if(!ME.consent)return renderConsent();
  if(!ME.data.baseline)return renderBaseline(true);
  $('#nav').hidden=false;document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===VIEW));
  ({today:renderToday,journey:renderJourney,reviews:renderReviews,summary:renderSummary,account:renderAccount}[VIEW]||renderToday)();
  window.scrollTo({top:0})}
function renderConsent(){$('#nav').hidden=true;
  app.innerHTML=`<section class="card"><p class="eyebrow">Before we begin · شروع کرنے سے پہلے</p><h2>Participant information</h2>${RESEARCH}
  <div class="prose"><p>Thank you for joining the Balance Lab research pilot. This tracker is used for research purposes only. For 28 days you will try one small digital-balance practice each day and record a short evening check-in (about a minute). On days 7, 14, 21 and 28 you'll complete a weekly review, then a final reflection.</p>
  <ul><li><b>What we collect:</b> your own answers — your screen-time numbers, difficult moments, what you tried, and short notes. No child names, photos, messages, or location.</li>
  <li><b>Who sees it:</b> only the research team. Your code, not your name, is stored with your answers.</li>
  <li><b>How it's used:</b> to prepare your personal insights summary and to improve future resources. Any shared findings are grouped and de-identified.</li>
  <li><b>Your choice:</b> participation is voluntary. Skip any question, miss any day, or withdraw at any time by telling the team.</li>
  <li><b>Not a medical service:</b> this is a self-reported practice log, not a diagnosis, monitoring, or emergency service. If you are worried about a child's safety, contact a qualified professional or local helpline.</li></ul>
  <p class="ur" lang="ur" dir="rtl">آپ کی شرکت رضاکارانہ ہے۔ آپ کسی بھی سوال کو چھوڑ سکتی ہیں اور کسی بھی وقت شرکت ختم کر سکتی ہیں۔</p></div>
  <label class="check"><input type="checkbox" id="ok"> I have read this and agree to take part. <span class="ur" lang="ur" dir="rtl">میں متفق ہوں</span></label>
  <button class="btn" id="go" disabled>I agree — continue</button></section>`;
  $('#ok').onchange=e=>$('#go').disabled=!e.target.checked;
  $('#go').onclick=async()=>{try{await api('/api/consent',{method:'POST'});await refresh();render()}catch(e){toast(e.message,true)}}}
function renderBaseline(first){$('#nav').hidden=first;
  app.innerHTML=`<section class="card"><p class="eyebrow">${first?'Step 1 of 1 · before Day 1':'Your starting point'}</p><h2>${L('Baseline','بنیادی جائزہ')}</h2><p class="muted">Fill this once. It helps us compare your experience at the start and the end.</p>
  <form id="f">${formHTML(BASELINE,ME.data.baseline||{})}<button class="btn">Save baseline</button></form></section>`;
  const f=$('#f');f.onsubmit=async e=>{e.preventDefault();if(await submitForm(f,BASELINE,'/api/baseline',f.querySelector('.btn'))){VIEW='today';render()}}}
function dayStatus(d){const c=ME.data.checkin[d];if(d>ME.day)return['upcoming','Upcoming'];
  if(c){if(c.tried==='Yes'||c.tried==='Partly')return['done',c.tried==='Yes'?'Tried':'Partly tried'];return['rec','Recorded']}
  if(d>=ME.day-ME.backfill)return['open','Open'];return['miss','No entry']}
function renderToday(){
  const d=Math.max(1,Math.min(28,ME.day)),pre=ME.day<1,post=ME.day>28,st=stageOf(d),p=PRACTICES[d-1],c=ME.data.checkin[d];
  const startTxt=new Date(ME.start_date+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
  if(pre){app.innerHTML=`<section class="card"><p class="eyebrow">Starts ${startTxt}</p><h2>Your journey begins in ${1-ME.day} day${1-ME.day===1?'':'s'}</h2><p class="muted">Your baseline is saved. Day 1 opens on ${startTxt}. Until then, stick your Family Charter on the fridge.</p></section>`;return}
  const weekDue=[7,14,21,28].filter(x=>x<=ME.day&&!ME.data.weekly[x/7]);
  const scriptIdx=[12,19].includes(d-1)?(d===13?1:6):(d%8);
  app.innerHTML=`${post?`<div class="banner">Your 28 days are complete. ${ME.data.final?'Thank you — your final reflection is saved.':'Please complete your final reflection in Reviews.'}</div>`:''}
  <section class="today"><div class="dayhead"><div class="daynum"><span>Day</span><b>${d}</b><span>of 28</span></div>
   <div><p class="eyebrow">Week ${Math.ceil(d/7)} · ${st.k}</p><h2>${esc(st.en)}</h2><p class="ur" lang="ur" dir="rtl">${st.ur}</p></div></div>
   <div class="progress" aria-label="${ME.summary.checkins} of 28 check-ins"><i style="width:${ME.summary.checkins/28*100}%"></i></div>
   <p class="small">${ME.summary.checkins} check-in${ME.summary.checkins===1?'':'s'} recorded · ${st.note}</p></section>
  ${weekDue.length?`<button class="banner link" data-go="reviews">Your Week ${weekDue[0]/7} review is ready →</button>`:''}
  <section class="card practice"><p class="eyebrow">Today's practice · آج کی مشق</p><h3>${esc(p[0])}</h3><p>${esc(p[1])}</p>
   <details><summary>A calm script for today</summary><p class="script"><b>${esc(SCRIPTS[scriptIdx][0])}</b><br>${esc(SCRIPTS[scriptIdx][1])}</p></details>
   ${d>=15?`<details><summary>Pull a Boredom Jar card</summary><div class="jar"><button type="button" class="btn ghost" id="pull">Pull a card</button><p id="card" class="script" hidden></p></div></details>`:''}</section>
  <section class="card"><div class="row"><div><p class="eyebrow">Evening check-in · about 1 minute</p><h3>${c?'Update today\'s entry':'How did today go?'}</h3></div>${c?'<span class="pill done">Saved</span>':''}</div>
   <form id="f">${formHTML(DAILY,c||{})}<button class="btn">${c?'Update check-in':'Save check-in'}</button></form></section>`;
  const f=$('#f');bindCond(f);f.onsubmit=async e=>{e.preventDefault();await submitForm(f,DAILY,'/api/checkin/'+d,f.querySelector('.btn'))&&render()};
  const pull=$('#pull');if(pull)pull.onclick=()=>{const g=Object.keys(ACTIVITIES)[Math.floor(Math.random()*3)],a=ACTIVITIES[g];const x=$('#card');x.hidden=false;x.innerHTML=`<b>${g}</b><br>${esc(a[Math.floor(Math.random()*a.length)])}`};
  bindGo()}
function renderJourney(){
  app.innerHTML=`<section class="card"><p class="eyebrow">My 28 days · میرے 28 دن</p><h2>Your journey</h2><p class="muted">Tap a day to view or fill it. You can add entries up to ${ME.backfill} days late. A blank day is not a failure.</p>
  ${STAGES.map((s,w)=>`<h3 class="sec">Week ${w+1} · ${esc(s.en)}</h3><div class="grid">${[1,2,3,4,5,6,7].map(i=>{const d=w*7+i,[k,t]=dayStatus(d);return `<button class="day ${k}" data-d="${d}" ${k==='upcoming'?'disabled':''}><b>${d}</b><span>${t}</span></button>`}).join('')}</div>`).join('')}
  <div class="legend"><span class="day done"></span>Tried <span class="day rec"></span>Recorded <span class="day open"></span>Open <span class="day miss"></span>No entry</div></section><div id="dayform"></div>`;
  document.querySelectorAll('.grid .day').forEach(b=>b.onclick=()=>openDay(+b.dataset.d))}
function openDay(d){const c=ME.data.checkin[d],[k]=dayStatus(d),ro=k==='miss'||(c&&d<ME.day-ME.backfill);const p=PRACTICES[d-1];
  const box=$('#dayform');box.innerHTML=`<section class="card"><div class="row"><div><p class="eyebrow">Day ${d}${c&&c._late?' · late entry':''}</p><h3>${esc(p[0])}</h3></div><button class="btn ghost sm" id="x">Close</button></div><p class="muted">${esc(p[1])}</p>
  ${k==='miss'?'<p class="warn">This day is closed. That\'s okay — just continue from today.</p>':`<form id="df">${formHTML(DAILY,c||{},ro)}${ro?'':'<button class="btn">Save Day '+d+'</button>'}</form>`}</section>`;
  $('#x').onclick=()=>box.innerHTML='';const f=$('#df');if(f){bindCond(f);f.onsubmit=async e=>{e.preventDefault();if(await submitForm(f,DAILY,'/api/checkin/'+d,f.querySelector('.btn'))){renderJourney();openDay(d)}}}
  box.scrollIntoView({behavior:'smooth'})}
function renderReviews(){
  const items=[1,2,3,4].map(w=>{const open=ME.day>=w*7,done=!!ME.data.weekly[w];return `<button class="rev ${done?'done':''}" data-w="${w}" ${open?'':'disabled'}><b>Week ${w} review</b><span>${done?'Saved':open?'Ready':'Opens on day '+w*7}</span></button>`}).join('');
  const fo=ME.day>=28;
  app.innerHTML=`<section class="card"><p class="eyebrow">Reflections · ہفتہ وار جائزہ</p><h2>Reviews</h2><p class="muted">A 10-minute Family Friday Review, then your notes here.</p>
  <div class="revs">${items}<button class="rev ${ME.data.final?'done':''}" data-w="final" ${fo?'':'disabled'}><b>Final reflection</b><span>${ME.data.final?'Saved':fo?'Ready':'Opens on day 28'}</span></button>
  <button class="rev done" data-w="base"><b>My baseline</b><span>View or edit</span></button></div></section><div id="rf"></div>`;
  document.querySelectorAll('.rev').forEach(b=>b.onclick=()=>{const w=b.dataset.w;if(w==='base')return renderBaseline(false);
    const fields=w==='final'?FINAL:WEEKLY,path=w==='final'?'/api/final':'/api/weekly/'+w,vals=(w==='final'?ME.data.final:ME.data.weekly[w])||{};
    let auto='';if(w!=='final'){const s=ME.summary.weeks[w-1];auto=`<div class="stats mini"><div><b>${s.avg_screen??'—'}</b><span>avg hrs/day</span></div><div><b>${s.checkins}/7</b><span>check-ins</span></div><div><b>${s.avg_pickups??'—'}</b><span>avg pick-ups</span></div></div>`}
    $('#rf').innerHTML=`<section class="card"><h3>${w==='final'?L('Final reflection','اختتامی جائزہ'):L('Week '+w+' review','ہفتہ '+w)}</h3>${auto}<form id="wf">${formHTML(fields,vals)}<button class="btn">Save</button></form></section>`;
    const f=$('#wf');f.onsubmit=async e=>{e.preventDefault();await submitForm(f,fields,path,f.querySelector('.btn'))&&renderReviews()};$('#rf').scrollIntoView({behavior:'smooth'})})}
function statCards(s){const w1=s.weeks[0].avg_screen,w4=s.weeks[3].avg_screen,ch=(w1!=null&&w4!=null)?Math.round((w4-w1)*10)/10:null;
  return `<div class="stats">
  <div><b>${s.checkins}<small>/28</small></b><span>check-ins recorded</span></div>
  <div><b>${s.tried_yes}</b><span>days practice tried${s.tried_partly?` (+${s.tried_partly} partly)`:''}</span></div>
  <div><b>${s.avg_manageable??'—'}<small>/5</small></b><span>average manageability</span></div>
  <div><b>${s.difficult_days}</b><span>difficult moments${s.top_moment?` · mostly ${esc(s.top_moment.toLowerCase())}`:''}</span></div>
  <div><b>${s.adhan_away}</b><span>days phone away at Adhan–Iqamah</span></div>
  <div><b>${s.repairs}</b><span>repairs after a slip</span></div>
  <div><b>${ch==null?'—':(ch>0?'+':'')+ch}</b><span>hrs/day change, week 1 → 4</span></div>
  <div><b>${s.confidence[0]??'—'} → ${s.confidence[1]??'—'}</b><span>confidence, start → end</span></div></div>`}
function chart(s){const mx=Math.max(1,...s.weeks.map(w=>w.avg_screen||0));
  return `<div class="bars" role="img" aria-label="Average daily screen time by week">${s.weeks.map(w=>`<div class="bar"><i style="height:${Math.round((w.avg_screen||0)/mx*120)}px"></i><b>${w.avg_screen??'—'}</b><span>Week ${w.week}</span></div>`).join('')}</div>`}
function renderSummary(){const s=ME.summary;
  app.innerHTML=`<section class="card"><p class="eyebrow">My summary · میرا خلاصہ</p><h2>What you've recorded</h2>${statCards(s)}
  <h3 class="sec">Average daily screen time (hours)</h3>${chart(s)}
  <p class="note">These figures describe only what you recorded. Days without an entry are left out, not counted as failures. Changes over time are encouraging signs, not proof of what caused them. Your researcher-reviewed insights will be shared after the pilot.</p></section>`}
function renderAccount(){app.innerHTML=`<section class="card"><p class="eyebrow">Account</p><h2>${esc(ME.code)}</h2><p class="muted">Day 1 was ${esc(ME.start_date)}. Your answers are stored securely and are only visible to you and the research team.</p>${RESEARCH}
  <p class="muted">To withdraw, correct something, or get a new PIN, message the research team.</p><button class="btn ghost" id="out">Sign out</button></section>`;
  $('#out').onclick=async()=>{try{await api('/api/logout',{method:'POST'})}catch(e){}TOKEN=null;ME=null;renderLogin()}}
function bindGo(){document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{VIEW=b.dataset.go;render()})}

/* ---------- researcher ---------- */
function renderAdminLogin(){$('#nav').hidden=true;
  app.innerHTML=`<form class="card narrow" id="ak"><p class="eyebrow">Researcher access</p><h2>Research dashboard</h2><label class="lbl">Researcher key<input name="k" type="password" required autocomplete="off"></label><button class="btn">Open dashboard</button><p class="small"><a href="#">← Participant sign-in</a></p></form>`;
  $('#ak').onsubmit=async e=>{e.preventDefault();ADMIN=e.target.k.value.trim();try{await renderAdmin()}catch(err){ADMIN=null;toast(err.message,true)}}}
async function renderAdmin(){$("#nav").hidden=true;const list=await api('/api/admin/participants');
  const act=list.filter(p=>p.status==='active'),cons=list.filter(p=>p.consent).length,tot=list.reduce((a,p)=>a+p.summary.checkins,0);
  const eligible=list.reduce((a,p)=>a+Math.max(0,Math.min(28,p.day)),0);
  app.innerHTML=`<section class="card"><div class="row"><div><p class="eyebrow">Research dashboard</p><h2>Balance Lab pilot</h2></div><button class="btn ghost sm" id="lo">Lock</button></div>
  <div class="stats"><div><b>${list.length}</b><span>invited</span></div><div><b>${cons}<small>/${list.length}</small></b><span>consented</span></div><div><b>${act.length}</b><span>active</span></div>
  <div><b>${tot}<small>/${eligible}</small></b><span>check-ins of elapsed days</span></div><div><b>${list.filter(p=>p.summary.checkins&&p.day>=28&&p.has_baseline).length}</b><span>reached day 28</span></div></div></section>
  <section class="card"><h3>Invite a participant</h3><form id="np" class="inline"><label class="lbl">Private label (optional, e.g. cohort)<input name="label" maxlength="60" placeholder="Cohort Dec-26"></label>
  <label class="lbl">Participant's Gmail (for Google sign-in)<input name="email" type="email" maxlength="200" placeholder="mother@gmail.com"></label>
  <label class="lbl">Day 1 date<input name="sd" type="date" required></label><button class="btn">Create invite</button></form><div id="newp"></div></section>
  <section class="card"><div class="row"><h3>Participants</h3><button class="btn ghost sm" id="csv">Export CSV</button></div>
  <div class="tablewrap"><table><thead><tr><th>Code</th><th>Label</th><th>Gmail</th><th>Day</th><th>Status</th><th>Check-ins</th><th>Avg hrs W1→W4</th><th>Tried</th><th>Difficult</th><th></th></tr></thead><tbody>
  ${list.map(p=>{const s=p.summary;return `<tr><td><b>${esc(p.code)}</b></td><td>${esc(p.label)}</td><td>${p.email?esc(p.email):'<span class="muted">—</span>'} <button class="lnk" data-e="${esc(p.code)}">${p.email?'edit':'add'}</button></td><td>${p.day<1?'starts '+esc(p.start_date):Math.min(p.day,28)}</td><td>${esc(p.status)}${p.consent?'':' · no consent'}</td><td>${s.checkins}/${Math.max(0,Math.min(28,p.day))}</td><td>${s.weeks[0].avg_screen??'—'} → ${s.weeks[3].avg_screen??'—'}</td><td>${s.tried_yes}</td><td>${s.difficult_days}</td><td><button class="lnk" data-v="${esc(p.code)}">View</button></td></tr>`}).join('')||'<tr><td colspan="10" class="muted">No participants yet — create the first code above.</td></tr>'}
  </tbody></table></div></section><div id="pd"></div>`;
  $('#np').sd.valueAsDate=new Date();
  $('#lo').onclick=()=>{ADMIN=null;location.hash='';renderLogin()};
  $('#np').onsubmit=async e=>{e.preventDefault();try{const r=await api('/api/admin/participants',{method:'POST',body:JSON.stringify({label:e.target.label.value,email:e.target.email.value,start_date:e.target.sd.value})});
    await renderAdmin();showCreds(r.code,r.pin,r.start_date,'New participant created',r.email)}catch(err){toast(err.message,true)}};
  $('#csv').onclick=async()=>{try{const r=await api('/api/admin/export');const b=new Blob([r.csv],{type:'text/csv'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='balance-lab-export.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}catch(err){toast(err.message,true)}};
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=async()=>{const p=list.find(x=>x.code===b.dataset.e);const v=prompt('Gmail address for '+p.code+' (leave empty to remove)',p.email||'');if(v===null)return;
    try{await api(`/api/admin/participants/${encodeURIComponent(p.code)}/email`,{method:'POST',body:JSON.stringify({email:v.trim()})});toast('Gmail saved ✓');await renderAdmin()}catch(err){toast(err.message,true)}});
  document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>viewP(b.dataset.v,list.find(p=>p.code===b.dataset.v)))}
function showCreds(code,pin,sd,title,email){const msg=`Balance Lab (research tracker)\nOpen: ${SITE}\n${email?'You can also sign in with Google using '+email+'\nAlternatively — ':''}Code: ${code}\nPIN: ${pin}${sd?'\nDay 1: '+sd:''}`;
  const d=document.createElement('div');d.className='modal';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
  d.innerHTML=`<div class="modal-box"><p class="eyebrow">${esc(title)}</p><h3>Send these privately</h3><div class="cred"><span>Code</span><b>${esc(code)}</b></div><div class="cred"><span>6-digit PIN</span><b>${esc(pin)}</b></div>${sd?`<div class="cred"><span>Day 1</span><b>${esc(sd)}</b></div>`:''}
  <p class="warn">Copy the PIN now — it is shown only once. If lost, use Reset PIN.</p><textarea readonly rows="6" class="credtext">${esc(msg)}</textarea>
  <div class="btns"><button class="btn" id="cp">Copy message</button><button class="btn ghost" id="cl">Done</button></div></div>`;
  document.body.appendChild(d);const ta=d.querySelector('.credtext');
  d.querySelector('#cp').onclick=async()=>{try{await navigator.clipboard.writeText(msg);toast('Copied ✓')}catch(e){ta.focus();ta.select();toast('Select the text and copy it manually')}};
  d.querySelector('#cl').onclick=()=>d.remove();d.querySelector('#cp').focus()}
async function viewP(code,p){const r=await api('/api/admin/participant/'+encodeURIComponent(code));const s=r.summary,c=r.data.checkin;
  const rowsH=Object.keys(c).sort((a,b)=>a-b).map(d=>{const x=c[d];return `<tr><td>${d}${x._late?' <small>late</small>':''}</td><td>${esc(x.tried)}</td><td>${esc(x.manageable)}</td><td>${esc(x.screen)}</td><td>${esc(x.pickups)}</td><td>${esc(x.difficult)}${x.when?' · '+esc(x.when):''}</td><td>${esc(x.script)}</td><td>${esc(x.activity)}</td><td>${esc(x.note)}</td></tr>`}).join('');
  $('#pd').innerHTML=`<section class="card"><div class="row"><div><p class="eyebrow">Participant</p><h3>${esc(code)}</h3></div><div class="btns">
  <button class="btn ghost sm" id="rp">Reset PIN</button><button class="btn ghost sm" id="st">${p.status==='active'?'Mark withdrawn':'Reactivate'}</button></div></div>
  ${statCards(s)}${chart(s)}<h3 class="sec">Daily entries</h3><div class="tablewrap"><table><thead><tr><th>Day</th><th>Tried</th><th>Manage</th><th>Hrs</th><th>Pick-ups</th><th>Difficult</th><th>Script</th><th>Activity</th><th>Note</th></tr></thead><tbody>${rowsH||'<tr><td colspan="9" class="muted">No check-ins yet</td></tr>'}</tbody></table></div>
  <h3 class="sec">Baseline</h3><pre>${esc(JSON.stringify(r.data.baseline,null,1)||'—')}</pre><h3 class="sec">Weekly & final</h3><pre>${esc(JSON.stringify({weekly:r.data.weekly,final:r.data.final},null,1))}</pre></section>`;
  $('#rp').onclick=async()=>{try{const x=await api(`/api/admin/participants/${encodeURIComponent(code)}/reset-pin`,{method:'POST'});showCreds(code,x.pin,null,'New PIN created')}catch(e){toast(e.message,true)}};
  $('#st').onclick=async()=>{try{await api(`/api/admin/participants/${encodeURIComponent(code)}/status`,{method:'POST',body:JSON.stringify({status:p.status==='active'?'withdrawn':'active'})});await renderAdmin()}catch(e){toast(e.message,true)}};
  $('#pd').scrollIntoView({behavior:'smooth'})}

document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{VIEW=b.dataset.go;render()});
function route(){if(location.hash==='#admin'){ADMIN?renderAdmin():renderAdminLogin()}else{ADMIN=null;render()}}
window.addEventListener('hashchange',route);route();
})();
