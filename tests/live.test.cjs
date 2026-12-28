// Real clicks on a fake Instagram, in English and in Spanish: preview → tick the list → "Do these". Also what happens when Instagram shows a warning.
// Runs the extension from source with the license check switched off in a temporary copy.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.join(__dirname,'..');let passed=0;const check=(n,x)=>{assert(x,n);passed++;console.log('PASS '+n);};
const PARTS=['like-en','like-es','comment-en','comment-es','follow-es','warning-en'],part=process.argv[2],[what,lang]=(part||'').split('-');
const ES={Like:'Me gusta',Unlike:'Ya no me gusta',Comment:'Comentar',Share:'Compartir',Save:'Guardar',Follow:'Seguir',Following:'Siguiendo',Reply:'Responder',Post:'Publicar','Add a comment…':'Agrega un comentario…','profile picture of me':'Foto del perfil de me.test','Edit profile':'Editar perfil'};
const L=s=>lang==='es'?(ES[s]||s):s==='profile picture of me'?"me.test's profile picture":s;
const WARN='<div role="dialog"><h2>Try Again Later</h2><p>We restrict certain activity to protect our community.</p><button>OK</button></div>';
const icon=(l,x='')=>`<div role="button" tabindex="0" ${x}><svg aria-label="${L(l)}" width="20" height="20"></svg></div>`;
const row=(who,text)=>`<div><div><a href="/${who}/">${who}</a> <span dir="auto">${text}</span></div><div><a href="/p/X/c/1/">1d</a><div role="button">${L('Reply')}</div></div></div>`;
const doc=(b,s='')=>`<!doctype html><html lang="${lang}"><body><div><a href="/me.test/"><img alt="${L('profile picture of me')}" width="20" height="20"></a></div><main style="min-height:900px">${b}</main><script>const hit=t=>fetch('/hit/'+t);${s}</script></body></html>`;
const post=id=>doc(`<article style="height:500px"><header><a href="/owner.${id.toLowerCase()}/">owner.${id.toLowerCase()}</a></header><h1>Text of ${id}</h1><div id="rows"></div><section>${icon(id==='LIKED'?'Unlike':'Like','id="lk"')}${icon('Comment')}${icon('Share')}</section><form onsubmit="return false"><textarea placeholder="${L('Add a comment…')}"></textarea><div role="button" id="po">${L('Post')}</div></form></article>`,
 `document.getElementById('lk').onclick=()=>{hit('like/${id}');${what==='warning'?`document.body.insertAdjacentHTML('beforeend',${JSON.stringify(WARN)});`:`const v=document.querySelector('#lk svg');v.setAttribute('aria-label',v.getAttribute('aria-label')==='${L('Like')}'?'${L('Unlike')}':'${L('Like')}');`}};
 document.getElementById('po').onclick=()=>{const a=document.querySelector('textarea');hit('comment/${id}/'+encodeURIComponent(a.value));document.getElementById('rows').insertAdjacentHTML('beforeend',${JSON.stringify(row('me.test','@@'))}.replace('@@',a.value));a.value='';};`);
