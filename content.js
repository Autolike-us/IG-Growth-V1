(()=>{
 if(globalThis.__auroraContent)return;globalThis.__auroraContent=true;
 const D=AuroraDOM,S=AuroraSelectors,W=AuroraWords,F=AuroraFacts;let locked=false;
 // Short trace of what this step saw; sent back with the result so the background can log it (never includes cookies or tokens).
 let trace=[];const T=(...a)=>{trace.push(a.join(' ').slice(0,160));if(trace.length>40)trace.shift();};
 // While the page is covered Chrome slows its clock down to one tick a minute, so the background script keeps the time instead.
 const tell=m=>{try{return Promise.resolve(chrome.runtime.sendMessage(m)).catch(()=>null);}catch{return Promise.resolve(null);}};
 const wait=ms=>new Promise(r=>{setTimeout(r,ms);if(document.hidden)tell({action:'nap',ms:Math.round(ms)}).then(x=>{if(x?.ok)r();});});
 // Lists only load further while the page can be seen. Waits until it can; returns true when it had to wait.
 async function waitSeen(check){
  if(!document.hidden)return false;T('page is covered: waiting');
  for(let lost=0;document.hidden;){const r=await tell({action:'covered'});if(r?.stop)throw Error('Stopped.');lost=r?0:lost+1;if(lost>5)throw Error('Aurora was updated. Refresh Instagram and try again.');if(check)await check();await wait(1500);}
  await tell({action:'uncovered'});await wait(1200);return true;
 }
 // ---- Challenges (captcha, verification, "try again later") ---------------------------------------------
 const WARN=/Try Again Later|We restrict certain activity|Action Blocked|Vuelve a intentarlo más tarde|Inténtalo de nuevo más tarde|Restringimos (?:cierta|determinada) actividad|Acción bloqueada/i;
 const VERIFY=/Confirm it.s you|Help us confirm|challenge required|Suspicious Login Attempt|Confirma que eres tú|Ayúdanos a confirmar|Intento de inicio de sesión sospechoso/i;
 const CAPTCHA_TEXT=/Drag the slider|fit the puzzle|Select \d objects?|same shape|Slide to complete|I.m not a robot|No soy un robot|Desliza para completar/i;
 const CAPTCHA_SEL='[class*="captcha" i],[id*="captcha" i],[class*="recaptcha" i],iframe[src*="captcha" i],iframe[src*="recaptcha" i]';
 const MSG={
  captcha:'Instagram is showing a captcha. Aurora stopped the task. Solve it yourself in the Aurora window.',
  verify:'Instagram is asking you to verify it is you. Aurora stopped the task. Complete the check yourself in the Aurora window.',
  warning:'Instagram restricted this action ("try again later"). Aurora stopped the task. Wait at least a day before you go on.'
 };
 const cls=z=>typeof z.className==='string'?z.className:'';
 const big=z=>{const r=z.getBoundingClientRect();return r.width>150&&r.height>100;};
 const desc=z=>z.tagName.toLowerCase()+(z.id?'#'+z.id:'')+(cls(z)?'.'+cls(z).slice(0,60):'')+' "'+String(z.innerText||z.textContent||'').replace(/\s+/g,' ').slice(0,80)+'"';
 // Looks for a challenge that is really on screen: sized captcha widgets, the challenge page, and warning dialogs/alerts.
 function detectChallenge(){
  if(location.pathname.startsWith('/challenge'))return {kind:'verify',where:'page '+location.pathname};
  for(const z of document.querySelectorAll(CAPTCHA_SEL))if(D.visible(z)&&big(z)&&(z.tagName==='IFRAME'||z.innerText||z.querySelector('iframe,canvas,img')))return {kind:'captcha',where:desc(z)};
  for(const z of document.querySelectorAll('[role="dialog"],[role="alertdialog"],[role="alert"]')){
   // An open post or a long list is a window too, and somebody's comment may say "try again later"; Instagram's own notices are short and have no Like button.
   if(!D.visible(z)||D.bar(z)||z.querySelector('article'))continue;const t=z.innerText||'';if(t.length>1500)continue;
   if(CAPTCHA_TEXT.test(t))return {kind:'captcha',where:desc(z)};
   if(VERIFY.test(t))return {kind:'verify',where:desc(z)};
   if(WARN.test(t))return {kind:'warning',where:desc(z)};
  }
  return null;
 }
 globalThis.AuroraChallenge=()=>{try{return detectChallenge();}catch{return null;}};
 let lastCheck=0;
 // Checked at most every 1.5 s so busy pages stay light.
 function blocked(force){
  if(location.pathname.includes('/accounts/login')||document.querySelector('input[name="password"]'))throw Error('Sign in to Instagram, then resume.');
  const now=Date.now();if(!force&&now-lastCheck<1500)return;lastCheck=now;
  const c=detectChallenge();
  if(c){T('challenge',c.kind,c.where);throw Error(MSG[c.kind]);}
 }
 // ---- Human-like pacing -------------------------------------------------------------------------------
 const rand=(a,b)=>a+Math.random()*(b-a);
 const think=(a,b)=>wait(rand(a,b));
 // Types one character at a time with a human rhythm: uneven gaps, longer after spaces and punctuation, the odd pause to think.
 // Very long texts are sped up so typing never takes more than about 90 seconds.
 async function typeHuman(text,id,put){
  const chars=[...String(text)];
  const gaps=chars.map((ch,i)=>{let g=rand(70,190);if(ch===' ')g+=rand(30,150);else if(/[.,!?;:]/.test(ch))g+=rand(120,380);if(Math.random()<0.04)g+=rand(450,1300);if(i===0)g+=rand(250,650);return g;});
  const total=gaps.reduce((a,b)=>a+b,0),scale=total>90000?90000/total:1;
  for(let i=0;i<chars.length;i++){if(i%8===0)await active(id);await put(chars[i]);await wait(gaps[i]*scale);}
 }
 async function active(id){blocked();const {job}=await chrome.storage.local.get('job');if(job?.id!==id||job.status!=='running')throw Error('Task stopped or paused.');}
 async function until(fn,id,ms=12000){for(let t=0;t<ms;t+=300){await active(id);const x=fn();if(x)return x;await wait(300);}return null;}
 // Like until(), but a page that stayed empty while it was covered gets a second look once it can be seen.
 async function untilSeen(fn,id,ms){let hid=document.hidden;const x=await until(fn,id,ms);hid=hid||document.hidden;if(x||!hid)return x;await waitSeen(()=>active(id));return until(fn,id,ms);}
 async function collect(from,read,limit,id,feed){
  const found=new Set();let stale=0;
  for(let i=0;i<(feed?40:20)&&found.size<limit&&stale<(feed?6:3);i++){
   const root=typeof from==='function'?from():from;if(!root)break;
   await active(id);const before=found.size;read().forEach(x=>found.add(x));stale=found.size===before?stale+1:0;
   if(found.size>=limit)break;
   if(await waitSeen(()=>active(id)))stale=0;
   if(feed){const a=[...root.querySelectorAll('article')];const last=a[a.length-1];if(last)last.scrollIntoView({block:'end'});window.scrollBy(0,Math.max(700,innerHeight));await wait(1200);continue;}
   const scroller=D.scrollContainer(root);
   if(scroller)scroller.scrollTop+=Math.max(300,scroller.clientHeight*0.8);
   else if(root.matches('[role="dialog"]'))break;
   else {const more=D.controls(root).find(b=>/^(Load more comments|View more comments|Cargar más comentarios|Ver más comentarios)$/i.test(b.textContent.trim()));if(more)more.click();else window.scrollBy(0,Math.max(500,innerHeight*0.8));}
   await wait(650);
  }
  return [...found].slice(0,limit);
 }
 function postDate(root){return [...root.querySelectorAll('a[href]')].filter(a=>S.pageKey(a.href)===S.pageKey(location.href)).map(a=>a.querySelector('time[datetime]')).find(Boolean);}
 async function receipt(key,status){const {receipts={}}=await chrome.storage.local.get('receipts');receipts[key]={status,time:Date.now()};await chrome.storage.local.set({receipts});}
 // Accounts to leave alone: null, or the reason.
 const out=(c,name)=>(c.never||[]).includes(name)?'on your never touch list':c.exclude.includes(name)?'excluded':null;
 // The person's own record of every real action: what, when, on whom, from which account.
 async function record(key,rec,result){if(!rec)return;const {actionLog=[]}=await chrome.storage.local.get('actionLog');actionLog.push({t:Date.now(),me:key.split(':')[0],act:key.split(':')[1],user:rec.user||'',url:rec.url||'',comment:rec.comment||'',result});await chrome.storage.local.set({actionLog:actionLog.slice(-10000)});}
 async function perform(key,id,click,confirm,message,rec){
  const {receipts={}}=await chrome.storage.local.get('receipts');
  if(receipts[key])return {message:`Skipped: this action was already ${receipts[key].status}. Check Instagram before creating another task.`};
  await think(900,2600);
  await active(id);await receipt(key,'attempted');await active(id);await click();T('click sent');
  const ok=await untilSeen(confirm,id,9000);T('confirmed',!!ok);
  await record(key,rec,ok?'done':'sent, not confirmed');
  if(!ok)throw Error('Action was sent but could not be confirmed. It will not be automatically repeated. Check Instagram.');
  await receipt(key,'confirmed');return {performed:true,message};
 }
// Like or comment on the post shown in `root` (an article, a post page or the open post popup).
 async function postAction(c,id,root,actor){
  const author=await untilSeen(()=>D.author(root),id);T('author found',!!author);
  if(actor&&author&&author===actor)return {message:'Skipped: this is your own post.'};
  if(author){const why=out(c,author);if(why)return {message:`Skipped: @${author} is ${why}.`};}
  else if(c.never?.length||c.exclude.length)return {message:'Skipped: could not see who owns this post, so it may be somebody you want left alone.'};
  if(c.videos&&(root.querySelector('video')||location.pathname.includes('/reel/')))return {message:'Skipped: video filter.'};
  if(c.maxAge){const shown=await until(()=>postDate(root),id,3000),time=shown?Date.parse(shown.dateTime):F.time(S.postURL(location.href));if(!time)return {message:'Skipped: the date of this post could not be read.'};if(Date.now()-time>c.maxAge*86400000)return {message:'Skipped: older than your age filter.'};}
  if(c.action==='like'){
   const bar=await untilSeen(()=>D.bar(root),id);T('action bar',!!bar);
   if(!bar)T('Heart not recognised. Icons here:',[...new Set([...root.querySelectorAll('svg[aria-label]')].map(e=>e.getAttribute('aria-label').slice(0,30)))].slice(0,20).join(' | '));
   if(!bar&&author&&root.querySelector(W.svg('Share','Save')))return {message:'Skipped: this post shows no Like button that Aurora can be sure of.'};
   if(!bar)throw Error('Cannot identify post action bar. Comment likes were not clicked.');
   if(bar.querySelector(W.svg('Unlike')))return {message:'Skipped: post already liked.'};
   const button=bar.querySelector(W.svg('Like'))?.closest('button,[role="button"]');if(!button)throw Error('Post Like button unavailable.');
   if(c.dry)return {preview:true,message:'Preview: would like '+(D.postInfo(root)||'this post')+'. No change made.',about:D.postInfo(root),items:[{act:'like',url:S.postURL(location.href),text:D.postInfo(root)}]};
   if(!actor)throw Error('Cannot identify the signed-in account. Refresh Instagram.');
   return perform(`${actor}:like:${S.pageKey(location.href)}:${id}`,id,()=>{
    // Last look before the click: on a post you already like, this same button takes the like away.
    const now=D.bar(root.isConnected?root:(postRoot()||root)),live=now?.querySelector(W.svg('Like'))?.closest('button,[role="button"]');if(!now||now.querySelector(W.svg('Unlike'))||!live)throw Object.assign(Error('Skipped: the post changed right before the click (it may already be liked). No click was sent.'),{noClick:true});
    live.click();},()=>D.bar(root.isConnected?root:(postRoot()||root))?.querySelector(W.svg('Unlike')),'Liked post.',{user:author,url:S.postURL(location.href)}).catch(e=>{if(e.noClick)return {message:e.message};throw e;});
  }
  if(c.action==='comment'){
   // Instagram can replace the comment box while typing, so always look it up fresh instead of holding on to one element.
   const findField=()=>[...(root).querySelectorAll('textarea'),...document.querySelectorAll('textarea')].filter(D.visible).find(e=>/comment|comentario/i.test(e.placeholder||e.getAttribute('aria-label')||''))||null;
   const field=await until(findField,id);T('comment box found',!!field);
   if(!field)return {message:'Skipped: comments are disabled or the comment field is unavailable.'};
   if(c.dry){const say=c.commentMany?await AuroraComments.pick(c,'preview:'+S.pageKey(location.href)):c.comment;return {preview:true,message:`Preview: would comment “${say}” on ${D.postInfo(root)||'this post'}. Nothing posted.`,about:D.postInfo(root)+(c.commentMany?' ← “'+say+'”':''),items:[{act:'comment',url:S.postURL(location.href),text:D.postInfo(root),comment:say}]};}
   if(!actor)throw Error('Cannot identify the signed-in account. Refresh Instagram.');
   const key=`${actor}:comment:${S.pageKey(location.href)}`;
   const {receipts={}}=await chrome.storage.local.get('receipts');if(receipts[key])return {message:'Skipped: Aurora already attempted a comment on this post. No duplicate sent.'};
   const text=c.commentMany?await AuroraComments.pick(c,key):c.comment;
   if(field.value.trim()&&field.value.trim()!==text.replace(/\s*[\r\n]+\s*/g,' ').trim())throw Error('The comment box already contains text. Clear it manually before resuming.');
   const want=text.replace(/\s*[\r\n]+\s*/g,' ').trim();
   const ownComment=()=>D.commentRows(root).some(row=>D.names(row)[0]===actor&&row.textContent.includes(want));
   if(ownComment())return {message:'Skipped: your comment is already visible.'};
   await active(id);await think(500,1400);
   // Let the page finish loading and re-rendering before typing; Instagram resets the box while it hydrates.
   {const t0=Date.now();while(document.readyState!=='complete'&&Date.now()-t0<15000){await active(id);await wait(300);}await think(1500,2800);
    let prev=findField(),still=0;while(still<4&&Date.now()-t0<25000){await active(id);await wait(400);const cur=findField();if(cur&&cur===prev)still++;else{still=0;prev=cur;}}}
   const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
   let typed='';await typeHuman(want,id,async ch=>{const f=findField();if(!f)throw Error('The comment box disappeared while typing. Nothing was submitted.');f.focus();if(f.value!==typed){T('box was reset while typing; restoring');setter.call(f,typed);f.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));}typed+=ch;f.dispatchEvent(new KeyboardEvent('keydown',{key:ch,bubbles:true}));setter.call(f,typed);f.dispatchEvent(new InputEvent('input',{bubbles:true,data:ch,inputType:'insertText'}));f.dispatchEvent(new KeyboardEvent('keyup',{key:ch,bubbles:true}));});
   {let f=findField();if(f&&f.value!==want){T('final text mismatch; restoring');f.focus();setter.call(f,want);f.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));await wait(400);f=findField();}T('typed',[...want].length,'characters');if(!f||f.value.trim()!==want)throw Error('Typing did not complete as expected. Nothing was submitted.');}
   const submit=await until(()=>{const f=findField(),form=f&&(f.closest('form')||f.parentElement),b=form&&D.button(form,'Post');return b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'?b:null;},id,5000);T('post button found',!!submit,'box still attached',field.isConnected);
   if(!submit)throw Error('Comment prepared but Post control is unavailable. Nothing was submitted.');
   return perform(key,id,()=>submit.click(),()=>{const f=findField();return (!f||!f.value.trim())&&ownComment();},'Posted your comment.',{user:author,url:S.postURL(location.href),comment:want});
  }
  throw Error('Unsupported post action.');
 }
 // Why a profile shows no posts (null = no such message on the page).
 const emptyWhy=()=>{const t=document.body.innerText||'';return /This account is private|Esta cuenta es privada/i.test(t)?'the account is private':/No posts yet|Aún no hay publicaciones|Todavía no hay publicaciones/i.test(t)?'it has no posts':/this page isn.t available|The link you followed may be broken|Page Not Found|esta página no está disponible/i.test(t)?'the profile is unavailable':null;};
 const BROKEN=/Something went wrong|page could not be loaded|Se produjo un error|Ocurrió un error|No se pudo cargar la página/i;
 // ---- Walk a profile in place: open its first post, act, press Next, repeat -------------------------------------
 const outsideMain=e=>{const m=document.querySelector('main');return !m||!m.contains(e);};
 // The open post popup lives outside <main>: find it from its Comment icon.
 function postRoot(){
  for(const svg of document.querySelectorAll(W.svg('Comment','Save'))){
   if(!D.visible(svg)||!outsideMain(svg))continue;
   const hit=svg.closest('article')||svg.closest('[role="dialog"]');if(hit)return hit;
   let e=svg.parentElement;for(let n=0;e&&e!==document.body&&n<14;n++,e=e.parentElement)if(e.querySelector('header')&&D.bar(e))return e;
  }
  return null;
 }
 // The popup's own Next arrow (not a photo carousel's, which sits inside the article).
 const nextBtn=()=>{const all=[...document.querySelectorAll(W.svg('Next'))].map(v=>v.closest('button,[role="button"]')).filter(b=>b&&D.visible(b)&&outsideMain(b));return all.find(b=>!b.closest('article'))||all.find(b=>b.closest('._aaqg'))||null;};
 const gridTiles=()=>{const m=document.querySelector('main');return m?[...m.querySelectorAll('a[href]')].filter(a=>S.postURL(a.href)&&D.visible(a)&&a.querySelector('img')):[];};
 // Live progress for the panel and studio (the background only updates the job when the whole walk ends).
 const progress=(id,acted,text,until,n,max)=>chrome.storage.local.set({walk:{id,acted,text,until:until||0,n:n||0,max:max||0,time:Date.now()}}).catch(()=>{});
 async function sleepActive(ms,id){for(let t=0;t<ms;t+=1000){await active(id);await wait(Math.min(1000,ms-t));}}
 async function closePost(profileKey){
  for(let n=0;n<3&&postRoot();n++){
   const x=[...document.querySelectorAll(W.svg('Close'))].map(v=>v.closest('button,[role="button"]')).find(b=>b&&D.visible(b)&&outsideMain(b));
   if(x)x.click();else document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,bubbles:true}));
   await wait(900);
  }
  if(S.pageKey(location.href)!==profileKey){history.back();await wait(1200);}
 }
 const facts=name=>F.profile(name,(D.scope()||document.body).querySelector('header'),emptyWhy(),gridTiles().length);
 // The account filters: opens nothing, reads the profile that is on screen.
 async function unwanted(c,name,id){
  if(!F.wants(c))return null;let f=facts(name);for(let t=0;t<8000&&/^could not/.test(F.reject(c,f)||'');t+=500){await active(id);await wait(500);f=facts(name);}
  T('profile facts',JSON.stringify(f));return F.reject(c,f);
 }
 async function walk(s,c,id,actor){
  const name=S.profileName(location.href)?.toLowerCase();if(name!==s.username)throw Error('Profile changed; refusing to act on a different account.');
  {const why=out(c,name);if(why)return {message:`Skipped: @${name} is ${why}.`};if(actor===name)return {message:'Skipped: your own profile.'};const no=await unwanted(c,name,id);if(no)return {message:`Skipped @${name}: ${no}.`};}
  const profileKey=S.pageKey(location.href);
  if(postRoot())await closePost(profileKey);
  const tile=await untilSeen(()=>gridTiles()[0]||(emptyWhy()?'none':null),id,15000);
  if(!tile||tile==='none')return {message:`Skipped @${name}: ${emptyWhy()||'no posts were found'}.`};
  const verb=c.action==='comment'?'commented on':'liked';
  const max=Math.max(1,Math.min(c.perUser,Math.max(1,(c.limit||1)-(s.done||0)),s.room==null?Infinity:Math.max(1,s.room)));
  T('walk','@'+name,'tiles',gridTiles().length,'max',max);await progress(id,0,'@'+name+': opening the first post…');
  tile.scrollIntoView({block:'center',behavior:'instant'});await think(700,1500);await active(id);tile.click();
  if(!await untilSeen(()=>S.postURL(location.href)&&postRoot(),id,15000))throw Error('The first post did not open. Check the Aurora window and resume.');
  let acted=0,lastSkip='',passed=0;const why={};const about=[],items=[];const visited=new Set();
  try{
   for(let i=0;i<c.perUser*4+6&&acted<max;i++){
    await active(id);
    const key=S.pageKey(location.href);if(visited.has(key))break;visited.add(key);
    await until(()=>{const r=postRoot();return r&&D.bar(r);},id,10000);
    const root=postRoot();if(!root)throw Error('Lost the open post. Check the Aurora window and resume.');
    T('walk post',key);await progress(id,acted,'@'+name+': post '+(visited.size)+' — '+(c.dry?'checking':c.action==='comment'?'commenting':'liking')+'…',0,visited.size,max);
    const r=await postAction(c,id,root,actor);
    if(r.performed||r.preview){acted++;if(r.items)items.push(...r.items);if(r.about)about.push(r.about.replace(/^@\S+’s post,? /,''));}else{passed++;lastSkip=String(r.message||'').replace(/^Skipped:\s*/,'');{const w=/already liked/i.test(lastSkip)?'already liked':/^older than/i.test(lastSkip)?'older than '+c.maxAge+' day'+(c.maxAge===1?'':'s'):/date of this post/i.test(lastSkip)?'with a date that could not be read':/never touch list/i.test(lastSkip)?'on your never touch list':lastSkip.replace(/\.$/,'').slice(0,80)||'other';why[w]=(why[w]||0)+1;}}
    await progress(id,acted,'@'+name+': post '+visited.size+' '+(r.performed?'done ✓':r.preview?'checked':'skipped ('+lastSkip+')')+' · '+acted+'/'+max+' on this profile'+'',0,visited.size,max);
    if(acted>=max)break;
    // pace only after a real action; skipped posts move on quickly
    if(r.performed){const ms=Math.round(c.delay*1000*(1+Math.random()*0.4));await progress(id,acted,'@'+name+': post '+visited.size+' done ✓ · '+acted+'/'+max+' on this profile',Date.now()+ms,visited.size,max);await sleepActive(ms,id);}
    const next=nextBtn();
    if(next){
     await active(id);await think(700,1800);next.click();
     if(!await untilSeen(()=>S.pageKey(location.href)!==key,id,8000)){T('Next did not advance');break;}
     await think(700,1500);continue;
    }
    // No Next arrow (Instagram sometimes opens posts as plain pages): go back to the grid and open the next unvisited tile.
    T('no Next arrow: back to the grid');
    await closePost(profileKey);await think(700,1500);await active(id);
    let nextTile=null;
    for(let tries=0;tries<6&&!nextTile;tries++){
     nextTile=gridTiles().find(a=>!visited.has(S.pageKey(a.href)))||null;
     if(!nextTile){await waitSeen(()=>active(id));const tl=gridTiles();if(tl.length)tl[tl.length-1].scrollIntoView({block:'center',behavior:'instant'});window.scrollBy(0,innerHeight*0.8);await wait(1200);}
    }
    if(!nextTile){T('no more posts on the grid');break;}
    nextTile.scrollIntoView({block:'center',behavior:'instant'});await think(700,1500);await active(id);nextTile.click();
    if(!await untilSeen(()=>S.postURL(location.href)&&postRoot(),id,15000)){T('next post did not open');break;}
    await think(700,1500);
   }
  }finally{try{await closePost(profileKey);}catch{}}
  if(!acted)return {skipped:passed,message:`Skipped @${name}: ${lastSkip||'nothing eligible'}.`};
  const extra=passed?` (skipped: ${Object.entries(why).map(([w,n])=>n+' '+w).join(', ')})`:'';
  return c.dry?{preview:true,count:acted,skipped:passed,items,message:`Preview: would ${c.action==='comment'?'comment on':'like'} ${acted} post${acted===1?'':'s'} on @${name}${extra}${about.length?': '+about.join(', '):''}. ${c.action==='comment'?(c.commentMany?'Comments are picked at random. ':'Comment: “'+c.comment+'”. '):''}Nothing changed.`}:{performed:true,count:acted,skipped:passed,message:`${verb[0].toUpperCase()+verb.slice(1)} ${acted} post${acted===1?'':'s'} on @${name}${extra}.`};
 }
 // Who wrote what under the open post, with the link to that comment.
 const commentsOf=root=>D.commentRows(root).map(row=>({user:D.names(row)[0],text:D.commentText(row),url:row.querySelector('a[href*="/c/"]')?.href||''})).filter(x=>x.user);
 async function step(s,c,id){
  await active(id);
  if(!await untilSeen(()=>D.scope(),id,15000))throw Error('Instagram did not render this page. Check access and resume.');
  // On the home feed D.scope() is just the first <article>; read the whole feed column instead.
  const root=s.kind==='posts'&&c.mode==='feed'?(document.querySelector('main')||document.body):D.scope();T('step',s.kind,c.action||'','container',root.tagName.toLowerCase()+(root.id?'#'+root.id:''));
  if(s.kind==='posts'){
   const ads=new Set(),wanted=a=>{if(c.mode!=='feed')return true;const art=a.closest('article');if(!D.isAd(art))return true;return false;};
   const read=()=>{if(c.mode==='feed')for(const art of root.querySelectorAll('article'))if(D.isAd(art))ads.add((D.author(art)||'')+art.innerText.replace(/\s+/g,' ').slice(0,60));const seen=new Set();return [...root.querySelectorAll('a[href]')].filter(wanted).map(a=>S.postURL(a.href)).filter(u=>{if(!u)return false;const k=u.split('/')[4];if(seen.has(k))return false;seen.add(k);return true;});};
   const empty=()=>s.username?emptyWhy():null;
   const ready=await untilSeen(()=>read().length||empty(),id,15000);
   if(!ready){if(BROKEN.test(document.body.innerText||''))throw Error('Instagram showed “Something went wrong” for this page (this comes from Instagram, not from Aurora). Open the same page by hand to see if it loads, or choose a profile, a place or your home feed instead.');throw Error('No posts appeared. Use a specific place feed or accessible hashtag/profile; check the Aurora window.');}
   if(!read().length)T('empty profile:',ready);
   if(!read().length)return {posts:[],note:`Skipped @${s.username}: ${ready}.`};
   T('post links',read().length);
   const posts=await collect(root,read,['hashtag','location','feed'].includes(c.mode)?(c.mode==='feed'?Math.max(c.scanLimit,c.limit*2):c.scanLimit):c.perUser,id,c.mode==='feed');
   return {posts,note:'Collected available posts within your scan limit.'+(ads.size?` Left out ${ads.size} ad${ads.size===1?'':'s'}.`:'')};
  }
  if(s.kind==='users'){
   if(s.source==='commenters'){
    if(!await untilSeen(()=>D.commenters(root).length,id))throw Error('No rendered comment authors found. Open/load comments in the Aurora window and resume.');
    // Not the owner of the post, and not yourself: you want their audience.
    const owner=D.author(root),me=D.actor(),said=new Map();
    const read=()=>{for(const x of commentsOf(root))if(x.user!==owner&&x.user!==me){const l=said.get(x.user)||[];if(!l.includes(x.text))l.push(x.text);said.set(x.user,l);}return [...said.keys()];};
    const all=await collect(root,read,c.scanLimit,id),pick=n=>said.get(n).find(t=>F.says(t,c.words)),users=c.words?.length?all.filter(pick):all;
    return {users,said:Object.fromEntries(users.map(n=>[n,(c.words?.length?pick(n):said.get(n)[0]).slice(0,140)])),note:c.words?.length?`Read the comments of ${all.length} people; ${users.length} used your words.`:'Comment authors only; hidden comments are not accessible.'};
   }
   let dialog=D.listDialog(s.source);
   if(!dialog){const button=await until(()=>s.source==='likers'?D.likerControl(root):S.listControl(root,s.source),id);if(!button)throw Error(`Could not find the ${s.source} control. Open that list in the Aurora window and resume.`);button.click();dialog=await untilSeen(()=>D.listDialog(s.source,true),id);}
   if(!dialog)throw Error(`The ${s.source} dialog did not open. Open it manually and resume.`);
   const list=()=>D.listDialog(s.source,true)||dialog;T('list',document.querySelectorAll('[role="dialog"]').length+' windows',D.listNames(list()).length+' accounts',D.controls(list()).length+' buttons');
   if(!await untilSeen(()=>D.listNames(list()).length,id))throw Error('The list is empty or Instagram did not expose accounts.');
   return {users:await collect(list,()=>D.listNames(list()),c.scanLimit,id),note:'Collected available accounts within your scan limit.'};
  }
  if(s.kind==='author'){const author=await until(()=>D.author(root),id);if(!author)throw Error('Cannot identify this post author.');return {users:[author]};}
  const actor=D.actor();T('signed in',!!actor);
  if(s.kind==='account'){
   const name=S.profileName(location.href)?.toLowerCase();if(name!==s.username)throw Error('Profile changed; refusing to act on a different account.');
   {const why=out(c,name);if(why)return {message:`Skipped: @${name} is ${why}.`};if(actor===name)return {message:'Skipped: your own profile.'};}
   const header=root.querySelector('header')||root;
   await untilSeen(()=>D.button(header,'Follow')||D.button(header,'Follow back')||D.button(header,'Following')||D.button(header,'Requested')||D.button(header,'Edit profile'),id);
   if(D.button(header,'Edit profile'))return {message:'Skipped: your own profile.'};
   if(c.action==='follow'){
    if(D.button(header,'Following')||D.button(header,'Requested'))return {message:'Skipped: already following or requested.'};
    const button=D.button(header,'Follow')||D.button(header,'Follow back');if(!button)throw Error('Follow control unavailable.');
    const no=await unwanted(c,name,id);if(no)return {message:`Skipped @${name}: ${no}.`};
    if(c.dry){
     const secret=facts(name).priv===true?' (private account: this sends a request)':'',line='@'+name+(s.said?', who wrote “'+s.said+'”':'')+secret;
     return {preview:true,message:`Preview: follow ${line}. No change made.`,items:[{act:'follow',user:name,url:`https://www.instagram.com/${name}/`,...(s.said||secret?{text:line}:{})}]};
    }
    if(!actor)throw Error('Cannot identify the signed-in account. Refresh Instagram.');
    return perform(`${actor}:follow:${name}:${id}`,id,()=>button.click(),()=>D.button(header,'Following')||D.button(header,'Requested'),`Followed/requested @${name}.`,{user:name,url:`https://www.instagram.com/${name}/`});
   }
   if(c.action!=='unfollow'||c.mode!=='users')throw Error('Unfollow requires an explicit username list.');
   const following=D.button(header,'Following');if(!following)return {message:'Skipped: not currently following.'};
   if(c.dry)return {preview:true,message:`Preview: unfollow @${name}. No change made.`,items:[{act:'unfollow',user:name,url:`https://www.instagram.com/${name}/`}]};
   if(!actor)throw Error('Cannot identify the signed-in account. Refresh Instagram.');
   return perform(`${actor}:unfollow:${name}:${id}`,id,async()=>{following.click();const confirm=await until(()=>[...document.querySelectorAll('[role="dialog"]')].map(d=>D.button(d,'Unfollow')).find(Boolean),id);if(!confirm)throw Error('Unfollow confirmation did not appear. Nothing else was clicked.');await active(id);confirm.click();},()=>D.button(header,'Follow')||D.button(header,'Follow back'),`Unfollowed @${name}.`,{user:name,url:`https://www.instagram.com/${name}/`});
  }
  if(s.kind==='walk')return walk(s,c,id,actor);
  if(s.kind!=='engage')throw Error('Unknown step. Create a new task.');
  return postAction(c,id,root,actor);
 }
 // Read-only report used by the on-page "Check page" button. Contains counts and yes/no only, no names or tokens.
 globalThis.AuroraDiagnose=()=>{
  const root=D.scope()||document.body,mark=ok=>ok?'✓':'✗';
  const kind=S.postURL(location.href)?'post':/^\/explore\/tags\//.test(location.pathname)?'hashtag':S.profileName(location.href)?'profile':'other';
  const lang=(document.documentElement.lang||'').toLowerCase(),bar=D.bar(root);
  const rows=[
   ['Page type',kind],
   ['Signed in',mark(!!D.actor())],
   ['English or Spanish interface',mark(/^(en|es)/.test(lang))+(lang?` (${lang})`:'')],
   ['Page container found',mark(!!D.scope())],
   ['Post action bar found',kind==='post'?mark(!!bar):'n/a'],
   ['Like heart found',kind==='post'?mark(!!(bar&&bar.querySelector(D.HEART))):'n/a'],
   ['Post author found',kind==='post'?mark(!!D.author(root)):'n/a'],
   ['Profile header',kind==='profile'?mark(!!root.querySelector('header')):'n/a'],
   ['Follow/Following button',kind==='profile'?mark(['Follow','Follow back','Following','Requested','Edit profile'].some(l=>D.button(root,l))):'n/a'],
   ['Post links on page',String([...root.querySelectorAll('a[href]')].filter(a=>S.postURL(a.href)).length)],
   ['Comment rows',String(D.commentRows(root).length)],
   ['Hidden article boxes (from other extensions)',String([...document.querySelectorAll('article')].filter(a=>!D.real(a)&&!a.closest('main')).length)],
   ['Followers/following popup',mark(!!D.listDialog('followers')||!!D.listDialog('following'))],
   ['Warning visible',(()=>{if(location.pathname.includes('/accounts/login'))return 'login page';const c=detectChallenge();return c?'YES: '+c.kind+' ('+c.where+')':'no';})()]
  ];
  return 'Aurora page check\n'+rows.map(([k,v])=>`${k}: ${v}`).join('\n');
 };
 // "Check Instagram": looks at the open page and says which parts Aurora can read. It never clicks anything.
 async function health(page){
  const rows=[],add=(name,ok,detail)=>rows.push({name,ok:!!ok,detail:detail||''}),look=async(fn,ms)=>{for(let t=0;t<ms;t+=500){const v=fn();if(v)return v;await wait(500);}return null;};
  await waitSeen();
  try{blocked(true);}catch(e){add('Instagram page',false,e.message);return{rows};}
  if(page==='home'){
   const lang=(document.documentElement.lang||'').toLowerCase();add('Language',/^(en|es)/.test(lang),/^es/.test(lang)?'Spanish (new: preview first and read the results)':/^en/.test(lang)?'English':'Set Instagram to English');
   add('Signed-in account',await look(()=>D.actor(),12000));
   const real=()=>[...document.querySelectorAll('main article')].filter(a=>D.real(a));await look(()=>real().some(a=>D.bar(a)),12000);const all=real();
   add('Posts in your feed',all.length,all.length?all.length+' found':'');if(all.length){add('Like button',all.some(a=>D.bar(a)));add('Comment button',all.some(a=>a.querySelector(W.svg('Comment'))));}
  }else if(page==='profile'){
   const FOLLOW=['Follow','Follow back','Following','Requested','Edit profile'];await look(()=>D.scope()&&FOLLOW.some(l=>D.button(D.scope(),l))&&gridTiles().length,15000);const r=D.scope()||document.body;
   add('Follow button',FOLLOW.some(l=>D.button(r,l)));add('Followers list button',S.listControl(r,'followers'));add('Posts of a profile',gridTiles().length);
   return{rows,post:gridTiles().map(a=>S.postURL(a.href)).find(u=>/\/p\//.test(u||''))||null};
  }else if(page==='post'){
   await look(()=>D.scope()&&D.bar(D.scope()),15000);const r=D.scope();if(!r){add('Post page',false);return{rows};}
   const bar=D.bar(r);add('Like button of a post',bar);add('Tells liked from not liked',bar?.querySelector(D.HEART));add('Owner of a post',D.author(r));add('Caption',!/no caption found/.test(D.postInfo(r)));add('Comment box',await look(()=>[...document.querySelectorAll('textarea')].filter(D.visible).find(e=>/comment|comentario/i.test(e.placeholder||e.getAttribute('aria-label')||'')),6000));
  }
  return{rows};
 }
 chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.action!=='step'||s.id!==chrome.runtime.id)return;if(locked){reply({wait:'Waiting for the current step.'});return;}locked=true;trace=[];const diag=()=>{try{return globalThis.AuroraDiagnose();}catch{return '';}};step(m.step,m.config,m.jobId).then(r=>reply({...r,trace}),e=>reply({error:e.message,trace,diag:diag(),stack:String(e.stack||'').split('\n').slice(0,4).join('\n')})).finally(()=>locked=false);return true;});
 chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.action!=='health'||s.id!==chrome.runtime.id||s.tab)return;health(m.page).then(reply,e=>reply({error:e.message}));return true;});
 // ===== Reply helper, best posts and unfollow helper: read the person's own pages. Apart from opening a list or the comments, nothing is pressed. =====
 let listSeen=null;
 async function readOwn(m){
  const once=async(fn,ms)=>{for(let t=0;t<ms;t+=400){blocked();const v=fn();if(v)return v;await wait(400);}return null;};
  const look=async(fn,ms)=>{const hid=document.hidden,v=await once(fn,ms);if(v||!(hid||document.hidden))return v;await waitSeen();return once(fn,ms);};blocked(true);
  if(m.what==='me'){const me=await look(()=>D.actor(),12000);if(!me)throw Error('Cannot identify the signed-in account. Sign in to Instagram and try again.');return{me};}
  if(!await look(()=>S.pageKey(location.href)===S.pageKey(m.url),10000))throw Error('Instagram opened a different page. Try again.');
  if(m.what==='grid'){
   await look(()=>gridTiles().length||emptyWhy(),15000);const got=new Set();let stale=0;
   for(let i=0;i<20&&got.size<m.max&&stale<3;i++){const before=got.size;for(const a of gridTiles())got.add('https://www.instagram.com/p/'+S.postURL(a.href).split('/')[4]+'/');stale=got.size===before?stale+1:0;if(got.size>=m.max)break;if(await waitSeen())stale=0;window.scrollBy(0,innerHeight);await wait(900);blocked();}
   return{posts:[...got].map(url=>({url,time:F.time(url)}))};
  }
  if(m.what==='list'){
   // Read in short rounds, so the task can be stopped and nothing times out. Every round goes on where the last one ended.
   const total=facts(m.me)[m.source];if(!m.more){listSeen={names:new Set(),stale:0};if(total===0)return{names:[],total,end:true};const b=await look(()=>S.listControl((D.scope()||document.body).querySelector('header')||D.scope(),m.source),12000);if(!b)throw Error(`Could not find your ${m.source} list.`);b.click();}
   const box=()=>D.listDialog(m.source,true);if(!listSeen||!await look(()=>{const d=box();return d&&D.listed(d,m.source).length;},12000))throw Error(`Your ${m.source} list did not open. Try again.`);
   for(const t0=Date.now();Date.now()-t0<12000&&listSeen.stale<5&&listSeen.names.size<m.max;){
    const d=box();if(!d)throw Error('The list was closed. Try again.');const before=listSeen.names.size;for(const n of D.listed(d,m.source))if(n!==m.me)listSeen.names.add(n);listSeen.stale=listSeen.names.size===before?listSeen.stale+1:0;
    if(total!=null&&listSeen.names.size>=total)break;if(await waitSeen())listSeen.stale=0;const sc=D.scrollContainer(d);if(sc)sc.scrollTop=sc.scrollHeight;else listSeen.stale++;await think(900,1500);blocked();
   }
   const n=listSeen.names.size;return{names:[...listSeen.names],total,end:listSeen.stale>=5||n>=m.max||(total!=null&&n>=total)};
  }
  if(m.what==='post'){
   await look(()=>D.scope()&&D.bar(D.scope()),12000);const root=D.scope();if(!root)throw Error('Your post did not open. Try again.');
   const f=F.post(m.url,root),shown=postDate(root),post={url:m.url,time:shown?Date.parse(shown.dateTime):F.time(m.url),...f};
   if(!m.max||f.comments===0)return{post,list:[]};
   const rows=()=>commentsOf(root),got=new Map(),none=()=>/No comments yet|Aún no hay comentarios|Todavía no hay comentarios/i.test(document.body.innerText||'');
   let open=await look(()=>rows().length||none(),6000);if(!open){const b=D.bar(root)?.querySelector(W.svg('Comment'))?.closest('button,[role="button"]');if(b){b.click();open=await look(()=>rows().length,5000);}}
   for(let i=0,stale=0;open&&i<6&&got.size<m.max&&stale<2;i++){const b=got.size;for(const x of rows())if(x.user!==m.me&&x.text)got.set(x.user+' '+x.text,x);stale=got.size===b?stale+1:0;if(got.size<m.max&&await waitSeen())stale=0;const box=D.scrollContainer(root);if(box)box.scrollTop+=Math.max(300,box.clientHeight*.8);await wait(700);blocked();}
   return{post,list:[...got.values()].slice(0,m.max),unread:!open};
  }
  throw Error('Unknown request.');
 }
 chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.action!=='readOwn'||s.id!==chrome.runtime.id||s.tab)return;readOwn(m).then(reply,e=>reply({error:e.message}));return true;});
})();
