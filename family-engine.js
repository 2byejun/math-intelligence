(function(root){'use strict';
const key='math4-family-v210',targetKey='math4-daily-v26',S=()=>root.MathStudent, targets=[5,10,15,20,25];
function target(n){if(!targets.includes(n))throw Error('학습 목표 오류');return n}
function member(x){return {...S().profile(x),target:target(x.target)}}
function read(s,bank){const raw=s.getItem(key);if(raw===null)return {members:[],reports:[]};const v=JSON.parse(raw);if(!v||!Array.isArray(v.members)||!Array.isArray(v.reports))throw Error('부모 기록 형식 오류');const members=v.members.map(member),ids=new Set(members.map(m=>m.id));if(ids.size!==members.length)throw Error('학생 ID 중복');const reports=new Map();for(const r of v.reports)S().put(reports,r,bank);return {members,reports:[...reports.values()]}}
function write(s,v){s.setItem(key,JSON.stringify(v));return v}
function add(v,name,grade,n){const id=Array.from(root.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');const m=member({id,name,grade,target:n});return {...v,members:[...v.members,m]}}
function importReport(v,x,bank){const map=new Map(v.reports.map(r=>[r.student.id,r]));const r=S().put(map,x,bank);return {members:v.members.some(m=>m.id===r.student.id)?v.members:[...v.members,member({...r.student,target:r.report.plan?.target||15})],reports:[...map.values()]}}
function link(m,base){const u=new URL('invite.html',base);u.hash=new URLSearchParams({id:m.id,name:m.name,grade:m.grade,target:String(m.target)}).toString();return u.href}
function parse(hash){const p=new URLSearchParams(hash.replace(/^#/,''));return member({id:p.get('id'),name:p.get('name'),grade:p.get('grade'),target:Number(p.get('target'))})}
function apply(s,m){m=member(m);const old=S().read(s);if(old&&old.id!==m.id)throw Error('이미 다른 학생 ID가 등록되어 있습니다. 기존 학생 보고서를 부모 기기로 가져오세요.');const raw=s.getItem(targetKey),state=raw===null?{}:JSON.parse(raw);if(!state||typeof state!=='object'||Array.isArray(state))throw Error('기존 학습 계획 오류');const prev=s.getItem(S().key);try{s.setItem(S().key,JSON.stringify(S().profile(m)));s.setItem(targetKey,JSON.stringify({...state,target:m.target}));}catch(e){if(prev===null)s.removeItem(S().key);else s.setItem(S().key,prev);throw e}return S().read(s)}
root.MathFamily={key,read,write,add,importReport,link,parse,apply,member};})(typeof window==='undefined'?globalThis:window);
