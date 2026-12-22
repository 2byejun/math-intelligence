(function(root){'use strict';
const bindingKey='math-cloud-student-v211',aliasKey='math-cloud-parent-alias-v211';
const date=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const FIELDS=['attempts','correct','first_count','independent'];
const stateKey='math-cloud-sync-v213',bankKey='math4-bank-v24',pendingKey='math-cloud-reconnect-pending-v214';
function validCounts(v){return Array.isArray(v)&&v.length===4&&v.every(n=>Number.isSafeInteger(n)&&n>=0)&&v[1]<=v[0]&&v[2]<=v[0]&&v[3]<=Math.min(v[1],v[2])}
function summary(records,now=new Date()){
 const end=date(now),start=date(new Date(+now-89*86400000)),rows=new Map();
 function add(day,v){if(day<start||day>end)return;const t=rows.get(day)||{day,attempts:0,correct:0,first_count:0,independent:0};FIELDS.forEach((k,i)=>t[k]+=v[i]);rows.set(day,t)}
 for(const r of Object.values(records||{})){
  if(r.cloudDailyV213!==undefined){
   const map=r.cloudDailyV213;if(!map||typeof map!=='object'||Array.isArray(map)||r.cloudDailyV213Through!==r.attempts||Object.keys(map).length>90)throw Error('일별 기록 불일치 — 관리자 확인 필요');
   for(const [d,v] of Object.entries(map)){if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!validCounts(v))throw Error('일별 기록 형식 오류');add(d,v)}
  }else for(const h of Array.isArray(r.history)?r.history.slice(-30):[]){if(!h||!Number.isFinite(Date.parse(h.at))||['ok','first','hint','solution'].some(k=>typeof h[k]!=='boolean'))continue;add(date(new Date(h.at)),[1,+h.ok,+h.first,+(h.first&&h.ok&&!h.hint&&!h.solution)])}
 }
 const out=[...rows.values()].filter(r=>r.attempts>0).sort((a,b)=>a.day.localeCompare(b.day));
 if(out.some(r=>r.attempts>18000||!validCounts(FIELDS.map(k=>r[k]))))throw Error('서버 일일 집계 한도 초과 또는 기록 오류');return out;
}
// Reconnected devices start with an empty local bank. Keep the immutable
// server snapshot in the binding and add only answers recorded on this device.
function validateRows(rows){
 if(!Array.isArray(rows)||rows.length>90)throw Error('서버 통계 형식 확인 필요');
 const days=new Set();
 return rows.map(r=>{
  if(!r||typeof r.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||!Number.isFinite(Date.parse(r.day))||new Date(r.day).toISOString().slice(0,10)!==r.day||days.has(r.day)||!validCounts(FIELDS.map(k=>r[k]))||r.attempts<1||r.attempts>18000)throw Error('서버 통계 형식 확인 필요');
  days.add(r.day);return Object.fromEntries([['day',r.day],...FIELDS.map(k=>[k,r[k]])]);
 }).sort((a,b)=>a.day.localeCompare(b.day));
}
function combinedSummary(records,b,now=new Date()){
 const local=summary(records,now);if(b.recoveryBase===undefined)return local;
 const first=date(new Date(+now-89*86400000)),last=date(now),map=new Map();
 for(const r of [...validateRows(b.recoveryBase),...local]){
  if(r.day<first||r.day>last)continue;
  const t=map.get(r.day)||{day:r.day,attempts:0,correct:0,first_count:0,independent:0};
  for(const k of FIELDS)t[k]+=r[k];map.set(r.day,t);
 }
 return validateRows([...map.values()]);
}
function beginReconnect(storage,localId,expectedId){
 if(storage.getItem(bindingKey))throw Error('이미 연결된 기기입니다. 새 브라우저에서 진행하세요.');
 const pending=JSON.parse(storage.getItem(pendingKey)||'null');
 if(pending){if(pending.localId!==localId||(expectedId&&pending.expectedId!==expectedId))throw Error('복구 대기 학생이 다릅니다. 관리자 확인 필요');return pending}
 if(typeof expectedId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(expectedId))throw Error('재연결 초대의 학생 ID 확인 필요');
 const raw=JSON.parse(storage.getItem(bankKey)||'{"records":{}}');
 if(!raw||!raw.records||typeof raw.records!=='object'||Array.isArray(raw.records)||Object.keys(raw.records).length)throw Error('새 기기 또는 문제은행 기록이 없는 새 브라우저에서 복구하세요.');
 const p={localId,expectedId};storage.setItem(pendingKey,JSON.stringify(p));return p;
}
function completeReconnect(storage,localId,result){
 const p=JSON.parse(storage.getItem(pendingKey)||'null');
 if(!p||p.localId!==localId||storage.getItem(bindingKey)||!result||p.expectedId!==result.id||typeof result.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(result.id))throw Error('복구 대기 상태 또는 서버 연결 확인 필요');
 const b={id:result.id,localId,recoveryBase:validateRows(result.reports)};
 storage.removeItem(stateKey);storage.setItem(bindingKey,JSON.stringify(b));storage.removeItem(pendingKey);return b;
}
const clients={};let lib;
async function boundedFetch(input,init={}){const controller=new AbortController(),signal=init.signal;const abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const t=setTimeout(abort,20000);try{return await fetch(input,{...init,signal:controller.signal})}finally{clearTimeout(t);signal?.removeEventListener('abort',abort)}}
async function client(role){if(!['parent','student'].includes(role))throw Error('role');if(clients[role])return clients[role];const c=root.MathCloudConfig||{};if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.key))throw Error('클라우드 설정 전입니다. 기존 학습은 계속 가능합니다.');if(!lib)lib=import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm').catch(e=>{lib=null;throw e});const sdk=await lib;return clients[role] ||= sdk.createClient(c.url,c.key,{global:{fetch:boundedFetch},auth:{storageKey:'math-cloud-auth-'+role+'-v211',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})}
// Only deliberately initiated first-time connection/recovery can create an account.
function createSessionGate(getToken){
 const pending=new WeakMap();
 return async function session(c,create=false){
  if(create&&pending.has(c))return pending.get(c);
  const run=async()=>{
   let {data,error}=await c.auth.getSession();if(error)throw error;if(data?.session)return data.session;
   if(!create)throw Error('연결 인증이 없습니다. 기존 기기에서 확인하세요.');
   const captchaToken=await getToken();
   if(typeof captchaToken!=='string'||!captchaToken||captchaToken.length>2048)throw Object.assign(Error('보안 인증 응답 확인 필요'),{code:'MATH_CAPTCHA_LOCAL'});
   // Another tab may have established an auth session while the widget was open.
   ({data,error}=await c.auth.getSession());if(error)throw error;if(data?.session)return data.session;
   ({data,error}=await c.auth.signInAnonymously({options:{captchaToken}}));if(error)throw error;if(!data?.session)throw Error('인증 실패');return data.session;
  };
  if(!create)return run();
  const promise=run();pending.set(c,promise);try{return await promise}finally{pending.delete(c)}
 };
}
function authErrorMessage(e){
 if(e?.code==='MATH_CAPTCHA_LOCAL'&&e instanceof Error)return e.message;
 if(e?.status===429||['over_request_rate_limit','over_email_send_rate_limit'].includes(e?.code))return '인증 요청이 많습니다. 잠시 후 다시 시도하세요. 기존 학습 기록은 유지됩니다.';
 if(e?.code==='captcha_failed')return '서버 보안 인증이 거부되었습니다. 다시 시도하거나 부모님께 문의하세요.';
 return null;
}
const ensureSession=createSessionGate(()=>{if(typeof root.MathCaptcha?.requestToken!=='function')throw Object.assign(Error('보안 인증 설정이 필요합니다. 학생 또는 부모 연결 화면을 다시 여세요.'),{code:'MATH_CAPTCHA_LOCAL'});return root.MathCaptcha.requestToken()});
async function rpc(role,fn,args={},create=false){const c=await client(role);await ensureSession(c,create);const result=await c.rpc(fn,args);if(result.error)throw result.error;return result.data}
function binding(){const x=JSON.parse(root.localStorage.getItem(bindingKey)||'null');if(!x)return null;const p=JSON.parse(root.localStorage.getItem('math4-student-v28')||'null');if(!p||p.id!==x.localId)throw Error('학생 ID가 변경되어 자동 전송을 중지했습니다.');return x}
// Durable pending work is the bank record itself; only accepted summaries are acknowledged.
function createSyncController({storage,readBinding,upload,online,emit,now=()=>new Date(),setTimer=setTimeout,clearTimer=clearTimeout}){
 let busy=false,again=false,timer=null,failures=0,generation=0;
 const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.localId===b.localId;
 const notify=msg=>emit(msg);
 function cancel(){if(timer!==null){clearTimer(timer);timer=null}}
 function schedule(ms=1800){cancel();timer=setTimer(()=>{timer=null;void sync()},ms)}
 function clear(){generation++;cancel();failures=0;again=false;storage.removeItem(stateKey)}
 function readAck(b){const a=JSON.parse(storage.getItem(stateKey)||'null');return same(a,b)&&Array.isArray(a.rows)?a:null}
 function checkRegression(rows,ack,t){if(!ack)return;const first=date(new Date(+t-89*86400000)),map=new Map(rows.map(r=>[r.day,r]));for(const r of ack.rows){if(r.day<first)continue;const n=map.get(r.day);if(!n||FIELDS.some(k=>n[k]<r[k]))throw Error('이전 전송보다 기록이 적습니다. 백업 복원 여부를 부모님과 확인하세요.')}}
 async function sync(){
  cancel();if(busy){again=true;return}busy=true;const g=generation;
  try{
   const b=readBinding();if(!b)return;
   const data=JSON.parse(storage.getItem(bankKey)||'{"records":{}}');if(!data||!data.records||typeof data.records!=='object'||Array.isArray(data.records))throw Error('학습 기록 확인 필요');
   const t=now(),rows=combinedSummary(data.records,b,t),ack=readAck(b);checkRegression(rows,ack,t);
   if(!rows.length){notify('아직 전송할 학습 기록이 없습니다.');return}
   if(ack&&JSON.stringify(ack.rows)===JSON.stringify(rows)){failures=0;notify('학습 요약 전송 요청 완료 · '+new Date(ack.at).toLocaleString('ko-KR'));return}
   if(!online()){notify('인터넷 연결 대기 · 학습 기록은 기기에 저장됨');return}
   notify('학습 요약 전송 중…');
   try{const n=await upload(rows,b);if(n!==rows.length)throw Error('서버 응답 확인 실패')}
   catch(e){if(g!==generation||!same(b,readBinding()))return;if(['P0001','23514','42501','PGRST301','PGRST302'].includes(e?.code)||[401,403].includes(e?.status)||/연결 인증이 없습니다|클라우드 설정 전입니다/.test(e?.message||'')){notify('자동 전송 중지 · 학생 연결 또는 서버 설정을 부모님과 확인하세요.');return}failures++;if(online()){const delay=Math.min(60000,3000*2**Math.min(failures-1,5));notify('전송 대기 · '+Math.ceil(delay/1000)+'초 후 다시 시도');schedule(delay)}else notify('인터넷 연결 대기 · 학습 기록은 기기에 저장됨');return}
   if(g!==generation||!same(b,readBinding()))return;
   storage.setItem(stateKey,JSON.stringify({id:b.id,localId:b.localId,rows,at:now().toISOString()}));failures=0;
   notify('학습 요약 전송 요청 완료 · 부모 화면에서 수신 확인 가능');
   // A new answer may have been saved while the request was in flight.
   const latest=JSON.parse(storage.getItem(bankKey)||'{"records":{}}');
   if(JSON.stringify(combinedSummary(latest.records,b,now()))!==JSON.stringify(rows))again=true;
  }catch(e){notify('자동 전송 중지 · '+(e instanceof Error?e.message:'기록 또는 인증 확인 필요'))}
  finally{busy=false;if(again){again=false;if(timer===null)schedule()}}
 }
 return {sync,schedule,clear};
}
let controller;
function getController(){return controller||=(createSyncController({storage:root.localStorage,readBinding:binding,upload:async(rows,b)=>{const n=await rpc('student','math_upload',{p_rows:rows});if(b.recoveryBase!==undefined){const x=await rpc('student','math_student_status');if(!x||x.id!==b.id)throw Error('학생 연결 확인 필요');const server=new Map(validateRows(x.reports).map(r=>[r.day,r]));for(const r of rows){const a=server.get(r.day);if(!a||FIELDS.some(k=>a[k]!==r[k]))throw Object.assign(Error('서버 집계 불일치'),{code:'P0001'})}}return n},online:()=>root.navigator.onLine,emit:detail=>root.dispatchEvent(new CustomEvent('math-cloud-status',{detail}))}))}
const sync=()=>getController().sync(),schedule=()=>getController().schedule(),clearSyncState=()=>getController().clear();
root.MathCloud={summary,rpc,createSessionGate,authErrorMessage,bindingKey,aliasKey,binding,sync,schedule,date,clearSyncState,createSyncController,stateKey,pendingKey,validateRows,combinedSummary,beginReconnect,completeReconnect};
if(typeof document!=='undefined'){
 root.addEventListener('online',schedule);root.addEventListener('offline',schedule);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
 root.addEventListener('pageshow',schedule);
 root.addEventListener('storage',e=>{if([bankKey,bindingKey,'math4-student-v28'].includes(e.key))schedule()});
}
})(typeof window==='undefined'?globalThis:window);
