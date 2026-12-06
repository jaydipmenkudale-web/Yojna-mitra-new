const $=id=>document.getElementById(id);
const api=async(p,b)=>{const r=await fetch('/api/'+p,{method:b?'POST':'GET',headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined});if(!r.ok)throw new Error(r.status);return r};
const Q=[
{k:'age',t:'num',mr:'तुमचे वय किती आहे?',en:'How old are you?'},
{k:'female',t:'yn',mr:'तुम्ही महिला आहात का?',en:'Are you a woman?'},
{k:'farmer',t:'yn',mr:'तुम्ही शेती करता का?',en:'Do you farm?'},
{k:'land',t:'num',if:p=>p.farmer,mr:'तुमच्याकडे किती एकर जमीन आहे?',en:'How many acres?',ch:['१','२','५']},
{k:'widow',t:'yn',if:p=>p.female,mr:'तुम्ही विधवा आहात का?',en:'Are you a widow?'},
{k:'income',t:'money',mr:'कुटुंबाचे वार्षिक उत्पन्न साधारण किती? (उदा. ५० हजार, १ लाख)',en:'Annual family income?',ch:['५० हजार','१ लाख','२ लाख','४ लाख']},
{k:'ration',t:'ration',mr:'तुमचे रेशन कार्ड कोणते आहे?',en:'Ration card colour?',ch:['पिवळे','केशरी','पांढरे','नाही']},
{k:'kutcha',t:'yn',mr:'तुमचे घर कच्चे आहे का?',en:'Is your house kutcha?'},
{k:'noLpg',t:'yn',if:p=>p.female,mr:'घरी गॅस जोडणी नाही का?',en:'No LPG connection?'},
{k:'taxpayer',t:'yn',mr:'कुटुंबात कोणी आयकर भरतो का?',en:'Does anyone pay income tax?'}];
const LBL={age:'वय',female:'महिला',farmer:'शेतकरी',land:'जमीन (एकर)',widow:'विधवा',income:'उत्पन्न (₹/वर्ष)',ration:'रेशन कार्ड',kutcha:'कच्चे घर',noLpg:'गॅस नाही',taxpayer:'आयकरदाता'};
let P={},cur=null,done=false,AI=false,QP=Promise.resolve(),results=[],docsLang='mr';
const dn=s=>s.replace(/[०-९]/g,c=>'०१२३४५६७८९'.indexOf(c));
const yn=s=>/(नाही|नाहि|नको|\bno\b|nahi)/i.test(s)?false:/(होय|हो\b|आहे|yes|\bho\b|हां|हा\b)/i.test(s)?true:null;
const num=s=>{const m=dn(s).match(/\d+(\.\d+)?/);return m?+m[0]:null};
const money=s=>{s=dn(s);const m=s.match(/(\d+(\.\d+)?)\s*(लाख|lakh|lac|हजार|hazar|thousand|k\b)?/i);if(!m)return null;let v=+m[1],u=(m[3]||'').toLowerCase();if(/लाख|lakh|lac/.test(u))v*=1e5;else if(/हजार|hazar|thousand|k/.test(u))v*=1e3;return v};
const ration=s=>/पिवळ|yellow/i.test(s)?'पिवळे':/केशरी|orange/i.test(s)?'केशरी':/पांढर|white/i.test(s)?'पांढरे':/नाही|none|no/i.test(s)?'नाही':null;
const parse=(q,s)=>({num,yn,money,ration}[q.t])(s);
function extract(s){const t=dn(s);let m;
 if(m=t.match(/(\d+)\s*(वर्ष|वर्षे|वर्षांच|वर्षाची|वर्षाचा|years?|yrs?)/i)||t.match(/वय\s*(\d+)/))P.age=+m[1];
 if(/विधवा|widow/i.test(t)){P.widow=true;P.female=true}
 if(/महिला|बाई|आजी|woman|female/i.test(t))P.female=true;else if(/पुरुष|\bman\b|\bmale\b/i.test(t)){P.female=false;P.widow=false}
 if(/शेतकरी|शेती|farmer|farming/i.test(t))P.farmer=true;
 if(m=t.match(/(\d+(\.\d+)?)\s*(एकर|acre)/i)){P.land=+m[1];P.farmer=true}
 if(/कच्च|kutcha/i.test(t))P.kutcha=true;
 const r=/रेशन|ration|card/i.test(t)?ration(t):null;if(r)P.ration=r}
