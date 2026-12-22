(function(root){'use strict';
// Loaded only on parent/student connection pages. No challenge until new auth is needed.
const URL='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const keyOK=k=>typeof k==='string'&&/^0x4[A-Za-z0-9_-]{10,100}$/.test(k);
const fail=message=>Object.assign(new Error(message),{code:'MATH_CAPTCHA_LOCAL'});
function makeLoader({document,getSDK,setTimer=setTimeout,clearTimer=clearTimeout}){
 let pending;
 return function load(){
  const sdk=getSDK();if(sdk&&typeof sdk.render==='function')return Promise.resolve(sdk);
  if(pending)return pending;
  pending=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src=URL;script.async=true;script.referrerPolicy='no-referrer';
   let complete=false,timer;
   const finish=(error)=>{if(complete)return;complete=true;clearTimer(timer);script.onload=null;script.onerror=null;if(error){script.remove();reject(error)}else resolve(getSDK())};
   script.onload=()=>{const loaded=getSDK();finish(loaded&&typeof loaded.render==='function'?null:fail('보안 인증 프로그램을 불러오지 못했습니다. 다시 시도하세요.'))};
   script.onerror=()=>finish(fail('보안 인증 연결 실패. 인터넷 또는 콘텐츠 차단 설정을 확인하세요.'));
   timer=setTimer(()=>finish(fail('보안 인증 연결 시간이 초과되었습니다. 다시 시도하세요.')),15000);
   try{document.head.append(script)}catch{finish(fail('보안 인증 프로그램을 불러오지 못했습니다.'))}
  }).finally(()=>{pending=null});
  return pending;
 };
}
// One mounted challenge, no token persistence, no silent bypass or automatic retry.
function makeChallenge({document,loadSDK,siteKey,setTimer=setTimeout,clearTimer=clearTimeout,eventTarget=root}){
 let active=null;
 return function request(){
  if(active)return Promise.reject(fail('보안 인증이 진행 중입니다.'));
  const key=siteKey();
  if(!keyOK(key))return Promise.reject(fail('보안 인증 공개 키 설정이 필요합니다.'));
  if(!document?.body)return Promise.reject(fail('보안 인증은 학생 또는 부모 연결 화면에서 진행하세요.'));
  let resolve,reject;const result=new Promise((a,b)=>{resolve=a;reject=b});
  const ctx={done:false,sdk:null,id:null,dialog:null,timer:null};active=ctx;
  function finish(error,token){
   if(ctx.done)return;ctx.done=true;clearTimer(ctx.timer);
   eventTarget.removeEventListener?.('pagehide',onPageHide);
   if(ctx.id!==null){try{ctx.sdk.remove(ctx.id)}catch{}}
   if(ctx.dialog){try{ctx.dialog.close()}catch{}ctx.dialog.remove()}
   active=null;error?reject(error):resolve(token);
  }
  const cancel=()=>finish(fail('보안 인증을 취소했습니다. 다시 연결할 수 있습니다.'));
  const onPageHide=()=>cancel();
  try{
   const dlg=document.createElement('dialog');ctx.dialog=dlg;
   dlg.setAttribute('aria-labelledby','math-captcha-title');
   dlg.style.cssText='width:min(92vw,420px);max-width:92vw;box-sizing:border-box;padding:18px;border:1px solid #a8c3c5;border-radius:14px;color:#153d4b;background:white;font:16px/1.5 system-ui,sans-serif;';
   const heading=document.createElement('h2');heading.id='math-captcha-title';heading.textContent='최초 연결 보안 확인';
   const note=document.createElement('p');note.textContent='자동 가입을 막기 위한 확인입니다. 필요한 경우 아래 확인란을 선택하세요. 이름이나 연락처를 입력하지 않습니다. Cloudflare가 접속 정보를 처리할 수 있습니다.';
   const slot=document.createElement('div');slot.style.cssText='min-height:70px;width:100%;';
   const privacy=document.createElement('a');privacy.href='https://www.cloudflare.com/privacypolicy/';privacy.target='_blank';privacy.rel='noopener noreferrer';privacy.textContent='보안 서비스 개인정보 안내';
   const btn=document.createElement('button');btn.type='button';btn.textContent='취소';btn.style.cssText='display:block;width:100%;min-height:44px;margin-top:12px;';btn.onclick=cancel;
   dlg.addEventListener('cancel',e=>{e.preventDefault();cancel()});dlg.append(heading,note,slot,privacy,btn);document.body.append(dlg);
   eventTarget.addEventListener?.('pagehide',onPageHide);
   dlg.showModal();
   ctx.timer=setTimer(()=>finish(fail('보안 인증 시간이 초과되었습니다. 다시 시도하세요.')),120000);
   Promise.resolve().then(loadSDK).then(sdk=>{
    if(ctx.done)return;ctx.sdk=sdk;
    const id=sdk.render(slot,{sitekey:key,theme:'auto',size:'flexible',language:'ko',retry:'never','refresh-expired':'never','refresh-timeout':'never','response-field':false,
      callback:token=>typeof token==='string'&&token.length>0&&token.length<=2048?finish(null,token):finish(fail('보안 인증 응답이 올바르지 않습니다. 다시 시도하세요.')),
      'error-callback':()=>{finish(fail('보안 인증 실패. 인터넷 연결을 확인하고 다시 시도하세요.'));return true},
      'expired-callback':()=>finish(fail('보안 인증이 만료되었습니다. 다시 시도하세요.')),
      'timeout-callback':()=>finish(fail('보안 인증 시간이 초과되었습니다. 다시 시도하세요.')),
      'unsupported-callback':()=>finish(fail('지원되지 않는 브라우저입니다. 최신 Safari 또는 Chrome을 사용하세요.'))
    });ctx.id=id;if(ctx.done)try{sdk.remove(id)}catch{}
   }).catch(()=>finish(fail('보안 인증을 시작할 수 없습니다. 인터넷 또는 콘텐츠 차단 설정을 확인하세요.')));
  }catch{finish(fail('보안 인증 화면을 열지 못했습니다. 최신 브라우저에서 다시 시도하세요.'))}
  return result;
 };
}
root.MathCaptcha={keyOK,makeLoader,makeChallenge};
if(typeof document!=='undefined'){
 const loadSDK=makeLoader({document,getSDK:()=>root.turnstile});
 root.MathCaptcha.requestToken=makeChallenge({document,loadSDK,siteKey:()=>root.MathCaptchaConfig?.siteKey});
}
})(typeof window==='undefined'?globalThis:window);
