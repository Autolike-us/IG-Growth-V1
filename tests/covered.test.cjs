// A real Chromium WITHOUT Playwright (Playwright pretends that every page is visible): does a task go on while Aurora's window is hidden?
// A fake Instagram on this computer loads more of a list only when a person could see it, as the real one does. Needs openssl.
const {spawn,execFileSync}=require('node:child_process'),https=require('node:https'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.join(__dirname,'..'),exe=process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium';let passed=0;const check=(n,x)=>{assert(x,n);passed++;console.log('PASS '+n);},rest=ms=>new Promise(r=>setTimeout(r,ms));
const icon=(l,x='')=>`<div role="button" tabindex="0" ${x}><svg aria-label="${l}" width="20" height="20"></svg></div>`;
const doc=(b,s='')=>`<!doctype html><html lang="en"><body><div><a href="/me.test/"><img alt="me.test's profile picture" width="20" height="20"></a></div><main style="min-height:900px">${b}</main><script>${s}</script></body></html>`;
const post=id=>doc(`<article style="height:500px;width:600px"><header><a href="/owner.one/">owner.one</a></header><h1>Text of ${id}</h1><section>${icon('Like','id="lk"')}${icon('Comment')}${icon('Share')}</section></article>`,`document.getElementById('lk').onclick=()=>{fetch('/hit/${id}');document.querySelector('#lk svg').setAttribute('aria-label','Unlike');};`);
const profile=who=>doc(`<header><h2>${who}</h2><button>Follow</button><a href="/${who}/followers/" id="fo">60 followers</a></header>`,`
 document.getElementById('fo').onclick=e=>{e.preventDefault();document.body.insertAdjacentHTML('beforeend','<div role="dialog"><h2>Followers</h2><div id="sc" style="height:300px;width:400px;overflow-y:auto"><div id="li"></div><div id="end" style="height:20px"></div></div></div>');
 let n=0;const more=()=>{for(let i=0;i<12&&n<60;i++,n++)document.getElementById('li').insertAdjacentHTML('beforeend','<div style="height:50px"><a href="/fan'+n+'/">fan'+n+'</a> <button>Follow</button></div>');};more();
 new IntersectionObserver(x=>{if(x[0].isIntersecting)setTimeout(more,200);},{root:document.getElementById('sc')}).observe(document.getElementById('end'));};`);
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aurora-covered-')),ext=path.join(tmp,'ext');fs.mkdirSync(ext);let chrome,server;const hits=[];
 try{
  for(const f of fs.readdirSync(ROOT))if(/\.(js|html|css|json)$/.test(f)||f==='icons')fs.cpSync(path.join(ROOT,f),path.join(ext,f),{recursive:true});
  const lic=path.join(ext,'license-config.js');fs.writeFileSync(lic,fs.readFileSync(lic,'utf8').replace(/"enforce":\s*true/,'"enforce": false'));
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-subj','/CN=www.instagram.com','-keyout',tmp+'/k.pem','-out',tmp+'/c.pem'],{stdio:'ignore'});
  server=https.createServer({key:fs.readFileSync(tmp+'/k.pem'),cert:fs.readFileSync(tmp+'/c.pem')},(q,r)=>{const p=q.url.split('?')[0];if(p.startsWith('/hit/'))hits.push(p.slice(5));r.setHeader('content-type','text/html; charset=utf-8');const m=p.match(/^\/p\/(\w+)/);r.end(m?post(m[1]):p==='/'?doc('home'):profile(p.split('/')[1]));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  chrome=spawn(exe,['--headless=new','--no-sandbox','--no-first-run','--no-proxy-server','--ignore-certificate-errors','--host-resolver-rules=MAP www.instagram.com:443 127.0.0.1:'+server.address().port,'--remote-debugging-port=0','--user-data-dir='+tmp+'/p','--disable-extensions-except='+ext,'--load-extension='+ext,'--window-size=1400,900','https://www.instagram.com/'],{stdio:['ignore','ignore','pipe']});
  const ws=new WebSocket(await new Promise((ok,no)=>{let s='';chrome.stderr.on('data',d=>{s+=d;const m=s.match(/ws:\/\/\S+/);if(m)ok(m[0]);});chrome.on('exit',()=>no(Error('Chromium ended: '+s.slice(-500))));}));await new Promise(r=>ws.onopen=r);
  let n=0;const wait=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){wait.get(m.id)(m);wait.delete(m.id);}};const cdp=(method,params={},sessionId)=>new Promise((ok,no)=>{const id=++n;wait.set(id,m=>m.error?no(Error(m.error.message)):ok(m.result));ws.send(JSON.stringify({id,method,params,sessionId}));});
  // Chromium has extensions of its own: ours has the id that belongs to its folder.
  const own=[...require('node:crypto').createHash('sha256').update(fs.realpathSync(ext)).digest('hex').slice(0,32)].map(c=>String.fromCharCode(97+parseInt(c,16))).join('');let sw;for(let i=0;i<60&&!sw;i++){sw=(await cdp('Target.getTargets')).targetInfos.find(t=>t.type==='service_worker'&&t.url.includes(own));await rest(200);}
  const dash='chrome-extension://'+sw.url.split('/')[2]+'/dashboard.html',d=(await cdp('Target.createTarget',{url:dash})).targetId,s=(await cdp('Target.attachToTarget',{targetId:d,flatten:true})).sessionId;await rest(1500);const run=async code=>{const r=await cdp('Runtime.evaluate',{expression:`(async()=>{${code}})()`,awaitPromise:true,returnByValue:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const store=k=>run(`return (await chrome.storage.local.get('${k}'))['${k}']`);
  // What the person has open: one Instagram tab and the studio in front of it.
  const mine=()=>run(`return (await chrome.tabs.query({windowType:'normal'})).map(t=>[t.url,t.active,t.windowId].join()).join(' | ')`),before=await mine();
  const page=async code=>{const w=await store('workWin');return run(`const r=await chrome.scripting.executeScript({target:{tabId:${w.tabId}},func:()=>${code}});return r[0].result`);};
  const start=c=>run(`return chrome.runtime.sendMessage({action:'start',config:${JSON.stringify({action:'like',perUser:1,limit:3,delay:5,scanLimit:5,maxAge:0,dailyCap:0,exclude:'',dry:true,videos:false,...c})}})`);
  const hide=async()=>{const w=await store('workWin');await run(`await chrome.windows.update(${w.id},{state:'minimized'})`);for(let i=0;i<30;i++){if(await page('document.hidden'))return;await rest(200);}throw Error('the window did not become hidden');};
  const ends=async(st,ms=60000)=>{for(const t=Date.now();Date.now()-t<ms;){const j=await store('job');if(j.status===st)return j;if(j.status!=='running')throw Error(j.status+': '+j.message);await rest(200);}throw Error('no '+st+': '+JSON.stringify(await store('job')).slice(0,600)+JSON.stringify((await store('debugLog')).slice(-12)));};
  const posts=a=>a.map(x=>'https://www.instagram.com/p/'+x+'/').join('\n');
  // 1. Live likes with the window hidden from start to end.
  let r=await start({mode:'posts',target:posts(['AAA','BBB','CCC']),dry:false});check('a live task starts in its own window',r.ok&&!!await store('workWin'));
  await hide();let back=0;const spy=setInterval(async()=>{try{if(!await page('document.hidden'))back++;}catch{}},700);
  let j=await ends('completed');clearInterval(spy);check('3 likes were done and confirmed while nobody could see the window: '+hits.join(),j.done===3&&hits.join()==='AAA,BBB,CCC');
  check('and the window never came to the front',back===0);check('your own tabs did not move',await mine()===before);
  await rest(2500);check('the window closed by itself',!await store('workWin')&&await run(`return (await chrome.windows.getAll()).length`)===1);
  // 2. A list that only loads while it can be seen.
  await start({action:'follow',mode:'followers',target:'bakery.test',limit:30,scanLimit:30,delay:5});await hide();
  let seen=0;for(const t=Date.now();Date.now()-t<50000&&seen<2;await rest(250)){j=await store('job');if(j.status==='paused')throw Error(j.message);seen=j.queue.length;}
  check('a hidden list: Aurora shows its window and reads on ('+seen+' of 30)',seen>=29&&!await page('document.hidden'));check('the log says why',(await store('debugLog')).some(e=>/page is covered/i.test(e.m)));
  // 3. Closed by the person, then Resume.
  await hide();const w=await store('workWin');await run(`await chrome.windows.remove(${w.id})`);j=await ends('paused',30000).catch(e=>{throw e;});check('closing the window pauses the task: '+j.message,/window was closed/.test(j.message));
  r=await run(`return chrome.runtime.sendMessage({action:'resume'})`);const w2=await store('workWin');check('Resume opens it again',r.ok&&w2&&w2.id!==w.id);const was=j.done;for(let i=0;i<100&&(await store('job')).done<=was;i++)await rest(250);check('and the task goes on',(await store('job')).done>was);
  await run(`return chrome.runtime.sendMessage({action:'stop'})`);check('your own tabs still did not move',await mine()===before);
  console.log(passed+' covered-window checks passed');
 }finally{chrome?.kill('SIGKILL');server?.closeAllConnections?.();server?.close();await rest(300);fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});}
})().catch(e=>{console.error(e);process.exit(1);});