const nextQ=()=>Q.find(q=>P[q.k]===undefined&&(!q.if||q.if(P)));
// ---- backend calls ----
async function aiExtract(s){if(!AI)return;try{const j=await(await api('extract',{text:s,currentKey:cur?cur.k:''})).json();Object.assign(P,j.facts)}catch{}}
async function evaluate(){try{results=(await(await api('evaluate',{profile:P})).json()).results}catch{results=[]}}
async function advice(q){try{const j=await(await api('advice',{profile:P,question:q||''})).json();if(j.text)say('b',j.text,'🤖 AI')}catch{}}
// ---- UI ----
function say(who,mr,en){const d=document.createElement('div');d.className='m '+who;d.textContent=mr;if(en){const s=document.createElement('small');s.textContent=en;d.append(s)}$('chat').append(d);$('chat').scrollTop=1e9;if(who==='b')speak(mr)}
function speak(t,language='mr',force=false){if((!force&&!$('tts').checked)||!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.replace(/[₹•✔✖?]/g,' '));const v=speechSynthesis.getVoices();const rx=language==='en'?/^en(-|$)/i:/^mr(-|$)/i;const mv=v.find(x=>rx.test(x.lang))||(language==='mr'?v.find(x=>/^hi(-|$)/i.test(x.lang)):null);u.lang=mv?mv.lang:(language==='en'?'en-IN':'mr-IN');if(mv)u.voice=mv;u.rate=.9;speechSynthesis.speak(u)}
function chips(){const ch=cur&&(cur.t==='yn'?['होय','नाही']:cur.ch||[]);$('chips').innerHTML='';(ch||[]).forEach(x=>{const b=document.createElement('button');b.className='chip';b.textContent=x;b.onclick=()=>handle(x);$('chips').append(b)})}
function ask(){cur=nextQ();if(!cur)return finish();say('b',cur.mr,cur.en);chips()}
const handle=s=>{QP=QP.then(()=>run(s))};
async function run(s){s=s.trim();if(!s)return;say('u',s);$('txt').value='';$('chips').innerHTML='';
 if(done){await advice(s);return}
 extract(s);if(s.length>25)await aiExtract(s);
 if(cur&&P[cur.k]===undefined){let v=parse(cur,s);if(v==null||Number.isNaN(v)){await aiExtract(s);v=P[cur.k]!==undefined?P[cur.k]:null}
  if(v==null||Number.isNaN(v)){say('b','माफ करा, समजले नाही. कृपया पुन्हा सांगा.','Sorry, I did not get that.');chips();return}P[cur.k]=v}
 if(P.female===false)P.widow=false;
 await render();ask()}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const docText=value=>typeof value==='string'?value:(value?.[docsLang]||'');
