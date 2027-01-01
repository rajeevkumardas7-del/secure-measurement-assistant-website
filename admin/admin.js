const API='https://secure-online-approval-server.onrender.com';
const CLIENT_ID='101351300378-sok2afkq0u36c2lg14d1iv5rg1n85vet.apps.googleusercontent.com';
let idToken='',data=null;
const $=id=>document.getElementById(id);
const notice=(message,error=false)=>{$('notice').textContent=message;$('notice').className=error?'error':''};
const date=value=>value?new Date(value).toLocaleString():'—';
function cell(row,value){const td=row.insertCell();td.textContent=value??'—';return td}
async function request(path,body={}){
  const response=await fetch(API+path,{signal:AbortSignal.timeout(90000),method:'POST',headers:{'Authorization':'Bearer '+idToken,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}).catch(()=>{throw Error('Could not reach the licence service. Check your connection and try again.')});
  const result=await response.json().catch(()=>{throw Error('Licence service unavailable. Please try again shortly.')});if(!response.ok)throw Error(result.error||'Request failed');return result;
}
function showUserDetails(u){
  const labels=[['Name',u.full_name],['Email',u.email],['Contact mobile',u.contact_phone],['Verified mobile',u.phone_e164],['Location',u.location],['Account ID',u.user_id],['Firebase ID',u.firebase_uid],['Sign-in method',u.provider],['Access',u.access],['Blocked',u.blocked?'Yes':'No'],['Registered',date(u.created_utc)],['Trial started',date(u.trial_started_utc)],['Trial ends',date(u.trialExpiresUtc)],['Subscription ends',date(u.subscription_expires_utc)],['Complimentary access ends',date(u.complimentary_expires_utc)],['Task credits',u.one_task_credits],['Completed tasks',u.trial_completed],['Daily completed',u.dailyCompleted],['Daily free remaining',u.dailyFreeRemaining],['Purchased automation credits',u.bonus_automation_credits],['Daily reset',date(u.dailyResetUtc)],['Last sign-in',date(u.last_login_utc)],['Registered PC',u.device_id?u.device_id.slice(0,12)+'…':'Not set'],['Requested PC',u.pending_device_id?u.pending_device_id.slice(0,12)+'…':'None'],['PC change requested',date(u.device_request_utc)]];
  const dialog=document.createElement('dialog');dialog.className='user-details';
  const heading=document.createElement('h2');heading.textContent='Account details';dialog.append(heading);
  const table=document.createElement('table');for(const [label,value] of labels){const row=table.insertRow();const name=row.insertCell();name.textContent=label;const detail=row.insertCell();detail.textContent=value??'—'}dialog.append(table);
  const close=document.createElement('button');close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(close);
  dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}function render(){
  const f=$('filter').value.toLowerCase();const users=data.users.filter(u=>(u.email+' '+u.user_id+' '+(u.full_name||'')+' '+(u.contact_phone||'')+' '+(u.phone_e164||'')+' '+(u.location||'')).toLowerCase().includes(f));
  $('count-users').textContent=data.users.length;$('count-trials').textContent=data.users.filter(u=>u.access==='trial').length;
  $('count-paid').textContent=data.users.filter(u=>['subscription','one_task_credit'].includes(u.access)).length;
  $('count-blocked').textContent=data.users.filter(u=>u.blocked).length;
  $('count-device-requests').textContent=data.users.filter(u=>u.pending_device_id).length;
  const messages=data.messages||[];$('count-messages').textContent=messages.length;
  const messageBody=$('messages');messageBody.replaceChildren();for(const item of messages){const tr=messageBody.insertRow();cell(tr,date(item.created_utc));cell(tr,item.email||item.user_id);cell(tr,item.subject);const content=cell(tr,item.message);content.className='support-message'}  const tbody=$('users');tbody.replaceChildren();for(const u of users){const tr=tbody.insertRow();cell(tr,u.full_name||'—');cell(tr,u.email||u.user_id);cell(tr,u.contact_phone||u.phone_e164||'—');cell(tr,u.location||'—');cell(tr,date(u.created_utc));cell(tr,u.firebase_uid?'Email & password':u.provider==='google'?'Google':u.provider||'—');const status=cell(tr,'');const badge=document.createElement('span');badge.className='badge '+u.access;badge.textContent=u.access.replaceAll('_',' ');status.append(badge);cell(tr,date(u.trialExpiresUtc));cell(tr,date(u.subscription_expires_utc));cell(tr,date(u.last_login_utc));cell(tr,u.trial_completed);const actions=tr.insertCell();actions.className='row-actions';const block=document.createElement('button');block.textContent=u.blocked?'Unblock':'Block';block.className=u.blocked?'':'secondary';block.onclick=()=>change(u,{blocked:!u.blocked},(u.blocked?'Unblock ':'Block ')+u.email+'?');actions.append(block);const reset=document.createElement('button');reset.textContent='Reset trial';reset.className='secondary';reset.onclick=()=>change(u,{resetTrial:true},'Start a fresh 15-day trial for '+u.email+'?');actions.append(reset);const details=document.createElement('button');details.textContent='Details';details.className='secondary';details.onclick=()=>showUserDetails(u);actions.append(details);if(u.pending_device_id){const approve=document.createElement('button');approve.textContent='Allow new PC';approve.onclick=()=>change(u,{approveDeviceChange:true},'Allow '+(u.email||u.user_id)+' to use the requested PC? The previous PC will lose access.');actions.append(approve)}}
  for(const [id,rows,fields] of [['payments',data.payments,['email','purpose','amount_paise','verified_utc','applied_utc']],['tasks',data.tasks,['user_id','job_id','completed_utc']]]){const body=$(id);body.replaceChildren();for(const item of rows){const tr=body.insertRow();for(const field of fields)cell(tr,field==='amount_paise'?'₹'+(item[field]/100).toFixed(2):field.endsWith('_utc')?date(item[field]):item[field])}}
}
async function refresh(){const token=idToken;if(!token)return;try{notice('Loading accounts…');const result=await request('/v1/admin/dashboard');if(token!==idToken)return;data=result;$('private').hidden=false;render();notice('Updated '+date(data.serverUtc))}catch(e){if(token!==idToken)return;document.querySelectorAll('dialog.user-details').forEach(d=>d.close());data=null;idToken='';$('signin').hidden=false;$('private').hidden=true;notice(e.message,true)}}
async function change(user,update,prompt){if(!confirm(prompt))return;try{await request('/v1/admin/users/'+encodeURIComponent(user.user_id)+'/access',update);await refresh()}catch(e){notice(e.message,true)}}
$('refresh').onclick=refresh;$('filter').oninput=()=>{if(data)render()};
window.addEventListener('load',()=>{const start=()=>{if(!window.google?.accounts?.id){notice('Google sign-in could not load. Refresh the page.',true);return}google.accounts.id.initialize({client_id:CLIENT_ID,callback:async response=>{document.querySelectorAll('dialog.user-details').forEach(d=>d.close());idToken=response.credential;$('signin').hidden=true;await refresh()}});google.accounts.id.renderButton($('google-button'),{theme:'outline',size:'large',text:'signin_with'})};if(window.google?.accounts?.id)start();else{let attempts=0;const timer=setInterval(()=>{if(window.google?.accounts?.id||++attempts>20){clearInterval(timer);start()}},500)}});


$('logout').onclick=()=>{
 idToken='';data=null;
 document.querySelectorAll('dialog.user-details').forEach(d=>d.close());
 for(const id of ['users','messages','payments','tasks'])$(id).replaceChildren();
 $('filter').value='';$('private').hidden=true;$('signin').hidden=false;
 notice('Signed out.');
};
