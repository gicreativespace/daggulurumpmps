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
  let page="home",childId="";
  const children=profile.linkedChildren||[];
  const selected=()=>children.find(c=>String(c.studentId)===childId)||children[0]||null;
  const nav=[
    ["attendance",t("హాజరు","Attendance"),"✓"],
    ["diary",t("ఈ-డైరీ","E-Diary"),"▤"],
    ["notices",t("నోటీసు బోర్డు","Notice Board"),"▣"],
    ["leave",t("సెలవు దరఖాస్తు","Apply Leave"),"✎"]
  ];
  const unavailable=(title,description)=>'<div class="dmb-parent-empty"><strong>'+title+'</strong><p>'+description+'</p></div>';
  const childHeader=c=>'<div class="dmb-parent-selected-child"><div><small>'+t("ఎంచుకున్న విద్యార్థి","SELECTED STUDENT")+'</small><h2>'+esc(c.studentName||t("విద్యార్థి","Student"))+'</h2><p>'+t("తరగతి","Class")+' '+esc(c.classLevel)+' · '+t("రోల్ నంబర్","Roll No.")+' '+esc(c.rollNumber)+'</p><span>'+t("Student ID","Student ID")+' · '+esc(c.studentId)+'</span></div><button type="button" class="secondary" id="changeChild">'+t("పిల్లలను మార్చండి","Change child")+'</button></div>';
  const dashboardTile=(key,icon,title,sub)=>'<button type="button" class="dmb-parent-student-tile" data-student-page="'+key+'"><span class="dmb-parent-student-tile-icon">'+icon+'</span><strong>'+title+'</strong><small>'+sub+'</small><em>'+t("వివరాలు చూడండి","View details")+' →</em></button>';
  const render=()=>{
    const name=esc(profile.parentName||t("తల్లిదండ్రులు","Parent")),c=selected();
    const isStudentPage=page!=="home";
    let content="";
    if(page==="home"){
      content='<div class="dmb-parent-welcome"><span>'+t("స్వాగతం","Welcome")+'</span><h2>'+name+'</h2><p>'+t("మీ పిల్లల పాఠశాల సమాచారాన్ని ఒక్కొక్కరిగా చూడండి.","Choose a child to open their complete school dashboard.")+'</p></div>'+
        (children.length?'<div class="dmb-parent-child-grid">'+children.map((item,i)=>'<button class="dmb-parent-child" data-child="'+i+'"><span class="dmb-parent-child-icon">✦</span><small>'+t("తరగతి","Class")+' '+esc(item.classLevel)+'</small><strong>'+esc(item.studentName)+'</strong><span>'+t("రోల్ నంబర్","Roll No.")+' '+esc(item.rollNumber)+'</span><em>'+t("విద్యార్థి డాష్‌బోర్డ్ తెరవండి","Open student dashboard")+' ↗</em></button>').join("")+'</div>':unavailable(t("ఇంకా పిల్లలను లింక్ చేయలేదు.","No linked children yet."),t("Student ID ద్వారా పిల్లలను జోడించండి.","Add a child using their Student ID.")))+
        '<button class="primary" id="addChild">'+t("+ మరో పిల్లలను జోడించండి","+ Add another child")+'</button>';
    } else if(!c){
      content=unavailable(t("విద్యార్థి ఎంపిక అవసరం","Select a student"),t("ముందుగా మీ పిల్లల జాబితా నుంచి విద్యార్థిని ఎంచుకోండి.","Choose a child from your linked-students list first."));
    } else if(page==="student"){
      content=childHeader(c)+'<section class="dmb-parent-card"><div class="dmb-parent-section-head"><h2>'+t("విద్యార్థి డాష్‌బోర్డ్","Student Dashboard")+'</h2><p>'+t("మీ పిల్లల తరగతి మరియు పాఠశాల కార్యకలాపాలు","Class and school activities for your child")+'</p></div><div class="dmb-parent-student-grid">'+
        dashboardTile("attendance","✓",t("హాజరు","Attendance"),t("రోజువారీ & నెలవారీ హాజరు","Daily and monthly attendance"))+
        dashboardTile("diary","▤",t("ఈ-డైరీ","E-Diary"),t("పాఠాలు, హోంవర్క్, సూచనలు","Lessons, homework and notes"))+
        dashboardTile("notices","▣",t("నోటీసు బోర్డు","Notice Board"),t("హెడ్మాస్టర్ ప్రకటనలు","Head Master announcements"))+
        dashboardTile("leave","✎",t("సెలవు దరఖాస్తు","Apply Leave"),t("సెలవు అభ్యర్థన & స్థితి","Leave request and status"))+
        '</div></section>';
    } else if(page==="attendance"){
      content=childHeader(c)+section(t("హాజరు వివరాలు","Attendance"),t("విద్యార్థి ID ఆధారంగా హాజరు","Attendance for this student"),unavailable(t("హాజరు రికార్డులు ఇంకా అనుసంధానించబడలేదు","Attendance records are not connected yet."),t("ఉపాధ్యాయుల హాజరు Firebase‌లో సేవ్ అయ్యే విధానం అందుబాటులోకి వచ్చిన తర్వాత ఇక్కడ రోజువారీ, నెలవారీ వివరాలు కనిపిస్తాయి.","Daily and monthly records will appear here once teacher attendance is saved to Firebase.")));
    } else if(page==="diary"){
      content=childHeader(c)+section(t("ఈ-డైరీ","E-Diary"),t("తరగతి "+c.classLevel+" · "+c.studentName,t("తరగతి "+c.classLevel+" · "+c.studentName,"Class "+c.classLevel+" · "+c.studentName)),unavailable(t("ఈ-డైరీ రికార్డులు ఇంకా అనుసంధానించబడలేదు","E-Diary records are not connected yet."),t("ఉపాధ్యాయులు నమోదు చేసే పాఠాలు, హోంవర్క్ మరియు గమనికలు ఇక్కడ కనిపిస్తాయి.","Teacher-posted lessons, homework and notes will appear here.")));
    } else if(page==="notices"){
      content=childHeader(c)+section(t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల మరియు తరగతి ప్రకటనలు","School and class announcements"),unavailable(t("ప్రస్తుతం నోటీసులు లేవు","Notices are not connected yet."),t("హెడ్మాస్టర్ ప్రచురించే Parent/All లేదా ఈ తరగతికి సంబంధించిన నోటీసులు ఇక్కడ కనిపిస్తాయి.","Parent/All notices and notices for this class will appear here once publishing is connected.")));
    } else if(page==="leave"){
      content=childHeader(c)+section(t("సెలవు దరఖాస్తు","Apply Leave"),t("ఎంచుకున్న విద్యార్థి తరఫున సెలవు అభ్యర్థన","Request leave for the selected student"),'<form class="dmb-parent-form" id="parentLeave"><label>'+t("విద్యార్థి","Student")+'<input value="'+esc(c.studentName)+' · Class '+esc(c.classLevel)+'" readonly></label><label>'+t("సెలవు రకం","Leave type")+'<select name="leaveType" required><option value="">'+t("ఎంచుకోండి","Choose")+'</option><option value="sick">'+t("అనారోగ్యం","Sick leave")+'</option><option value="personal">'+t("వ్యక్తిగతం","Personal")+'</option><option value="family">'+t("కుటుంబ కార్యక్రమం","Family function")+'</option><option value="other">'+t("ఇతర కారణం","Other")+'</option></select></label><label>'+t("ప్రారంభ తేదీ","From date")+'<input name="from" type="date" required></label><label>'+t("ముగింపు తేదీ","To date")+'<input name="to" type="date" required></label><label>'+t("కారణం","Reason")+'<textarea name="reason" maxlength="500" required></textarea></label><p class="dmb-parent-empty">'+t("గమనిక: Leave Request మరియు Head Master Approval Firebase‌లో ఇంకా లైవ్‌గా అనుసంధానించబడలేదు. ఈ ఫారం ప్రస్తుతం ప్రివ్యూ మాత్రమే; సమర్పణ జరగదు.","Note: Leave Request and Head Master Approval are not yet connected to Firebase. This form is preview-only and will not submit.")+'</p><button class="primary full" type="submit">'+t("దరఖాస్తును తనిఖీ చేయండి","Validate application")+'</button><div id="leaveMessage" aria-live="polite"></div></form>');
    }
    view.innerHTML='<section class="dmb-parent-dashboard"><header class="dmb-parent-dashboard-head"><div><span>DIGITAL MANA BADI</span><h1>'+t("తల్లిదండ్రుల డాష్‌బోర్డ్","Parent Dashboard")+'</h1><p>'+name+'</p></div><button id="parentLogout" class="dmb-parent-logout">'+t("లాక్","Lock")+'</button></header>'+
      '<nav class="dmb-parent-nav">'+(isStudentPage?'<button data-page="home"><span>⌂</span>'+t("పిల్లలు","Children")+'</button>':'<button data-page="home" class="active"><span>⌂</span>'+t("హోమ్","Home")+'</button>')+
      (isStudentPage?nav.map(([id,label,ico])=>'<button data-page="'+id+'" class="'+(page===id?"active":"")+'"><span>'+ico+'</span>'+label+'</button>').join(""):"")+
      '</nav><main class="dmb-parent-main">'+content+'</main><button class="dmb-suri" id="parentSuri" aria-label="Suri help">S</button><div class="dmb-suri-panel" id="suriPanel" hidden><strong>'+t("నేను సూరిని. మీకు ఏ విషయంలో సహాయం కావాలి?","I’m Suri. What would you like help with?")+'</strong><div>'+[['home',t("పిల్లలు","Children")],...nav.map(([id,label])=>[id,label])].map(([id,label])=>'<button data-help="'+id+'">'+label+'</button>').join("")+'</div><p id="suriAnswer"></p></div></section>';
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page==="home"?"home":b.dataset.page;render();});
    view.querySelectorAll("[data-child]").forEach(b=>b.onclick=()=>{childId=String(children[Number(b.dataset.child)]?.studentId||"");page="student";render();});
    view.querySelectorAll("[data-student-page]").forEach(b=>b.onclick=()=>{page=b.dataset.studentPage;render();});
    view.querySelector("#changeChild")?.addEventListener("click",()=>{page="home";render();});
    view.querySelector("#addChild")?.addEventListener("click",onAddChild);
    view.querySelector("#parentLogout").onclick=onLogout;
    const suri=view.querySelector("#parentSuri"),panel=view.querySelector("#suriPanel");
    suri.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)say(t("నమస్తే. మీకు ఏ విషయంలో సహాయం కావాలి?","Hello. What can I help with?"));};
    const answers={home:t("పిల్లల జాబితా నుంచి విద్యార్థిని ఎంచుకోండి.","Choose a student from the children list."),attendance:t("ఎంచుకున్న విద్యార్థి హాజరు ఇక్కడ కనిపిస్తుంది.","Selected student's attendance appears here."),diary:t("ఎంచుకున్న విద్యార్థి తరగతి డైరీ ఇక్కడ కనిపిస్తుంది.","The selected student's class diary appears here."),notices:t("హెడ్మాస్టర్ నోటీసులు ఇక్కడ కనిపిస్తాయి.","Head Master notices appear here."),leave:t("ఎంచుకున్న విద్యార్థి తరఫున సెలవు దరఖాస్తు చేయవచ్చు.","Apply for leave for the selected student.")};
    view.querySelectorAll("[data-help]").forEach(b=>b.onclick=()=>{const answer=answers[b.dataset.help];view.querySelector("#suriAnswer").textContent=answer;say(answer);});
    view.querySelector("#parentLeave")?.addEventListener("submit",e=>{
      e.preventDefault();const f=e.currentTarget,from=f.elements.from.value,to=f.elements.to.value,msg=view.querySelector("#leaveMessage");
      if(to<from){msg.textContent=t("ముగింపు తేదీ ప్రారంభ తేదీ కంటే ముందుగా ఉండకూడదు.","End date cannot be earlier than start date.");return;}
      msg.textContent=t("ఫారం తనిఖీ పూర్తయింది. Firebase సమర్పణ ఇంకా ప్రారంభం కాలేదు; ఏ డేటా సేవ్ కాలేదు.","Form validated. Firebase submission is not enabled yet; nothing was saved.");
    });
  };
  render();
}