const docUI={mr:{docs:'लागणारी कागदपत्रे',purpose:'कशासाठी',where:'कुठे मिळेल',note:'टीप',required:'आवश्यक',conditional:'लागू असल्यास',optional:'पर्यायी',recommended:'सोबत ठेवा',download:'यादी डाउनलोड',eligibility:'पात्रता तपासा',fill:'फॉर्म भरा',listen:'ऐका',listenEn:'इंग्रजीत ऐका',sources:'अधिकृत स्रोत',yes:'पात्र',maybe:'माहिती अपूर्ण',no:'सध्या अपात्र',unknown:'माहिती अपूर्ण',complete:'आवश्यक पात्रता निकष पूर्ण आहेत.',missing:'उर्वरित माहिती',continue:'चॅटमधील प्रश्नांची उत्तरे द्या.',downloadError:'डाउनलोड करता आले नाही. पुन्हा प्रयत्न करा.'},en:{docs:'Required documents',purpose:'Purpose',where:'Where to get it',note:'Note',required:'Required',conditional:'If applicable',optional:'Optional',recommended:'Keep ready',download:'Download checklist',eligibility:'Check eligibility',fill:'Fill form',listen:'Listen in Marathi',listenEn:'Listen in English',sources:'Official sources',yes:'Eligible',maybe:'More information needed',no:'Not eligible',unknown:'More information needed',complete:'All listed requirements are met.',missing:'Information still needed',continue:'Answer the remaining questions in the chat.',downloadError:'Could not download the checklist. Please try again.'}};
function savedDocIds(id){try{return new Set(JSON.parse(localStorage.getItem('ym-docs-'+id)||'[]'))}catch{return new Set()}}
function docChecklistMarkup(x){const ui=docUI[docsLang],items=x.docs||[],checked=savedDocIds(x.id),progress=items.filter(d=>checked.has(d.id)).length;
 return `<details class="doc-details" id="docs-${esc(x.id)}"><summary><span>📄 ${ui.docs} <span class="doc-count">(${items.length})</span></span><span class="doc-progress" id="doc-progress-${esc(x.id)}">${progress}/${items.length}</span></summary>
 <p class="checklist-note">${esc(docText(x.checklistNote))}</p><ul class="document-list">${items.map((d,i)=>{const kind=ui[d.required]||ui.required;return `<li class="document-item"><label class="document-check"><input type="checkbox" class="doc-checkbox" data-scheme="${esc(x.id)}" data-doc="${esc(d.id)}" ${checked.has(d.id)?'checked':''} aria-label="${esc(docText(d.name))}"><span class="checkmark" aria-hidden="true"></span></label><div class="document-copy"><div class="document-title"><strong>${esc(docText(d.name))}</strong><span class="document-tag ${esc(d.required||'required')}">${kind}</span></div><p><b>${ui.purpose}:</b> ${esc(docText(d.purpose))}</p><p><b>${ui.where}:</b> ${esc(docText(d.where))}</p>${docText(d.note)?`<p class="document-note"><b>${ui.note}:</b> ${esc(docText(d.note))}</p>`:''}</div></li>`}).join('')}</ul>
 <div class="source-list"><b>${ui.sources}:</b> ${(x.sources||[]).map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(docText(s.label))} ↗</a>`).join('')}</div>
 <button class="chip download-checklist" data-action="download" data-id="${esc(x.id)}">⬇️ ${ui.download}</button></details>`}
function eligibilityLabel(status){return docUI[docsLang][status]||status}
async function render(){await evaluate();const known=Q.filter(q=>P[q.k]!==undefined);const tot=Q.filter(q=>!q.if||q.if(P)||P[q.k]!==undefined).length;
 $('pb').style.width=Math.round(known.length/tot*100)+'%';
 $('prof').innerHTML=known.map(q=>{let v=P[q.k];if(typeof v==='boolean')v=v?'होय':'नाही';return`<b>${LBL[q.k]}</b><span>${esc(v)}</span>`}).join('')||'<span style="grid-column:1/3;color:var(--mut)">अजून माहिती नाही</span>';
 const openIds=new Set([...document.querySelectorAll('.doc-details[open]')].map(d=>d.id));
 const T=docsLang==='en'?{yes:'Eligible ✔',maybe:'Possibly eligible',no:'Not eligible'}:{yes:'पात्र ✔',maybe:'कदाचित पात्र',no:'पात्र नाही'};
 $('res').innerHTML=results.map(x=>`<div class="card sch ${esc(x.status)}" id="scheme-${esc(x.id)}"><span class="badge">${T[x.status]} · ${x.score}%</span><h3>${esc(x.name)}</h3><div class="scheme-en">${esc(x.en)}</div><div class="ben">${esc(x.benefit)}</div>
 <ul class="reason-list">${x.reasons.map(r=>`<li>${r.ok===true?'✔':r.ok===false?'✖':'？'} ${esc(r.label)}</li>`).join('')}</ul><div class="bar"><i style="width:${x.score}%"></i></div>
 ${docChecklistMarkup(x)}<div class="eligibility-result" id="eligibility-${esc(x.id)}" aria-live="polite"></div>
 <div class="scheme-actions"><button class="chip" data-action="eligibility" data-id="${esc(x.id)}">✓ ${docUI[docsLang].eligibility}</button><button class="chip" data-action="form" data-id="${esc(x.id)}">📝 ${docUI[docsLang].fill}</button><button class="chip" data-action="listen-mr" data-id="${esc(x.id)}">🔊 ${docsLang==='en'?docUI[docsLang].listen:'ऐका मराठीत'}</button><button class="chip" data-action="listen-en" data-id="${esc(x.id)}">🔊 ${docsLang==='en'?'Listen in English':'ऐका इंग्रजीत'}</button></div></div>`).join('');
 openIds.forEach(id=>{const d=$(id);if(d)d.open=true});
}function setDocsLanguage(lang){docsLang=lang;$('docs-mr').classList.toggle('active',lang==='mr');$('docs-en').classList.toggle('active',lang==='en');$('docs-mr').setAttribute('aria-pressed',String(lang==='mr'));$('docs-en').setAttribute('aria-pressed',String(lang==='en'));render()}
async function checkEligibility(id){await evaluate();await render();const item=results.find(x=>x.id===id);if(!item)return;const box=$('eligibility-'+id),missing=item.reasons.filter(r=>r.ok===null).map(r=>r.label),failed=item.reasons.filter(r=>r.ok===false).map(r=>r.label),ui=docUI[docsLang];if(item.status==='maybe'){box.textContent=`${ui.unknown}: ${missing.join(', ')}. ${ui.continue}`;box.className='eligibility-result pending';$('txt').focus({preventScroll:true});$('chat').scrollIntoView({behavior:'smooth',block:'start'})}else if(item.status==='no'){box.textContent=`${eligibilityLabel('no')}: ${failed.join(', ')}`;box.className='eligibility-result not-eligible'}else{box.textContent=`${eligibilityLabel('yes')}. ${ui.complete}`;box.className='eligibility-result eligible'}}
async function downloadChecklist(id){const ui=docUI[docsLang];try{const response=await fetch(`/api/checklist/${encodeURIComponent(id)}?lang=${docsLang}`);if(!response.ok)throw new Error('download');const blob=await response.blob(),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`yojna-mitra-${id}-${docsLang}-documents.pdf`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}catch{$('eligibility-'+id).textContent=ui.downloadError}}
$('res').addEventListener('change',event=>{const input=event.target.closest('.doc-checkbox');if(!input)return;const ids=savedDocIds(input.dataset.scheme);if(input.checked)ids.add(input.dataset.doc);else ids.delete(input.dataset.doc);localStorage.setItem('ym-docs-'+input.dataset.scheme,JSON.stringify([...ids]));const total=results.find(x=>x.id===input.dataset.scheme)?.docs.length||0;const progress=$(('doc-progress-'+input.dataset.scheme));if(progress)progress.textContent=`${ids.size}/${total}`});
$('res').addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button)return;const {action,id}=button.dataset;if(action==='eligibility')checkEligibility(id);if(action==='form')openForm(id);if(action==='download')downloadChecklist(id);if(action==='listen-mr'||action==='listen-en'){const x=results.find(r=>r.id===id);if(!x)return;const lang=action==='listen-en'?'en':'mr',parts=[x.name,x.en,x.benefit,...x.docs.map(d=>`${docText(d.name)}. ${docText(d.purpose)}. ${docText(d.where)}.`)];if(x.checklistNote)parts.push(docText(x.checklistNote));speak(parts.join('. '),lang,true)}});
$('docs-mr').onclick=()=>setDocsLanguage('mr');$('docs-en').onclick=()=>setDocsLanguage('en');

async function finish(){done=true;await render();const ok=results.filter(x=>x.status==='yes');
 say('b',ok.length?`धन्यवाद! तुम्ही ${ok.length} योजनांसाठी पात्र आहात: ${ok.map(x=>x.name).join(', ')}. कागदपत्रे व फॉर्म उजवीकडे आहे. आता तुम्ही कोणताही प्रश्न विचारू शकता.`:'धन्यवाद! उजवीकडे सर्व योजनांची स्थिती पहा.');if(AI)advice('')}
function openForm(id){const x=results.find(r=>r.id===id),en=docsLang==='en',t=en?{title:'Application guidance',name:'Full name',age:'Age',gender:'Gender',woman:'Woman',man:'Man',village:'Village / Taluka',aadhaar:'Aadhaar number',mobile:'Mobile number',bank:'Bank account / IFSC',income:'Annual income (₹)',land:'Land (acres)',ration:'Ration card',marital:'Marital status',widow:'Widow',download:'Download PDF',listen:'🔊 Listen to instructions',close:'Close',hint:'For guidance only. Confirm final eligibility and benefits with the official office or portal.',speech:'Review this form. Fill in your name, Aadhaar number and bank details yourself.'}:{title:'अर्ज मार्गदर्शन',name:'पूर्ण नाव',age:'वय',gender:'लिंग',woman:'महिला',man:'पुरुष',village:'गाव / तालुका',aadhaar:'आधार क्रमांक',mobile:'मोबाईल',bank:'बँक खाते / IFSC',income:'वार्षिक उत्पन्न (₹)',land:'जमीन (एकर)',ration:'रेशन कार्ड',marital:'वैवाहिक स्थिती',widow:'विधवा',download:'PDF डाउनलोड',listen:'🔊 सूचना ऐका',close:'बंद करा',hint:'फक्त मार्गदर्शनासाठी. अंतिम पात्रता व लाभ अधिकृत कार्यालय / पोर्टलवर तपासा.',speech:'हा फॉर्म तपासा. नाव, आधार क्रमांक आणि बँक तपशील स्वतः भरा.'};
 const F=[[t.name,''],[t.age,P.age||''],[t.gender,P.female===true?t.woman:P.female===false?t.man:''],[t.village,'सांगोला'],[t.aadhaar,''],[t.mobile,''],[t.bank,''],[t.income,P.income??''],[t.land,P.land??''],[t.ration,P.ration||''],[t.marital,P.widow?t.widow:'']];
 $('modal').innerHTML=`<div class="modal"><div class="card"><h2 style="margin-top:0">${t.title} – ${esc(en?x.en:x.name)}</h2>${F.map(f=>`<div class="fld"><label>${esc(f[0])}</label><input value="${esc(f[1])}"></div>`).join('')}
 <div class="row" style="margin-top:12px"><button class="go chip" id="dl">⬇️ ${t.download}</button><button class="chip" id="form-listen">${t.listen}</button><button class="chip" id="form-close">${t.close}</button></div>
 <div class="disc">${t.hint}</div></div></div>`;
 $('form-listen').onclick=()=>speak(t.speech,en?'en':'mr',true);$('form-close').onclick=()=>$('modal').innerHTML='';
 $('dl').onclick=async()=>{const fields=[...document.querySelectorAll('.modal .fld')].map(f=>[f.querySelector('label').textContent,f.querySelector('input').value]);
  const b=await(await api('form',{schemeId:id,fields,lang:docsLang})).blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`yojna-mitra-${id}-${docsLang}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}}
