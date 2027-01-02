importScripts('selectors.js','engine.js','guard.js','license-config.js','license.js');
const base='https://www.instagram.com/';
let busy=false;
// The tester build (npm run package:tester) carries tester/tester.js and can never run a live task.
const TESTER=(()=>{try{return (chrome.runtime.getManifest().content_scripts||[]).some(c=>(c.js||[]).includes('tester/tester.js'));}catch{return false;}})();
const LIVE_OFF='This is the TEST build: preview only. Live tasks are switched off.';
// Errors raised before any click is sent; safe to retry while Instagram finishes rendering.
const RETRYABLE=/did not render this page|Something went wrong|No posts appeared|Cannot identify this post author|Could not find the|dialog did not open|Cannot identify post action bar|Post Like button unavailable|Follow control unavailable/;
// Pauses that need a person (not a one-click Resume).
const NEEDS_HUMAN=/captcha|verify|verification|restricted|Sign in|Daily cap|interrupted|restarted|unknown/i;
const HISTORY_MAX=5000,RECEIPT_MAX_AGE=90*864e5,LOG_MAX=1500;
const BADGE={running:['ON','#1fae7c'],paused:['!','#f43f5e'],completed:['✓','#7b5cf0']};
function badge(job){const b=BADGE[job?.status];chrome.action.setBadgeText({text:b?b[0]:''});if(b)chrome.action.setBadgeBackgroundColor({color:b[1]});}
const save=job=>{badge(job);return chrome.storage.local.set({job});};
chrome.storage.local.get('job').then(({job})=>badge(job));

// Debug log: a rolling record of what Aurora did and what the page looked like when something went wrong (see report.js).
let logChain=Promise.resolve();
function dlog(level,msg,data){
 const e={t:Date.now(),l:level,m:String(msg).slice(0,600)};if(data!==undefined&&data!=='')e.d=String(typeof data==='string'?data:JSON.stringify(data)).slice(0,2500);
 logChain=logChain.then(async()=>{const {debugLog=[]}=await chrome.storage.local.get('debugLog');debugLog.push(e);await chrome.storage.local.set({debugLog:debugLog.slice(-LOG_MAX)});}).catch(()=>{});
 return logChain;
}
const short=u=>String(u||'').split('?')[0];
function closeStep(job,step,r,note){(job.finished??=[]).push({label:step.label||short(step.url),state:r&&(r.performed||r.preview)?'done':'skipped',n:r?.count||(r&&(r.performed||r.preview)?1:0),note});if(job.finished.length>200)job.finished.shift();}
const ctx=r=>[r?.trace?.length?'page trace: '+r.trace.join(' | '):'',r?.stack?'page error stack:\n'+r.stack:'',r?.diag||''].filter(Boolean).join('\n');
globalThis.addEventListener?.('unhandledrejection',e=>dlog('error','Unhandled error in background',String(e.reason?.stack||e.reason).split('\n').slice(0,5).join('\n')));

// One status notification that is replaced, never stacked.
const NOTE='aurora-status';
async function notify(title,message,{resume=false}={}){
 const o={type:'basic',iconUrl:'icons/icon128.png',title,message:String(message||'').slice(0,250),priority:2,requireInteraction:true};
 try{await chrome.notifications.create(NOTE,resume?{...o,buttons:[{title:'Resume'},{title:'Open studio'}]}:o);}
 catch{try{await chrome.notifications.create(NOTE,o);}catch{}}
}
async function openStudio(){const url=chrome.runtime.getURL('dashboard.html');const [t]=await chrome.tabs.query({url});if(t){await chrome.tabs.update(t.id,{active:true});await chrome.windows.update(t.windowId,{focused:true});}else await chrome.tabs.create({url});}
chrome.notifications.onClicked.addListener(async id=>{chrome.notifications.clear(id);if(id===LOOK){if(look)await focusTab({tabId:look.tab});else await showWork().catch(()=>{});return;}await openStudio();});
chrome.notifications.onButtonClicked.addListener(async(id,index)=>{chrome.notifications.clear(id);if(index===0){try{await dlog('info','Resume pressed on the Chrome notification');await resumeTask();}catch{await openStudio();}}else await openStudio();});

async function log(message,url){const {history=[]}=await chrome.storage.local.get('history');history.push({time:Date.now(),message,url});await chrome.storage.local.set({history:history.slice(-HISTORY_MAX)});}
async function schedule(job){await chrome.alarms.create('step',{when:Date.now()+Math.max(1000,(job.nextAt||0)-Date.now())});}
// Wait after each counted action (like/follow/comment, or a preview of one): never shorter than the user's setting, plus 0-40% random extra so the rhythm is not mechanical.
const pause=job=>Math.round(job.config.delay*1000*(1+Math.random()*0.4));
// Short, natural pause used after reading a profile or skipping a post (nothing was sent), so the first action starts quickly.
const quick=()=>Math.round((4+Math.random()*5)*1000);

