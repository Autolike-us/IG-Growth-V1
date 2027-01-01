// Chrome Web Store pictures from the store build with made-up sample data: 5 screenshots 1280x800, small tile 440x280, marquee 1400x560.  npm run package:store && node store/make-assets.cjs
const {chromium}=require('playwright'),{execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const ROOT='/home/user/ig-growth-v1',OUT='/tmp/claude-0/s/487748076275/scratchpad/aurora-instagram-promo/assets',v=require(path.join(ROOT,'manifest.json')).version;fs.mkdirSync(OUT,{recursive:true});
(async()=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pic-')),ext=path.join(tmp,'ext');execFileSync('unzip',['-q',path.join(ROOT,'dist',`aurora-instagram-studio-${v}-store.zip`),'-d',ext]);
fs.appendFileSync(path.join(ext,'license.js'),"\n{const t=()=>({allowed:true,status:'trial',trialEndsAt:new Date(Date.now()+1.9*864e5).toISOString(),message:''});AuroraLicense.check=AuroraLicense.peek=async()=>t();}");
const c=await chromium.launchPersistentContext(path.join(tmp,'p'),{channel:'chromium',headless:true,viewport:{width:1280,height:1500},deviceScaleFactor:2,args:['--no-sandbox','--disable-extensions-except='+ext,'--load-extension='+ext]});
const sw=c.serviceWorkers()[0]||await c.waitForEvent('serviceworker'),base=`chrome-extension://${sw.url().split('/')[2]}/`,d=await c.newPage();await c.route(/^https:/,r=>r.abort());d.on('pageerror',e=>console.log('PAGEERR',e.message));
const now=Date.now(),D=864e5,F='https://www.instagram.com/',set=o=>d.evaluate(o=>chrome.storage.local.set(o),o);await d.goto(base+'dashboard.html');
const names=[['sunrise.bakery','Fresh cinnamon rolls every Friday','p/AAA1/'],['greenleaf.flowers','Our new spring bouquets are here','p/AAA2/'],['oakstreet.books','Story hour for kids this Saturday','p/AAA3/']],target=names.map(x=>'@'+x[0]).join('\n');
await set({ui:{capOn:true,firstRun:true,firstRunDone:true,debugSeen:now},riskOk:1,license:{status:'trial',trialEndsAt:new Date(now+1.9*D).toISOString(),checkedAt:now,key:'x'},daily:{day:new Date().toDateString(),count:4},
 job:{id:'demo',status:'completed',done:3,liked:3,skipped:2,total:3,config:{action:'like',mode:'users',target,limit:3,delay:60,dry:true,dailyCap:30,perUser:1},queue:[],items:names.map(([w,t,u])=>({act:'like',text:'@'+w+' · “'+t+'”',user:w,url:F+u})),message:'Preview finished: 3 found, 2 skipped.'},
 inbox:Object.fromEntries([['maya.bakes','How much is the lemon cake?','Lemon cake is back this week'],['tom.eats.bread','Do you ship to Texas?','Lemon cake is back this week'],['priya.cooks','These look amazing 😍','Cinnamon rolls every Friday']].map(([user,text,post],i)=>['k'+i,{user,text,post,url:F+'p/K'+i+'/',link:F+'p/K'+i+'/',t:now-i*36e5}])),
 report:{me:'sunrise.bakery',time:now,rows:[['Behind the counter: how we fold croissants',412,58],['Lemon cake is back this week',266,41],['Cinnamon rolls every Friday',198,22],['We are hiring a weekend baker',121,36],['New opening hours',64,8]].map(([text,likes,comments],i)=>({text,likes,comments,url:F+'p/R'+i+'/',time:now-(i*6+3)*D}))},
 back:{me:'sunrise.bakery',time:now,missing:0,names:['daily.deals.hub','city.coffee.map','flour.and.salt','weekend.market.news','tasty.plates.club','old.town.events']},
 draft:{action:'like',mode:'users',target,limit:12,delay:60,dailyCap:30,dry:true}});
await d.reload();await d.waitForTimeout(1200);
await d.evaluate(()=>{for(const b of document.querySelectorAll('button'))if(/^(Dismiss|Hide|Got it|×)/.test(b.textContent.trim())&&b.offsetParent)b.click();});

const meta={},card=async(name,sel,btns={},maxH)=>{await d.waitForTimeout(350);const b=await d.locator(sel).boundingBox(),h=Math.min(b.height,maxH||1e9);await d.screenshot({path:path.join(OUT,name+'.png'),clip:{x:b.x,y:b.y,width:b.width,height:h},fullPage:false});const m=meta[name]={w:b.width,h,b:{}};for(const [k,q] of Object.entries(btns)){const e=await d.locator(q).first().boundingBox();if(e)m.b[k]=[e.x-b.x,e.y-b.y,e.width,e.height];}};
await d.setViewportSize({width:1280,height:2600});await card('task','#task',{start:'#start',action:'#action',mode:'#mode',target:'#target'},930);await d.setViewportSize({width:930,height:2600});
await d.evaluate(()=>{const h=document.querySelector('#approveCard');});

const rows={r0:'.apRow:nth-child(1) input',r1:'.apRow:nth-child(2) input',r2:'.apRow:nth-child(3) input',row0:'.apRow:nth-child(1)',row1:'.apRow:nth-child(2)',row2:'.apRow:nth-child(3)',go:'#approveCard button'};
await card('approve3','#approveCard',rows);
await d.locator('.apRow input[type=checkbox]').nth(2).click();await card('approve2','#approveCard',rows);
console.log(await d.locator('#approveCard button').allTextContents());
await d.locator('#approveCard button').first().click();await card('approveArm','#approveCard',rows);console.log(await d.locator('#approveCard button').allTextContents());
const side=async()=>{const b=await d.locator('aside').boundingBox();await d.setViewportSize({width:1280,height:800});};

await d.click('#backTab');await d.waitForTimeout(300);const tick=Object.fromEntries([0,1,2,3,4,5].map(i=>['g'+i,`#backList .bk:nth-child(${i+1})`]));
await card('groups0','#back',{all:'#backAll',make:'#backUse',...tick});let k=0;for(const i of [0,1,3]){await d.locator('#backList input').nth(i).check();await d.mouse.move(5,5);await card('groups'+(++k),'#back',{make:'#backUse',...tick});}
await d.click('#repliesTab');await d.waitForTimeout(200);await card('replies','#replies',{ok:'#replies button:has-text("Approve")',lead:'#replies textarea'},900);
await d.click('#mypostsTab');await d.waitForTimeout(200);await card('posts','#myposts');
fs.writeFileSync(path.join(OUT,'meta.js'),'globalThis.META='+JSON.stringify(meta,null,1));console.log(JSON.stringify(meta));fs.copyFileSync(path.join(ROOT,'icons/icon128.png'),path.join(OUT,'icon.png'));await c.close();})().catch(e=>{console.error(e);process.exit(1)});
