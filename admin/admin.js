const API='https://secure-online-approval-server.onrender.com';
const CLIENT_ID='101351300378-sok2afkq0u36c2lg14d1iv5rg1n85vet.apps.googleusercontent.com';
let idToken='',data=null;
const $=id=>document.getElementById(id);
const notice=(message,error=false)=>{$('notice').textContent=message;$('notice').className=error?'error':''};
const date=value=>value?new Date(value).toLocaleString():'—';
function cell(row,value){const td=row.insertCell();td.textContent=value??'—';return td}
async function request(path,body={}){
  const response=await fetch(API+path,{method:'POST',headers:{'Authorization':'Bearer '+idToken,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
  const result=await response.json();if(!response.ok)throw Error(result.error||'Request failed');return result;
}
function render(){
  const f=$('filter').value.toLowerCase();const users=data.users.filter(u=>(u.email+' '+u.user_id+' '+(u.phone_e164||'')).toLowerCase().includes(f));
  $('count-users').textContent=data.users.length;$('count-trials').textContent=data.users.filter(u=>u.access==='trial').length;
  $('count-paid').textContent=data.users.filter(u=>['subscription','one_task_credit'].includes(u.access)).length;
  $('count-blocked').textContent=data.users.filter(u=>u.blocked).length;
  const tbody=$('users');tbody.replaceChildren();for(const u of users){const tr=tbody.insertRow();cell(tr,u.email||u.user_id);cell(tr,date(u.created_utc));cell(tr,u.firebase_uid?'Email & password':u.provider==='google'?'Google':u.provider||'—');const status=cell(tr,'');const badge=document.createElement('span');badge.className='badge '+u.access;badge.textContent=u.access.replaceAll('_',' ');status.append(badge);cell(tr,date(u.trialExpiresUtc));cell(tr,date(u.subscription_expires_utc));cell(tr,date(u.last_login_utc));cell(tr,u.trial_completed);const actions=tr.insertCell();actions.className='row-actions';const block=document.createElement('button');block.textContent=u.blocked?'Unblock':'Block';block.className=u.blocked?'':'secondary';block.onclick=()=>change(u,{blocked:!u.blocked},(u.blocked?'Unblock ':'Block ')+u.email+'?');actions.append(block);const reset=document.createElement('button');reset.textContent='Reset trial';reset.className='secondary';reset.onclick=()=>change(u,{resetTrial:true},'Start a fresh 15-day trial for '+u.email+'?');actions.append(reset)}
  for(const [id,rows,fields] of [['payments',data.payments,['email','purpose','amount_paise','verified_utc','applied_utc']],['tasks',data.tasks,['user_id','job_id','completed_utc']]]){const body=$(id);body.replaceChildren();for(const item of rows){const tr=body.insertRow();for(const field of fields)cell(tr,field==='amount_paise'?'₹'+(item[field]/100).toFixed(2):field.endsWith('_utc')?date(item[field]):item[field])}}
}
async function refresh(){try{notice('Loading accounts…');data=await request('/v1/admin/dashboard');$('private').hidden=false;render();notice('Updated '+date(data.serverUtc))}catch(e){$('private').hidden=true;notice(e.message,true)}}
async function change(user,update,prompt){if(!confirm(prompt))return;try{await request('/v1/admin/users/'+encodeURIComponent(user.user_id)+'/access',update);await refresh()}catch(e){notice(e.message,true)}}
$('refresh').onclick=refresh;$('filter').oninput=()=>{if(data)render()};
window.addEventListener('load',()=>{const start=()=>{if(!window.google?.accounts?.id){notice('Google sign-in could not load. Refresh the page.',true);return}google.accounts.id.initialize({client_id:CLIENT_ID,callback:async response=>{idToken=response.credential;$('signin').hidden=true;await refresh()}});google.accounts.id.renderButton($('google-button'),{theme:'outline',size:'large',text:'signin_with'})};if(window.google?.accounts?.id)start();else{let attempts=0;const timer=setInterval(()=>{if(window.google?.accounts?.id||++attempts>20){clearInterval(timer);start()}},500)}});

