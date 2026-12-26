globalThis.AuroraDOM={
 visible:e=>!!e?.getClientRects().length,
 controls(root){return root?[...root.querySelectorAll('button,[role="button"]')].filter(this.visible):[];},
 text(e){const copy=e.cloneNode(true);copy.querySelectorAll('svg').forEach(x=>x.remove());return copy.textContent.trim();},
 button(root,label){return this.controls(root).find(e=>this.text(e)===label||e.getAttribute('aria-label')===label);},
 // Other extensions (downloaders) add their own hidden <article> boxes to Instagram's page. A real post is on screen, has a size, and sits in Instagram's page area or in a popup.
 real(e){if(!this.visible(e))return false;const r=e.getBoundingClientRect();return r.width>200&&r.height>100&&r.right>0&&(!e.checkVisibility||e.checkVisibility({visibilityProperty:true,opacityProperty:true}));},
 article(){return [...document.querySelectorAll('article')].find(a=>this.real(a)&&(a.closest('main,[role="dialog"]')||this.bar(a)))||null;},
 // Reel pages and post popups often have no <article> or <main>; fall back to a dialog or the page body when a post action bar is on screen. A profile page is always read as a whole.
 scope(){const main=document.querySelector('main');if(main&&AuroraSelectors.profileName(location.href))return main;return this.article()||main||[...document.querySelectorAll('[role="dialog"]')].find(d=>this.visible(d)&&this.bar(d))||(this.bar(document.body)?document.body:null);},
 HEART:'svg[aria-label="Like"],svg[aria-label="Unlike"]',
 bar(root){
  if(!root)return null;
  const comment=[...root.querySelectorAll('svg[aria-label="Comment"]')].find(this.visible);
  for(let e=comment?.parentElement;e&&e!==root;e=e.parentElement){if(e.querySelector(this.HEART))return e;}
  // Comments switched off: there is no Comment button. Start from Share or Save, and accept only a small area with exactly one heart, so a comment's heart is never taken for the post's.
  for(const v of [...root.querySelectorAll('svg[aria-label="Share"],svg[aria-label="Save"],svg[aria-label="Remove"],svg[aria-label="Repost"]')].filter(this.visible)){
   let e=v.parentElement;for(let n=0;e&&e!==root&&n<8;n++,e=e.parentElement){const h=e.querySelectorAll(this.HEART).length;if(h===1&&!e.querySelector('a[href*="/c/"]'))return e;if(h>1)break;}
  }
  return null;
 },
 names(root){return !root?[]:[...new Set([...root.querySelectorAll('a[href]')].filter(this.visible).map(a=>AuroraSelectors.profileName(a.href)).filter(Boolean).map(x=>x.toLowerCase()))];},
 author(root){return !root?undefined:[...root.querySelectorAll('a[href]')].filter(this.visible).map(a=>({name:AuroraSelectors.profileName(a.href),text:a.textContent?.trim()})).find(x=>x.name&&x.text&&(x.text===x.name||x.text.startsWith(x.name)))?.name?.toLowerCase();},
 // "@nasa’s post “Today we…” (ABC123)": lets a person check which post a preview is about.
 postInfo(root){
  if(!root)return'';const tidy=t=>String(t||'').replace(/\s+/g,' ').trim(),who=this.author(root)||'',rows=this.commentRows(root);
  // Not the caption: dates, counters, the place, and Facebook's own notices.
  const NOT=/^([\d.,]+ ?[kmb]?( likes?| views?| comments?| replies)?|follow(ing)?|original audio|sponsored|ad|verified|edited( ·.*)?|see translation|liked by .*|\d+ ?[smhdw]|(\d+|an?) (second|minute|hour|day|week|month|year)s? ago|(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(, \d{4})?|this (reel|post) has [\d.,]+[kmb]? comments? from facebook\.?|.* and \d+ others?)$/i;
  const places=[...root.querySelectorAll('a[href*="/explore/locations/"]')].map(a=>tidy(a.innerText)).filter(Boolean);
  const texts=[...root.querySelectorAll('h1'),...root.querySelectorAll('span[dir="auto"],div[dir="auto"]')].filter(e=>this.visible(e)&&!e.closest('button,[role="button"],a,header,time')&&!e.querySelector('time,button,[role="button"],textarea,a[href*="/explore/locations/"]')&&!rows.some(r=>r.contains(e))).map(e=>tidy(e.innerText)).filter(t=>t.length>3&&t.toLowerCase()!==who&&!places.includes(t)&&!NOT.test(t));
  const said=texts.find(t=>t.length>11)||texts[0]||'';
  const id=String(AuroraSelectors.pageKey(location.href)||'').replace(/^post:/,'');
  return(who?'@'+who+'’s post':'post')+(said?' “'+said.slice(0,70)+(said.length>70?'…':'')+'”':'')+(AuroraSelectors.postURL(location.href)?' ('+id+')':'');
 },
 // "Sponsored" (or "Ad") in the header of a home feed post.
 isAd(article){return !!article&&[...article.querySelectorAll('span,a,div')].some(e=>!e.childElementCount&&this.visible(e)&&/^(sponsored|ad|publicidad|patrocinado)$/i.test((e.textContent||'').trim())&&!e.closest('h1,ul')&&e.getBoundingClientRect().top-article.getBoundingClientRect().top<130);},
 commentRows(root){
  const rows=[];if(!root)return rows;
  for(const a of root.querySelectorAll('a[href*="/c/"]')){
   let e=a.parentElement;
   for(let n=0;e&&e!==root&&n<7;n++,e=e.parentElement){if(this.names(e).length&&this.controls(e).some(b=>b.textContent.trim()==='Reply')){rows.push(e);break;}}
  }
  return [...new Set(rows)];
 },
 // People who commented; the post's owner answering on their own post is not one of them.
 commenters(root){const own=this.author(root);return [...new Set(this.commentRows(root).map(row=>this.names(row)[0]).filter(n=>n&&n!==own))];},
 likerControl(root){
  const bar=this.bar(root);
  if(bar){const controls=this.controls(bar);const heart=controls.findIndex(e=>e.querySelector('svg[aria-label="Like"],svg[aria-label="Unlike"]'));const next=controls[heart+1];if(heart>=0&&next&&!next.querySelector('svg')&&/^[\d.,]+\s*[KMB]?$/i.test(next.textContent.trim()))return next;}
  return [...root.querySelectorAll('a,button,[role="button"]')].filter(this.visible).find(e=>e.getAttribute('href')?.includes('/liked_by/')||/^others$|^[\d.,KMB]+ likes$/i.test(e.textContent.trim()));
 },
 // Accounts in a followers / likes list. Some lists have no plain links, so the row around each Follow button is read as well.
 listNames(dialog){
  if(!dialog)return[];const out=this.names(dialog);if(out.length)return out;
  for(const b of this.controls(dialog).filter(b=>/^(Follow|Follow back|Following|Requested)$/.test(this.text(b)))){
   for(let e=b.parentElement,n=0;e&&e!==dialog&&n<8;e=e.parentElement,n++){
    if(this.controls(e).filter(x=>/^(Follow|Follow back|Following|Requested)$/.test(this.text(x))).length>1)break;
    const name=[...e.querySelectorAll('img[alt]')].map(i=>i.alt.match(/^([\w.]{1,30})['’]s profile picture$/i)?.[1]).find(Boolean)||String(e.innerText||'').split('\n').map(t=>t.trim()).find(t=>/^[a-z0-9_.]{2,30}$/.test(t)&&!/^\d+$/.test(t));
    if(name){out.push(name.toLowerCase());break;}
   }
  }
  return [...new Set(out)];
 },
 // Instagram swaps its loading window for the finished one, so always look it up again; the one that shows accounts wins. `opened` = Aurora just pressed the control, so a window without a title counts too.
 listDialog(source,opened){
  const want=source==='likers'?'likes':source,all=[...document.querySelectorAll('[role="dialog"]')].filter(this.visible);
  const titled=all.filter(e=>[...e.querySelectorAll('h1,h2,h3,[role="heading"]')].some(h=>h.textContent.trim().toLowerCase()===want)||(e.getAttribute('aria-label')||'').trim().toLowerCase()===want);
  const pool=titled.length?titled:opened?all.filter(e=>!this.bar(e)):[];
  return pool.filter(e=>this.listNames(e).length).pop()||(titled.length?titled.pop():(opened?all.filter(e=>!this.bar(e)&&this.controls(e).some(b=>/^(Follow|Following)$/.test(this.text(b)))).pop():undefined));
 },
 scrollContainer(root){return [root,...root.querySelectorAll('div,ul')].filter(e=>e.clientHeight>80&&e.scrollHeight>e.clientHeight+40&&/auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];},
 actor(){const root=document.querySelector('main');return [...document.querySelectorAll('a[href]')].filter(a=>!root?.contains(a)&&a.querySelector('img[alt*="profile picture"]')).map(a=>AuroraSelectors.profileName(a.href)).find(Boolean)?.toLowerCase();}
};
