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
  const children=Array.isArray(profile.linkedChildren)?profile.linkedChildren:[];
  const parentUid=String(profile.parentUid||parentAuth.currentUser?.uid||"");
  const activeKey="dmb-parent-active-child-v1:"+parentUid;
  const childKey=c=>String(c?.studentId||c?.id||"");
  let savedChild="";
  try{savedChild=localStorage.getItem(activeKey)||"";}catch{}
  let child=children.find(c=>childKey(c)===savedChild)||children[0]||null;
  let page="home";
  let switchOpen=false;
  const nav=[
    ["home",t("హోమ్","Home"),"⌂"],
    ["attendance",t("హాజరు","Attendance"),"✓"],
    ["diary",t("ఈ-డైరీ","E-Diary"),"▤"],
    ["notices",t("నోటీసు బోర్డు","Notice Board"),"▣"],
    ["leave",t("సెలవు దరఖాస్తు","Apply Leave"),"✎"]
  ];
  const persistChild=()=>{
    try{if(child)localStorage.setItem(activeKey,childKey(child));else localStorage.removeItem(activeKey);}catch{}
  };
  const childLabel=c=>c?esc(c.studentName||t("విద్యార్థి","Student")):"";
  const childMeta=c=>c?[t("తరగతి","Class")+" "+esc(c.classLevel??"—")+" · "+t("రోల్ నంబర్","Roll No.")+" "+esc(c.rollNumber??"—")]: "";
  const contextBar=()=>{
    if(!child)return "";
    const action=children.length>1
      ? '<button type="button" class="dmb-parent-switch-button" id="toggleChildSwitch" aria-expanded="'+(switchOpen?'true':'false')+'">'+t("⇄ పిల్లలను మార్చండి","⇄ Switch Child")+'</button>'
      : '<button type="button" class="dmb-parent-switch-button" id="addChildFromProfile">'+t("+ మరో పిల్లవాడిని జోడించండి","+ Add Child")+'</button>';
    const picker=children.length>1&&switchOpen?'<label class="dmb-parent-switch-control"><span>'+t("పిల్లవాడిని ఎంచుకోండి","Choose a child")+'</span><select id="parentChildSwitch" aria-label="'+t("పిల్లవాడిని ఎంచుకోండి","Choose a child")+'">'+children.map(c=>'<option value="'+esc(childKey(c))+'" '+(childKey(c)===childKey(child)?"selected":"")+'>'+esc(c.studentName||c.studentId)+'</option>').join("")+'</select></label>':'';
    return '<div class="dmb-parent-childbar"><div class="dmb-parent-child-avatar" aria-hidden="true">✦</div><div class="dmb-parent-child-info"><small>'+t("ప్రస్తుతం ఎంచుకున్న విద్యార్థి","CURRENTLY VIEWING")+'</small><strong>'+childLabel(child)+'</strong><span>'+childMeta(child)+'</span></div><div class="dmb-parent-child-actions">'+action+picker+'</div></div>';
  };
  const serviceCard=(id,icon,title,description)=>'<button type="button" class="dmb-parent-service" data-page="'+id+'"><span class="dmb-parent-service-icon">'+icon+'</span><span><strong>'+title+'</strong><small>'+description+'</small></span><b aria-hidden="true">›</b></button>';
  const render=()=>{
    const name=esc(profile.parentName||t("తల్లిదండ్రులు","Parent"));
    const hour=new Date().getHours();
    const greeting=hour>=5&&hour<12?t("శుభోదయం","Good morning"):hour>=12&&hour<16?t("శుభ మధ్యాహ్నం","Good afternoon"):hour>=16&&hour<21?t("శుభ సాయంత్రం","Good evening"):t("శుభరాత్రి","Good night");
    const greetingIcon=hour>=5&&hour<12?"☀️":hour>=12&&hour<16?"🌤️":hour>=16&&hour<21?"🌇":"🌙";
    const selected=child;
    const safeSelectedName=esc(selected?.studentName||t("విద్యార్థి","Student"));
    let content="";
    if(!children.length){
      content='<section class="dmb-parent-empty-state"><span>✦</span><h2>'+t("మీ పిల్లలను జోడించండి","Add your child")+'</h2><p>'+t("విద్యార్థిని లింక్ చేసిన తర్వాత వారి పాఠశాల వివరాలు ఇక్కడ కనిపిస్తాయి.","After linking a student, their school information will appear here.")+'</p><button class="primary" id="addChild">'+t("+ పిల్లలను జోడించండి","+ Add a child")+'</button></section>';
    }else if(page==="home"){
      content='<section class="dmb-parent-welcome"><span>'+greeting+' '+greetingIcon+'</span><h2>'+name+'</h2><p>'+t("మీ పిల్లల విద్యా ప్రయాణానికి స్వాగతం.","Welcome to your child’s learning journey.")+'</p></section><section class="dmb-parent-overview"><div class="dmb-parent-overview-heading"><div><small>'+t("విద్యార్థి ప్రొఫైల్","STUDENT PROFILE")+'</small><h2>'+childLabel(selected)+'</h2><p>'+childMeta(selected)+'</p></div><span class="dmb-parent-student-mark">✦</span></div><div class="dmb-parent-idline"><span>'+t("Student ID","Student ID")+'</span><strong>'+esc(selected.studentId||selected.id||"—")+'</strong></div></section>'+contextBar()+'<div class="dmb-parent-services-heading"><div><h2>'+t("పాఠశాల సేవలు","School Services")+'</h2><p>'+t("మీ పిల్లల వివరాలను చూడటానికి ఎంచుకోండి","Choose a service to view your child’s details")+'</p></div></div><div class="dmb-parent-services">'+serviceCard("attendance","✓",t("హాజరు","Attendance"),t("రోజువారీ హాజరు వివరాలు","Daily attendance"))+serviceCard("diary","▤",t("ఈ-డైరీ","E-Diary"),t("పాఠాలు, హోంవర్క్","Lessons and homework"))+serviceCard("notices","▣",t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు","School announcements"))+serviceCard("leave","✎",t("సెలవు దరఖాస్తు","Apply Leave"),t("సెలవు అభ్యర్థన వివరాలు","Leave requests"))+'</div>';
    }else if(page==="attendance"){
      content=section(t("హాజరు వివరాలు","Attendance"),t("విద్యార్థి హాజరు సమాచారం","Attendance · "+safeSelectedName),'<div class="dmb-parent-empty">'+t("హాజరు నమోదు అందుబాటులోకి వచ్చిన తర్వాత ఇక్కడ చూపబడుతుంది.","Attendance will appear here when the school enables attendance records.")+'</div>');
    }else if(page==="diary"){
      content=section(t("ఈ-డైరీ","E-Diary"),t("తరగతి పాఠాలు మరియు హోంవర్క్","Lessons and homework · "+safeSelectedName),'<div class="dmb-parent-empty">'+t("ఉపాధ్యాయులు నమోదు చేసిన డైరీ ఇక్కడ కనిపిస్తుంది.","Teacher-posted diary entries will appear here.")+'</div>');
    }else if(page==="notices"){
      content=section(t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు","School announcements · "+safeSelectedName),'<div class="dmb-parent-empty">'+t("పాఠశాల నోటీసులు ఇక్కడ కనిపిస్తాయి.","School notices will appear here.")+'</div>');
    }else{
      content=section(t("సెలవు దరఖాస్తు","Apply Leave"),t("పిల్లల తరఫున సెలవు అభ్యర్థన","Request leave · "+safeSelectedName),'<form class="dmb-parent-form" id="parentLeave"><div class="dmb-parent-selected-child"><small>'+t("ఎంచుకున్న విద్యార్థి","SELECTED STUDENT")+'</small><strong>'+childLabel(selected)+'</strong><span>'+childMeta(selected)+'</span></div><input type="hidden" name="child" value="'+esc(selected?.studentId||selected?.id||"")+'"><label>'+t("ప్రారంభ తేదీ","From date")+'<input name="from" type="date" required></label><label>'+t("ముగింపు తేదీ","To date")+'<input name="to" type="date" required></label><label>'+t("కారణం","Reason")+'<textarea name="reason" required maxlength="500"></textarea></label><p class="dmb-parent-empty">'+t("ఇది ప్రస్తుతం ఫారం ప్రివ్యూ మాత్రమే; పాఠశాలకు ఇంకా పంపబడదు.","This form is a preview; it is not yet submitted to the school.")+'</p><button class="primary full" type="submit">'+t("దరఖాస్తును సమీక్షించండి","Review application")+'</button></form>');
    }
    view.innerHTML='<section class="dmb-parent-dashboard"><header class="dmb-parent-dashboard-head"><div><span>DIGITAL MANA BADI · PARENT</span><h1>'+t("తల్లిదండ్రుల డాష్‌బోర్డ్","Parent Dashboard")+'</h1><p>'+name+'</p></div><button id="parentLogout" class="dmb-parent-logout" type="button">'+t("లాక్","Lock")+'</button></header><main class="dmb-parent-main">'+(page!=="home"&&children.length?'<button type="button" class="dmb-parent-back-home" id="parentBackHome">← '+t("హోమ్‌కు తిరిగి వెళ్లండి","Back to Home")+'</button>'+contextBar():"")+content+'</main><button class="dmb-suri" id="parentSuri" aria-label="Suri help" type="button">S</button><div class="dmb-suri-panel" id="suriPanel" hidden><strong>'+t("నేను సూరిని. మీకు ఏ విషయంలో సహాయం కావాలి?","I’m Suri. What would you like help with?")+'</strong><div>'+nav.map(([id,label])=>'<button type="button" data-help="'+id+'">'+label+'</button>').join("")+'</div><p id="suriAnswer"></p></div></section>';
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page;render();});
    view.querySelector("#toggleChildSwitch")?.addEventListener("click",()=>{switchOpen=!switchOpen;render();});
    const switcher=view.querySelector("#parentChildSwitch");
    if(switcher)switcher.onchange=()=>{const next=children.find(c=>childKey(c)===switcher.value);if(!next)return;child=next;persistChild();switchOpen=false;page="home";render();};
    view.querySelector("#addChildFromProfile")?.addEventListener("click",onAddChild);
    view.querySelector("#parentBackHome")?.addEventListener("click",()=>{page="home";switchOpen=false;render();});
    view.querySelector("#addChild")?.addEventListener("click",onAddChild);
    view.querySelector("#parentLogout").onclick=onLogout;
    const suri=view.querySelector("#parentSuri"),panel=view.querySelector("#suriPanel");
    suri.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)say(t("నమస్తే. మీకు ఏ విషయంలో సహాయం కావాలి?","Hello. What can I help you with?"));};
    view.querySelectorAll("[data-help]").forEach(b=>b.onclick=()=>{const answers={home:t("హోమ్‌లో ప్రస్తుతం ఎంచుకున్న పిల్లల వివరాలు కనిపిస్తాయి.","Home shows the currently selected child."),attendance:t("హాజరు విభాగంలో ఎంచుకున్న పిల్లవాడి పాఠశాల హాజరు వివరాలు కనిపిస్తాయి.","Attendance is shown for the selected child."),diary:t("ఈ-డైరీలో ఎంచుకున్న పిల్లవాడి పాఠాలు, హోంవర్క్ ఉంటాయి.","E-Diary contains the selected child’s lessons and homework."),notices:t("నోటీసు బోర్డులో మీ పిల్లలకు సంబంధించిన పాఠశాల ప్రకటనలు చూడవచ్చు.","Notice Board contains school announcements for your child."),leave:t("సెలవు దరఖాస్తు ప్రస్తుతం ప్రివ్యూ మాత్రమే.","Leave application is currently a preview.")};view.querySelector("#suriAnswer").textContent=answers[b.dataset.help];say(answers[b.dataset.help]);});
    view.querySelector("#parentLeave")?.addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;const from=form.elements.from.value,to=form.elements.to.value;if(to<from){form.querySelector(".dmb-parent-empty").textContent=t("ముగింపు తేదీ ప్రారంభ తేదీ కంటే ముందుగా ఉండకూడదు.","End date cannot be earlier than start date.");return;}form.querySelector(".dmb-parent-empty").textContent=t("ఫారం ధృవీకరించబడింది. నిజమైన సమర్పణ ఇంకా అనుసంధానించబడలేదు; ఏ డేటా సేవ్ కాలేదు.","Form validated. Live submission is not connected yet; nothing was saved.");});
  };
  persistChild();
  render();
}
