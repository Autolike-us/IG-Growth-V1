// Reads facts about the open Instagram page: numbers, a profile's details, a post's details. It only reads what the page itself shows or carries.
globalThis.AuroraFacts={
 // Instagram's pictures for accounts that never chose one.
 NO_PHOTO:/44884218_345707102882519_|464760996_1254146839119862_|static\.cdninstagram\.com\/rsrc/,
 NUM:'([\\d.,]+(?:[ \\u00a0]?(?:K|M|B|mil(?:lones)?|mill\\.?)(?![\\p{L}]))?)',
 // "68.7K", "1,417", "5.463", "29 mil", "1,7 M" → a whole number; null when it is not a number.
 count(t){
  const m=String(t??'').replace(/\u00a0/g,' ').trim().match(/^([\d.,]+)\s*(K|M|B|millones|mill\.?|mil)?(?![\p{L}\d])/iu);if(!m||!/\d/.test(m[1]))return null;
  if(!m[2])return Number(m[1].replace(/[.,]/g,''));
  const u=m[2].toLowerCase(),n=Number(m[1].replace(',','.'));return Number.isFinite(n)?Math.round(n*(u==='k'||u==='mil'?1e3:u==='b'?1e9:1e6)):null;
 },
 // The number that stands in front of one of these words: "1,234 followers", "95 M de seguidores".
 before(text,words){const m=String(text||'').match(new RegExp(this.NUM+'\\s+(?:de\\s+)?(?:'+words+')(?![\\p{L}])','iu'));return m?this.count(m[1]):null;},
 // The code in a post's address holds the moment it was made.
 time(url){
  const code=String(url||'').match(/\/(?:p|reels?)\/([\w-]{11})/)?.[1];if(!code)return null;let n=0n;for(const c of code)n=n*64n+BigInt('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(c));
  const t=Number(n>>23n)+1314220021721;return t>13142e8&&t<Date.now()+864e5?t:null;
 },
 // null means "could not be read". A meta description is only used when it names this very account.
 profile(name,header,why,tiles){
  const meta=document.querySelector('meta[property="og:description"],meta[name="description"]')?.content||'',about=meta.toLowerCase().includes('(@'+name+')')?meta:'',text=String(header?.innerText||''),read=w=>this.before(text,w)??this.before(about,w);
  const img=[...(header?.querySelectorAll('img[alt]')||[])].find(i=>AuroraDOM.picOf(i.alt)?.toLowerCase()===name),posts=read('posts?|publicaci(?:ón|ones)');
  return {priv:why==='the account is private'?true:tiles||why==='it has no posts'?false:null,photo:img?!!img.src&&!this.NO_PHOTO.test(img.src):null,followers:read('followers?|seguidor(?:es)?'),following:read('following|seguid[oa]s'),posts:posts??(why==='it has no posts'?0:tiles||null)};
 },
 wants:c=>!!(c.skipPrivate||c.skipNoPhoto||c.skipNoPosts||c.maxFollowers),
 // Why this account is left out, or null. What was asked for but cannot be read counts as a reason too: better one account less.
 reject(c,f){
  if(c.skipPrivate){if(f.priv===true)return 'private account';if(f.priv===null)return 'could not see whether the account is private';}
  if(c.skipNoPhoto){if(f.photo===false)return 'no profile photo';if(f.photo===null)return 'could not see the profile photo';}
  if(c.skipNoPosts){if(f.posts===0)return 'no posts';if(f.posts===null)return 'could not see whether it has posts';}
  if(c.maxFollowers){if(f.followers===null)return 'could not read the number of followers';if(f.followers>c.maxFollowers)return f.followers.toLocaleString('en-US')+' followers, more than your '+c.maxFollowers.toLocaleString('en-US');}
  return null;
 },
 // Likes and comments of the open post: first the numbers beside the buttons, then the page's own description of this post.
 post(url,root){
  const D=AuroraDOM,bar=D.bar(root),only=t=>{const s=String(t||'').replace(/\u00a0/g,' ').trim();return /^[\d.,]+\s*(K|M|B|mil|mill\.?|millones)?$/i.test(s)?this.count(s):null;};
  const near=sel=>{const b=bar?.querySelector(sel)?.closest('button,[role="button"]');if(!b)return null;const all=D.controls(bar),next=all[all.indexOf(b)+1];return only(b.textContent)??(next&&!next.querySelector('svg')?only(next.textContent):null)??(b.nextElementSibling&&!b.nextElementSibling.querySelector('svg')?only(b.nextElementSibling.textContent):null);};
  const code=String(url).split('/')[4],at=document.querySelector('meta[property="og:url"]')?.content,meta=!at||at.includes(code)?document.querySelector('meta[property="og:description"],meta[name="description"]')?.content||'':'';
  return {likes:near(D.HEART)??this.before(meta,'likes?|me gusta'),comments:near(D.W.svg('Comment'))??this.before(meta,'comments?|comentarios?'),text:D.postInfo(root).match(/“([\s\S]*)”/)?.[1]||''};
 },
 plain:t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim(),
 // Does the comment use one of the words? "price" also finds "prices"; accents and capitals do not matter.
 // The day on this computer's clock, as 2026-12-27.
 day(t){const d=new Date(t),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());},
 says(text,words){const t=' '+this.plain(text).replace(/[^\p{L}\p{N}]+/gu,' ')+' ';return words.some(w=>{const x=this.plain(w).replace(/[^\p{L}\p{N}]+/gu,' ').trim();return !!x&&(x.length<4?['']:['','s','es','n']).some(end=>t.includes(' '+x+end+' '));});}
};
