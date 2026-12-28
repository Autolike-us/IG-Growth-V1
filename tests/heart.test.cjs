// The post's heart must never be mixed up with a comment's heart, in English or Spanish, whatever Instagram calls a liked heart.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');let passed=0;const check=(n,v)=>{assert(v,n);passed++;console.log('PASS '+n);};
const svg=(l,id='')=>`<div role="button" ${id&&`id="${id}"`}><svg aria-label="${l}" width="20" height="20"></svg></div>`;
const post=(heart,w,link=true)=>`<article><div><header><a href="/nasa/">nasa</a></header><ul>${[1,2].slice(0,link?2:1).map(i=>`<li><a href="/ana.${i}/">ana.${i}</a><span>So nice</span>${link?`<a href="/p/X/c/${i}/">1d</a>`:''}<div role="button">${w.reply}</div>${svg(w.like)}</li>`).join('')}</ul><section>${svg(heart,'post')}<span>1,7 M</span>${svg(w.comment)}<span>7500</span>${svg(w.share)}${svg(w.save)}</section></div></article>`;
const EN={like:'Like',comment:'Comment',share:'Share',save:'Save',reply:'Reply'},ES={like:'Me gusta',comment:'Comentar',share:'Compartir',save:'Guardar',reply:'Responder'};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{const p=await b.newPage();await p.setContent('<body></body>');for(const f of['words.js','selectors.js','dom.js'])await p.addScriptTag({content:read(f)});
 const look=h=>p.evaluate(h=>{document.body.innerHTML=h;const bar=AuroraDOM.bar(document.querySelector('article'));return bar?{post:!!bar.querySelector('#post'),comments:!!bar.querySelector('li'),liked:!!bar.querySelector(AuroraWords.svg('Unlike'))}:null;},h);
 for(const [n,w,liked] of[['English',EN,['Unlike']],['Spanish',ES,['Ya no me gusta','No me gusta']]]){
  const r=await look(post(w.like,w));check(n+': the post heart is found, without the comments',r?.post&&!r.comments&&!r.liked);
  for(const l of liked){const x=await look(post(l,w));check(`${n}: “${l}” means already liked`,x?.post&&!x.comments&&x.liked);}
  for(const link of[true,false])check(`${n}: an unknown name for the liked heart gives no bar at all`+(link?'':', also with one comment without a link'),await look(post('Quitar corazón',w,link))===null);
 }
 for(const w of['Sponsored','Publicidad','Anuncio'])check('an ad marked “'+w+'” is seen as an ad',await p.evaluate(w=>{document.body.innerHTML='<article style="height:300px"><header><a href="/shop/">shop</a> <span>'+w+'</span></header></article>';return AuroraDOM.isAd(document.querySelector('article'));},w));
 console.log('\n'+passed+' heart checks passed');}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
