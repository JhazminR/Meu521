import { VAPID_PUBLIC_KEY } from './config.js';
const $=id=>document.getElementById(id);
const keys=['diary','message','reaction','task','surprise','verse','portuguese','heartbeat','mission','quiet'];
const defaults={diary:true,message:true,reaction:false,task:true,surprise:true,verse:false,portuguese:false,heartbeat:true,mission:true,quiet:true};
let ctx,registration,installPrompt,epoch=0;
const result=r=>{if(r.error)throw r.error;return r.data;};
const supported=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const msg=t=>{$('pushStatus').textContent=t;};
const configured=()=>VAPID_PUBLIC_KEY&&/^[A-Za-z0-9_-]{87}$/.test(VAPID_PUBLIC_KEY);
function bytes(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
function sameKey(sub){const a=sub.options.applicationServerKey;if(!a)return false;return String(new Uint8Array(a))===String(bytes(VAPID_PUBLIC_KEY));}
async function reg(){if(!registration)registration=await navigator.serviceWorker.register('./sw.js',{scope:'./'});return navigator.serviceWorker.ready;}
async function showStatus(){if(!ctx)return;if(ctx.demo){msg('Demostración: no se enviarán avisos reales.');return;}if(!configured()){msg('Falta configurar VAPID_PUBLIC_KEY en config.js.');return;}if(!supported()){msg('Usa HTTPS y un navegador compatible. En iPhone, instala MEU 521 en Inicio y ábrelo desde el icono.');return;}try{let r=await reg(),sub=await r.pushManager.getSubscription();if(!sub){msg('Este dispositivo todavía no está suscrito.');return;}let row=result(await ctx.db.from('push_devices521').select('endpoint').eq('endpoint',sub.endpoint).maybeSingle());msg(row&&Notification.permission==='granted'?'Push activado en este dispositivo.':'Activa las notificaciones en esta cuenta.');}catch(e){msg(e.message);}}
function busy(id,fn){$(id).onclick=async()=>{let b=$(id);if(b.disabled)return;b.disabled=true;try{await fn();}catch(e){msg(e.message||String(e));ctx?.feedback(e.message||String(e),false);}finally{b.disabled=false;}};}
export function bindPush({db,user,demo,status,feedback}){ctx={db,user,demo,status,feedback};epoch++;$('prefsForm').reset();for(const k of keys)$('prefsForm').elements[k].checked=defaults[k];$('heartbeatStatus').textContent='';$('pushStatus').textContent='';$('heartbeatHistory').textContent='';if(supported()&&!demo)reg().catch(e=>msg(e.message));}
export async function updateHeartbeats(){if(!ctx)return;const active=epoch;const el=$('heartbeatHistory');if(ctx.demo){el.textContent='Las notificaciones reales aparecerán aquí.';return;}try{const rows=result(await ctx.db.rpc('list_521_push'));if(active!==epoch)return;el.replaceChildren();for(const row of rows){const p=document.createElement('p');p.textContent=({heartbeat:'♡ Tu 521 pensó en ti',mission:'✓ Tu 521 completó una misión',diary:'Nuevo recuerdo',message:'Nuevo mensaje',reaction:'Nueva reacción',task:'Tarea o recordatorio',surprise:'Sorpresa disponible',verse:'Versículo diario',portuguese:'Frase en portugués'}[row.category]||'Nuevo aviso')+' · '+new Date(row.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'});el.append(p);}if(!rows.length)el.textContent='Aún no hay notificaciones.';}catch(e){if(active===epoch)el.textContent='No se pudo cargar el historial.';}}
export async function showPush(){if(!ctx)return;let active=epoch;if(!ctx.demo){try{const p=result(await ctx.db.from('push_prefs521').select('*').eq('author_id',ctx.user.id).maybeSingle());if(active!==epoch)return;for(const k of keys)$('prefsForm').elements[k].checked=p?.[k]??defaults[k];}catch(e){msg(e.message);return;}}await showStatus();await updateHeartbeats();}
export async function detachPush(){if(!ctx)return;let current=ctx;if(!current.demo&&supported()){const r=await navigator.serviceWorker.getRegistration('./');const s=await r?.pushManager.getSubscription();if(s){await s.unsubscribe();result(await current.db.from('push_devices521').delete().eq('endpoint',s.endpoint).eq('author_id',current.user.id));}}ctx=null;epoch++;}
busy('notify',async()=>{if(!ctx)return;if(ctx.demo){msg('En demo no se solicitan permisos. Conecta Supabase para probar.');return;}if(!configured())throw Error('Configura VAPID_PUBLIC_KEY.');if(!supported())throw Error('Abre la app mediante HTTPS; en iPhone instálala en Inicio.');let current=ctx,active=epoch;
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Permiso no concedido. Puedes revisarlo en ajustes del navegador.');
 const r=await reg();let s=await r.pushManager.getSubscription();if(s&&!sameKey(s)){await s.unsubscribe();s=null;}if(!s)s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(VAPID_PUBLIC_KEY)});
 if(active!==epoch||ctx!==current){await s.unsubscribe();return;}
 let res=await current.db.from('push_devices521').upsert({endpoint:s.endpoint,author_id:current.user.id,subscription:s.toJSON(),updated_at:new Date().toISOString()},{onConflict:'endpoint'});
 if(res.error){await s.unsubscribe();throw Error('No se registró el dispositivo: '+res.error.message+'; vuelve a activar.');}msg('¡Notificaciones activadas!');ctx.feedback('Notificaciones activadas en este dispositivo.');});
busy('disablePush',async()=>{if(!ctx)return;if(ctx.demo){msg('Demostración.');return;}if(!supported())throw Error('Navegador no compatible.');let r=await reg(),s=await r.pushManager.getSubscription();if(s){await s.unsubscribe();result(await ctx.db.from('push_devices521').delete().eq('endpoint',s.endpoint).eq('author_id',ctx.user.id));}msg('Push desactivado en este dispositivo.');ctx.feedback('Notificaciones desactivadas en este dispositivo.');});
$('prefsForm').onsubmit=async e=>{e.preventDefault();if(!ctx)return;try{if(ctx.demo){msg('Preferencias simuladas.');ctx.feedback('Preferencias guardadas en la demostración.');return;}let prefs=Object.fromEntries(keys.map(k=>[k,e.target.elements[k].checked]));result(await ctx.db.from('push_prefs521').upsert({author_id:ctx.user.id,...prefs},{onConflict:'author_id'}));msg('Preferencias guardadas para tu cuenta.');ctx.feedback('Preferencias guardadas correctamente.');}catch(e){msg(e.message);ctx?.feedback(e.message,false);}};
$('heartbeatBtn').onclick=async()=>{if(!ctx)return;let b=$('heartbeatBtn'),s=$('heartbeatStatus');b.disabled=true;try{if(ctx.demo){s.textContent='Latido simulado ♡';ctx.feedback('Latido simulado ♡');return;}result(await ctx.db.rpc('send_521_signal',{signal:'heartbeat'}));s.textContent='Latido encolado ♡ Tu 521 lo recibirá si tiene push activo.';ctx.feedback('Latido enviado a la cola ♡');}catch(e){s.textContent=e.message;ctx?.feedback(e.message,false);}finally{b.disabled=false;}};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('installApp').hidden=false;});
$('installApp').onclick=async()=>{if(installPrompt){await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('installApp').hidden=true;}};

// Mostrar invitación automáticamente, pero el permiso nativo requiere un gesto.
let prompted=new Set();
export async function offerPushPermission(){
 const current=ctx,active=epoch;if(!current||current.demo||!configured()||prompted.has(current.user.id))return;
 let help='';if(!supported()){
  if(!/iPhone|iPad|iPod/i.test(navigator.userAgent))return;
  help='En iPhone, añade MEU 521 a la pantalla de inicio y ábrelo desde el icono.';
 }else if(Notification.permission==='denied'){return;}else if(Notification.permission==='granted'){
  const sub=await (await reg()).pushManager.getSubscription();
  if(sub&&sameKey(sub)){const row=result(await current.db.from('push_devices521').select('endpoint').eq('endpoint',sub.endpoint).maybeSingle());if(row)return;}
 }
 if(epoch!==active||ctx!==current)return;prompted.add(current.user.id);$('permissionHelp').textContent=help;$('permissionAllow').hidden=!!help;if(!$('permissionDialog').open)$('permissionDialog').showModal();
}
$('permissionAllow').onclick=()=>{$('permissionDialog').close();$('notify').click();};
$('permissionLater').onclick=()=>$('permissionDialog').close();