const profile=who=>doc(`<header><h2>${who}</h2><button id="fo">${L(who==='friend.one'?'Following':'Follow')}</button></header>`,`document.getElementById('fo').onclick=e=>{hit('follow/${who}');e.target.textContent='${L('Following')}';};`);
const url=id=>'https://www.instagram.com/p/'+id+'/';
if(!part)Promise.all(PARTS.map(n=>new Promise(done=>{let out='';const t0=Date.now(),c=spawn(process.execPath,[__filename,n],{env:process.env});c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);c.on('close',code=>{console.log('== '+n+' '+Math.round((Date.now()-t0)/1000)+'s\n'+out);done(code);});}))).then(c=>process.exit(c.some(x=>x!==0)?1:0));
else (async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aurora-live-')),ext=path.join(tmp,'ext');fs.mkdirSync(ext);
 for(const f of fs.readdirSync(ROOT))if(/\.(js|html|css|json)$/.test(f)||f==='icons')fs.cpSync(path.join(ROOT,f),path.join(ext,f),{recursive:true});
 const lic=path.join(ext,'license-config.js');fs.writeFileSync(lic,fs.readFileSync(lic,'utf8').replace(/"enforce":\s*true/,'"enforce": false'));
 const ctx=await chromium.launchPersistentContext(path.join(tmp,'p'),{channel:'chromium',headless:true,viewport:{width:1280,height:1000},args:['--no-sandbox','--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const hits=[];await ctx.route('https://www.instagram.com/**',r=>{const p=decodeURIComponent(new URL(r.request().url()).pathname);if(p.startsWith('/hit/')){hits.push(p.slice(5));return r.fulfill({body:'ok'});}const m=p.match(/^\/p\/(\w+)/);return r.fulfill({contentType:'text/html; charset=utf-8',body:m?post(m[1]):p==='/'?doc(''):profile(p.split('/')[1])});});
  const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker'),d=await ctx.newPage();await d.goto(`chrome-extension://${sw.url().split('/')[2]}/dashboard.html`);
  const job=()=>d.evaluate(async()=>(await chrome.storage.local.get('job')).job);
  const until=async(s,live)=>{for(let i=0;i<150;i++){const j=await job();if(live&&j?.config.dry){await d.waitForTimeout(300);continue;}if(j&&j.status===s)return j;if(j&&['paused','stopped'].includes(j.status)&&j.status!==s)throw Error(j.status+': '+j.message+await d.evaluate(()=>AuroraReport.build(60)));await d.waitForTimeout(300);}throw Error('no '+s);};
  const form={action:{like:'like',warning:'like',comment:'comment',follow:'follow'}[what],mode:what==='follow'?'users':'posts',target:what==='follow'?'ann.a\nfriend.one\nbob.b':[url('ONE'),url('LIKED'),url('TWO')].join('\n')};
  await d.selectOption('#action',form.action);await d.selectOption('#mode',form.mode);await d.fill('#target',form.target);if(what==='comment')await d.fill('#comment','Que bonito');
  await d.evaluate(()=>{document.getElementById('secPace').open=true;});await d.fill('#delay','5');await d.click('#start');
  let j=await until('completed');check('the preview sent nothing',hits.length===0);const lines=await d.locator('#approveList .apRow').count();
  check('the list shows what would be done: '+j.items.length,j.items.length===(what==='comment'?3:2)&&lines===j.items.length);
  if(what!=='follow')check('each line names the post',/@owner.one’s post “Text of ONE” \(ONE\)/.test(await d.innerText('#approveList')));
  if(what!=='warning')await d.locator('#approveList input[type=checkbox]').last().uncheck();if(what==='comment'){await d.locator('#approveList input[type=checkbox]').nth(1).uncheck();await d.locator('#approveList input[type=text]').first().fill('Me encanta');}
  await d.click('#approveGo');check('the risk notice comes first',await d.isVisible('#riskBox')&&!await d.evaluate(async()=>(await chrome.storage.local.get('job')).job.config.dry===false));
  await d.click('#riskOk');check('and the button asks for a second click',/Click again/.test(await d.innerText('#approveGo')));await d.click('#approveGo');
  if(what==='warning'){
   j=await until('stopped',true);check('a warning ends the task after the first click',hits.join()==='like/ONE'&&/restricted this action/.test(j.message));await d.bringToFront();await d.waitForTimeout(300);
   check('the studio says why and until when',/Instagram restricted this account/.test(await d.innerText('#holdBar'))&&/off until/.test(await d.innerText('#holdText')));
   const r=await d.evaluate(()=>chrome.runtime.sendMessage({action:'start',config:{action:'like',mode:'posts',target:'https://www.instagram.com/p/TWO/',perUser:1,limit:1,scanLimit:1,delay:5,maxAge:0,dailyCap:0,dry:false}}));check('new live tasks are refused',!r.ok&&/keeps live tasks off/.test(r.error));
  }else{
   j=await until('completed',true);const want={like:'like/ONE',comment:'comment/ONE/Me encanta',follow:'follow/ann.a'}[what];check('exactly the ticked line was done, once: '+hits.join(),hits.join()===want);
   const s=await d.evaluate(()=>chrome.storage.local.get(['daily','slowStart']));check('it is confirmed and counted, and slow start began',j.done===1&&j.counts[form.action]===1&&s.daily.count===1&&s.slowStart.start>0);
  }
  console.log(passed+' live checks passed');
 }finally{await ctx.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
