(function(root){
'use strict';
const labels=[["만의 자릿값", "자릿값 합성", "억 단위의 10배", "같은 단위의 합", "버림과 자릿값", "10의 거듭제곱"], ["직각과 각의 차", "각의 합", "평각의 보각", "반복 회전", "한 바퀴와 남은 각", "직각의 반복 회전"], ["10배 곱셈", "두 자리 곱셈", "몫과 나머지", "똑같이 나누기", "곱셈 분해", "역연산"], ["이동과 길이 보존", "반대 방향 이동", "회전량", "같은 방향 이동", "선대칭 거리", "위치와 이동"], ["그래프 값 읽기", "두 값의 차", "비교와 차이", "두 값의 합", "최댓값과 최솟값", "감소량"], ["일정한 증가", "곱셈 대응", "공유하는 변", "초기값과 증가량", "역순 계산", "규칙의 역산"], ["분수의 의미", "같은 분모 덧셈", "같은 분모 뺄셈", "분수의 양 합치기", "동치분수", "전체와 남은 분수"], ["삼각형 각의 합", "남은 각", "이등변삼각형 둘레", "세 변의 합", "삼각형 성립 조건", "이등변삼각형의 각"], ["소수의 자릿값", "소수 덧셈", "소수 뺄셈", "길이의 합", "소수의 차", "소수의 순서"], ["정사각형 둘레", "직사각형 둘레", "평행사변형 둘레", "여러 도형의 둘레", "둘레에서 변 역산", "직각 세기"], ["측정값 읽기", "측정값 차이", "증가량", "측정값과 덧셈", "범위", "감소량"], ["변과 꼭짓점", "정다각형 둘레", "삼각형 분할", "여러 다각형 둘레", "한 꼭짓점의 대각선", "내각의 합"]];
const key='math4-bank-v24';
function num(s){s=String(s).trim().replace(/[,\s]/g,'').replace(/−/g,'-');if(/^[-+]?\d+(\.\d+)?$/.test(s))return Number(s);if(/^[-+]?\d+\/\d+$/.test(s)){let [a,b]=s.split('/').map(Number);return b?a/b:NaN}return NaN}
function equal(a,b){return Number.isFinite(num(a))&&Number.isFinite(num(b))&&Math.abs(num(a)-num(b))<1e-9}
function classify(q,answer){if(equal(answer,q.a))return '정답';let m=q.q.match(/(\d+)\/(\d+)\s*([+−-])\s*(\d+)\/(\d+)/);if(q.unit===6&&m&&m[2]===m[5]){let a=+m[1],d=+m[2],b=+m[4];if(m[3]==='+'&&equal(answer,(a+b)+'/'+(2*d)))return '분모도 더한 답과 일치';if(m[3]!=='+'&&equal(answer,(a+b)+'/'+d))return '뺄셈 대신 덧셈한 답과 일치'}return '원인 미확정 — 개념 또는 계산 과정 확인 필요'}
// Keep daily counters separately from the 30-answer diagnostic history.
const day=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
function validDaily(v){return Array.isArray(v)&&v.length===4&&v.every(x=>Number.isSafeInteger(x)&&x>=0)&&v[1]<=v[0]&&v[2]<=v[0]&&v[3]<=Math.min(v[1],v[2])}
function addDaily(out,h,start,end){if(!h||!Number.isFinite(Date.parse(h.at))||['ok','first','hint','solution'].some(k=>typeof h[k]!=='boolean'))return;const d=day(new Date(h.at));if(d<start||d>end)return;const a=out[d]||[0,0,0,0];a[0]++;a[1]+=+h.ok;a[2]+=+h.first;a[3]+=+(h.first&&h.ok&&!h.hint&&!h.solution);out[d]=a}
function record(r,q,answer,ok,flags,now=new Date()){
 r=r||{attempts:0,correct:0};const h=Array.isArray(r.history)?r.history.slice(-30):[],end=day(now),start=day(new Date(+now-89*86400000)),out={};
 if(r.cloudDailyV213!==undefined){
  if(r.cloudDailyV213Through!==r.attempts)throw Error('이전 버전과 학습 기록이 섞였습니다. 모든 학습 화면을 닫고 관리자에게 문의하세요.');
  if(!r.cloudDailyV213||typeof r.cloudDailyV213!=='object'||Array.isArray(r.cloudDailyV213))throw Error('일별 학습 기록 확인 필요');
  for(const [d,v] of Object.entries(r.cloudDailyV213)){if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!validDaily(v))throw Error('일별 학습 기록 확인 필요');if(d>=start&&d<=end)out[d]=v.slice()}
 }else for(const item of h)addDaily(out,item,start,end);
 const entry={at:now.toISOString(),answer,ok:!!ok,hint:!!flags.hint,solution:!!flags.solution,first:!!flags.first,candidate:classify(q,answer)};
 addDaily(out,entry,start,end);r.attempts++;r.correct+=Number(ok);r.lastCorrect=ok;r.lastAnswer=answer;r.cloudDailyV213=out;r.cloudDailyV213Through=r.attempts;r.history=[...h,entry].slice(-30);return r
}
function summarize(bank,records){let groups=new Map();for(let q of bank){let id=q.unit+'-'+q.kind;if(!groups.has(id))groups.set(id,{id,unit:q.unit,kind:q.kind,label:labels[q.unit][q.kind],questions:[],seen:0,wrong:0,independent:0,observed:0,assisted:0});let g=groups.get(id);g.questions.push(q);let r=records[q.id];if(!r)continue;g.seen++;if(!r.lastCorrect)g.wrong++;let h=Array.isArray(r.history)?r.history:[];let first=h.filter(x=>x.first).slice(-1)[0];if(first){g.observed++;if(first.ok&&!first.hint&&!first.solution)g.independent++;if(first.hint||first.solution)g.assisted++}}return [...groups.values()].map(g=>({...g,status:g.wrong>=2?'우선 복습':g.wrong?'추가 확인':g.independent>=2&&g.observed===g.independent?'독립 풀이 관찰':g.seen?'추가 관찰':'미학습'})).sort((a,b)=>b.wrong-a.wrong||b.assisted-a.assisted||a.unit-b.unit||a.kind-b.kind)}
root.MathReview={labels,key,num,equal,classify,record,summarize};})(typeof window==='undefined'?globalThis:window);