// ---- speech ----
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec;
$('mic').onclick=()=>{if(!SR){$('sr').textContent='व्हॉइस इनपुटसाठी Chrome वापरा किंवा टाईप करा.';return}if(rec){rec.stop();return}speechSynthesis&&speechSynthesis.cancel();
 rec=new SR();rec.lang='mr-IN';rec.interimResults=true;$('mic').classList.add('on');
 rec.onresult=e=>{const t=[...e.results].map(r=>r[0].transcript).join('');$('txt').value=t;if(e.results[e.results.length-1].isFinal)handle(t)};
 rec.onerror=e=>{$('sr').textContent='मायक्रोफोन त्रुटी: '+e.error};rec.onend=()=>{rec=null;$('mic').classList.remove('on')};rec.start()};
$('send').onclick=()=>handle($('txt').value);$('txt').onkeydown=e=>{if(e.key==='Enter')handle($('txt').value)};
async function start(){P={};done=false;$('chat').innerHTML='';$('res').innerHTML='';$('modal').innerHTML='';await render();
 say('b','नमस्कार! मी योजना मित्र. तुमच्याबद्दल थोडे सांगा – उदा. "मी ३८ वर्षांची महिला शेतकरी आहे, १ एकर शेती आहे". किंवा मी प्रश्न विचारतो.','Tell me about yourself by voice or text.');ask()}
