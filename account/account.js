import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,RecaptchaVerifier,signInWithPhoneNumber} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const firebaseConfig={apiKey:'AIzaSyCMxrWweWA1UPfiGhZFiqruAXHo1aoGkKQ',authDomain:'assistant-software.firebaseapp.com',projectId:'assistant-software',appId:'1:595249870162:web:93dd8055143910fc21768b'};
const auth=getAuth(initializeApp(firebaseConfig));
const API='https://secure-online-approval-server.onrender.com';
const PHONE_ENABLED=false;
const GOOGLE_CLIENT='101351300378-sok2afkq0u36c2lg14d1iv5rg1n85vet.apps.googleusercontent.com';
let googleToken='',phoneToken='',confirmation,verifier;
const $=id=>document.getElementById(id);
function notice(message,error=false){$('notice').textContent=message;$('notice').className=error?'error':''}
async function request(path,body){const response=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const result=await response.json();if(!response.ok)throw Error(result.error||'Account request failed');return result}
function show(profile){$('profile').hidden=false;const pairs=[['Google email',profile.email||'Not connected'],['Mobile number',profile.phone||'Not connected'],['Access',String(profile.access||'Unknown').replaceAll('_',' ')],['Trial days remaining',profile.trialDaysRemaining??0],['Trial ends',profile.trialExpiresUtc||'—'],['Subscription ends',profile.subscriptionExpiresUtc||'—'],['One-task credits',profile.oneTaskCredits??0]];$('details').replaceChildren();for(const [key,value] of pairs){const box=document.createElement('div'),small=document.createElement('small'),strong=document.createElement('strong');small.textContent=key;strong.textContent=value;box.append(small,strong);$('details').append(box)}$('payments').replaceChildren();for(const payment of profile.payments||[]){const row=$('payments').insertRow();for(const value of [payment.verified_utc||'',String(payment.purpose||'').replaceAll('_',' '),'₹'+(Number(payment.amount_paise||0)/100).toFixed(2)]){const cell=row.insertCell();cell.textContent=value}}notice('Account updated from the licensing server.')}
async function googleSignedIn(response){googleToken=response.credential;try{const profile=phoneToken?await request('/v1/account/link-phone',{idToken:googleToken,phoneIdToken:phoneToken}):await request('/v1/account/profile',{idToken:googleToken});show(profile)}catch(error){notice(error.message,true)}}
function startGoogle(){if(!window.google?.accounts?.id)return false;google.accounts.id.initialize({client_id:GOOGLE_CLIENT,callback:googleSignedIn});google.accounts.id.renderButton($('google-button'),{theme:'outline',size:'large',text:'signin_with'});return true}
if(!startGoogle()){let attempts=0;const timer=setInterval(()=>{if(startGoogle()||++attempts>20){clearInterval(timer);if(attempts>20)notice('Google sign-in did not load.',true)}},500)}
$('send-code').onclick=async()=>{const phone=$('phone').value.replace(/[\s()-]/g,'');if(!/^\+[1-9]\d{7,14}$/.test(phone)){notice('Enter the number with country code, for example +91…',true);return}try{if(!verifier)verifier=new RecaptchaVerifier(auth,'recaptcha',{size:'normal'});confirmation=await signInWithPhoneNumber(auth,phone,verifier);$('code-step').hidden=false;notice('Verification code sent.')}catch(error){notice(error.message,true);if(verifier){verifier.clear();verifier=null}}};
$('verify-code').onclick=async()=>{if(!confirmation){notice('Send a code first.',true);return}try{const credential=await confirmation.confirm($('code').value.trim());phoneToken=await credential.user.getIdToken(true);const profile=googleToken?await request('/v1/account/link-phone',{idToken:googleToken,phoneIdToken:phoneToken}):await request('/v1/license/phone-login',{phoneIdToken:phoneToken});show(profile)}catch(error){notice(error.message,true)}};