// Optional daily cap on live actions (0 = off).
const today=()=>new Date().toDateString();
async function dailyCount(){const {daily}=await chrome.storage.local.get('daily');return daily?.day===today()?daily.count:0;}
async function bumpDaily(){await chrome.storage.local.set({daily:{day:today(),count:(await dailyCount())+1}});}

// Bring the task tab to the front so a captcha can be solved right away.
async function focusTab(job){try{await chrome.tabs.update(job.tabId,{active:true});const t=await chrome.tabs.get(job.tabId);let small=false;try{small=(await chrome.windows.get(t.windowId)).state==='minimized';}catch{}await chrome.windows.update(t.windowId,small?{focused:true,state:'normal'}:{focused:true,drawAttention:true});return true;}catch{return false;}}
// ---- Aurora's own window: tasks run there, so the person's tabs are never touched and they can go on working --------------------------
const CLOSED='The Aurora window was closed. Press Resume to open it again.',LOOK='aurora-window';
// The open Aurora window, or null. Kept in storage because Chrome can restart this background script at any time.
async function workWin(){const {workWin:w}=await chrome.storage.local.get('workWin');if(!w)return null;try{if((await chrome.tabs.get(w.tabId)).windowId===w.id)return w;}catch{}await chrome.storage.local.remove('workWin');return null;}
async function openWork(url){
 const old=await workWin();if(old){await chrome.tabs.update(old.tabId,{url});await focusTab(old);return{id:old.tabId,window:true};}
 const o={url,type:'popup',focused:true,width:1100,height:800};
 // At the right-hand side of the window in use, and never larger than it.
 try{const f=await chrome.windows.getLastFocused({windowTypes:['normal']});if(f?.width&&f.state!=='minimized'){o.width=Math.max(900,Math.min(1100,f.width-80));o.height=Math.max(600,Math.min(800,f.height-80));o.left=Math.max(0,Math.round(f.left+f.width-o.width-20));o.top=Math.max(0,Math.round(f.top+60));}}catch{}
 let w;try{w=await chrome.windows.create(o);}catch{const {left,top,...x}=o;w=await chrome.windows.create(x);} // that spot is off the screen
 const id=w?.tabs?.[0]?.id;if(id==null)throw Error('no tab in the new window');
 await chrome.storage.local.set({workWin:{id:w.id,tabId:id}});try{await chrome.tabs.update(id,{autoDiscardable:false});}catch{}
 await dlog('info','Working in its own window');return{id,window:true};
}
// Forgotten at once, closed a moment later: a new task never gets a window that is about to close.
async function closeWork(ms){const w=await workWin();chrome.notifications.clear(LOOK);if(!w)return;await chrome.storage.local.remove('workWin');setTimeout(()=>{Promise.resolve(chrome.windows.remove(w.id)).catch(()=>{});},ms);}
let closedByUser=false;
chrome.windows.onRemoved.addListener(async id=>{const {workWin:w}=await chrome.storage.local.get('workWin');if(w?.id!==id)return;await chrome.storage.local.remove('workWin');chrome.notifications.clear(LOOK);await dlog('warn','The Aurora window was closed');if(reading){closedByUser=true;stopReading=true;}});
// Chrome puts a page that nobody can see to sleep: clicking still works there, but lists load no further. The page script reports it, Aurora
// shows its window once by itself, and after that only asks with a notification. "Uncovered" = it can be seen again.
const COVERED='Waiting: show the Aurora window so that Instagram can load more.';let look=null;
async function covered(tab){
 if(reading&&stopReading)return{ok:true,stop:true};
 if(look?.tab!==tab.id)look={tab:tab.id,asked:0};
 if(!look.shown){look.shown=Date.now();await dlog('info','The page is covered and has to load more: showing it');await focusTab({tabId:tab.id});}
 else if(Date.now()-look.shown>3000&&Date.now()-look.asked>600000){look.asked=Date.now();try{await chrome.notifications.create(LOOK,{type:'basic',iconUrl:'icons/icon128.png',title:'Aurora needs its window for a moment',message:'Instagram only loads more while its window can be seen. Click here to show it. A corner of it is enough.',priority:2,requireInteraction:true});}catch{}}
 await say(COVERED);return{ok:true};
}
async function say(text){
 if(reading){const {own}=await chrome.storage.local.get('own');if(own?.state==='running')await chrome.storage.local.set({own:{...own,time:Date.now(),text:text||'Reading…'}});return;}
 const {job,walk}=await chrome.storage.local.get(['job','walk']);if(job?.status==='running')await chrome.storage.local.set({walk:{...(walk?.id===job.id?walk:{id:job.id,acted:0,until:0,n:0,max:0}),text,time:Date.now()}});
}
async function showWork(){const w=await workWin();if(!w||!await focusTab(w))throw Error('The Aurora window is not open.');return{ok:true};}
async function draftToPreview(){try{const {draft}=await chrome.storage.local.get('draft');if(draft&&draft.dry===false)await chrome.storage.local.set({draft:{...draft,dry:true}});}catch{}}
async function finish(job){
 job.status='completed';if(job.window)await closeWork(2000);if(!job.config.dry)await draftToPreview();job.message=`Session complete: ${job.done||0} ${job.config.dry?'previewed':'actions confirmed'}, ${job.skipped||0} skipped.`;
 await save(job);await log(job.message);await dlog('info','Task finished: '+job.message);await chrome.alarms.clear('step');await notify('Aurora finished ✓',job.message);
}
// Send a step to the task tab; if the content script is missing (extension reloaded, tab opened earlier), attach it once and retry.
const PAGE_FILES=['words.js','selectors.js','dom.js','comments.js','facts.js','content.js'];
async function sendStep(job,step){
 const began=Date.now();
 const msg={action:'step',step,config:step.act?{...job.config,action:step.act,...(step.comment?{comment:step.comment,commentMany:false}:{})}:job.config,jobId:job.id};
 try{return await chrome.tabs.sendMessage(job.tabId,msg);}
 catch(err){
  let gone=false;try{await chrome.tabs.get(job.tabId);}catch{gone=true;}
  if(gone){
   // Only a click that was sent and not yet confirmed is uncertain. Anything else can simply go on after Resume.
   const {receipts={}}=await chrome.storage.local.get('receipts');
   if(Object.values(receipts).some(r=>r.status==='attempted'&&r.time>=began))throw Error('The Aurora window was closed while an action was being sent, so its outcome is unknown. Check Instagram, stop this task and create a new one for the rest.');
   return{error:CLOSED};
  }
  await dlog('warn','Page script not reachable, re-attaching it',String(err?.message||err));
  try{await chrome.scripting.executeScript({target:{tabId:job.tabId},files:PAGE_FILES});return await chrome.tabs.sendMessage(job.tabId,msg);}
  catch(err2){throw Error('Instagram content script is unavailable. Refresh the page in the Aurora window and resume.'+(err2?.message?' ('+String(err2.message).slice(0,120)+')':''));}
 }
}
// The never touch list: friends, customers and competitors. Read fresh for every step, so a name added now counts at once.
async function neverNames(){const {neverList={}}=await chrome.storage.local.get('neverList'),names=new Set();for(const t of Object.values(neverList))for(const x of String(t||'').split(/[\s,]+/).filter(Boolean)){try{names.add(AuroraEngine.profile(x));}catch{}}return [...names];}
async function tick(){
 if(busy)return;busy=true;
 try{
  const {job}=await chrome.storage.local.get('job');if(job?.status!=='running')return;
  if(!job.queue.length||(job.done||0)>=job.config.limit){await finish(job);return;}
  if(TESTER&&job.config.dry===false)throw Error(LIVE_OFF);
  if(job.config.dry===false){const lic=await AuroraLicense.check();if(!lic.allowed)throw Error('License: '+lic.message);}
  if(job.inFlight)throw Error('The last action was interrupted and its outcome is unknown. Check Instagram manually, stop this task, and create a new task for remaining targets.');
  if(Date.now()<(job.nextAt||0)){await schedule(job);return;}
  job.config.never=await neverNames();const step=job.queue[0];let tab;try{tab=await chrome.tabs.get(job.tabId);}catch{throw Error(job.window?CLOSED:'The task tab was closed. Resume to open a new tab.');}
  if(tab.status!=='complete'){job.nextAt=Date.now()+2000;await save(job);await schedule(job);return;}
  if(AuroraSelectors.pageKey(tab.url)!==AuroraSelectors.pageKey(step.url)){
   if(job.navigation?.target===step.url&&job.navigation.attempts>=2)throw Error('Instagram redirected away from this target. Check the Aurora window and resume; Aurora stopped retrying the URL.');
   job.navigation={target:step.url,attempts:job.navigation?.target===step.url?job.navigation.attempts+1:1};job.message='Opening '+step.url;job.nextAt=Date.now()+2000;await save(job);await dlog('info','Opening '+short(step.url)+(job.navigation.attempts>1?` (attempt ${job.navigation.attempts})`:''));await chrome.tabs.update(job.tabId,{url:step.url});await schedule(job);return;
  }
  const action=['account','engage','walk'].includes(step.kind)&&!job.config.dry;let room=null;
  if(action){const c=await AuroraGuard.cap(job.config.dailyCap);if(c.cap){const used=await dailyCount();if(used>=c.cap)throw Error(AuroraGuard.full(c));room=c.cap-used;}}
  job.navigation=null;job.message='Reading Instagram: '+step.kind;await save(job);
  if(action){job.inFlight=true;await save(job);}
  await dlog('info',`Step ${step.kind} ${short(step.url)}${job.config.dry?' [preview]':''}`);
  const r=await sendStep(job,step.kind==='walk'?{...step,done:job.done||0,room}:step);
  // A profile walk that broke off half-way still did some real actions: count them, so the daily limit stays true.
  if(action&&step.kind==='walk'&&!r?.performed){const {walk}=await chrome.storage.local.get('walk'),j=(await chrome.storage.local.get('job')).job;if(walk?.id===job.id&&walk.acted>0&&j?.id===job.id){await chrome.storage.local.remove('walk');for(let i=0;i<walk.acted;i++)await bumpDaily();await AuroraGuard.mark();const act=step.act||job.config.action;for(const x of [job,j]){x.done=(x.done||0)+walk.acted;if(act in (x.counts||{}))x.counts[act]+=walk.acted;}await chrome.storage.local.set({job:j});}}
  const latest=(await chrome.storage.local.get('job')).job;if(latest?.id!==job.id||latest.status!=='running')return;
  job.inFlight=false;await save(job);
  if(r?.error&&RETRYABLE.test(r.error)&&(job.retries||0)<3){job.retries=(job.retries||0)+1;job.message=`Instagram was still loading (${r.error}) Retrying ${job.retries}/3…`;job.nextAt=Date.now()+8000;
  // Instagram's own error page never fixes itself, so reload it: the first and last retry reload, the second tries the other form of a hashtag address.
  if(/Something went wrong/.test(r.error)){try{const tag=step.kind==='posts'?AuroraSelectors.pageKey(step.url):'';const alt=job.retries===2&&String(tag).startsWith('tag:')?'https://www.instagram.com/explore/tags/'+encodeURIComponent(tag.slice(4))+'/':null;if(alt)await chrome.tabs.update(job.tabId,{url:alt});else await chrome.tabs.reload(job.tabId);}catch{}}
  await save(job);await dlog('warn',`Retry ${job.retries}/3 after: ${r.error}`,ctx(r));await schedule(job);return;}
  if(r?.error){await dlog('error','Step failed: '+r.error,ctx(r));throw Error(r.error);}if(!r)throw Error('Instagram returned no result.');
  job.retries=0;
  if(r.wait){job.message=r.wait;job.nextAt=Date.now()+3000;await save(job);await schedule(job);return;}
  try{await chrome.storage.local.remove('walk');}catch{}job.queue.shift();const left=step.kind==='users'?new Set((r.users||[]).filter(x=>(job.config.never||[]).includes(String(x).replace(/^@/,'').toLowerCase()))).size:0,more=AuroraEngine.expand(job,step,r);job.queue.unshift(...more);
  // Targets finished so far (for "Target 2 of 5"); a discovery step is replaced by the targets it found.
  if(['walk','account','engage'].includes(step.kind))closeStep(job,step,r);else job.total=Math.max((job.finished?.length||0),(job.total||0)-1+more.length);
  let gap=quick();
  if(['users','posts','author'].includes(step.kind))job.message=`Discovered ${more.length} ${step.kind==='posts'?'posts':'profiles'}. ${r.note||''}${left?` ${left} on your never touch list.`:''}`;
  else{if(r.performed||r.preview){const n=step.kind==='walk'?Math.max(1,r.count||1):1;gap=pause(job);job.done=(job.done||0)+n;if(r.performed){job.counts[step.act||job.config.action]+=n;for(let i=0;i<n;i++)await bumpDaily();await AuroraGuard.mark();}else{job.previewed+=n;AuroraGuard.collect(job,r);}job.skipped=(job.skipped||0)+(r.skipped||0);}else job.skipped+=Math.max(1,r.skipped||0);job.liked=job.counts.like;job.message=r.message;}
  await log(job.message,step.url);await dlog('info','→ '+job.message,/^Skipped/.test(job.message||'')?ctx(r):undefined);
  if(!job.queue.length||(job.done||0)>=job.config.limit){await finish(job);return;}
  job.nextAt=Date.now()+gap;await save(job);await schedule(job);
 }catch(e){
  const {job}=await chrome.storage.local.get('job'),kind=AuroraGuard.alarm(e.message);if(kind)await AuroraGuard.hold(kind);
  if(job?.status==='running'){
   // A captcha, a security check or a restriction ends the task for good; anything else pauses it.
   job.status=kind?'stopped':'paused';job.message=e.message;await save(job);await chrome.alarms.clear('step');await log(e.message);if(kind){if(!job.config.dry)await draftToPreview();await focusTab(job);}
   await dlog('error',(kind?'Stopped: ':'Paused: ')+e.message,String(e.stack||'').split('\n').slice(0,4).join('\n'));
   if(kind)await notify('Aurora stopped to protect your account',e.message+' Live tasks stay off for 24 hours.');
   else await notify('Aurora paused — needs you',e.message+(NEEDS_HUMAN.test(e.message)?' Open Aurora to review.':' Press Resume to continue.'),{resume:!NEEDS_HUMAN.test(e.message)});
  }}
 finally{busy=false;}
}
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='step')tick();});
// Opens Aurora's own window. If Chrome refuses it: the site tab you already have open (most recently used first), or a new one.
async function taskTab(url,own){
 if(own!=null)return chrome.tabs.update(own,{url,active:true});look=null;
 try{return await openWork(url);}catch(e){await dlog('warn','Could not open a separate window, using a tab instead',String(e?.message||e));}
 try{const tabs=(await chrome.tabs.query({url:base+'*'})).filter(t=>t.id!=null).sort((a,b)=>(b.active?1:0)-(a.active?1:0)||(b.lastAccessed||0)-(a.lastAccessed||0));
  if(tabs[0]){const t=await chrome.tabs.update(tabs[0].id,{url,active:true});await dlog('info','Using your open tab');return t||tabs[0];}}catch{}
 return chrome.tabs.create({url});
}
// Opens a page in the task tab, waits for it and asks the page script something (attaching the script once if it is missing).
let askedTab=null,reading=false,stopReading=false;const SHUT='The Aurora window was closed before it was done. Start again and leave that window open; you can work in your other windows.';
async function askPage(url,msg,own){
 const tab=await taskTab(url,own);askedTab=tab.id;
 for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,500));const t=await chrome.tabs.get(tab.id);if(t.status==='complete'&&t.url?.startsWith(base))break;}
 await new Promise(r=>setTimeout(r,1500));const ask=()=>chrome.tabs.sendMessage(tab.id,msg);
 try{return await ask();}catch{await chrome.scripting.executeScript({target:{tabId:tab.id},files:PAGE_FILES});return ask();}
}
// "Check Instagram": opens a few pages, reads them and saves a list of what works. Clicks nothing.
async function healthCheck(dash){
 reading=true;stopReading=closedByUser=false;const put=o=>chrome.storage.local.set({health:{time:Date.now(),...o}}),rows=[],own=TESTER&&dash?.url?.startsWith(base)?dash.id:null;
 try{
  await put({state:'running',rows});let post=null;
  for(const [page,url] of [['home',base],['profile',base+'instagram/'],['post',null]]){
   if(!url&&!post)continue;if(stopReading)throw Error(SHUT);const r=await askPage(url||post,{action:'health',page},own);if(!r||r.error)throw Error(r?.error||'No answer from the page.');
   post=r.post||post;rows.push(...(r.rows||[]));await put({state:'running',rows});if(rows.some(x=>x.name==='Instagram page'))break;
  }
  await dlog(rows.every(r=>r.ok)?'info':'warn','Instagram check: '+rows.map(r=>r.name+' '+(r.ok?'OK':'PROBLEM')).join(', '),rows.filter(r=>!r.ok).map(r=>r.name+': '+r.detail).join('\n'));
  await put({state:'done',rows});
 }catch(e){await dlog('error','Instagram check failed: '+e.message);await put({state:'done',rows:[...rows,{name:'Instagram page',ok:false,detail:closedByUser?SHUT:e.message}]});}
 finally{reading=false;if(await workWin())await closeWork(1000);else try{if(dash?.id){await chrome.tabs.update(dash.id,{active:true});await chrome.windows.update(dash.windowId,{focused:true});}}catch{}}
}
// Reply helper, best posts and unfollow helper: open the person's own pages one by one, and read them. Nothing is liked, written, sent or unfollowed.
const LIST_MAX=3000;
async function ownPages(kind,count,dash){
 reading=true;stopReading=closedByUser=false;let keep=false;const own=TESTER&&dash?.url?.startsWith(base)?dash.id:null,put=o=>chrome.storage.local.set({own:{kind,time:Date.now(),...o}}),rest=(a,b)=>new Promise(r=>setTimeout(r,a+Math.random()*(b-a)));
 try{
  const ask=async(url,what,x={})=>{
   if(stopReading)throw Error('Stopped.');const msg={action:'readOwn',what,url,...x},r=x.more?await chrome.tabs.sendMessage(askedTab,msg):await askPage(url,msg,own);
   if(stopReading)throw Error('Stopped.');if(!r||r.error)throw Error(r?.error||'No answer from the page.');return r;};
  await put({state:'running',text:'Looking up your account…'});const {me}=await ask(base,'me'),home=base+me+'/';
  if(kind==='back'){
   const read=async source=>{
    let r=await ask(home,'list',{me,source,max:LIST_MAX});for(let i=0;!r.end&&i<200;i++){await put({state:'running',text:`Reading your ${source}: ${r.names.length}${r.total!=null?' of '+r.total:''}…`});r=await ask(home,'list',{me,source,max:LIST_MAX,more:true});}
    // Saying "does not follow you" about somebody is only fair when the list was read to its end. A few closed accounts are always counted but not shown.
    const n=r.names.length;if(r.total==null)throw Error(`Instagram did not say how many ${source} you have, so Aurora cannot tell whether the list is complete.`);
    if(n>=LIST_MAX&&r.total>n)throw Error(`You have more than ${LIST_MAX} ${source}. That is too many to read safely, so Aurora shows no names.`);
    if(r.total-n>Math.max(2,r.total*.05))throw Error(`Instagram showed only ${n} of your ${r.total} ${source}. With an incomplete list Aurora could name people who do follow you, so it shows no names. Try again later.`);return r;};
   const followers=await read('followers');await rest(2000,4000);const following=await read('following'),fans=new Set(followers.names),names=following.names.filter(n=>!fans.has(n));
   await chrome.storage.local.set({back:{time:Date.now(),me,followers:followers.total,following:following.total,missing:Math.max(0,followers.total-followers.names.length),names}});
   const text=`You follow ${following.names.length} accounts; ${names.length} of them do not follow you back.`;await put({state:'done',text});await dlog('info','Unfollow helper: '+text);return;
  }
  await put({state:'running',text:'Reading your posts…'});const {posts}=await ask(home,'grid',{max:Math.max(12,count+3)});
  if(!posts.length){await put({state:'done',text:'No posts were found on your profile.'});if(kind==='report')await chrome.storage.local.set({report:{time:Date.now(),me,rows:[]}});return;}
  const pick=[...posts].sort((a,b)=>(b.time||0)-(a.time||0)).slice(0,count),rows=[];let fresh=0,unread=0;
  for(const [i,v] of pick.entries()){
   await put({state:'running',text:`Post ${i+1} of ${pick.length}…`});if(i)await rest(1500,3500);
   const r=await ask(v.url,'post',{me,max:kind==='replies'?40:0});rows.push(r.post);if(r.unread)unread++;
   if(kind==='replies'){
    const {inbox={}}=await chrome.storage.local.get('inbox');
    for(const x of r.list){const id=v.url.split('/')[4]+'|'+x.user+'|'+x.text.slice(0,200);if(inbox[id])continue;inbox[id]={user:x.user,text:x.text.slice(0,500),url:v.url,link:x.url.startsWith(base)?x.url:v.url,post:r.post.text.slice(0,70),t:Date.now()};fresh++;}
    await chrome.storage.local.set({inbox:Object.fromEntries(Object.entries(inbox).sort((a,b)=>a[1].t-b[1].t).slice(-1500))});
   }
  }
  if(kind==='report')await chrome.storage.local.set({report:{time:Date.now(),me,rows}});
  const blind=rows.filter(r=>r.likes==null).length,text=kind==='replies'?`${fresh} new comment${fresh===1?'':'s'} on ${pick.length} post${pick.length===1?'':'s'}.${unread?` The comments of ${unread} could not be opened.`:''}`:`${rows.length} posts read.${blind?` ${blind} did not show the number of likes.`:''}`;
  await put({state:'done',text});await dlog('info',(kind==='replies'?'Reply helper: ':'Best posts: ')+text);
 }catch(x){const e=closedByUser?Error(SHUT):x,k=AuroraGuard.alarm(e.message);if(k){keep=true;await AuroraGuard.hold(k);}await dlog(e.message==='Stopped.'?'info':'error','Reading your own pages ended: '+e.message);await put({state:'done',text:e.message,bad:e.message!=='Stopped.'});}
 finally{reading=false;const w=await workWin();if(w){if(keep)await focusTab(w);else await closeWork(1000);}else try{if(dash?.id){await chrome.tabs.update(dash.id,{active:true});await chrome.windows.update(dash.windowId,{focused:true});}}catch{}}
}
async function resumeTask(){
 const {job}=await chrome.storage.local.get('job');if(!job)throw Error('Create a task first.');
 if(job.config?.dry===false){await AuroraGuard.check();const lic=await AuroraLicense.check();if(!lic.allowed)throw Error(lic.message);}
 if(job.inFlight)throw Error('Interrupted action: check Instagram manually, then stop this task and create a new task for remaining targets.');
 if(job.version!==2)throw Error('Stop the old-version task and create a new task.');if(job.status!=='paused')throw Error('Only paused tasks can resume.');
 const w=job.window?await workWin():null;
 if(job.window&&w?.tabId!==job.tabId){const t=await taskTab(job.queue[0]?.url||base);job.tabId=t.id;job.window=!!t.window;}
 else try{await chrome.tabs.get(job.tabId);}catch{job.tabId=(await chrome.tabs.create({url:job.queue[0]?.url||base})).id;}
 job.status='running';job.navigation=null;job.retries=0;job.nextAt=Date.now()+1000;job.message='Resumed.';
 await save(job);await schedule(job);await dlog('info','Resumed');return{ok:true,message:job.message};
}
async function skipTarget(){
 if(busy)throw Error('A step is still finishing. Wait for its result before skipping.');
 const {job}=await chrome.storage.local.get('job');if(job?.status!=='paused')throw Error('Only a paused task can skip its current target.');
 const step=job.queue.shift();if(!step)throw Error('There is no target left to skip.');
 closeStep(job,step,null,'skipped by you');job.skipped=(job.skipped||0)+1;job.inFlight=false;job.retries=0;job.navigation=null;
 await dlog('info','You skipped '+short(step.url));
 if(!job.queue.length){await save(job);await finish(job);return{ok:true,message:job.message};}
 job.message='Skipped '+(step.label||'that target')+'. Continuing with the next one.';await save(job);await log(job.message);
 return resumeTask();
}
chrome.runtime.onMessage.addListener((m,s,respond)=>{
 const ownPage=[chrome.runtime.getURL('dashboard.html'),chrome.runtime.getURL('popup.html')].includes(s.url?.split(/[?#]/)[0]);
 const panel=s.tab&&s.url?.startsWith(base)&&['openStudio','previewProfile','pause','resume','stop','skipTarget'].includes(m.action);
 const tester=TESTER&&s.id===chrome.runtime.id&&!!s.tab&&!!s.url?.startsWith(base)&&/^tester:(start|health|own|ownStop|pause|resume|stop|skipTarget)$/.test(m.action);if(tester)m={...m,action:m.action.slice(7)};
 // From Aurora's script in the page: a wait that Chrome does not slow down while the page is covered, and "covered" / "uncovered".
 if(s.id===chrome.runtime.id&&s.tab&&s.url?.startsWith(base)){
  if(m.action==='nap'){const ms=Number(m.ms);if(!(ms>=0&&ms<=25000)){respond({ok:false});return;}setTimeout(()=>respond({ok:true}),ms);return true;}
  if(m.action==='covered'){covered(s.tab).then(respond,()=>respond({ok:true}));return true;}
  if(m.action==='uncovered'){chrome.notifications.clear(LOOK);say('').then(()=>respond({ok:true}),()=>respond({ok:true}));return true;}
 }
 if(s.id!==chrome.runtime.id||(!ownPage&&!panel&&!tester)){respond({ok:false,error:'Dashboard commands only.'});return;}
 (async()=>{
  if(m.action==='openStudio'){await chrome.tabs.create({url:chrome.runtime.getURL('dashboard.html')});return{ok:true};}
  if(m.action==='previewProfile')m={action:'start',config:{action:'like',mode:'users',target:m.target,perUser:3,limit:3,scanLimit:3,delay:20,maxAge:0,dailyCap:0,exclude:'',dry:true,videos:false}};
  if(m.action==='health'){const {job}=await chrome.storage.local.get('job');if(['running','paused'].includes(job?.status))throw Error('Stop or finish the current task first.');if(busy||reading)throw Error('Aurora is still busy with Instagram. Try again shortly.');healthCheck(s.tab);return{ok:true,started:true};}
  if(m.action==='own'){const {job}=await chrome.storage.local.get('job');if(['running','paused'].includes(job?.status))throw Error('Stop or finish the current task first.');if(busy||reading)throw Error('Aurora is still busy with Instagram. Try again shortly.');if(!['replies','report','back'].includes(m.kind))throw Error('Unknown request.');ownPages(m.kind,Math.max(1,Math.min(30,Math.round(Number(m.count))||5)),s.tab);return{ok:true,message:'Started. Aurora only reads.'};}
  if(m.action==='showWork')return showWork();
  if(m.action==='ownStop'){stopReading=true;return{ok:true,message:'Stopping…'};}
  if(m.action==='save'){await chrome.storage.local.set({config:m.config});return{ok:true};}
  if(m.action==='start'||m.action==='approve'){
   const live=m.action==='approve'||m.config?.dry===false;
   if(TESTER&&live)throw Error(LIVE_OFF);
   if(live){await AuroraGuard.check();const lic=await AuroraLicense.check();if(!lic.allowed)throw Error(lic.message);}
   if(busy)throw Error('A step is finishing. Try again shortly.');if(reading)throw Error('Aurora is reading your own pages. Wait until it is done, or stop it first.');const old=(await chrome.storage.local.get('job')).job;if(['running','paused'].includes(old?.status))throw Error('Stop the current task first.');
   let config,queue;
   if(m.action==='approve'){if(old?.id!==m.jobId)throw Error('This list is from an older preview. Run the preview again.');({config,queue}=AuroraGuard.approve(old,m.picks));const never=await neverNames();queue=queue.filter(q=>!never.includes(q.username));if(!queue.length)throw Error('Every ticked line is on your never touch list.');config.never=never;config.limit=queue.length;}
   else{config=AuroraEngine.config({...m.config,never:await neverNames()});queue=AuroraEngine.initial(config);if(!queue.length)throw Error('All targets are excluded or on your never touch list.');await chrome.storage.local.set({config:m.config});}
   const tab=await taskTab(queue[0].url,tester?s.tab.id:null);
   const job={version:2,id:crypto.randomUUID(),config,queue,total:queue.length,finished:[],tabId:tab.id,window:!!tab.window,status:'running',startedAt:Date.now(),counts:{like:0,follow:0,unfollow:0,comment:0},done:0,liked:0,previewed:0,skipped:0,seen:[],seenUsers:[],nextAt:Date.now()+2000,message:`${config.dry?'Preview':'Live'} ${config.action==='followlike'?'follow + like':config.action} task started. Waiting for Instagram.`};
   await save(job);await log(job.message);await dlog('info',job.message,{action:config.action,mode:config.mode,target:String(config.target||'').slice(0,200),limit:config.limit,perUser:config.perUser,scanLimit:config.scanLimit,delay:config.delay,dailyCap:config.dailyCap,preview:config.dry,steps:queue.length});await schedule(job);return{ok:true,message:job.message};
  }
  if(panel&&m.action==='skipTarget'){const {job}=await chrome.storage.local.get('job');if(job?.tabId!==s.tab.id)throw Error('Use the Aurora window or the studio to skip a target.');}
  if(m.action==='skipTarget')return skipTarget();
  if(m.action==='resume'){await dlog('info','Resume pressed '+(s.tab&&s.url?.startsWith(base)?'on the Instagram page':'in the studio'));return resumeTask();}
  if(m.action==='clearHold'){await chrome.storage.local.remove(AuroraGuard.site.hold);await dlog('warn','You said you checked Instagram: live tasks are allowed again');return{ok:true,message:'Live tasks are allowed again. Go slowly.'};}
  const {job}=await chrome.storage.local.get('job');if(!job)throw Error('Create a task first.');
  if(m.action!=='pause'&&m.action!=='stop')throw Error('Unknown action.');
  job.status=m.action==='pause'?'paused':'stopped';if(m.action==='stop'&&!job.config.dry)await draftToPreview();job.message=job.status+'. A click already sent may finish.';await chrome.alarms.clear('step');if(m.action==='stop'&&job.window)await closeWork(4000);
  await save(job);await dlog('info','You pressed '+m.action);return{ok:true,message:job.message};
 })().then(respond,e=>respond({ok:false,error:e.message}));return true;
});
// Housekeeping: drop old like/follow/unfollow receipts. Comment receipts are kept forever (they prevent duplicate comments).
async function pruneReceipts(){
 const {receipts={}}=await chrome.storage.local.get('receipts');const cut=Date.now()-RECEIPT_MAX_AGE;let changed=false;
 for(const [k,v] of Object.entries(receipts))if(!k.includes(':comment:')&&(v.time||0)<cut){delete receipts[k];changed=true;}
 if(changed)await chrome.storage.local.set({receipts});
}
async function pauseOnRestart(details){await pruneReceipts();await dlog('info','Extension '+(details?.reason||'started')+(chrome.runtime.getManifest?' v'+chrome.runtime.getManifest().version:''));const {job}=await chrome.storage.local.get('job');if(job&&['running','paused'].includes(job.status)){job.status='paused';job.message=job.version===2?'Browser or extension restarted. Check the task before resuming.':'Updated extension: stop the previous task and create a new one.';await save(job);await chrome.alarms.clear('step');await notify('Aurora paused — needs you',job.message);}}
chrome.runtime.onStartup.addListener(async d=>{await chrome.storage.local.remove('workWin');await pauseOnRestart(d);});
chrome.runtime.onInstalled.addListener(pauseOnRestart);
