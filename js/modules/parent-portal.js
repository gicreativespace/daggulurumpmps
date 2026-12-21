import { parentAuth, parentDb } from "../firebase-client.js";
import {
  doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp, runTransaction
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const te=()=>localStorage.getItem("dmb-language")!=="en";
const t=(a,b)=>te()?a:b;
const say=value=>{if(!("speechSynthesis" in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(value);u.lang=te()?"te-IN":"en-IN";u.rate=.9;window.speechSynthesis.speak(u);};
const section=(title,sub,body)=>'<section class="dmb-parent-card"><div class="dmb-parent-section-head"><h2>'+title+'</h2><p>'+sub+'</p></div>'+body+'</section>';
const cacheKey=uid=>"dmb-family-profile-v2:"+uid;
function cacheProfile(profile){
  try{localStorage.setItem(cacheKey(profile.parentUid),JSON.stringify({parentUid:profile.parentUid,parentName:profile.parentName,linkedChildren:profile.linkedChildren||[],cachedAt:Date.now()}));}catch{}
}
export function getCachedParentProfile(){
  const uid=parentAuth.currentUser?.uid;if(!uid)return null;
  try{const value=JSON.parse(localStorage.getItem(cacheKey(uid))||"null");return value?.parentUid===uid?value:null;}catch{return null;}
}
export async function getParentProfile(){
  const uid=parentAuth.currentUser?.uid;if(!uid)return {registered:false};
  const profileSnap=await getDoc(doc(parentDb,"familyParents",uid));
  if(!profileSnap.exists())return {registered:false};
  const q=query(collection(parentDb,"familyStudentLinks"),where("parentUid","==",uid));
  const linksSnap=await getDocs(q);
  const profile={registered:true,parentUid:uid,...profileSnap.data(),linkedChildren:linksSnap.docs.map(d=>{const {pinHash,...safe}=d.data();return {id:d.id,...safe};})};
  cacheProfile(profile);return profile;
}
async function hashPin(pin,salt){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(salt)+":"+String(pin)));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}
export function mountParentRegistration({view,onComplete,onBack,initialProfile=null}){
  const uid=parentAuth.currentUser?.uid;
  if(!uid){view.innerHTML='<p class="error">Parent account session not found. Please sign in again.</p>';return;}
  let parentName=initialProfile?.parentName||"",stage=initialProfile?.registered?2:1;
  const hasSavedProfile=!!initialProfile?.registered;
  const render=()=>{
    const body=stage===1
      ? '<form class="dmb-parent-form" id="parentProfileForm"><label>'+t("తల్లిదండ్రుల పేరు","Parent name")+'<input name="parentName" maxlength="100" required value="'+esc(parentName)+'"></label><button class="primary full" type="submit">'+t("కొనసాగించండి","Continue")+'</button></form>'
      : '<form class="dmb-parent-form" id="parentStep"><label>'+t("Student ID","Student ID")+'<input name="studentId" inputmode="numeric" maxlength="8" pattern="[0-9]{8}" placeholder="20260101" required></label><label>'+t("విద్యార్థి 6 అంకెల Security PIN","Student 6-digit Security PIN")+'<input name="securityPin" type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="off" required></label><label>'+t("విద్యార్థితో మీ సంబంధం","Your relation to the student")+'<select name="relation" required><option value="">'+t("సంబంధం ఎంచుకోండి","Choose relation")+'</option><option value="తల్లి">'+t("తల్లి","Mother")+'</option><option value="తండ్రి">'+t("తండ్రి","Father")+'</option><option value="సంరక్షకులు">'+t("సంరక్షకులు","Guardian")+'</option><option value="ఇతరులు">'+t("ఇతరులు","Other")+'</option></select></label><p class="dmb-parent-empty">'+t("విద్యార్థి పేరు, తరగతి వివరాలు సరైన PIN ధృవీకరణ తర్వాత మాత్రమే లింక్ అవుతాయి.","Student details are linked only after the existing school Security PIN is verified.")+'</p><button class="primary full" type="submit">'+t("పిల్లలను లింక్ చేయండి","Link Student")+'</button></form>';
    view.innerHTML='<section class="dmb-parent-portal"><div class="dmb-parent-hero"><span class="dmb-parent-kicker">DIGITAL MANA BADI · PARENT</span><h1>'+t("Parent Linking","Parent Linking")+'</h1><p>'+t("ఒకే ఖాతాలో మీ పిల్లలందరి వివరాలు","All your children in one account")+'</p></div>'+section(stage===1?t("పేరెంట్ ప్రొఫైల్","Parent Profile"):t("విద్యార్థిని జోడించండి","Add a Student"),stage===1?t("మీ పేరు ఒక్కసారి నమోదు చేయండి","Enter your name once"):t("పాఠశాల ఇచ్చిన Student ID మరియు ఇప్పటికే ఉన్న PIN ఉపయోగించండి","Use the Student ID and existing school PIN"),body)+'<button type="button" class="dmb-parent-back" id="parentBack">← '+t("వెనక్కి","Back")+'</button><div class="dmb-parent-message" id="parentMessage" aria-live="polite"></div></section>';
    view.querySelector("#parentBack").onclick=()=>stage===1||hasSavedProfile?onBack?.():(stage=1,render());
    const profileForm=view.querySelector("#parentProfileForm");
    if(profileForm)profileForm.onsubmit=async e=>{
      e.preventDefault();const button=profileForm.querySelector("button"),message=view.querySelector("#parentMessage");button.disabled=true;
      try{
        parentName=profileForm.elements.parentName.value.trim();
        if(parentName.length<2||parentName.length>100)throw new Error(t("సరైన పేరు నమోదు చేయండి.","Enter a valid name."));
        await setDoc(doc(parentDb,"familyParents",uid),{parentUid:uid,parentName,createdAt:serverTimestamp(),updatedAt:serverTimestamp()},{merge:true});
        stage=2;render();
      }catch(error){message.textContent=error.message||"Could not save parent profile.";button.disabled=false;}
    };
    const form=view.querySelector("#parentStep");
    if(form)form.onsubmit=async e=>{
      e.preventDefault();const button=form.querySelector("button"),message=view.querySelector("#parentMessage");button.disabled=true;message.textContent="";
      try{
        const studentId=form.elements.studentId.value.trim(),pin=form.elements.securityPin.value,relation=form.elements.relation.value;
        if(!/^\d{8}$/.test(studentId)||!/^\d{6}$/.test(pin)||!relation)throw new Error(t("Student ID, 6 అంకెల PIN, సంబంధం సరిచూసుకోండి.","Check the Student ID, 6-digit PIN and relation."));
        const directoryRef=doc(parentDb,"studentDirectory",studentId),directorySnap=await getDoc(directoryRef);
        if(!directorySnap.exists())throw new Error(t("ఈ Student ID స్కూల్ రికార్డులో కనిపించలేదు.","This Student ID was not found in the school register."));
        const student=directorySnap.data(),candidateHash=await hashPin(pin,student.studentPinSalt);
        const attemptRef=doc(parentDb,"studentLinkAttempts",uid+"_"+studentId);
        await setDoc(attemptRef,{uid,studentId,pinHash:candidateHash,lastAttempt:serverTimestamp()},{merge:true});
        const linkRef=doc(parentDb,"familyStudentLinks",studentId);
        await runTransaction(parentDb,async tx=>{
          const existing=await tx.get(linkRef);
          if(existing.exists())throw new Error(t("ఈ విద్యార్థి ఇప్పటికే Parent Account‌కు లింక్ అయ్యారు. పాఠశాలను సంప్రదించండి.","This student is already linked to a Parent Account. Please contact the school."));
          tx.set(linkRef,{parentUid:uid,studentId,classLevel:Number(student.classLevel),rollNumber:Number(student.rollNumber),studentName:String(student.studentName||""),parentName,relation,linkedAt:serverTimestamp()});
        });
        const latest=await getParentProfile();if(typeof onComplete==="function")onComplete(latest);
      }catch(error){
        const code=error?.code||"";
        if(code==="permission-denied")message.textContent=t("PIN సరిపోలలేదు, విద్యార్థి ఇప్పటికే లింక్ అయ్యి ఉండవచ్చు లేదా 30 సెకన్లు వేచి ఉండాలి. వివరాలు సరిచూసుకోండి.","PIN did not match, the student may already be linked, or wait 30 seconds before retrying. Check the details.");
        else message.textContent=error?.message||t("లింకింగ్ విఫలమైంది. మళ్లీ ప్రయత్నించండి.","Linking failed. Please try again.");
        button.disabled=false;form.elements.securityPin.value="";
      }
    };
  };
  render();
}
export async function mountParentDashboard({view,profile,onAddChild,onLogout}){
  let page="home",child=profile.linkedChildren?.[0]||null;
  const render=()=>{
    const name=esc(profile.parentName||t("తల్లిదండ్రులు","Parent")),children=profile.linkedChildren||[],selected=child||children[0];
    const nav=[["home",t("హోమ్","Home"),"⌂"],["attendance",t("హాజరు","Attendance"),"✓"],["diary",t("ఈ-డైరీ","E-Diary"),"▤"],["notices",t("నోటీసు బోర్డు","Notice Board"),"▣"],["leave",t("సెలవు దరఖాస్తు","Apply Leave"),"✎"]];
    let content="";
    if(page==="home")content='<div class="dmb-parent-welcome"><span>'+t("స్వాగతం","Welcome")+'</span><h2>'+name+'</h2><p>'+t("మీ పిల్లల పాఠశాల ప్రయాణంలో భాగస్వామి అవ్వండి.","Be a part of your child’s learning journey.")+'</p></div>'+(children.length?'<div class="dmb-parent-child-grid">'+children.map((c,i)=>'<button class="dmb-parent-child '+(selected===c?"selected":"")+'" data-child="'+i+'"><span class="dmb-parent-child-icon">✦</span><small>'+t("తరగతి","Class")+' '+esc(c.classLevel)+'</small><strong>'+esc(c.studentName)+'</strong><span>'+t("Student ID","Student ID")+' '+esc(c.studentId)+'</span><em>'+t("డాష్‌బోర్డ్ తెరవండి","Open dashboard")+' ↗</em></button>').join("")+'</div>':'<div class="dmb-parent-empty">'+t("ఇంకా పిల్లలను లింక్ చేయలేదు.","No students linked yet.")+'</div>')+'<button class="primary" id="addChild">'+t("+ మరో పిల్లలను జోడించండి","+ Add another child")+'</button>';
    else if(page==="attendance")content=section(t("హాజరు వివరాలు","Attendance"),t("విద్యార్థి హాజరు సమాచారం","Student attendance information"),'<div class="dmb-parent-empty">'+t("హాజరు నమోదు అందుబాటులోకి వచ్చిన తర్వాత ఇక్కడ చూపబడుతుంది.","Attendance will appear here when the school enables attendance records.")+'</div>');
    else if(page==="diary")content=section(t("ఈ-డైరీ","E-Diary"),t("తరగతి పాఠాలు మరియు హోంవర్క్","Class lessons and homework"),'<div class="dmb-parent-empty">'+t("ఉపాధ్యాయులు నమోదు చేసిన డైరీ ఇక్కడ కనిపిస్తుంది.","Teacher-posted diary entries will appear here.")+'</div>');
    else if(page==="notices")content=section(t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు","School announcements"),'<div class="dmb-parent-empty">'+t("పాఠశాల నోటీసులు ఇక్కడ కనిపిస్తాయి.","School notices will appear here.")+'</div>');
    else content=section(t("సెలవు దరఖాస్తు","Apply Leave"),t("పిల్లల తరఫున సెలవు అభ్యర్థన","Request leave for your child"),'<form class="dmb-parent-form" id="parentLeave"><label>'+t("పిల్లల పేరు","Child")+'<select name="child">'+children.map(c=>'<option value="'+esc(c.studentId)+'">'+esc(c.studentName)+'</option>').join("")+'</select></label><label>'+t("ప్రారంభ తేదీ","From date")+'<input name="from" type="date" required></label><label>'+t("ముగింపు తేదీ","To date")+'<input name="to" type="date" required></label><label>'+t("కారణం","Reason")+'<textarea name="reason" required maxlength="500"></textarea></label><p class="dmb-parent-empty">'+t("ఇది ప్రస్తుతం ఫారం ప్రివ్యూ మాత్రమే; పాఠశాలకు ఇంకా పంపబడదు.","This form is a preview; it is not yet submitted to the school.")+'</p><button class="primary full" type="submit">'+t("దరఖాస్తును సమీక్షించండి","Review application")+'</button></form>');
    view.innerHTML='<section class="dmb-parent-dashboard"><header class="dmb-parent-dashboard-head"><div><span>DIGITAL MANA BADI</span><h1>'+t("తల్లిదండ్రుల డాష్‌బోర్డ్","Parent Dashboard")+'</h1><p>'+name+'</p></div><button id="parentLogout" class="dmb-parent-logout">'+t("లాక్","Lock")+'</button></header><nav class="dmb-parent-nav">'+nav.map(([id,label,ico])=>'<button data-page="'+id+'" class="'+(page===id?"active":"")+'"><span>'+ico+'</span>'+label+'</button>').join("")+'</nav><main class="dmb-parent-main">'+content+'</main><button class="dmb-suri" id="parentSuri" aria-label="Suri help">S</button><div class="dmb-suri-panel" id="suriPanel" hidden><strong>'+t("నేను సూరిని. మీకు ఏ విషయంలో సహాయం కావాలి?","I’m Suri. What would you like help with?")+'</strong><div>'+nav.map(([id,label])=>'<button data-help="'+id+'">'+label+'</button>').join("")+'</div><p id="suriAnswer"></p></div></section>';
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page;render();});
    view.querySelectorAll("[data-child]").forEach(b=>b.onclick=()=>{child=children[Number(b.dataset.child)];page="home";render();});
    view.querySelector("#addChild")?.addEventListener("click",onAddChild);
    view.querySelector("#parentLogout").onclick=onLogout;
    const suri=view.querySelector("#parentSuri"),panel=view.querySelector("#suriPanel");
    suri.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)say(t("నమస్తే. మీకు ఏ విషయంలో సహాయం కావాలి?","Hello. What can I help you with?"));};
    view.querySelectorAll("[data-help]").forEach(b=>b.onclick=()=>{const answers={home:t("హోమ్‌లో మీ పిల్లల వివరాలు కనిపిస్తాయి.","Home shows your linked children."),attendance:t("హాజరు విభాగంలో పాఠశాల నమోదు చేసిన హాజరు వివరాలు కనిపిస్తాయి.","Attendance shows records entered by the school."),diary:t("ఈ-డైరీలో పాఠాలు, హోంవర్క్ మరియు తరగతి గమనికలు ఉంటాయి.","E-Diary contains lessons, homework and class notes."),notices:t("నోటీసు బోర్డులో పాఠశాల ప్రకటనలు చూడవచ్చు.","Notice Board contains school announcements."),leave:t("సెలవు దరఖాస్తు ప్రస్తుతం ప్రివ్యూ మాత్రమే.","Leave application is currently a preview.")};view.querySelector("#suriAnswer").textContent=answers[b.dataset.help];say(answers[b.dataset.help]);});
    view.querySelector("#parentLeave")?.addEventListener("submit",e=>{e.preventDefault();view.querySelector("#parentLeave .dmb-parent-empty").textContent=t("ఫారం సిద్ధంగా ఉంది. నిజమైన సమర్పణ తదుపరి దశలో అనుసంధానించబడుతుంది.","Form validated. Live submission will be connected in a later phase.");});
  };
  render();
}