$('reset').onclick=start;
$('demo').onclick=async()=>{await start();handle('मी ३८ वर्षांची महिला शेतकरी आहे, १ एकर शेती आहे');['नाही','८० हजार','केशरी','होय','होय','नाही'].forEach(a=>handle(a))};
(async()=>{try{const h=await(await api('health')).json();AI=h.ai;$('aib').textContent=AI?'🤖 AI चालू':'नियम-आधारित मोड'}catch{}start()})();
// Sign-in and bilingual landing page; the existing scheme assistant remains intact behind auth.
const authCopy = {
  mr: { eyebrow:'', brand:'योजना मित्र', intro:'सरकारी योजनांसाठी आवाज-आधारित AI मदतनीस', feature1:'पात्र होताच सूचना', feature2:'माहिती कोणत्याही मोबाईलवर जतन', feature3:'कागदपत्रे व अर्जांचा मागोवा', feature4:'मराठी / English', loginTitle:'लॉगिन करा', registerTitle:'नवीन खाते तयार करा', subtitle:'तुमची माहिती सुरक्षित ठेवा आणि पात्र योजनांच्या सूचना मिळवा.', registerSubtitle:'नोंदणीसाठी तुमचा मोबाईल क्रमांक आणि पासवर्ड भरा.', login:'लॉगिन', register:'नवीन खाते', mobileLabel:'मोबाईल क्रमांक', mobilePlaceholder:'9XXXXXXXXX', passwordLabel:'पासवर्ड', passwordPlaceholder:'पासवर्ड', forgot:'पासवर्ड विसरलात?', showPassword:'दाखवा', hidePassword:'लपवा', passwordHint:'किमान ८ अक्षरे वापरा.', continue:'लॉगिन', create:'खाते तयार करा', guest:'लॉगिनशिवाय पुढे जा →', footer:'योजना मित्र · सरकारी योजनांसाठी तुमचा विश्वासू साथी', invalidMobile:'वैध १० अंकी मोबाईल नंबर टाका.', invalidPassword:'पासवर्ड किमान ८ अक्षरांचा असावा.', reset:'पासवर्ड बदलण्यासाठी OTP आवश्यक आहे. या अॅपमध्ये SMS सुविधा जोडलेली नाही; कृपया SMS सुविधा सुरू झाल्यावर पुन्हा प्रयत्न करा.', noSpeech:'आवाजातील मदतीसाठी Chrome किंवा Edge वापरा. तुम्ही या फॉर्ममध्ये मोबाईल नंबर व पासवर्ड भरू शकता.', loginFailed:'प्रवेश करता आला नाही. तपशील तपासून पुन्हा प्रयत्न करा.', network:'सर्व्हरशी संपर्क झाला नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.' },
  en: { eyebrow:'', brand:'Yojana Mitra', intro:'Voice-first AI assistant for government schemes', feature1:'Get notified when you qualify', feature2:'Save your details on any phone', feature3:'Track documents and applications', feature4:'Marathi / English', loginTitle:'Log in', registerTitle:'Create a new account', subtitle:'Keep your details safe and get updates on schemes you qualify for.', registerSubtitle:'Enter your mobile number and password to create an account.', login:'Log in', register:'Create account', mobileLabel:'Mobile number', mobilePlaceholder:'9XXXXXXXXX', passwordLabel:'Password', passwordPlaceholder:'Password', forgot:'Forgot password?', showPassword:'Show', hidePassword:'Hide', passwordHint:'Use at least 8 characters.', continue:'Log in', create:'Create account', guest:'Continue without logging in →', footer:'Yojana Mitra · Your trusted guide to government schemes', invalidMobile:'Enter a valid 10-digit mobile number.', invalidPassword:'Password must be at least 8 characters.', reset:'Password recovery needs an OTP. SMS delivery is not configured in this app yet. Please try again after SMS support is set up.', noSpeech:'For voice help, use Chrome or Edge. You can enter your mobile number and password in this form.', loginFailed:'Could not sign in. Check your details and try again.', network:'Could not reach the server. Please try again in a moment.' }
};
let authLanguage = 'mr', authMode = 'login';
const authText = key => authCopy[authLanguage][key];
function setAuthLanguage(lang) {
  authLanguage = lang;
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => { const value = authText(el.dataset.i18n); if (value) el.textContent = value; });
  $('mobile').placeholder = authText('mobilePlaceholder'); $('password').placeholder = authText('passwordPlaceholder');
  document.querySelectorAll('.language-option').forEach(b => { const active = b.dataset.lang === lang; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
  updateAuthMode();
}
function updateAuthMode() {
  const registering = authMode === 'register';
  $('login-tab').classList.toggle('active', !registering); $('register-tab').classList.toggle('active', registering);
  $('login-tab').setAttribute('aria-selected', String(!registering)); $('register-tab').setAttribute('aria-selected', String(registering));
  $('welcome-title').textContent = authText(registering ? 'registerTitle' : 'loginTitle');
  document.querySelector('.auth-subtitle').textContent = authText(registering ? 'registerSubtitle' : 'subtitle');
  $('forgot-button').hidden = registering;
  $('password').autocomplete = registering ? 'new-password' : 'current-password';
  $('password-hint').hidden = !registering;
  $('auth-submit').querySelector('[data-i18n]').textContent = authText(registering ? 'create' : 'continue');
  $('auth-message').textContent = ''; $('auth-message').className = 'auth-message';
  clearAuthErrors();
}
function clearAuthErrors() {
  $('mobile-error').textContent = ''; $('password-error').textContent = '';
  document.querySelectorAll('.input-shell').forEach(x => x.classList.remove('invalid'));
}
function showAuthError(field, message) {
  $(field + '-error').textContent = message;
  $(field).closest('.input-shell').classList.add('invalid');
  $(field).focus();
}
function showAuthMessage(message, success = false) {
  $('auth-message').textContent = message;
  $('auth-message').className = 'auth-message' + (success ? ' success' : '');
}
async function authRequest(path, body) {
  const response = await fetch('/api/auth/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || authText('loginFailed'));
  return result;
}
function openAssistant() { document.body.classList.remove('auth-mode'); $('auth-screen').hidden = true; $('app-shell').hidden = false; }
function showLogin() { $('app-shell').hidden = true; $('auth-screen').hidden = false; document.body.classList.add('auth-mode'); $('password').value = ''; $('auth-form').reset(); authMode = 'login'; updateAuthMode(); }
document.querySelectorAll('.language-option').forEach(b => b.addEventListener('click', () => setAuthLanguage(b.dataset.lang)));
document.querySelectorAll('.auth-tab').forEach(b => b.addEventListener('click', () => { authMode = b.dataset.mode; updateAuthMode(); }));
$('mobile').addEventListener('input', () => { $('mobile').value = $('mobile').value.replace(/\D/g, '').slice(0, 10); $('mobile-error').textContent = ''; $('mobile').closest('.input-shell').classList.remove('invalid'); });
$('password').addEventListener('input', () => { $('password-error').textContent = ''; $('password').closest('.input-shell').classList.remove('invalid'); });
$('password-toggle').addEventListener('click', () => {
  const input = $('password'), visible = input.type === 'password'; input.type = visible ? 'text' : 'password';
  $('password-toggle').setAttribute('aria-label', visible ? authText('hidePassword') : authText('showPassword')); $('password-toggle').title = visible ? authText('hidePassword') : authText('showPassword'); $('password-toggle').textContent = visible ? authText('hidePassword') : authText('showPassword');
});
$('auth-form').addEventListener('submit', async event => {
  event.preventDefault(); clearAuthErrors(); showAuthMessage('');
  const mobile = $('mobile').value.trim(), password = $('password').value;
  if (!/^\d{10}$/.test(mobile)) return showAuthError('mobile', authText('invalidMobile'));
  if (password.length < 8) return showAuthError('password', authText('invalidPassword'));
  const button = $('auth-submit'); button.disabled = true;
  try {
    await authRequest(authMode === 'register' ? 'register' : 'login', { mobile, password }); openAssistant();
  } catch (error) { showAuthMessage(error.message || authText('loginFailed')); }
  finally { button.disabled = false; }
});
$('forgot-button').addEventListener('click', () => {
  clearAuthErrors();
  if (!/^\d{10}$/.test($('mobile').value.trim())) return showAuthError('mobile', authText('invalidMobile'));
  showAuthMessage(authText('reset'));
});
$('voice-help').addEventListener('click', () => {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return showAuthMessage(authText('noSpeech'));
  speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(authText('noSpeech')); utterance.lang = authLanguage === 'mr' ? 'mr-IN' : 'en-IN'; speechSynthesis.speak(utterance);
  showAuthMessage(authText('noSpeech'), true);
});
$('guest-button').addEventListener('click', async () => { await start(); openAssistant(); });
$('logout').addEventListener('click', async () => { try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } finally { showLogin(); } });
setAuthLanguage('mr');
(async () => {
  try { const response = await fetch('/api/auth/me', { credentials: 'same-origin' }); const state = await response.json(); if (state.authenticated) openAssistant(); }
  catch { showAuthMessage(authText('network')); }
})();









