// Installs the real tester zip in Chromium against a fake instagram.com and drives the on-page test panel the way a browser agent does.
const {chromium}=require('playwright'),{execFileSync,spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.join(__dirname,'..'),v=require('../manifest.json').version;let passed=0;const check=(n,x)=>{assert(x,n);passed++;console.log('PASS '+n);};
const nav='<div><a href="/me.test/"><img alt="me.test\'s profile picture" width="20" height="20"></a></div>';
const svg=l=>`<div role="button" tabindex="0" class="${l}" onclick="window.pressed=(window.pressed||0)+1"><svg aria-label="${l}" width="20" height="20"></svg></div>`;
const head=(who,x='')=>`<header><a href="/${who}/">${who}</a> <a href="#">2h</a>${x}</header>`;
const acts=(liked)=>`<section>${svg(liked?'Unlike':'Like')}${svg('Comment')}</section>`;
// what a downloader extension leaves on the page: hidden article boxes in front of Instagram's own content
const foreign='<div id="instagram-dl-home"><article style="opacity:0;position:absolute;width:400px;height:300px"><a href="/x/p/ZZZ/">z</a></article><article style="position:absolute;width:0;height:0">y</article></div>';
const doc=b=>`<!doctype html><html lang="en"><body>${foreign}${nav}<main style="min-height:900px">${b}</main></body></html>`;
const grid=(who,ids)=>ids.map(i=>`<a href="/${who}/p/${i}/" class="t"><img alt="x" width="80" height="80" src="data:,"></a>`).join('');
const popup=`<script>const ids=[...document.querySelectorAll('.t')].map(a=>a.getAttribute('href').split('/')[3]),who=location.pathname.split('/')[1];let box=null,at=0;
const show=n=>{at=n;box?.remove();box=document.createElement('div');box.setAttribute('role','dialog');history.pushState(0,'','/'+who+'/p/'+ids[n]+'/');
box.innerHTML='<article>${head('WHO').replace(/'/g,"\\'")}<span dir="auto">December 7</span><span dir="auto"><time>1 day ago</time></span><span dir="auto">This reel has 56 comments from Facebook.</span><span dir="auto"><a href="/explore/locations/5/x/">Cape Canaveral, Florida</a></span>'+(n===3?'':'<div role="button"><h1>Caption of '+ids[n]+'</h1></div>')+''+(n===1?\`${acts(true)}\`:\`${acts(false)}\`)+'<textarea placeholder="Add a comment…"></textarea></article>'+(n<ids.length-1?'<button class="nx"><svg aria-label="Next" width="20" height="20"></svg></button>':'')+'<div role="button" class="cl"><svg aria-label="Close" width="20" height="20"></svg></div>';
box.innerHTML=box.innerHTML.replaceAll('WHO',who);document.body.append(box);if(box.querySelector('.nx'))box.querySelector('.nx').onclick=()=>show(n+1);box.querySelector('.cl').onclick=()=>{box.remove();box=null;history.pushState(0,'','/'+who+'/');};};
document.querySelectorAll('.t').forEach((a,i)=>a.onclick=e=>{e.preventDefault();show(i);});</script>`;
const list='<script>document.getElementById("fl").onclick=e=>{e.preventDefault();const d=document.createElement("div");d.setAttribute("role","dialog");d.innerHTML="<h1>Followers</h1>"+["ana.one","bob.two","cat.three"].map(n=>`<div><a href="/${n}/">${n}</a></div>`).join("");document.body.append(d);};</script>';
// likers: Instagram first shows a loading window, then replaces it; its rows have no links
const likers='<script>document.getElementById("lk").onclick=()=>{const mk=h=>{const d=document.createElement("div");d.setAttribute("role","dialog");d.innerHTML="<h1>Likes</h1>"+h;document.body.append(d);return d;};const a=mk("<p>Loading</p>");setTimeout(()=>{a.remove();mk(["dan.four","eva.five","fay.six"].map(n=>`<div><div><span>${n}</span></div><div><button>Follow</button></div></div>`).join(""));},1500);};</script>';
const reply=n=>`<div><div><a href="/${n}/">${n}</a> <span dir="auto">So very beautiful, thank you ${n}</span></div><div><a href="/p/LKS/c/1${n.length}/">1d</a><div role="button">Reply</div>${svg('Like')}</div></div>`;
const art=(who,id,x='')=>`<article style="height:400px">${head(who,x)}<h1>Feed text ${id}</h1><a href="/p/${id}/">view</a>${acts(false)}</article>`;
const site=u=>{const p=new URL(u).pathname;let m;
 if(p==='/')return doc(art('feed.a','F1')+art('some.shop','ADS1','<span>Sponsored</span>')+art('feed.b','F2').replace('<section>'+svg('Like')+svg('Comment'),'<section>'+svg('Like')+svg('Share')+svg('Save'))+art('feed.c','F3'));
 if(p.startsWith('/explore/'))return doc(grid('x',['H1','H2','H3']).replaceAll('/x/p/','/p/'));
 if(p==='/p/F3/')return doc(`<article><div><img alt="Photo" width="300" height="200" src="data:,"><a href="/tagged.person/">tagged.person</a></div><div><div><img alt="cosmo.fam's profile picture" width="20" height="20" src="data:,"><span><a href="/cosmo.fam/"><span dir="auto">cosmo.fam</span></a></span></div><span dir="auto"><a href="/explore/locations/5/x/">Cape Canaveral, Florida</a></span><div role="button">More options</div></div><div><div><span dir="auto"><a href="/cosmo.fam/">cosmo.fam</a></span> <span dir="auto"><time>2d</time></span></div><div><span dir="auto">Stars over the bay tonight</span></div></div>${reply('gus.seven')}${acts(false)}<textarea></textarea></article><div><span dir="auto">More posts from <a href="/cosmo.fam/">cosmo.fam</a></span></div>`);
 if(p==='/p/F2/')return doc(`<article>${head('feed.b')}<h1>No comments allowed here</h1><section>${svg('Like')}${svg('Share')}${svg('Save')}</section></article>`);
 if(p==='/p/LKS/')return doc(`<article>${head('nasa')}<h1>Post with likers</h1>${reply('nasa')}${reply('gus.seven')}${reply('hal.eight')}<section>${svg('Like')}<div role="button" id="lk">6,010</div>${svg('Comment')}</section></article>`)+likers;
 if((m=p.match(/^\/(?:[\w.]+\/)?p\/(\w+)/)))return doc(`<article>${head('owner.'+m[1].toLowerCase())}<h1>Post text ${m[1]}</h1>${acts(m[1]==='H2')}<textarea placeholder="Add a comment…"></textarea></article>`);
 return doc(`<header><h2>${p.split('/')[1]}</h2><button>${p.includes('followed')?'Following':'Follow'}</button><a id="fl" href="${p}followers/">3 followers</a></header>${grid(p.split('/')[1],['AAA','BBB','CCC','DDD'])}`)+popup+list;};
// Independent parts, each with its own browser, run side by side; the zip is built once before they start.
const PARTS=['like','comment','follow','hashtag','feed','followers','likers','commenters','dashboard'],part=process.argv[2];
if(!part){execFileSync('node',[path.join(ROOT,'scripts/package.cjs'),'--tester']);
 Promise.all(PARTS.map(n=>new Promise(done=>{let out='';const t0=Date.now(),c=spawn(process.execPath,[__filename,n],{env:process.env});c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);c.on('close',code=>{console.log('== '+n+' '+Math.round((Date.now()-t0)/1000)+'s\n'+out);done(code);});}))).then(c=>process.exit(c.some(x=>x!==0)?1:0));
}else (async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aurora-ig-')),ext=path.join(tmp,'ext');execFileSync('unzip',['-q',path.join(ROOT,'dist',`aurora-instagram-studio-${v}-tester.zip`),'-d',ext]);
 const ctx=await chromium.launchPersistentContext(path.join(tmp,'p'),{channel:'chromium',headless:true,viewport:{width:1280,height:900},args:['--no-sandbox','--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  await ctx.route('https://www.instagram.com/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:site(r.request().url())}));
  const pg=ctx.pages()[0]||await ctx.newPage();await pg.goto('https://www.instagram.com/');
  const el=id=>pg.locator('#aurora-tester #'+id);await el('startTask').waitFor();
  const until=async(re,ms=80000)=>{const end=Date.now()+ms;let t='';while(Date.now()<end){t=await el('status').innerText().catch(()=>'');if(re.test(t))return t;await pg.waitForTimeout(300);}throw Error('timeout waiting for '+re+'; saw: '+t+'\n'+await el('report').inputValue().catch(()=>''));};
  const run=async o=>{for(const [k,x] of Object.entries(o)){if(['action','mode'].includes(k))await el(k).selectOption(x);else if(k==='commentMany')await el(k).check();else await el(k).fill(String(x));}await el('startTask').click();await until(/STATUS: RUNNING/);const t=await until(/STATUS: (COMPLETED|PAUSED)/);await pg.waitForTimeout(400);return{t,r:await el('results').innerText()};};
  if(part==='like'){
   check('the panel shows the version',(await el('ver').innerText())===v);await el('startTask').click();await until(/REFUSED/);check('an empty target is refused with a reason',true);
   const {t,r}=await run({action:'like',mode:'users',target:'nasa',perUser:3,limit:3});
   check('like preview: 3 posts, the liked one left out, each named: '+r.split('\n').pop(),/COMPLETED/.test(t)&&/would like 3 posts on @nasa \(1 already liked skipped\): “Caption of AAA” \(AAA\), “Caption of CCC” \(CCC\), no caption found \(DDD\)/.test(r));
   check('no button was pressed on the page',await pg.evaluate(()=>!window.pressed));check('the form is remembered',await el('target').inputValue()==='nasa');
   await el('refresh').click();await pg.waitForTimeout(300);check('the debug report is filled',/Aurora debug report/.test(await el('report').inputValue()));
   await el('check').click();check('Check this page works',/Signed in: ✓/.test(await el('report').inputValue()));await el('labels').click();check('button names are listed',/svg: Like|button: Follow/.test(await el('report').inputValue()));
  }
  if(part==='comment'){const {t,r}=await run({action:'comment',mode:'users',target:'nasa',comment:'Lovely!',perUser:2,limit:2});check('comment preview names the posts and the comment, and types nothing',/COMPLETED/.test(t)&&/comment on 2 posts on @nasa: “Caption of AAA”.*Comment: “Lovely!”/.test(r));const m=await run({commentMany:true,comment:'First one\nSecond one'});check('different comments: each post shows its own comment',/\(AAA\) ← “(First|Second) one”, .*\(BBB\) ← “(First|Second) one”/.test(m.r));}
  if(part==='follow'){const {t,r}=await run({action:'follow',mode:'users',target:'nasa\nfollowed.one',limit:2});check('follow preview, and an account I already follow is skipped',/COMPLETED/.test(t)&&/follow @nasa/.test(r)&&/already following/.test(r));}
  if(part==='hashtag'){const {t,r}=await run({action:'like',mode:'hashtag',target:'#travel',scanLimit:3,limit:3});check('hashtag preview names each post and skips the liked one',/COMPLETED/.test(t)&&/@owner.h1’s post “Post text H1” \(H1\)/.test(r)&&/already liked/.test(r)&&/2 previewed, 1 skipped/.test(t));}
  if(part==='feed'){const {t,r}=await run({action:'like',mode:'feed',scanLimit:3,limit:3});check('home feed preview leaves out the ad and says so',/3 previewed/.test(t)&&/Left out 1 ad/.test(r)&&/No comments allowed here/.test(r)&&/@cosmo.fam’s post “Stars over the bay tonight” \(F3\)/.test(r)&&!/ADS1/.test(r));}
  if(part==='followers'){const {t,r}=await run({action:'follow',mode:'followers',target:'nasa',scanLimit:2,limit:2});check('followers list is read and previewed',/2 previewed/.test(t)&&/follow @ana.one/.test(r)&&/follow @bob.two/.test(r));}
  if(part==='likers'){const {t,r}=await run({action:'follow',mode:'likers',target:'https://www.instagram.com/p/LKS/',scanLimit:2,limit:2});check('likers are read although the window is replaced and has no links',/2 previewed/.test(t)&&/follow @dan.four/.test(r)&&/follow @eva.five/.test(r));}
  if(part==='commenters'){const {t,r}=await run({action:'follow',mode:'commenters',target:'https://www.instagram.com/p/LKS/',scanLimit:5,limit:5});check('commenters are read without the owner of the post',/2 previewed/.test(t)&&/follow @gus.seven/.test(r)&&!/@nasa/.test(r));}
  if(part==='dashboard'){const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker'),d=await ctx.newPage();await d.goto(`chrome-extension://${sw.url().split('/')[2]}/dashboard.html`);
   check('dashboard: the daily limit is on by default',await d.inputValue('#dailyCap')==='30');
   await d.evaluate(()=>chrome.storage.local.set({igHold:{until:Date.now()+1e7}}));await d.waitForTimeout(200);check('dashboard: the restricted-account notice is shown',await d.isVisible('#holdBar'));
   await d.click('#holdClear');await d.click('#holdClear');await d.waitForTimeout(300);check('dashboard: it goes away after two clicks',!await d.isVisible('#holdBar'));
   const r=await d.evaluate(()=>chrome.runtime.sendMessage({action:'start',config:{action:'follow',mode:'users',target:'nasa',perUser:1,limit:1,scanLimit:1,delay:5,maxAge:0,dailyCap:0,dry:false}}));check('a live task from the dashboard is refused in the test build',r.ok===false&&/preview only/.test(r.error));
   check('nothing was attempted',await d.evaluate(async()=>!Object.keys((await chrome.storage.local.get('receipts')).receipts||{}).length));}
  if(process.env.SHOW)console.log(await el('results').innerText());console.log(passed+' tester-build checks passed');
 }finally{await ctx.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
