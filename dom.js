globalThis.AuroraDOM={
 W:globalThis.AuroraWords,
 visible:e=>!!e?.getClientRects().length,
 controls(root){return root?[...root.querySelectorAll('button,[role="button"]')].filter(this.visible):[];},
 text(e){const copy=e.cloneNode(true);copy.querySelectorAll('svg').forEach(x=>x.remove());return this.W.en(copy.textContent);},
 button(root,label){return this.controls(root).find(e=>this.text(e)===label||this.W.en(e.getAttribute('aria-label'))===label);},
 // Other extensions (downloaders) add their own hidden <article> boxes to Instagram's page. A real post is on screen, has a size, and sits in Instagram's page area or in a popup.
 real(e){if(!this.visible(e))return false;const r=e.getBoundingClientRect();return r.width>200&&r.height>100&&r.right>0&&(!e.checkVisibility||e.checkVisibility({visibilityProperty:true,opacityProperty:true}));},
 article(){return [...document.querySelectorAll('article')].find(a=>this.real(a)&&(a.closest('main,[role="dialog"]')||this.bar(a)))||null;},
 // Reel pages and post popups often have no <article> or <main>; fall back to a dialog or the page body when a post action bar is on screen. A profile page is always read as a whole.
 scope(){const main=document.querySelector('main');if(main&&AuroraSelectors.profileName(location.href))return main;return this.article()||main||[...document.querySelectorAll('[role="dialog"]')].find(d=>this.visible(d)&&this.bar(d))||(this.bar(document.body)?document.body:null);},
 HEART:AuroraWords.svg('Like','Unlike'),
 hasComments(e){return !!e.querySelector('a[href*="/c/"]')||[...e.querySelectorAll('button,[role="button"]')].some(b=>this.W.en(b.textContent)==='Reply');},
 bar(root){
  if(!root)return null;
  const comment=[...root.querySelectorAll(this.W.svg('Comment'))].find(this.visible);
  // The nearest box with a heart is the post's own bar. If it also holds comments, the post's heart has a name that is not known here (for example "liked" in another wording): then there is no bar, never a comment's heart.
  for(let e=comment?.parentElement;e&&e!==root;e=e.parentElement){const h=e.querySelectorAll(this.HEART).length;if(!h)continue;if(h===1&&!this.hasComments(e))return e;break;}
  // Comments switched off: there is no Comment button. Start from Share or Save, and accept only a small area with exactly one heart, so a comment's heart is never taken for the post's.
  for(const v of [...root.querySelectorAll(this.W.svg('Share','Save','Remove','Repost'))].filter(this.visible)){
   let e=v.parentElement;for(let n=0;e&&e!==root&&n<8;n++,e=e.parentElement){const h=e.querySelectorAll(this.HEART).length;if(h===1&&!this.hasComments(e))return e;if(h>1)break;}
  }
  return null;
 },
 names(root){return !root?[]:[...new Set([...root.querySelectorAll('a[href]')].filter(this.visible).map(a=>AuroraSelectors.profileName(a.href)).filter(Boolean).map(x=>x.toLowerCase()))];},
 // Who owns the post. The first profile link can be somebody tagged in the photo, so stronger signs come first.
 author(root){
  if(!root)return undefined;const S=AuroraSelectors,tidy=t=>String(t||'').replace(/\s+/g,' ').trim(),ok=n=>n&&/^[\w.]{1,30}$/.test(n)?n.toLowerCase():undefined;
  const code=(S.postURL(location.href)||'').split('/')[4]||'';
  // 1. A link to this very post that carries the name: /name/p/CODE/
  for(const a of root.querySelectorAll('a[href]')){const m=(a.getAttribute('href')||'').match(/^(?:https:\/\/www\.instagram\.com)?\/([\w.]+)\/(?:p|reel)\/([\w-]+)\/?(?:[?#].*)?$/);if(m&&(code?m[2]===code:a.querySelector('time'))&&this.visible(a))return ok(m[1]);}
  // 2. "Share post by name", then "More posts from name" under a post on its own page.
  for(const e of root.querySelectorAll('[aria-label]')){const m=(e.getAttribute('aria-label')||'').match(/^(?:Share (?:post|reel) by|Compartir (?:la |el )?(?:publicación|reel|post) de) @?([\w.]+)$/i);if(m&&this.visible(e))return ok(m[1]);}
  if(code&&!root.closest('[role="dialog"]'))for(const e of document.querySelectorAll('main span,main div,main h2')){if(e.childElementCount>2)continue;const m=tidy(e.textContent).match(/^(?:More posts from|Más publicaciones de) @?([\w.]+)$/i);if(m&&this.visible(e))return ok(m[1]);}
  // 3. The first name that comes with its own profile picture, then the first name at all.
  const links=[...root.querySelectorAll('a[href]')].filter(this.visible).map(a=>({name:S.profileName(a.href),text:a.textContent?.trim()})).filter(x=>x.name&&x.text&&(x.text===x.name||x.text.startsWith(x.name)));
  const pics=[...root.querySelectorAll('img[alt]')].filter(this.visible).map(x=>this.picOf(x.alt)?.toLowerCase()).filter(Boolean);
  return (pics.length&&links.some(x=>x.name.toLowerCase()===pics[0])?pics[0]:links[0]?.name)?.toLowerCase();
 },
 // Whose profile picture is it?
 picOf(alt){const m=String(alt||'').match(/^([\w.]{1,30})['’]s profile picture$|^Foto del? perfil de ([\w.]{1,30})$/i);return m?.[1]||m?.[2];},
 // "@nasa’s post “Today we…” (ABC123)": lets a person check which post a preview is about.
 postInfo(root){
  if(!root)return'';const tidy=t=>String(t||'').replace(/\s+/g,' ').trim(),who=this.author(root)||'',rows=this.commentRows(root);
  // Not the caption: dates, counters, the place, and Facebook's own notices.
  const NOT=/^([\d.,]+ ?[kmb]?( likes?| views?| comments?| replies)?|follow(ing)?|original audio|sponsored|ad|verified|edited( ·.*)?|see translation|liked by .*|\d+ ?[smhdw]|(\d+|an?) (second|minute|hour|day|week|month|year)s? ago|(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(, \d{4})?|this (reel|post) has [\d.,]+[kmb]? comments? from facebook\.?|.* and \d+ others?|(hace )?\d+ ?(s|min|h|d|sem|segundos?|minutos?|horas?|días?|semanas?|mes(es)?|años?)|(\d{1,2} de )?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)( de \d{4})?|[\d.,]+ ?(mil|mill\.?)?( de)? ?(me gusta|likes|comentarios?|visualizaciones|reproducciones|respuestas?)|seguir|siguiendo|audio original|publicidad|patrocinado|verificado|editado( ·.*)?|ver traducción|les? gusta a .*|.* y \d+ (más|personas más))$/i;
  const names=new Set([who,...this.names(root)]),places=new Set([...root.querySelectorAll('a[href*="/explore/locations/"],a[href*="/audio/"]')].map(a=>tidy(a.textContent)).filter(Boolean));
  const good=t=>t.length>1&&/[^\s\d•·.,]/.test(t)&&!names.has(t.toLowerCase())&&!places.has(t)&&!NOT.test(t)&&!/^(more posts from|más publicaciones de) /i.test(t);
  // Lines of a piece of the page, without its buttons, dates, place and people's names.
  const lines=e=>String(e.innerText||e.textContent||'').split('\n').map(tidy).filter(good);
  const inRow=e=>rows.some(r=>r.contains(e));
  let said='';
  // A post window has one h1: the caption.
  for(const h of [...root.querySelectorAll('h1'),...(root.closest('[role="dialog"]')?.querySelectorAll('h1')||[])])if(!said&&!h.closest('header')&&(said=tidy(h.innerText||h.textContent))&&!good(said))said='';
  // On its own page the caption stands next to the owner's name: widen around each of those names until some text shows up, and stop before comments or the action bar come in.
  if(!said&&who)for(const a of [...root.querySelectorAll('a[href]')].filter(a=>this.visible(a)&&AuroraSelectors.profileName(a.href)?.toLowerCase()===who&&tidy(a.textContent).toLowerCase().startsWith(who)&&!inRow(a))){
   for(let e=a.parentElement,n=0;e&&root.contains(e)&&n<8&&!said;e=e.parentElement,n++){
    if(e.querySelector('textarea,'+this.HEART)||this.controls(e).some(b=>/^(Reply|More options)$/.test(this.W.en(b.textContent)))||rows.some(r=>e.contains(r)))break;
    if(e.matches('header')||e.closest('header'))continue;
    const btn=new Set(this.controls(e).map(b=>tidy(b.innerText)).filter(Boolean));said=lines(e).map(t=>t.toLowerCase().startsWith(who+' ')?t.slice(who.length+1).trim():t).find(t=>good(t)&&!btn.has(t))||'';
   }
   if(said)break;
  }
  if(!said){const texts=[...root.querySelectorAll('span[dir="auto"],div[dir="auto"]')].filter(e=>this.visible(e)&&!e.closest('button,[role="button"],a,header,time')&&!e.querySelector('time,button,[role="button"],textarea,h1,h2,a[href*="/explore/locations/"]')&&!inRow(e)).map(e=>tidy(e.innerText)).filter(t=>t.length>3&&good(t));said=texts.find(t=>t.length>11)||'';}
  const id=String(AuroraSelectors.pageKey(location.href)||'').replace(/^post:/,'');
  return(who?'@'+who+'’s post':'post')+(said?' “'+said.slice(0,70)+(said.length>70?'…':'')+'”':', no caption found')+(AuroraSelectors.postURL(location.href)?' ('+id+')':'');
 },
 // "Sponsored" (or "Ad") in the header of a home feed post.
 isAd(article){return !!article&&[...article.querySelectorAll('span,a,div')].some(e=>!e.childElementCount&&this.visible(e)&&/^(sponsored|ad|publicidad|anuncio|patrocinado)$/i.test((e.textContent||'').trim())&&!e.closest('h1,ul')&&e.getBoundingClientRect().top-article.getBoundingClientRect().top<130);},
 commentRows(root){
  const rows=[];if(!root)return rows;
  for(const a of root.querySelectorAll('a[href*="/c/"]')){
   let e=a.parentElement;
   for(let n=0;e&&e!==root&&n<7;n++,e=e.parentElement){if(this.names(e).length&&this.controls(e).some(b=>this.W.en(b.textContent)==='Reply')){rows.push(e);break;}}
  }
  return [...new Set(rows)];
 },
 // What the person wrote, without the name, the date, the buttons and the counters around it.
 commentText(row){const who=this.names(row)[0]||'',t=s=>String(s||'').replace(/\s+/g,' ').trim(),NOT=/^(reply|responder|see translation|ver traducción|verified|verificado|author|autora?|edited|editado|follow|seguir|like|me gusta|·|•|[\d.,]+ ?(k|m|mil)? ?(likes?|me gusta)|(hace )?\d+ ?(s|m|min|h|d|w|sem|días?|semanas?)|(view|ver|hide|ocultar).*(repl|respuesta).*)$/i;
  // Piece by piece: a date, a counter or a button can stand on the same line as the words.
  const out=[],w=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){const e=n.parentElement,x=t(n.textContent);if(!x||!this.visible(e)||e.closest('time,svg,a[href*="/c/"],a[href*="/liked_by/"],style,script'))continue;const b=e.closest('button,[role="button"]');if(b&&b!==row&&row.contains(b)&&!b.querySelector('[dir="auto"]'))continue;if(x.toLowerCase()===who||NOT.test(x))continue;out.push(x);}
  return out.join(' ');},
 // People who commented; the post's owner answering on their own post is not one of them.
 commenters(root){const own=this.author(root);return [...new Set(this.commentRows(root).map(row=>this.names(row)[0]).filter(n=>n&&n!==own))];},
 likerControl(root){
  const bar=this.bar(root);
  if(bar){const controls=this.controls(bar);const heart=controls.findIndex(e=>e.querySelector(this.HEART));const next=controls[heart+1];if(heart>=0&&next&&!next.querySelector('svg')&&/^[\d.,]+\s*(?:[KMB]|mil|mill\.?)?$/i.test(next.textContent.trim()))return next;}
  return [...root.querySelectorAll('a,button,[role="button"]')].filter(this.visible).find(e=>e.getAttribute('href')?.includes('/liked_by/')||/^others$|^[\d.,KMB]+ likes$|^(?:otros|otras personas|\d+ personas más)$|^[\d.,]+(?: mil| mill\.?)?(?: de)? me gusta$/i.test(e.textContent.trim()));
 },
 // Accounts in a followers / likes list. Some lists have no plain links, so the row around each Follow button is read as well.
 listNames(dialog){
  if(!dialog)return[];const out=this.names(dialog);if(out.length)return out;
  for(const b of this.controls(dialog).filter(b=>/^(Follow|Follow back|Following|Requested)$/.test(this.text(b)))){
   for(let e=b.parentElement,n=0;e&&e!==dialog&&n<8;e=e.parentElement,n++){
    if(this.controls(e).filter(x=>/^(Follow|Follow back|Following|Requested)$/.test(this.text(x))).length>1)break;
    const name=[...e.querySelectorAll('img[alt]')].map(i=>this.picOf(i.alt)).find(Boolean)||String(e.innerText||'').split('\n').map(t=>t.trim()).find(t=>/^[a-z0-9_.]{2,30}$/.test(t)&&!/^\d+$/.test(t));
    if(name){out.push(name.toLowerCase());break;}
   }
  }
  return [...new Set(out)];
 },
 // Instagram swaps its loading window for the finished one, so always look it up again; the one that shows accounts wins. `opened` = Aurora just pressed the control, so a window without a title counts too.
 listDialog(source,opened){
  const W=this.W,want=source==='likers'?'likes':source,all=[...document.querySelectorAll('[role="dialog"]')].filter(this.visible);
  const titled=all.filter(e=>[...e.querySelectorAll('h1,h2,h3,[role="heading"]')].some(h=>W.list(h.textContent,want))||W.list(e.getAttribute('aria-label'),want));
  const pool=titled.length?titled:opened?all.filter(e=>!this.bar(e)):[];
  return pool.filter(e=>this.listNames(e).length).pop()||(titled.length?titled.pop():(opened?all.filter(e=>!this.bar(e)&&this.controls(e).some(b=>/^(Follow|Following)$/.test(this.text(b)))).pop():undefined));
 },
 // The accounts of the open followers / following window, without the people Instagram suggests below them.
 listed(dialog,source){
  const sug=[...dialog.querySelectorAll('span,div,h2,h3,h4')].find(e=>!e.childElementCount&&/^(Suggested for you|Suggestions for you|Sugerencias para ti|Sugerido para ti)$/i.test((e.textContent||'').trim()));
  const label=a=>{for(let e=a.parentElement,n=0;e&&e!==dialog&&n<8;e=e.parentElement,n++){const b=this.controls(e).map(x=>this.text(x)).find(x=>/^(Follow|Follow back|Following|Requested)$/.test(x));if(b)return b;}return '';};
  return [...new Set([...dialog.querySelectorAll('a[href]')].filter(a=>this.visible(a)&&!(sug&&sug.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING)).map(a=>[AuroraSelectors.profileName(a.href)?.toLowerCase(),a]).filter(([n,a])=>n&&(source!=='following'||!/^Follow( back)?$/.test(label(a)))).map(x=>x[0]))];
 },
 scrollContainer(root){return [root,...root.querySelectorAll('div,ul')].filter(e=>e.clientHeight>80&&e.scrollHeight>e.clientHeight+40&&/auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];},
 actor(){const root=document.querySelector('main');return [...document.querySelectorAll('a[href]')].filter(a=>!root?.contains(a)&&a.querySelector('img[alt*="profile picture"],img[alt^="Foto del perfil" i],img[alt^="Foto de perfil" i]')).map(a=>AuroraSelectors.profileName(a.href)).find(Boolean)?.toLowerCase();}
};
