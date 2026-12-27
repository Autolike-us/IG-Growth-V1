// Instagram in Spanish: Aurora thinks in the English button names, and this file says how the same button is called in Spanish.
// A name that is not listed here is simply not recognised, and then nothing is clicked.
globalThis.AuroraWords={
 ES:{
  'Like':['Me gusta'],'Unlike':['Ya no me gusta','No me gusta'],'Comment':['Comentar','Comentario'],'Share':['Compartir'],'Save':['Guardar'],'Remove':['Eliminar','Quitar'],'Repost':['Repostear','Volver a publicar','Republicar'],
  'Next':['Siguiente'],'Close':['Cerrar'],'Reply':['Responder'],'Post':['Publicar'],'More options':['Más opciones'],
  'Follow':['Seguir'],'Follow back':['Seguir también','Seguir a tu vez'],'Following':['Siguiendo'],'Requested':['Pendiente','Solicitado','Solicitud enviada'],'Unfollow':['Dejar de seguir'],'Edit profile':['Editar perfil'],
  'followers':['seguidores'],'following':['seguidos','seguidas','siguiendo'],'likes':['me gusta','likes']
 },
 // The English name of a button; any other text comes back unchanged.
 en(t){const s=String(t||'').replace(/\s+/g,' ').trim();return this.back.get(s)||s;},
 svg(...names){return names.flatMap(n=>[n,...(this.ES[n]||[])]).map(n=>`svg[aria-label="${n}"]`).join(',');},
 // Is this window title / label the followers, following or likes list?
 list(t,source){const s=String(t||'').replace(/\s+/g,' ').trim().toLowerCase();return s===source||(this.ES[source]||[]).includes(s);}
};
AuroraWords.back=new Map(Object.entries(AuroraWords.ES).filter(([k])=>/^[A-Z]/.test(k)).flatMap(([k,v])=>v.map(x=>[x,k])));
