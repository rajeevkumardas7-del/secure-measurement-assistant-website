import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,createUserWithEmailAndPassword,sendEmailVerification,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const auth=getAuth(initializeApp({apiKey:'AIzaSyCMxrWweWA1UPfiGhZFiqruAXHo1aoGkKQ',authDomain:'assistant-software.firebaseapp.com',projectId:'assistant-software',appId:'1:595249870162:web:93dd8055143910fc21768b'}));
const API='https://secure-online-approval-server.onrender.com';
const GOOGLE_CLIENT='101351300378-sok2afkq0u36c2lg14d1iv5rg1n85vet.apps.googleusercontent.com';
const $=id=>document.getElementById(id);
let googleToken='',emailToken='';
function notice(message,error=false){$('notice').textContent=message;$('notice').className=error?'error':''}
async function request(path,body){const response=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const result=await response.json();if(!response.ok)throw Error(result.error||'Account request failed');return result}
function show(profile){
  $('profile').hidden=false;
  const pairs=[['Email',profile.email||'Not connected'],['Sign-in method',emailToken?'Email & password':'Google'],['Access',String(profile.access||'Unknown').replaceAll('_',' ')],['Trial days remaining',profile.trialDaysRemaining??0],['Trial ends',profile.trialExpiresUtc||'—'],['Subscription ends',profile.subscriptionExpiresUtc||'—'],['One-task credits',profile.oneTaskCredits??0]];
  $('details').replaceChildren();for(const [key,value] of pairs){const box=document.createElement('div'),small=document.createElement('small'),strong=document.createElement('strong');small.textContent=key;strong.textContent=value;box.append(small,strong);$('details').append(box)}
  $('payments').replaceChildren();for(const payment of profile.payments||[]){const row=$('payments').insertRow();for(const value of [payment.verified_utc||'',String(payment.purpose||'').replaceAll('_',' '),'₹'+(Number(payment.amount_paise||0)/100).toFixed(2)]){const cell=row.insertCell();cell.textContent=value}}
  notice('Account updated from the licensing server.');
}
async function googleSignedIn(response){googleToken=response.credential;emailToken='';try{show(await request('/v1/account/profile',{idToken:googleToken}))}catch(error){notice(error.message,true)}}
function startGoogle(){if(!window.google?.accounts?.id)return false;google.accounts.id.initialize({client_id:GOOGLE_CLIENT,callback:googleSignedIn});google.accounts.id.renderButton($('google-button'),{theme:'outline',size:'large',text:'signin_with'});return true}
if(!startGoogle()){let attempts=0;const timer=setInterval(()=>{if(startGoogle()||++attempts>20){clearInterval(timer);if(attempts>20)notice('Google sign-in did not load.',true)}},500)}
function friendly(error){const code=String(error.code||'');if(code.includes('email-already-in-use'))return 'This email is already registered. Sign in instead.';if(code.includes('invalid-credential')||code.includes('wrong-password')||code.includes('user-not-found'))return 'Email or password is incorrect.';if(code.includes('weak-password'))return 'Choose a stronger password.';return 'Could not complete email sign-in. Please try again.'}
$('register-email').onclick=async()=>{const email=$('email').value.trim(),password=$('password').value;if(!email||password.length<8){notice('Enter an email and a password of at least 8 characters.',true);return}try{const credential=await createUserWithEmailAndPassword(auth,email,password);await sendEmailVerification(credential.user);await signOut(auth);$('password').value='';notice('Registration complete. Open the verification email, then sign in.')}catch(error){notice(friendly(error),true)}};
$('sign-in-email').onclick=async()=>{try{const credential=await signInWithEmailAndPassword(auth,$('email').value.trim(),$('password').value);await credential.user.reload();if(!credential.user.emailVerified){await signOut(auth);notice('Verify your email address before signing in.',true);return}emailToken=await credential.user.getIdToken(true);googleToken='';$('password').value='';show(await request('/v1/account/profile',{firebaseIdToken:emailToken}))}catch(error){notice(friendly(error),true)}};
$('refresh-account').onclick=async()=>{try{if(emailToken&&auth.currentUser){emailToken=await auth.currentUser.getIdToken(true);show(await request('/v1/account/profile',{firebaseIdToken:emailToken}))}else if(googleToken){show(await request('/v1/account/profile',{idToken:googleToken}))}else notice('Sign in first.',true)}catch(error){notice(error.message,true)}};
