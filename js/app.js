import { showTributeSplash } from "./shared/tribute-splash.js";
import { showTributeIntroduction } from "./shared/tribute-intro.js";
import { mountLettersPractice } from "./modules/letters-practice.js";
import { mountRoleDashboard, updateMountedRoleDashboardLanguage } from "./modules/role-dashboards.js";
import { mountStudentImport } from "./modules/student-import.js";
import { mountParentRegistration, mountParentDashboard, getParentProfile, getCachedParentProfile, verifyParentStudentPin } from "./modules/parent-portal.js";
import { APP_CONFIG } from "../config/school-config.js";
import { auth, db, parentAuth, createTeacherAuthAccount } from "./firebase-client.js";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, linkWithCredential, EmailAuthProvider, signOut, onAuthStateChanged, updatePassword } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { doc, getDoc, getDocs, setDoc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, runTransaction } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";


const view = document.querySelector("#view");
const t = (te, en) => language === "te" ? te : en;
let language = localStorage.getItem("dmb-language") || "te";
let currentRole = "";
let currentUser = null;
let teacherLoginId = "";
let activeScreenRenderer = null;

// A device-local convenience lock. Account authentication remains with Firebase.
const APP_PIN_KEY = "dmb-device-app-pin-v1";
let authFlowInProgress = false;
let appPinUnlocked = false;
let authStateResolved = false;
let splashReady = false;

const PAGE_STATE_KEY = "dmb-current-page-v1";
const PIN_SESSION_KEY = "dmb-app-pin-session-v1";
function rememberPage(page, data={}) {
  try { sessionStorage.setItem(PAGE_STATE_KEY,JSON.stringify({page,data})); } catch {}
}
function readPage() {
  try { return JSON.parse(sessionStorage.getItem(PAGE_STATE_KEY)||"null"); } catch { return null; }
}
function activeAuthUser() { return currentRole === "parent" ? parentAuth.currentUser : currentUser; }
function activeAuthUid() { return activeAuthUser()?.uid || ""; }
function appPinStorageKey() { const uid=activeAuthUid(); return uid ? APP_PIN_KEY+":"+uid : APP_PIN_KEY; }
function parentStudentVerifiedKey(){const uid=parentAuth.currentUser?.uid;return uid?"dmb-parent-student-verified-v1:"+uid:"";}
function hasParentStudentVerification(){try{const key=parentStudentVerifiedKey();return !!key&&localStorage.getItem(key)==="1";}catch{return false;}}
function markParentStudentVerified(){try{const key=parentStudentVerifiedKey();if(key)localStorage.setItem(key,"1");}catch{}}

function teacherMobileForUser(user=currentUser) { const email=String(user?.email||""); return email.endsWith("@teachers.digitalmanabadi.app") ? email.split("@")[0] : ""; }
function makeTeacherEmail(mobile) { return String(mobile) + "@teachers.digitalmanabadi.app"; }
function makeTeacherPassword(mobile,pin) { return "DMB-TEACHER-" + String(mobile) + "-" + String(pin); }
function makeMasterPin(dob) { const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob||"")); if(!m) throw new Error("Enter a valid date of birth."); const pin=String(919720-Number(m[3]+m[2]+m[1].slice(-2))); if(!/^\d{6}$/.test(pin)) throw new Error("This date of birth cannot generate a valid 6-digit Master PIN."); return pin; }
async function hashStudentSecurityCode(code) { const saltBytes=crypto.getRandomValues(new Uint8Array(16)); const salt=btoa(String.fromCharCode(...saltBytes)); const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(salt+":"+code)); return {securityCodeSalt:salt,securityCodeHash:btoa(String.fromCharCode(...new Uint8Array(digest)))}; }

function markPinUnlocked() { appPinUnlocked=true; try{const uid=activeAuthUid();if(uid)sessionStorage.setItem(PIN_SESSION_KEY,uid);}catch{} }
function hasPinSession() { try{const uid=activeAuthUid();return !!uid && sessionStorage.getItem(PIN_SESSION_KEY)===uid;}catch{return false;} }
function clearPinSession(){try{sessionStorage.removeItem(PIN_SESSION_KEY);sessionStorage.removeItem(PAGE_STATE_KEY);}catch{}appPinUnlocked=false;}
async function restoreLastPage() {
  const saved=readPage();
  if(!saved || (!currentUser && !parentAuth.currentUser)) return renderWelcome();
  switch(saved.page) {
    case "welcome": return renderWelcome();
    case "headmaster-login": return renderHeadMasterLogin();
case "superadmin-dashboard": return renderSuperAdminDashboard();
    case "headmaster-dashboard": {
      const adminSnap=await getDoc(doc(db,"platformAdmins",currentUser.uid));
      const adminData=adminSnap.exists()?adminSnap.data():{};
      if(adminData.role!=="HEAD_MASTER"||adminData.status!=="active") return renderWelcome();
      return renderHeadMasterDashboard();
    }
    case "parent-dashboard": { const profile=await getParentProfile(); if(!profile.registered)return renderWelcome(); if(!hasParentStudentVerification())return renderParentStudentPinVerification(profile); return renderParentDashboard(profile); }
    case "teacher-dashboard": {
      const mobile=teacherMobileForUser();
      if(!mobile || mobile!==(saved.data.mobile||"")) return renderWelcome();
      return renderTeacherDashboard(mobile);
    }
    case "create-teacher": return renderCreateTeacher();
    case "create-class": return renderCreateClass([]);
    case "learning-headmaster": return renderLearningAndInspiration(renderHeadMasterDashboard,"");
    case "learning-teacher": {
      const mobile=teacherMobileForUser();
      if(!mobile || mobile!==(saved.data.mobile||"")) return renderWelcome();
      return renderLearningAndInspiration(()=>renderTeacherDashboard(mobile),mobile);
    }
    default: return renderWelcome();
  }
}


async function hashAppPin(pin, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2",salt:Uint8Array.from(atob(salt),ch=>ch.charCodeAt(0)),iterations:150000,hash:"SHA-256"},material,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function saveAppPin(pin) {
  if(!activeAuthUid()) throw new Error("Sign in before setting your App PIN.");
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = btoa(String.fromCharCode(...saltBytes));
  const hash = await hashAppPin(pin,salt);
  localStorage.setItem(appPinStorageKey(),JSON.stringify({salt,hash}));
}
function readStoredAppPin() {
  try {
    const key=appPinStorageKey();
    let raw=localStorage.getItem(key);
    if(!raw && activeAuthUid()){
      const legacy=localStorage.getItem(APP_PIN_KEY);
      if(legacy){localStorage.setItem(key,legacy);localStorage.removeItem(APP_PIN_KEY);raw=legacy;}
    }
    return JSON.parse(raw||"null");
  } catch { return null; }
}
function hasAppPin() {
  const value=readStoredAppPin();
  return !!(value&&value.salt&&value.hash);
}
async function verifyAppPin(pin) {
  try { const saved=readStoredAppPin(); return !!saved && await hashAppPin(pin,saved.salt)===saved.hash; }
  catch { return false; }
}
function renderParentStudentPinVerification(profile){
  activeScreenRenderer=()=>renderParentStudentPinVerification(profile);
  const children=profile.linkedChildren||[];
  const child=children.find(item=>item.securityCodeSalt&&item.securityCodeHash)||children.find(item=>item.classId==="class-"+Number(profile.verificationClassLevel)&&Number(item.rollNumber)===Number(profile.verificationRollNumber))||children[0]||{};
  shell("","",`<form class="form-card" id="parentStudentPinVerify">
    <h2>${t("మీ విద్యార్థి 6 అంకెల PIN ధృవీకరించండి","Verify your student's 6-digit PIN")}</h2>
    <p class="subtext">${t("ప్రధానోపాధ్యాయులు మీ Parent Linking అభ్యర్థనను ఆమోదించారు. విద్యార్థికి కేటాయించిన 6 అంకెల Security PIN నమోదు చేసి, తర్వాత మీ App Lock PIN ఏర్పాటు చేసుకోండి.","The Head Master has approved your Parent Linking request. Enter the student's 6-digit Security PIN, then set your own App Lock PIN.")}</p>
    <p class="notice">${t("తరగతి","Class")} ${escapeHtml(child.classLevel||"")} · ${t("రోల్ నంబర్","Roll Number")} ${escapeHtml(child.rollNumber||"")}</p>
    <div class="field"><label>${t("విద్యార్థి 6 అంకెల Security PIN","Student 6-digit Security PIN")}</label><input name="securityPin" type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" required autofocus></div>
    <button class="primary full" type="submit">${t("ధృవీకరించండి","Verify")}</button><div id="formMessage"></div>
  </form>`);
  view.querySelector("#parentStudentPinVerify").onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget,button=form.querySelector("button[type=submit]"),message=form.querySelector("#formMessage");
    button.disabled=true;
    try{
      const valid=await verifyParentStudentPin(profile,form.elements.securityPin.value);
      if(!valid)throw new Error(t("6 అంకెల PIN సరిపోలలేదు. మళ్లీ పరిశీలించండి.","The 6-digit PIN does not match. Please check and try again."));
      markParentStudentVerified();
      if(!hasAppPin())return renderAppPinSetup();
      return renderAppPinUnlock();
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message||t("ధృవీకరణ విఫలమైంది.","Verification failed."))+'</p>';button.disabled=false;form.elements.securityPin.value="";form.elements.securityPin.focus();}
  };
}
async function continueParentAfterApproval(profile){
  if(!hasParentStudentVerification())return renderParentStudentPinVerification(profile);
  if(!hasAppPin())return renderAppPinSetup();
  if(!appPinUnlocked)return renderAppPinUnlock();
  return renderParentDashboard(profile);
}
function renderAppPinSetup() {
  activeScreenRenderer=null;
  activeScreenRenderer=()=>renderAppPinSetup();
  shell("", "", `<form class="form-card" id="devicePinSetup"><h2>${t("ఫోన్ App PIN సెట్ చేయండి","Set Your Phone App PIN")}</h2><p class="subtext">${t("ఈ ఫోన్‌లో App తెరిచినప్పుడు అడిగే 4 అంకెల PIN సెట్ చేయండి.","Create a 4-digit PIN required whenever this app is opened on this phone.")}</p><div class="field"><label>${t("కొత్త 4 అంకెల PIN","New 4-digit PIN")}</label><input name="pin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="new-password" required></div><div class="field"><label>${t("PIN మళ్లీ నమోదు చేయండి","Confirm PIN")}</label><input name="confirm" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="new-password" required></div><button class="primary full" type="submit">${t("PIN సేవ్ చేయండి","Save App PIN")}</button><div id="formMessage"></div></form>`);
  view.querySelector("#devicePinSetup").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");
    if(f.pin.value!==f.confirm.value){f.querySelector("#formMessage").innerHTML='<p class="error">PINs do not match.</p>';return;}
    b.disabled=true;
    try{await saveAppPin(f.pin.value);markPinUnlocked();await openAuthenticatedRoleDashboard();}
    catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function resolveAppLockRole() {
  if(currentRole)return currentRole;
  if(parentAuth.currentUser?.uid){
    try { const parent=await getParentProfile(); if(parent.registered)return currentRole="parent"; } catch {}
  }
  if(!currentUser?.uid)return "";
  try {
    const adminSnap=await getDoc(doc(db,"platformAdmins",currentUser.uid));
    if(adminSnap.exists()){
      const role=adminSnap.data().role;
      if(role==="HEAD_MASTER")return currentRole="headmaster";
      if(role==="GI_SUPER_ADMIN")return currentRole="superadmin";
    }
  } catch {}
  try { const parent=await getParentProfile(); if(parent.registered)return currentRole="parent"; } catch {}
  const mobile=teacherMobileForUser();
  if(mobile){
    try { const teacherSnap=await getDoc(doc(db,"teachers",mobile)); if(teacherSnap.exists()&&teacherSnap.data().uid===currentUser.uid)return currentRole="teacher"; } catch {}
  }
  return currentRole;
}
function appLockTimeGreeting() {
  const hour=new Date().getHours();
  if(hour<12)return t("శుభోదయం!","Good morning!");
  if(hour<17)return t("శుభ మధ్యాహ్నం!","Good afternoon!");
  return t("శుభ సాయంత్రం!","Good evening!");
}
function appLockRoleQuotes(role) {
  const quotes={
    headmaster:[
      ["మంచి నాయకత్వం ఒక పాఠశాల భవిష్యత్తును నిర్మిస్తుంది.","Good leadership builds the future of a school."],
      ["ప్రతి విద్యార్థి ఎదుగుదలే పాఠశాల విజయానికి కొలమానం.","Every student's growth is a measure of a school's success."],
      ["స్ఫూర్తినిచ్చే నాయకత్వం మార్పుకు నాంది.","Inspiring leadership is the beginning of change."],
      ["కలిసి పనిచేసే బృందం గొప్ప లక్ష్యాలను చేరుకుంటుంది.","A united team can achieve great goals."],
      ["విద్యకు మంచి దిశ చూపితే సమాజానికి మంచి భవిష్యత్తు లభిస్తుంది.","Guiding education well gives society a brighter future."],
      ["ప్రతి మంచి నిర్ణయం ఒక విద్యార్థి జీవితాన్ని మెరుగుపరుస్తుంది.","Every good decision can improve a student's life."],
      ["పాఠశాల అభివృద్ధి అనేది నిరంతర ప్రయాణం.","School development is a continuous journey."]
    ],
    teacher:[
      ["ప్రతి చిన్న ప్రయత్నం గొప్ప మార్పుకు మొదటి అడుగు.","Every small effort is the first step towards a big change."],
      ["పిల్లలలోని ప్రతిభను గుర్తించడం నిజమైన బోధన.","Recognising every child's potential is true teaching."],
      ["నేర్చుకోవడం ఆపని వ్యక్తి ఎదగడం ఆపడు.","Those who never stop learning never stop growing."],
      ["మంచి మాట ఒక విద్యార్థి జీవితానికి దిశ చూపగలదు.","A kind word can guide a student's life."],
      ["జ్ఞానాన్ని పంచడం గొప్ప సేవ.","Sharing knowledge is a great service."],
      ["ఈ రోజు నేర్పిన విలువ రేపటి విజయానికి పునాది.","A value taught today is the foundation for tomorrow's success."],
      ["ప్రతి పిల్లవాడిలో ఒక ప్రత్యేకమైన వెలుగు ఉంటుంది.","There is a unique light in every child."]
    ],
    parent:[
      ["పిల్లల ప్రయత్నాన్ని అభినందించండి; వారి ఆత్మవిశ్వాసం పెరుగుతుంది.","Appreciate a child's effort and confidence will grow."],
      ["వినడం, ప్రోత్సహించడం పిల్లలకు గొప్ప బలం.","Listening and encouraging give children strength."],
      ["ప్రతి చిన్న పురోగతిని ఆనందంగా స్వాగతించండి.","Celebrate every little step of progress."],
      ["పిల్లలకు సమయం ఇవ్వడం ప్రేమకు అందమైన రూపం.","Giving children time is a beautiful form of care."],
      ["తప్పుల నుంచి నేర్చుకునే ధైర్యాన్ని పిల్లలకు ఇవ్వండి.","Give children the courage to learn from mistakes."],
      ["మీ ప్రోత్సాహం వారి కలలకు రెక్కలు ఇస్తుంది.","Your encouragement gives wings to their dreams."],
      ["కలిసి చదివే ప్రతి రోజు ఒక మంచి జ్ఞాపకం.","Every day of learning together becomes a good memory."]
    ],
    community:[
      ["విద్యకు తోడ్పడటం రేపటి తరాలకు తోడ్పడటమే.","Supporting education is supporting generations to come."],
      ["ఒక చిన్న సహాయం ఒక పెద్ద అవకాశంగా మారవచ్చు.","A small act of support can become a great opportunity."],
      ["మన బడి బలోపేతం అయితే మన సమాజం బలోపేతం అవుతుంది.","When our school grows stronger, our community grows stronger."],
      ["పంచుకున్న జ్ఞానం, చేసిన సహాయం చిరకాలం నిలుస్తాయి.","Shared knowledge and support leave a lasting impact."],
      ["ప్రతి చిన్న సహకారం పిల్లల కలలకు బలం.","Every contribution strengthens a child's dreams."],
      ["విద్యలో పెట్టిన నమ్మకం భవిష్యత్తులో వెలుగవుతుంది.","Belief in education becomes light in the future."],
      ["మనమంతా కలిస్తే ప్రతి పిల్లవాడికి మంచి అవకాశం కల్పించగలం.","Together, we can create better opportunities for every child."]
    ],
    superadmin:[
      ["సాంకేతికత విద్యను అందరికీ చేరువ చేయాలి.","Technology should make education accessible to everyone."],
      ["ప్రతి మెరుగుదల వెనుక ఒక మంచి లక్ష్యం ఉండాలి.","Every improvement should serve a meaningful goal."],
      ["సరళత, నాణ్యత, నిరంతర అభివృద్ధి మన దిశ.","Simplicity, quality and continuous improvement are our direction."],
      ["మంచి వ్యవస్థలు మంచి అవకాశాలను సృష్టిస్తాయి.","Good systems create better opportunities."],
      ["ప్రతి చిన్న మార్పు గొప్ప ప్రయోజనాన్ని అందించాలి.","Every small change should create meaningful value."],
      ["విద్యార్థుల అవసరాలే మన ఆవిష్కరణలకు దిశ.","Students' needs should guide our innovation."],
      ["కలిసి నిర్మిద్దాం, కలిసి ఎదుగుదాం.","Build together, grow together."]
    ]
  };
  const list=quotes[role]||quotes.teacher;
  return list[new Date().getDay()];
}
async function renderAppPinUnlock() {
  activeScreenRenderer=null; appPinUnlocked=false;
  const role=await resolveAppLockRole();
  const parentProfile=role==="parent"?getCachedParentProfile():null;
  const roleName=({
    headmaster:t("ప్రధానోపాధ్యాయులు","HEAD MASTER"),
    teacher:t("ఉపాధ్యాయులు","TEACHER"),
    parent:t("తల్లిదండ్రులు","PARENT"),
    community:t("పూర్వ విద్యార్థులు & ప్రోత్సాహకులు","ALUMNI & SPONSORS"),
    superadmin:"GI SUPER ADMIN"
  })[role]||t("సభ్యులు","MEMBER");
  const quote=appLockRoleQuotes(role);
  const schoolName=escapeHtml(APP_CONFIG.schoolName||"MPMP SCHOOL");
  const addressParts=String(APP_CONFIG.schoolAddress||"").split(",").map(part=>part.trim()).filter(Boolean);
  const village=addressParts[0]||"DAGGULURU";
  const region=addressParts.slice(1).join(", ");
  const dateTime=new Intl.DateTimeFormat(language==="te"?"te-IN":"en-IN",{
    day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true
  }).format(new Date());
  shell("", "", `
    <section class="dmb-app-lock" aria-label="Digital Mana Badi app lock">
      <aside class="dmb-lock-desktop-visual" aria-label="School identity">
        <img src="./assets/branding/school/school-building.jpg" alt="${t("పాఠశాల భవనం","School building")}">
        <div>
          <span>DIGITAL MANA BADI</span>
          <h1>MPMP SCHOOL</h1>
          <p>DAGGULURU · ANDHRA PRADESH</p>
          <strong>Learn · Inspire · Motivate</strong>
        </div>
      </aside>
      <div class="dmb-lock-switch-row">
        <span class="dmb-lock-overline"></span>
        <button type="button" class="dmb-lock-switch" id="switchRoleFromPin">${t("రోల్ మార్చండి","Switch Role")} <span aria-hidden="true">↗</span></button>
      </div>
      <header class="dmb-lock-heading">
        <span class="dmb-lock-greeting">${appLockTimeGreeting()}${parentProfile?.parentName?" · "+escapeHtml(parentProfile.parentName):""}</span>
        <h1 class="dmb-lock-role-title">${escapeHtml(roleName)}</h1>
        <h2>${schoolName}, ${escapeHtml(village)}</h2>
        <p class="dmb-lock-location">${escapeHtml(region)}</p>
        <p class="dmb-lock-tagline">Learn · Inspire · Motivate</p>
      </header>
      <div class="dmb-lock-school-photo"><img src="./assets/branding/school/school-building.jpg" alt="${t("పాఠశాల భవనం","School building")}" fetchpriority="high"></div>
      <section class="dmb-lock-inspiration" aria-label="Daily inspiration">
        <p class="dmb-lock-datetime">${escapeHtml(dateTime)}</p>
        <strong>${escapeHtml(t(quote[0],quote[1]))}</strong>
      </section>
      <form class="dmb-lock-form" id="devicePinUnlock">
        <h2>${t("App Lock","App Lock")}</h2>
        <p>${t("మీ 4 అంకెల PIN నమోదు చేయండి","Enter your 4-digit App PIN")}</p>
        <input name="pin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="current-password" aria-label="4-digit App PIN" required autofocus>
        <button class="primary full" type="submit">${t("యాప్ తెరవండి","Unlock App")}</button>
        <div id="formMessage"></div>
      </form>
    </section>`);
  view.querySelector("#switchRoleFromPin").onclick=()=>switchRoleSelection();
  view.querySelector("#devicePinUnlock").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;
    if(await verifyAppPin(f.pin.value)){markPinUnlocked();if(currentRole==="parent")return openAuthenticatedRoleDashboard();restoreLastPage();}
    else{f.querySelector("#formMessage").innerHTML='<p class="error">Incorrect App PIN. Try again.</p>';b.disabled=false;f.pin.value="";f.pin.focus();}
  };
  activeScreenRenderer=()=>renderAppPinUnlock();
}
async function openAuthenticatedRoleDashboard() {
  if(currentRole==="superadmin") return renderSuperAdminDashboard();
  if(currentRole==="headmaster") return renderHeadMasterDashboard();
  if(currentRole==="teacher") return renderTeacherDashboard(teacherMobileForUser());
  if(currentRole==="parent") { const profile=await getParentProfile(); if(!profile.registered)return renderParentRegistration(profile); return continueParentAfterApproval(profile); }
  if(currentRole==="community") return showMessage(t("పూర్వ విద్యార్థులు & ప్రోత్సాహకుల డాష్‌బోర్డ్ తదుపరి దశలో అందుబాటులోకి వస్తుంది.","Alumni & Sponsors dashboard will be available in a later phase."));
  return renderWelcome();
}
function makeParentLoginId(mobile){
  const normalized=String(mobile||"").replace(/\\D/g,"");
  if(!/^[6-9]\\d{9}$/.test(normalized))throw new Error(t("సరైన 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.","Enter a valid 10-digit mobile number."));
  return normalized+"@mpmpsdagguluru.app";
}
async function finishParentAccountAccess(){
  currentRole="parent";authFlowInProgress=false;
  const profile=await getParentProfile();
  if(profile.registered)return continueParentAfterApproval(profile);
  return renderParentRegistration(profile);
}
function renderParentAccountAccess(){
  activeScreenRenderer=()=>renderParentAccountAccess();
  let mode="create";
  shell("","",`<form class="form-card" id="parentAccountForm">
    <h2>${t("తల్లిదండ్రుల ఖాతా","Parent Account")}</h2>
    <p class="subtext">${t("మీ మొబైల్ నంబర్ నమోదు చేయండి. Login ID ఆటోమేటిక్‌గా తయారవుతుంది.","Enter your mobile number. Your Login ID is generated automatically.")}</p>
    <div class="field"><label>${t("మొబైల్ నంబర్","Mobile Number")}</label><input name="mobile" type="tel" inputmode="numeric" autocomplete="tel" maxlength="10" pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number" required></div>
    <div class="notice" id="parentLoginIdPreview" aria-live="polite">${t("Login ID ఇక్కడ కనిపిస్తుంది","Your Login ID will appear here")}</div>
    <div class="field"><label>${t("Account Password","Account Password")}</label><input name="password" type="password" minlength="6" autocomplete="new-password" required></div>
    <button class="primary full" type="submit" id="parentAccountSubmit">${t("కొత్త ఖాతా సృష్టించండి","Create Account")}</button>
    <button class="secondary full" type="button" id="parentAccountMode">${t("ఇప్పటికే ఖాతా ఉందా? లాగిన్ చేయండి","Already have an account? Log in")}</button>
    <button class="secondary full" type="button" id="parentAccountBack">${t("← వెనక్కి","← Back")}</button>
    <div id="formMessage" aria-live="polite"></div>
  </form>`);
  const form=view.querySelector("#parentAccountForm");
  const mobileInput=form.elements.mobile,preview=view.querySelector("#parentLoginIdPreview"),submit=view.querySelector("#parentAccountSubmit"),modeButton=view.querySelector("#parentAccountMode");
  mobileInput.addEventListener("input",()=>{
    const digits=mobileInput.value.replace(/\\D/g,"").slice(0,10);
    if(mobileInput.value!==digits)mobileInput.value=digits;
    preview.textContent=digits.length===10?makeParentLoginId(digits):t("10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి","Enter all 10 digits to preview your Login ID");
  });
  modeButton.onclick=()=>{
    mode=mode==="create"?"login":"create";
    submit.textContent=mode==="create"?t("కొత్త ఖాతా సృష్టించండి","Create Account"):t("లాగిన్ చేయండి","Log In");
    form.elements.password.autocomplete=mode==="create"?"new-password":"current-password";
    modeButton.textContent=mode==="create"?t("ఇప్పటికే ఖాతా ఉందా? లాగిన్ చేయండి","Already have an account? Log in"):t("కొత్త ఖాతా సృష్టించాలా?","Need to create an account?");
  };
  view.querySelector("#parentAccountBack").onclick=renderWelcome;
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=submit,message=view.querySelector("#formMessage");
    button.disabled=true;message.textContent="";
    try{
      const loginId=makeParentLoginId(mobileInput.value),password=form.elements.password.value;
      if(password.length<6)throw new Error(t("కనీసం 6 అక్షరాల Password ఇవ్వండి.","Password must contain at least 6 characters."));
      authFlowInProgress=true;
      if(mode==="create"){
        const credential=EmailAuthProvider.credential(loginId,password);
        if(parentAuth.currentUser?.isAnonymous){
          await linkWithCredential(parentAuth.currentUser,credential);
        }else if(parentAuth.currentUser?.email===loginId){
          throw new Error(t("ఈ ఖాతా ఇప్పటికే లాగిన్ అయింది.","This account is already signed in."));
        }else{
          await createUserWithEmailAndPassword(parentAuth,loginId,password);
        }
      }else{
        if(parentAuth.currentUser?.isAnonymous)await signOut(parentAuth);
        await signInWithEmailAndPassword(parentAuth,loginId,password);
      }
      await finishParentAccountAccess();
    }catch(error){
      authFlowInProgress=false;
      let detail=error?.message||"Parent account could not be opened.";
      if(error?.code==="auth/email-already-in-use")detail=t("ఈ మొబైల్ నంబర్‌తో ఖాతా ఇప్పటికే ఉంది. Login ఎంచుకోండి.","An account already exists for this mobile number. Choose Log In.");
      else if(error?.code==="auth/invalid-credential"||error?.code==="auth/wrong-password"||error?.code==="auth/user-not-found")detail=t("మొబైల్ నంబర్ లేదా Password సరిపోలలేదు.","Mobile number or password is incorrect.");
      else if(error?.code==="auth/weak-password")detail=t("బలమైన Password ఇవ్వండి (కనీసం 6 అక్షరాలు).","Choose a stronger password (at least 6 characters).");
      else if(error?.code==="auth/invalid-email")detail=t("Login ID ఫార్మాట్‌ను Firebase అంగీకరించలేదు. Firebase Authentication Email/Password provider settings పరిశీలించండి.","Firebase rejected this Login ID format. Check the Email/Password provider settings.");
      message.innerHTML='<p class="error">'+escapeHtml(detail)+'</p>';
      button.disabled=false;
    }
  };
}
async function startParentAccess(){
  try{
    if(parentAuth.currentUser&&!parentAuth.currentUser.isAnonymous)return finishParentAccountAccess();
    return renderParentAccountAccess();
  }catch(error){authFlowInProgress=false;showMessage(escapeHtml(error.message||"Parent account could not start."),"error");}
}
function renderParentRegistration(initialProfile=null){
  activeScreenRenderer=()=>renderParentRegistration(initialProfile);
  mountParentRegistration({view,initialProfile,onBack:renderWelcome,onComplete:async()=>{
    const profile=await getParentProfile();
    if(!profile.registered)return renderParentRegistration(profile);
    return continueParentAfterApproval(profile);
  }});
}
function renderParentDashboard(profile){
  activeScreenRenderer=()=>renderParentDashboard(profile);
  rememberPage("parent-dashboard");
  mountParentDashboard({view,profile,onLogout:lockCurrentRole,onAddChild:renderParentRegistration});
}
async function switchRoleSelection() {
  if(currentRole==="parent"){clearPinSession();currentRole="";teacherLoginId="";renderWelcome();return;}
  // Suppress auth-state routing while deliberately leaving the current role.
  authFlowInProgress=true;
  try {
    if(auth.currentUser) await signOut(auth);
  } catch(error) {
    authFlowInProgress=false;
    showMessage(escapeHtml(error.message),"error");
    return;
  }
  currentUser=null;
  currentRole="";
  teacherLoginId="";
  clearPinSession();
  authFlowInProgress=false;
  renderWelcome();
}
function lockCurrentRole() {
  try { sessionStorage.removeItem(PIN_SESSION_KEY); } catch {}
  appPinUnlocked=false;
  renderAppPinUnlock();
}
async function openSelectedRole(role) {
  if(currentUser?.isAnonymous&&role!=="parent"){
    authFlowInProgress=true;try{await signOut(auth);}catch{}currentUser=null;currentRole="";authFlowInProgress=false;
  }
  if(!currentUser) {
    if(role==="headmaster")return renderHeadMasterLogin();
    if(role==="teacher")return renderTeacherLogin();
    if(role==="parent")return startParentAccess();
    return;
  }
  try {
    if(role==="headmaster"){
      const snap=await getDoc(doc(db,"platformAdmins",currentUser.uid));
      const data=snap.exists()?snap.data():{};
      if(data.role!=="HEAD_MASTER"||data.status!=="active")throw new Error("This signed-in account is not an active Head Master.");
      return renderHeadMasterDashboard();
    }
    if(role==="teacher"){
      const mobile=teacherMobileForUser();
      if(!mobile)throw new Error("This signed-in account is not a Teacher account.");
      return renderTeacherDashboard(mobile);
    }
    if(role==="parent")return startParentAccess();
  } catch(error){showMessage(escapeHtml(error.message),"error");}
}


function updateHeaderControls() {
  const languageButton = document.querySelector("#languageToggle");
  const themeButton = document.querySelector("#themeToggle");
  languageButton.textContent = language === "te" ? "తెలుగు" : "EN";
  languageButton.setAttribute("aria-label", language === "te" ? "Switch to English" : "Switch to Telugu");
  languageButton.title = language === "te" ? "English" : "తెలుగు";
  const dark = document.documentElement.dataset.theme === "dark";
  themeButton.innerHTML = '<span aria-hidden="true">'+(dark ? "☀" : "☾")+'</span>';
  themeButton.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to soft green theme");
  themeButton.title = dark ? "Light theme" : "Soft green theme";
}
document.documentElement.dataset.theme = localStorage.getItem("dmb-theme") === "dark" ? "dark" : "light";
document.querySelector("#languageToggle").addEventListener("click", () => {
  language = language === "te" ? "en" : "te";
  localStorage.setItem("dmb-language", language);
  updateHeaderControls();
  if (activeScreenRenderer) activeScreenRenderer();
  else if (currentUser && !appPinUnlocked && hasAppPin()) renderAppPinUnlock();
  else renderWelcome();
  updateMountedRoleDashboardLanguage(language);
  updateContactPopupLanguage();
});
document.querySelector("#themeToggle").addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem("dmb-theme", nextTheme);
  updateHeaderControls();
});
updateHeaderControls();
document.querySelector("#homeLink").addEventListener("click", e => { e.preventDefault(); if(currentUser) switchRoleSelection(); else renderWelcome(); });

function shell(title, subtitle, body) {
  view.innerHTML = body;
}
function renderWelcome() {
  rememberPage("welcome");
  activeScreenRenderer = null;
  currentRole = "";
  const schoolName = escapeHtml(APP_CONFIG.schoolName || "");
  const schoolLocation = escapeHtml((APP_CONFIG.schoolAddress || "").replace(",", " ·"));
  const roleCard = (role, titleTe, titleEn, image, alt, tone) => `
    <button type="button" class="role-card role-tile role-${tone}" data-role="${role}" aria-label="${escapeHtml(t(titleTe,titleEn))}">
      <img class="role-photo" src="./assets/branding/roles/${image}" alt="${escapeHtml(alt)}" loading="eager" decoding="async">
      <span class="role-shade" aria-hidden="true"></span>
      <span class="role-copy"><strong class="role-title">${escapeHtml(t(titleTe,titleEn))}</strong></span>
      <span class="role-arrow" aria-hidden="true">↗</span>
    </button>`;
  shell("", "", `
    <section class="welcome-panel" aria-label="Digital Mana Badi welcome">
      <h2 class="welcome-intro">${t("స్వాగతం","Welcome to")}</h2>
      <div class="welcome-honourees-block">
        <p class="welcome-honourees-intro">${t("పశ్చిమ గోదావరి జిల్లాకు చెందిన ప్రముఖ విద్యాదాతలు, సంఘసేవకులు","Renowned philanthropists and social workers from West Godavari district")}</p>
        <p class="welcome-honourees-context">${t("మన జిల్లాలో విద్యాభివృద్ధికి మార్గదర్శకులు అయిన","Who guided the educational development of our district")}</p>
        <button type="button" class="welcome-honourees-launch" data-open-tribute aria-label="${t("మహనీయుల జీవిత కథలు చదవండి","Read the lives of our educational visionaries")}">
          <span class="welcome-honourees" aria-label="B. V. Raju, C. V. P. Murthy Raju and D. N. Raju">
            <h2>${t("శ్రీ బి.వి. రాజు","Sri B. V. Raju")}</h2>
            <h2>${t("శ్రీ సి.వి.పి. మూర్తి రాజు","Sri C. V. P. Murthy Raju")}</h2>
            <h2>${t("శ్రీ దంతులూరి నారాయణ రాజు","Sri Dantuluri Narayana Raju")}</h2>
          </span>
          <span class="welcome-honourees-action">${t("వారి జీవిత కథలు చదవండి","Read their life stories")} <span aria-hidden="true">↗</span></span>
        </button>
      </div>
      <div class="welcome-divider" aria-hidden="true"></div>
      <h1>${t("డిజిటల్ మన బడి","DIGITAL MANA BADI")}</h1>
      <div class="welcome-school"><strong>${schoolName}</strong><span>${schoolLocation}</span></div>
      <p class="welcome-motto">${t("మన బడి · మన బాధ్యత… మన భవిష్యత్తు!","Our School · Our Responsibility… Our Future!")}</p>
      <p class="role-prompt">${t("మీ పాత్రను ఎంచుకోండి","SELECT YOUR ROLE")}</p>
    </section>
    <section class="role-stack" aria-label="Select your role">
      ${roleCard("headmaster","ప్రధానోపాధ్యాయులు","Head Master","sarvepalli-radhakrishnan.webp","Dr. Sarvepalli Radhakrishnan","green")}
      ${roleCard("teacher","ఉపాధ్యాయులు","Teachers","savitribai-phule.webp","Savitribai Phule","gold")}
      ${roleCard("parent","తల్లిదండ్రులు","Parent","apj-abdul-kalam-family.webp","A. P. J. Abdul Kalam family values","blue")}
      ${roleCard("community","పూర్వ విద్యార్థులు & ప్రోత్సాహకులు","Alumni & Sponsors","indian-philanthropists.webp","Indian philanthropists supporting education","green")}
      <div class="role-theme-strip" aria-label="Leadership, Education, Inspiration and Community"><span>LEADERSHIP</span><span>EDUCATION</span><span>INSPIRATION</span><span>COMMUNITY</span></div>
    </section>`);
  view.querySelector("[data-open-tribute]")?.addEventListener("click", () => {
    showTributeIntroduction(() => {
      document.body.classList.remove("tribute-intro-active");
    });
  });
  view.querySelectorAll("[data-role]").forEach(button => button.addEventListener("click", () => {
    const role = button.dataset.role;
    if (role === "community") return showMessage(t("ఈ విభాగం తదుపరి దశలో అందుబాటులోకి వస్తుంది.","This section will be available in a later phase."));
    currentRole = role;
    return openSelectedRole(role);
  }));
}

function showMessage(message, kind="notice") {
  const old = view.querySelector(".notice,.error,.success");
  if (old) old.remove();
  const p = document.createElement("p"); p.className = kind; p.textContent = message;
  view.prepend(p);
}
function renderHeadMasterLogin() { rememberPage("headmaster-login"); renderAdminLogin("HEAD_MASTER"); }
function renderSuperAdminLogin() { renderAdminLogin("GI_SUPER_ADMIN"); }
function renderAdminLogin(expectedRole) {
  activeScreenRenderer=()=>renderAdminLogin(expectedRole);
  const isSuper=expectedRole==="GI_SUPER_ADMIN";
  const heading=isSuper?t("GI సూపర్ అడ్మిన్ లాగిన్","GI Super Admin Login"):t("ప్రధానోపాధ్యాయుల లాగిన్","Head Master Login");
  const subtitle=isSuper?t("GI Education నిర్వాహక ఖాతాతో లాగిన్ అవ్వండి","Sign in with your GI Super Admin account"):t("మీ పాఠశాల నిర్వాహక ఖాతాతో లాగిన్ అవ్వండి","Sign in with your school administrator account");
  shell("", "", `
    <section class="role-login-layout login-unified" data-role="${isSuper?"superadmin":"hm"}" aria-label="${heading}">
      <aside class="role-login-visual login-desktop-visual" aria-label="School identity">
        <img src="./assets/branding/school/school-building.jpg" alt="MPMP School, Dagguluru">
        <div class="login-visual-copy">
          <span class="login-visual-kicker">DIGITAL MANA BADI</span>
          <h1>MPMP SCHOOL</h1>
          <p>DAGGULURU · ANDHRA PRADESH</p>
          <strong>Learn · Inspire · Motivate</strong>
        </div>
      </aside>
      <div class="role-login-panel">
        <div class="role-login-panel-heading">
          <div class="login-hero-image-frame"><img class="login-hero-image login-hero-image--school" src="./assets/branding/school/school-building.jpg" alt="MPMP School, Dagguluru"></div>
          <p class="login-role-greeting">${appLockTimeGreeting()} · ${isSuper?t("GI సూపర్ అడ్మిన్","GI SUPER ADMIN"):t("ప్రధానోపాధ్యాయులు","HEAD MASTER")}</p>
          <p class="login-role-quote">${t("విద్యతో ఎదుగుదాం… బాధ్యతతో ముందుకు సాగుదాం.","Learning with purpose, leading with responsibility.")}</p>
          <h2>${heading}</h2>
          <p class="subtext">${subtitle}</p>
        </div>
        <button class="back" id="back">← ${t("వెనక్కి","Back")}</button>
        <form class="form-card" id="adminLogin">
          <div class="field"><label>${t("ఇమెయిల్","Email")}</label><input name="email" type="email" autocomplete="username" required></div>
          <div class="field"><label>${t("పాస్‌వర్డ్","Password")}</label><input name="password" type="password" autocomplete="current-password" required></div>
          <button class="primary full role-login-submit" type="submit">${t("లాగిన్","Sign in")}</button><div id="formMessage"></div>
        </form>
      </div>
    </section>`);
  view.querySelector("#back").onclick=renderWelcome;
  view.querySelector("#adminLogin").addEventListener("submit",async e=>{
    e.preventDefault();const form=e.currentTarget;const button=form.querySelector("button[type=submit]");button.disabled=true;
    try{
      authFlowInProgress=true;
      const credential=await signInWithEmailAndPassword(auth,form.elements.email.value.trim(),form.elements.password.value);
      const snap=await getDoc(doc(db,"platformAdmins",credential.user.uid));
      const data=snap.exists()?snap.data():{};
      if(!snap.exists()||data.role!==expectedRole||data.status!=="active"){
        await signOut(auth);
        throw new Error(isSuper?t("ఈ ఖాతాకు GI Super Admin అనుమతి లేదు.","This account is not an active GI Super Admin."):t("ఈ ఖాతాకు ప్రధానోపాధ్యాయుల అనుమతి లేదు.","This account is not an active Head Master."));
      }
      currentUser=credential.user;
      currentRole=isSuper?"superadmin":"headmaster";
      rememberPage(isSuper?"superadmin-dashboard":"headmaster-dashboard");
      authFlowInProgress=false;
      if(!hasAppPin()) return renderAppPinSetup();
      if(!appPinUnlocked) return renderAppPinUnlock();
      if(isSuper)renderSuperAdminDashboard();else renderHeadMasterDashboard();
    }catch(error){authFlowInProgress=false;form.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;button.disabled=false;}
  });
}
function renderSuperAdminDashboard(){
  activeScreenRenderer=()=>renderSuperAdminDashboard();
  shell("", "", `
    <div class="dashboard-head"><div><h1>${t("GI సూపర్ అడ్మిన్ డాష్‌బోర్డ్","GI Super Admin Dashboard")}</h1><p>${t("GI Education ప్లాట్‌ఫామ్ నిర్వహణ","GI Education platform administration")}</p></div><button class="secondary" id="logout">${t("లాగ్ అవుట్","Log out")}</button></div>
    <section class="panel"><h2>${t("స్వాగతం","Welcome")}</h2><p class="subtext">${t("మీ GI Super Admin ఖాతా విజయవంతంగా ధృవీకరించబడింది.","Your GI Super Admin account has been verified.")}</p><p class="notice">${t("పాఠశాలల నిర్వహణ మరియు GI స్థాయి ఫీచర్లు తదుపరి దశల్లో జోడించబడతాయి.","School management and GI-level tools will be added in upcoming phases.")}</p></section>`);
  view.querySelector("#logout").onclick=lockCurrentRole;
}
function renderTeacherLogin() {
  activeScreenRenderer=()=>renderTeacherLogin();
  shell("", "", `
    <section class="role-login-layout login-unified" data-role="teacher" aria-label="Teacher Login">
      <aside class="role-login-visual login-desktop-visual" aria-label="School identity">
        <img src="./assets/branding/school/school-building.jpg" alt="MPMP School, Dagguluru">
        <div class="login-visual-copy">
          <span class="login-visual-kicker">DIGITAL MANA BADI</span>
          <h1>MPMP SCHOOL</h1>
          <p>DAGGULURU · ANDHRA PRADESH</p>
          <strong>Learn · Inspire · Motivate</strong>
        </div>
      </aside>
      <div class="role-login-panel">
        <div class="role-login-panel-heading">
          <div class="login-hero-image-frame"><img class="login-hero-image login-hero-image--school" src="./assets/branding/school/school-building.jpg" alt="MPMP School, Dagguluru"></div>
          <p class="login-role-greeting">${appLockTimeGreeting()} · ${t("ఉపాధ్యాయులు","TEACHER")}</p>
          <p class="login-role-quote">${t("మీ బోధన… పిల్లల భవిష్యత్తుకు వెలుగు.","Your teaching lights the path to every child's future.")}</p>
          <h2>${t("ఉపాధ్యాయుల లాగిన్","Teacher Login")}</h2>
          <p class="subtext">${t("మొబైల్ నంబర్ మరియు PIN నమోదు చేయండి","Enter your mobile number and PIN")}</p>
        </div>
        <button class="back" id="back">← ${t("వెనక్కి","Back")}</button>
        <form class="form-card" id="teacherLogin">
          <div class="field"><label>${t("మొబైల్ నంబర్","Mobile Number")}</label><input name="mobile" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required></div>
          <div class="field"><label>PIN</label><input name="pin" inputmode="numeric" maxlength="6" pattern="[0-9]{4,6}" required></div>
          <button class="primary full role-login-submit" type="submit">${t("కొనసాగించండి","Continue")}</button><div id="formMessage"></div>
        </form>
      </div>
    </section>`);
  view.querySelector("#back").onclick=renderWelcome;
  view.querySelector("#teacherLogin").addEventListener("submit",async e=>{
    e.preventDefault(); const form=e.currentTarget; const button=form.querySelector("button[type=submit]"); button.disabled=true;
    try {
      authFlowInProgress=true;
      teacherLoginId=form.mobile.value.trim();
      const enteredPin=form.pin.value;
      const firebasePassword=enteredPin.length===6?enteredPin:makeTeacherPassword(teacherLoginId,enteredPin);
      const credential=await signInWithEmailAndPassword(auth,makeTeacherEmail(teacherLoginId),firebasePassword);
      const teacherSnap=await getDoc(doc(db,"teachers",teacherLoginId));
      if(!teacherSnap.exists() || teacherSnap.data().uid!==credential.user.uid || teacherSnap.data().status!=="active"){await signOut(auth);throw new Error("Teacher account is not active. Contact the Head Master.");}
      currentUser=credential.user; currentRole="teacher"; authFlowInProgress=false;
      if(enteredPin.length===6)return renderTeacherPinSetup(teacherLoginId);
      await saveAppPin(enteredPin);markPinUnlocked();renderTeacherDashboard(teacherLoginId);
    } catch(error) {
      authFlowInProgress=false;
      const messages={
        "auth/invalid-credential":"Mobile number or PIN is incorrect. Check the initial Master PIN supplied by the Head Master or your saved 4-digit PIN.",
        "auth/invalid-login-credentials":"Mobile number or PIN is incorrect. Check the initial Master PIN supplied by the Head Master or your saved 4-digit PIN.",
        "auth/user-not-found":"No teacher login account was found for this mobile number. Ask the Head Master to check the teacher record.",
        "auth/wrong-password":"The PIN is incorrect. Please try again.",
        "auth/too-many-requests":"Too many attempts. Please wait a little and try again.",
        "auth/network-request-failed":"Network connection failed. Check your internet and try again.",
        "auth/operation-not-allowed":"Email/Password sign-in is disabled in Firebase Authentication.",
        "auth/user-disabled":"This teacher login is disabled. Contact the Head Master."
      };
      const detail=messages[error.code]||("Login failed ("+(error.code||"unknown")+"): "+error.message);
      form.querySelector("#formMessage").innerHTML='<p class="error">'+escapeHtml(detail)+'</p>';
      button.disabled=false;
    }
  });
}
function renderTeacherPinSetup(mobile) {
  activeScreenRenderer=()=>renderTeacherPinSetup(mobile);
  shell("", "", `<form class="form-card" id="pinSetup"><h2>${t("కొత్త PIN సెట్ చేయండి","Set Your New PIN")}</h2><p class="subtext">${t("మొదటి లాగిన్ కోసం మీ వ్యక్తిగత 4 అంకెల PIN సెట్ చేయండి. ఇకపై మొబైల్ నంబర్‌తో ఈ PIN ఉపయోగించి లాగిన్ కావచ్చు.","Create your personal 4-digit PIN. Use this PIN with your mobile number for future logins.")}</p><div class="field"><label>${t("కొత్త 4 అంకెల PIN","New 4-digit PIN")}</label><input name="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></div><div class="field"><label>${t("PIN మళ్లీ నమోదు చేయండి","Confirm PIN")}</label><input name="confirm" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></div><button class="primary full" type="submit">${t("PIN సేవ్ చేయండి","Save PIN")}</button><div id="formMessage"></div></form>`);
  view.querySelector("#pinSetup").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button");
    if(f.pin.value!==f.confirm.value){f.querySelector("#formMessage").innerHTML='<p class="error">PINs do not match.</p>';return;}
    b.disabled=true;
    try{
      await updatePassword(auth.currentUser,makeTeacherPassword(mobile,f.pin.value));
      await saveAppPin(f.pin.value);markPinUnlocked();await renderTeacherDashboard(mobile);
    }catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function loadParentLinkRequests(){
  const q=query(collection(db,"parentLinkRequests"),where("status","==","pending"));
  const snap=await getDocs(q);
  return snap.docs.map(d=>({id:d.id,...d.data()}));
}
function normalizeParentDob(value){
  let raw=value;
  if(value&&typeof value.toDate==="function") raw=value.toDate();
  if(raw instanceof Date&&!Number.isNaN(raw.getTime())){
    return [raw.getFullYear(),String(raw.getMonth()+1).padStart(2,"0"),String(raw.getDate()).padStart(2,"0")].join("-");
  }
  raw=String(raw??"").trim();
  let year,month,day,m;
  if((m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(raw))){
    year=Number(m[1]);month=Number(m[2]);day=Number(m[3]);
  }else if((m=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(raw))){
    day=Number(m[1]);month=Number(m[2]);year=Number(m[3]);
  }else return "";
  const check=new Date(Date.UTC(year,month-1,day));
  if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return "";
  return [year,String(month).padStart(2,"0"),String(day).padStart(2,"0")].join("-");
}
async function reviewParentLinkRequest(requestId,decision){
  if(!["approved","rejected"].includes(decision))throw new Error("Invalid review action.");
  const requestRef=doc(db,"parentLinkRequests",requestId);
  await runTransaction(db,async tx=>{
    const requestSnap=await tx.get(requestRef);
    if(!requestSnap.exists())throw new Error("This request no longer exists.");
    const request=requestSnap.data();
    if(request.status!=="pending")throw new Error("This request has already been reviewed.");
    if(decision==="rejected"){
      tx.update(requestRef,{status:"rejected",reviewedBy:currentUser.uid,reviewedAt:serverTimestamp()});
      return;
    }
    const classId="class-"+Number(request.classLevel);
    const classRef=doc(db,"classes",classId);
    const parentRef=doc(db,"parents",request.parentUid);
    const [classSnap,parentSnap]=await Promise.all([tx.get(classRef),tx.get(parentRef)]);
    if(!classSnap.exists())throw new Error("Class record not found. Check the class register.");
    const classData=classSnap.data(),students=Array.isArray(classData.students)?classData.students:[];
    const index=students.findIndex(s=>Number(s.rollNumber)===Number(request.rollNumber));
    if(index<0)throw new Error("Roll number not found in this class.");
    const student=students[index];
    const schoolDob=normalizeParentDob(student.dob),parentDob=normalizeParentDob(request.dob);
    if(!schoolDob||!parentDob||schoolDob!==parentDob)throw new Error("Date of birth does not match the school register. Please verify the date in the school record.");
    if(student.parentUid)throw new Error("This student is already linked to a Parent account.");
    const linkedChildren=parentSnap.exists()&&Array.isArray(parentSnap.data().linkedChildren)?parentSnap.data().linkedChildren:[];
    if(linkedChildren.some(c=>c.classId===classId&&Number(c.rollNumber)===Number(request.rollNumber)))throw new Error("This student is already in this Parent profile.");
    const updatedStudents=students.map((s,i)=>i===index?{...s,parentUid:request.parentUid,parentName:request.parentName,parentRelation:request.relation,parentLinkedAt:new Date().toISOString()}:s);
    const child={classId,classLevel:Number(request.classLevel),rollNumber:Number(request.rollNumber),studentName:student.name,parentRelation:request.relation,securityCodeSalt:student.securityCodeSalt||"",securityCodeHash:student.securityCodeHash||""};
    tx.update(classRef,{students:updatedStudents,updatedAt:serverTimestamp()});
    tx.set(parentRef,{parentUid:request.parentUid,parentName:request.parentName,linkedChildren:[...linkedChildren,child],updatedAt:serverTimestamp()},{merge:true});
    tx.update(requestRef,{status:"approved",reviewedBy:currentUser.uid,reviewedAt:serverTimestamp()});
  });
}
async function renderHeadMasterDashboard() {
  activeScreenRenderer=()=>renderHeadMasterDashboard();
  rememberPage("headmaster-dashboard");
  shell("", "", '<div class="loading">Loading school dashboard…</div>');
  try {
    const [teachersSnap, classesSnap] = await Promise.all([getDocs(collection(db,"teachers")),getDocs(collection(db,"classes"))]);
    let parentRequests=[],parentRequestsUnavailable=false;
    try{parentRequests=await loadParentLinkRequests();}catch(error){parentRequestsUnavailable=true;console.error("Parent Linking requests could not be loaded:",error);}
    const teacherRows=teachersSnap.docs.map(d=>({id:d.id,...d.data()}));
    const classRows=classesSnap.docs.map(d=>({id:d.id,...d.data()}));
    activeScreenRenderer=()=>mountRoleDashboard({
      view,role:"headmaster",language,teachers:teacherRows,classes:classRows,parentRequests,parentRequestsUnavailable,
      onRefreshParentRequests:renderHeadMasterDashboard,
      onApproveParentRequest:async id=>{await reviewParentLinkRequest(id,"approved");await renderHeadMasterDashboard();},
      onRejectParentRequest:async id=>{await reviewParentLinkRequest(id,"rejected");await renderHeadMasterDashboard();},
      onHome:switchRoleSelection,onLogout:lockCurrentRole,
      onLearning:()=>renderLearningAndInspiration(renderHeadMasterDashboard),
      onAddTeacher:renderCreateTeacher,onCreateClass:()=>renderCreateClass(classRows),onBulkImport:()=>renderStudentImport(null),
      onEditTeacher:id=>{const row=teacherRows.find(x=>x.id===id);if(row)renderEditTeacher(row);},
      onEditClass:id=>{const row=classRows.find(x=>x.id===id);if(row)renderEditClass(row);},onViewClass:id=>{const row=classRows.find(x=>x.id===id);if(row)renderClassDetails(row);},onViewClass:id=>{const row=classRows.find(x=>x.id===id);if(row)renderClassDetails(row);}
    });
    activeScreenRenderer();
  } catch(error) {
    shell("", "", '<p class="error">'+escapeHtml(error.message)+'</p><button class="secondary" id="retry">Retry</button>');
    view.querySelector("#retry").onclick=renderHeadMasterDashboard;
  }
}
async function renderCreateTeacher(){
  activeScreenRenderer=()=>renderCreateTeacher();
  rememberPage("create-teacher");
  const classes=[1,2,3,4,5].map(n=>({id:"class-"+n,className:"Class "+n}));
  const subjectsForClass=classId=>Number(String(classId).replace("class-",""))<=2?["Telugu","English","Maths"]:["Telugu","English","Maths","EVS"];
  const assignmentsByClass=new Map();
  const classLabel=c=>c.className||c.name||c.id;
  const classCardsMarkup=()=>'<div class="teacher-class-grid">'+classes.map(c=>{
    const selected=assignmentsByClass.has(c.id),subjects=assignmentsByClass.get(c.id);
    return '<button type="button" class="teacher-class-tile '+(selected?"is-selected":"")+'" data-class-toggle="'+escapeHtml(c.id)+'" aria-pressed="'+selected+'"><span class="teacher-class-tile-number">'+String(c.id.replace("class-","")).padStart(2,"0")+'</span><span class="teacher-class-tile-name">'+escapeHtml(classLabel(c))+'</span><span class="teacher-class-tile-status">'+(selected?'<span class="teacher-class-selected-mark">✓</span> Selected':'Tap to select')+'</span></button>';
  }).join("")+'</div>';
  const subjectAreaMarkup=()=>{
    if(!assignmentsByClass.size)return '<div class="teacher-assignment-empty"><span>＋</span><strong>No classes selected yet</strong><small>Choose one or more class cards above. Subject choices will appear here.</small></div>';
    return [...assignmentsByClass.entries()].map(([classId,selectedSubjects])=>{
      const cls=classes.find(c=>c.id===classId),label=escapeHtml(cls?classLabel(cls):classId),subjects=subjectsForClass(classId);
      return '<section class="teacher-assignment-card" data-assignment-class="'+escapeHtml(classId)+'"><div class="teacher-assignment-card-head"><div><span class="teacher-assignment-kicker">SUBJECT SELECTION</span><h3>'+label+'</h3><p>Tick every subject this teacher will handle.</p></div><span class="teacher-subject-count">'+selectedSubjects.size+'/'+subjects.length+' selected</span></div><div class="teacher-subject-options">'+subjects.map(subject=>'<label class="teacher-subject-option '+(selectedSubjects.has(subject)?"is-selected":"")+'"><input type="checkbox" data-assignment-subject="'+escapeHtml(classId)+'" value="'+subject+'" '+(selectedSubjects.has(subject)?"checked":"")+'><span class="teacher-subject-check" aria-hidden="true">✓</span><span>'+subject+'</span></label>').join("")+'</div></section>';
    }).join("");
  };
  shell("", "", '<button class="back" id="back">← Back to dashboard</button><form class="form-card teacher-create-form" id="teacherForm"><div class="teacher-create-heading"><span class="teacher-create-icon" aria-hidden="true">＋</span><div><span class="teacher-create-kicker">SCHOOL TEAM</span><h2>Add Teacher</h2><p class="subtext">Create a teacher account and assign classes and subjects.</p></div></div><div class="teacher-form-section"><div class="teacher-form-section-title"><span>01</span><div><h3>Teacher Details</h3><p>Enter the teacher personal and contact information.</p></div></div><div class="field"><label>Teacher Name</label><input name="name" required maxlength="80" autocomplete="name" placeholder="Enter full name"></div><div class="form-grid"><div class="field"><label>Gender</label><select name="gender" required><option value="">Select gender</option><option>Female</option><option>Male</option><option>Other</option></select></div><div class="field"><label>Mobile Number</label><input name="mobile" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required placeholder="10-digit mobile number"></div></div><div class="field"><label>Date of Birth</label><input name="dob" type="date" required></div></div><div class="teacher-form-section teacher-assignment-section"><div class="teacher-form-section-title"><span>02</span><div><h3>Class & Subject Assignment</h3><p>All classes are shown below. Select multiple classes; each selected class keeps its own subject choices.</p></div></div><div class="teacher-class-picker-panel"><div class="teacher-class-picker-heading"><strong>Choose Classes</strong><small>Select all classes this teacher will handle.</small></div><div id="teacherClassCards">'+classCardsMarkup()+'</div></div><div class="teacher-assignment-list" id="subjectArea">'+subjectAreaMarkup()+'</div></div><div class="teacher-assignment-summary" id="teacherAssignmentSummary"><span class="teacher-summary-icon">✓</span><span><strong id="teacherAssignmentCount">0 classes selected</strong><small id="teacherSubjectCount">Choose subjects for each selected class.</small></span></div><button class="primary full teacher-create-submit" type="submit">Create Teacher <span aria-hidden="true">→</span></button><div id="formMessage"></div></form>');
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#teacherForm"),classCards=view.querySelector("#teacherClassCards"),subjectArea=f.querySelector("#subjectArea");
  const updateAssignmentUI=()=>{
    classCards.innerHTML=classCardsMarkup();
    subjectArea.innerHTML=subjectAreaMarkup();
    const count=assignmentsByClass.size,total=[...assignmentsByClass.values()].reduce((sum,set)=>sum+set.size,0);
    f.querySelector("#teacherAssignmentCount").textContent=count+" "+(count===1?"class":"classes")+" selected";
    f.querySelector("#teacherSubjectCount").textContent=total+" subjects selected · Every selected class needs at least one subject.";
  };
  classCards.addEventListener("click",event=>{
    const tile=event.target.closest("[data-class-toggle]");if(!tile)return;
    const classId=tile.dataset.classToggle;
    if(assignmentsByClass.has(classId))assignmentsByClass.delete(classId);
    else assignmentsByClass.set(classId,new Set());
    updateAssignmentUI();
  });
  subjectArea.addEventListener("change",event=>{
    const input=event.target.closest("input[data-assignment-subject]");if(!input)return;
    const selected=assignmentsByClass.get(input.dataset.assignmentSubject);if(!selected)return;
    if(input.checked)selected.add(input.value);else selected.delete(input.value);
    const card=input.closest(".teacher-assignment-card"),count=card?.querySelector(".teacher-subject-count");
    if(count)count.textContent=selected.size+"/"+subjectsForClass(input.dataset.assignmentSubject).length+" selected";
    input.closest(".teacher-subject-option")?.classList.toggle("is-selected",input.checked);
    const total=[...assignmentsByClass.values()].reduce((sum,set)=>sum+set.size,0);
    f.querySelector("#teacherSubjectCount").textContent=total+" subjects selected · Every selected class needs at least one subject.";
  });
  f.onsubmit=async e=>{
    e.preventDefault();
    const b=f.querySelector("button[type=submit]"),assignments=[...assignmentsByClass.entries()].map(([classId,subjects])=>({classId,subjects:[...subjects]})),message=f.querySelector("#formMessage");
    if(!assignments.length||assignments.some(a=>!a.subjects.length)){
      message.innerHTML='<p class="error">Select at least one class and at least one subject for every selected class.</p>';
      f.querySelector(".teacher-assignment-section")?.scrollIntoView({behavior:"smooth",block:"center"});return;
    }
    b.disabled=true;
    try{
      const fd=new FormData(f);
      const name=String(fd.get("name")||"").trim(),gender=String(fd.get("gender")||""),mobile=String(fd.get("mobile")||"").replace(/\D/g,""),dob=String(fd.get("dob")||""),masterPin=makeMasterPin(dob);
      if(name.length<2 || !/^[0-9]{10}$/.test(mobile) || !["Male","Female","Other"].includes(gender))throw new Error("Enter valid teacher details.");
      const teacherUid=await createTeacherAuthAccount(mobile,masterPin);
      const normalized=assignments.map(a=>({classId:a.classId,className:"Class "+Number(a.classId.replace("class-","")),subjects:[...new Set(a.subjects)]}));
      await setDoc(doc(db,"teachers",mobile),{uid:teacherUid,name,gender,mobile,dob,assignments:normalized,status:"active",createdBy:currentUser.uid,createdAt:serverTimestamp()});
      for(const assignment of normalized){const classRef=doc(db,"classes",assignment.classId),classSnap=await getDoc(classRef);if(classSnap.exists())await updateDoc(classRef,{teacherUids:arrayUnion(teacherUid)});}
       shell("", "", '<section class="form-card teacher-created-card"><div class="teacher-create-heading"><span class="teacher-create-icon">✓</span><div><span class="teacher-create-kicker">ACCOUNT CREATED</span><h2>Teacher profile is ready</h2><p class="subtext">Share the initial Master PIN privately. It will not be shown again after leaving this screen.</p></div></div><div class="teacher-created-mobile"><small>TEACHER MOBILE</small><strong>'+escapeHtml(mobile)+'</strong></div><div class="field"><label>Initial 6-digit Master PIN</label><div class="student-pin-control"><input id="teacherMasterPin" type="password" value="'+escapeHtml(masterPin)+'" readonly autocomplete="off"><button type="button" class="student-pin-eye" id="teacherPinToggle" aria-label="Show Master PIN">◉</button></div></div><button class="primary full" id="done">Back to dashboard</button></section>');
       view.querySelector("#done").onclick=renderHeadMasterDashboard;
       view.querySelector("#teacherPinToggle").onclick=()=>{const pin=view.querySelector("#teacherMasterPin"),reveal=pin.type==="password";pin.type=reveal?"text":"password";view.querySelector("#teacherPinToggle").textContent=reveal?"◎":"◉";view.querySelector("#teacherPinToggle").setAttribute("aria-label",reveal?"Hide Master PIN":"Show Master PIN");};
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message)+'</p>';b.disabled=false;}
  };
}
async function renderEditTeacher(teacher){
  activeScreenRenderer=()=>renderEditTeacher(teacher);
  rememberPage("headmaster-dashboard");
  const assignments=(teacher.assignments||[]).map(a=>({classId:a.classId,subjects:[...(a.subjects||[])]}));
  const classIds=[1,2,3,4,5].map(n=>"class-"+n);
  const subjects=id=>Number(id.replace("class-",""))<=2?["Telugu","English","Maths"]:["Telugu","English","Maths","EVS"];
  let initialMasterPin="";try{initialMasterPin=makeMasterPin(teacher.dob);}catch{}
  const assignmentCards=classIds.map(id=>{
    const a=assignments.find(x=>x.classId===id);
    return '<section class="dmb-teacher-assignment-edit"><label class="dmb-teacher-class-check"><input type="checkbox" data-edit-class="'+id+'" '+(a?"checked":"")+'> <span class="dmb-teacher-class-number">'+id.replace("class-","")+'</span><strong>Class '+id.replace("class-","")+'</strong></label><div class="dmb-teacher-subject-edit">'+subjects(id).map(sub=>'<label class="dmb-teacher-subject-check '+(a&&a.subjects.includes(sub)?"is-selected":"")+'"><input type="checkbox" data-edit-subject="'+id+'" value="'+sub+'" '+(a&&a.subjects.includes(sub)?"checked":"")+' '+(!a?"disabled":"")+'> '+sub+'</label>').join("")+'</div></section>';
  }).join("");
  shell("", "", '<button class="back" id="back">← Back to dashboard</button><form class="form-card teacher-create-form dmb-teacher-profile-edit" id="editTeacherForm"><div class="dmb-teacher-profile-hero"><div class="dmb-teacher-profile-avatar">'+escapeHtml((teacher.name||"T").trim().slice(0,1).toUpperCase())+'</div><div class="dmb-teacher-profile-identity"><span class="teacher-create-kicker">TEACHER PROFILE</span><h2>'+escapeHtml(teacher.name||"Teacher")+'</h2><p>'+escapeHtml(teacher.mobile||"")+'</p><span class="dmb-teacher-profile-status '+(teacher.status==="active"?"is-active":"is-inactive")+'">'+escapeHtml(teacher.status||"active")+'</span></div></div><section class="teacher-form-section"><div class="teacher-form-section-title"><span>01</span><div><h3>Personal Details</h3><p>Teacher account information</p></div></div><div class="field"><label>Teacher Name</label><input name="name" required maxlength="80" value="'+escapeHtml(teacher.name||"")+'"></div><div class="form-grid"><div class="field"><label>Gender</label><select name="gender"><option '+(teacher.gender==="Female"?"selected":"")+'>Female</option><option '+(teacher.gender==="Male"?"selected":"")+'>Male</option><option '+(teacher.gender==="Other"?"selected":"")+'>Other</option></select></div><div class="field"><label>Mobile Number</label><input value="'+escapeHtml(teacher.mobile||"")+'" readonly></div></div><div class="field"><label>Date of Birth</label><input name="dob" type="date" required readonly value="'+escapeHtml(teacher.dob||"")+'"></div></section><section class="teacher-form-section dmb-teacher-credential-section"><div class="teacher-form-section-title"><span>02</span><div><h3>Initial Master PIN</h3><p>School-issued first-login credential</p></div></div><div class="dmb-teacher-master-pin"><div class="student-pin-control"><input id="teacherProfileMasterPin" type="password" value="'+escapeHtml(initialMasterPin)+'" readonly autocomplete="off" aria-label="Initial teacher Master PIN"><button type="button" class="student-pin-eye" id="teacherProfilePinToggle" aria-label="Show Master PIN" title="Show PIN" '+(!initialMasterPin?'disabled':'')+'>◉</button></div></div><p class="dmb-teacher-pin-note">This is the initial Master PIN generated from the registered date of birth. After the teacher sets a personal 4-digit PIN, this initial PIN is no longer the everyday login PIN.</p></section><section class="teacher-form-section teacher-assignment-section"><div class="teacher-form-section-title"><span>03</span><div><h3>Class & Subject Assignments</h3><p>Select the classes and subjects assigned to this teacher.</p></div></div><div class="dmb-teacher-assignment-edit-list">'+assignmentCards+'</div></section><section class="teacher-form-section dmb-teacher-status-section"><div class="field"><label>Account Status</label><select name="status"><option value="active" '+(teacher.status==="active"?"selected":"")+'>Active</option><option value="inactive" '+(teacher.status!=="active"?"selected":"")+'>Inactive</option></select></div></section><button class="primary full teacher-create-submit" type="submit">Save Teacher Profile</button><div id="formMessage"></div></form>');
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#editTeacherForm");
  f.querySelectorAll("[data-edit-class]").forEach(box=>box.onchange=()=>{
    f.querySelectorAll('[data-edit-subject="'+box.dataset.editClass+'"]').forEach(x=>{x.disabled=!box.checked;if(!box.checked)x.checked=false;x.closest(".dmb-teacher-subject-check")?.classList.toggle("is-selected",x.checked);});
  });
  f.querySelectorAll("[data-edit-subject]").forEach(box=>box.onchange=()=>box.closest(".dmb-teacher-subject-check")?.classList.toggle("is-selected",box.checked));
  const pinToggle=view.querySelector("#teacherProfilePinToggle");
  if(pinToggle)pinToggle.onclick=()=>{
    const pin=view.querySelector("#teacherProfileMasterPin"),reveal=pin.type==="password";
    pin.type=reveal?"text":"password";pinToggle.textContent=reveal?"◎":"◉";
    pinToggle.setAttribute("aria-label",reveal?"Hide Master PIN":"Show Master PIN");pinToggle.title=reveal?"Hide PIN":"Show PIN";
  };
  f.onsubmit=async e=>{
    e.preventDefault();const b=f.querySelector('button[type="submit"]'),message=f.querySelector("#formMessage");b.disabled=true;
    try{
      const next=[];
      f.querySelectorAll("[data-edit-class]:checked").forEach(box=>{const id=box.dataset.editClass,chosen=[...f.querySelectorAll('[data-edit-subject="'+id+'"]:checked')].map(x=>x.value);if(!chosen.length)throw new Error("Choose at least one subject for each selected class.");next.push({classId:id,className:"Class "+id.replace("class-",""),subjects:chosen});});
      if(!next.length)throw new Error("Select at least one class.");
      const fd=new FormData(f);
      await updateDoc(doc(db,"teachers",teacher.id),{name:String(fd.get("name")).trim(),gender:String(fd.get("gender")),dob:String(fd.get("dob")),assignments:next,status:String(fd.get("status")),updatedAt:serverTimestamp()});
      const allClasses=await getDocs(collection(db,"classes"));
      for(const c of allClasses.docs){const ids=(c.data().teacherUids||[]).filter(uid=>uid!==teacher.uid);if(next.some(a=>a.classId===c.id))ids.push(teacher.uid);await updateDoc(c.ref,{teacherUids:[...new Set(ids)]});}
      renderHeadMasterDashboard();
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message)+'</p>';b.disabled=false;}
  };
}
function renderStudentImport(classLevel=null,returnTo=renderHeadMasterDashboard){
  activeScreenRenderer=()=>renderStudentImport(classLevel,returnTo);
  return mountStudentImport({view,db,currentUser,classLevel,onBack:returnTo});
}

function renderClassDetails(cls){
  activeScreenRenderer=()=>renderClassDetails(cls);
  rememberPage("headmaster-dashboard");
  const students=cls.students||[];
  const rows=students.map((st,i)=>{
    const pin=(()=>{try{return makeMasterPin(st.dob);}catch{return "";}})();
    const key=escapeHtml(st.studentId||String(st.rollNumber||i+1));
    const parentLinked=!!st.parentUid;
    const linkedDate=st.parentLinkedAt?(()=>{const date=new Date(st.parentLinkedAt);return Number.isNaN(date.getTime())?"":new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric"}).format(date);})():"";
    const parentStatus=parentLinked?"Parent Linked":"Not Linked";
    const parentDetails=parentLinked
      ? '<div class="dmb-parent-link-detail-grid"><div><small>Parent Name</small><strong>'+escapeHtml(st.parentName||"Not available")+'</strong></div><div><small>Relation</small><strong>'+escapeHtml(st.parentRelation||"Not available")+'</strong></div><div><small>Account Status</small><strong>Linked</strong></div><div><small>Linked Date</small><strong>'+escapeHtml(linkedDate||"Not recorded")+'</strong></div></div>'
      : '<p class="dmb-parent-link-empty">No Parent account has been linked to this student yet.</p>';
    return '<article class="dmb-student-profile dmb-student-profile-pin"><span class="dmb-student-roll">'+String(st.rollNumber||i+1).padStart(2,"0")+'</span><div class="dmb-student-main"><strong>'+escapeHtml(st.name||"Student")+'</strong><small>'+escapeHtml(st.studentId||"")+' · '+escapeHtml(st.gender||"")+'</small></div><div class="dmb-headmaster-pin"><label>Student Security PIN</label><div class="student-pin-control"><input type="password" value="'+escapeHtml(pin)+'" readonly autocomplete="off" aria-label="Student security PIN"><button type="button" class="student-pin-eye" data-student-detail-pin aria-label="Show student PIN" title="Show PIN" '+(!pin?'disabled':'')+'>◉</button></div></div><div class="dmb-student-actions"><button type="button" class="dmb-student-more" data-student-menu-toggle aria-label="Student actions" aria-expanded="false" title="Student actions">⋯</button><div class="dmb-student-action-menu" data-student-action-menu hidden><button type="button" data-edit-student="'+key+'">Edit student</button><button type="button" class="delete-action" data-delete-student="'+key+'">Delete student</button></div></div><div class="dmb-parent-link-wrap"><button type="button" class="dmb-parent-link-toggle '+(parentLinked?"is-linked":"is-unlinked")+'" data-parent-link-toggle aria-expanded="false"><span class="dmb-parent-link-status-dot"></span><span class="dmb-parent-link-status-label">'+parentStatus+'</span><span class="dmb-parent-link-toggle-hint">View details</span><span class="dmb-parent-link-chevron" data-parent-chevron>⌄</span></button><div class="dmb-parent-link-details" data-parent-link-details hidden>'+parentDetails+'</div></div></article>';
  }).join("");
  shell("", "", '<button class="back" id="back">← Back to Classes</button><section class="form-card class-create-form dmb-class-details"><span class="teacher-create-kicker">CLASS REGISTER</span><h2>'+escapeHtml(cls.className||"Class")+'</h2><p class="subtext">'+students.length+' students · Academic year '+escapeHtml(cls.academicYearStart||"")+'</p><div class="dmb-class-student-toolbar"><button class="primary" id="addStudent">＋ Add Student</button></div><div class="dmb-student-register-list">'+(rows||'<p class="notice">No students added yet.</p>')+'</div><p class="dmb-pin-security-note">Student PIN is generated from date of birth. Keep student information private.</p></section>');
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  view.querySelector("#addStudent").onclick=()=>renderAddStudent(cls);
  view.querySelectorAll("[data-student-menu-toggle]").forEach(button=>button.onclick=()=>{
    const menu=button.parentElement.querySelector("[data-student-action-menu]");
    const opening=menu.hidden;
    view.querySelectorAll("[data-student-action-menu]").forEach(item=>item.hidden=true);
    view.querySelectorAll("[data-student-menu-toggle]").forEach(item=>item.setAttribute("aria-expanded","false"));
    menu.hidden=!opening;button.setAttribute("aria-expanded",String(opening));
  });
  view.querySelectorAll("[data-edit-student]").forEach(button=>button.onclick=()=>{
    const student=(cls.students||[]).find(s=>String(s.studentId||s.rollNumber)===button.dataset.editStudent);
    if(student)renderEditStudent(cls,student);
  });
  view.querySelectorAll("[data-delete-student]").forEach(button=>button.onclick=async()=>{
    const studentId=button.dataset.deleteStudent,student=(cls.students||[]).find(s=>String(s.studentId||s.rollNumber)===studentId);
    if(!student)return;
    if(!confirm('Delete '+(student.name||'this student')+' from '+(cls.className||'this class')+'? This cannot be undone.'))return;
    button.disabled=true;
    try{
      const ref=doc(db,"classes",cls.id),snap=await getDoc(ref);
      if(!snap.exists())throw new Error("Class record not found.");
      const latest=snap.data(),next=(latest.students||[]).filter(s=>String(s.studentId||s.rollNumber)!==studentId);
      if(next.length===(latest.students||[]).length)throw new Error("Student record changed. Refresh and try again.");
      await updateDoc(ref,{students:next,strength:next.length,updatedAt:serverTimestamp()});
      const refreshed=await getDoc(ref);renderClassDetails({id:cls.id,...refreshed.data()});
    }catch(error){alert(error.message||"Could not delete student.");button.disabled=false;}
  });
  view.querySelectorAll("[data-parent-link-toggle]").forEach(button=>button.addEventListener("click",()=>{
    const details=button.parentElement.querySelector("[data-parent-link-details]");
    const opening=details.hidden;
    details.hidden=!opening;
    button.setAttribute("aria-expanded",String(opening));
    const chevron=button.querySelector("[data-parent-chevron]");
    if(chevron)chevron.textContent=opening?"⌃":"⌄";
  }));
  view.querySelectorAll("[data-student-detail-pin]").forEach(button=>button.addEventListener("click",()=>{
    const pin=button.parentElement.querySelector("input"),reveal=pin.type==="password";
    pin.type=reveal?"text":"password";button.textContent=reveal?"◎":"◉";
    button.setAttribute("aria-label",reveal?"Hide student PIN":"Show student PIN");button.title=reveal?"Hide PIN":"Show PIN";
  }));
}
function renderAddStudent(cls){
  activeScreenRenderer=()=>renderAddStudent(cls);
  rememberPage("headmaster-dashboard");
  shell("", "", '<button class="back" id="studentFormBack">← Back to Class</button><form class="form-card dmb-student-single-form" id="addSingleStudent"><span class="teacher-create-kicker">STUDENT MANAGEMENT</span><h2>Add Student · '+escapeHtml(cls.className||"Class")+'</h2><p class="subtext">A new roll number, Student ID and Security PIN will be generated automatically.</p><div class="field"><label>Student Name</label><input name="name" maxlength="80" required></div><div class="form-grid"><div class="field"><label>Gender</label><select name="gender" required><option value="">Select</option><option value="Boy">Boy</option><option value="Girl">Girl</option></select></div><div class="field"><label>Date of Birth</label><input name="dob" type="date" required></div></div><div id="singleStudentMessage"></div><button class="primary full" type="submit">Save Student</button></form>');
  view.querySelector("#studentFormBack").onclick=()=>renderClassDetails(cls);
  const form=view.querySelector("#addSingleStudent");
  form.onsubmit=async e=>{
    e.preventDefault();const button=form.querySelector('[type="submit"]'),message=form.querySelector("#singleStudentMessage");button.disabled=true;
    try{
      const name=form.elements.name.value.trim(),gender=form.elements.gender.value,dob=form.elements.dob.value;
      if(name.length<2||name.length>80||!["Boy","Girl"].includes(gender))throw new Error("Enter a valid student name and choose Boy or Girl.");
      const code=makeMasterPin(dob),hashed=await hashStudentSecurityCode(code);
      const ref=doc(db,"classes",cls.id),snap=await getDoc(ref);if(!snap.exists())throw new Error("Class record not found.");
      const latest=snap.data(),list=latest.students||[],roll=Math.max(0,...list.map(s=>Number(s.rollNumber)||0))+1;
      if(roll>99)throw new Error("This class has reached the maximum of 99 students.");
      const studentId=String(latest.academicYearStart||new Date().getFullYear())+String(latest.classLevel||cls.classLevel||1).padStart(2,"0")+String(roll).padStart(2,"0");
      if(list.some(s=>s.studentId===studentId||Number(s.rollNumber)===roll))throw new Error("A matching roll number or Student ID already exists. Refresh and try again.");
      const next=[...list,{rollNumber:roll,studentId,name,gender,dob,...hashed}];
      await updateDoc(ref,{students:next,strength:next.length,updatedAt:serverTimestamp()});
      const refreshed=await getDoc(ref);renderClassDetails({id:cls.id,...refreshed.data()});
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message||"Could not add student.")+'</p>';button.disabled=false;}
  };
}
function renderEditStudent(cls,student){
  activeScreenRenderer=()=>renderEditStudent(cls,student);
  rememberPage("headmaster-dashboard");
  const identity=String(student.studentId||student.rollNumber),pin=(()=>{try{return makeMasterPin(student.dob);}catch{return "";}})();
  shell("", "", '<button class="back" id="studentFormBack">← Back to Class</button><form class="form-card dmb-student-single-form" id="editSingleStudent"><span class="teacher-create-kicker">STUDENT MANAGEMENT</span><h2>Edit Student</h2><p class="subtext">'+escapeHtml(student.studentId||"")+' · Roll '+escapeHtml(student.rollNumber||"")+'</p><div class="field"><label>Student Name</label><input name="name" maxlength="80" value="'+escapeHtml(student.name||"")+'" required></div><div class="form-grid"><div class="field"><label>Gender</label><select name="gender" required><option value="Boy" '+(student.gender==="Boy"?"selected":"")+'>Boy</option><option value="Girl" '+(student.gender==="Girl"?"selected":"")+'>Girl</option></select></div><div class="field"><label>Date of Birth</label><input name="dob" type="date" value="'+escapeHtml(student.dob||"")+'" required></div></div><div class="field"><label>Security PIN Preview</label><input id="singleStudentPin" type="password" value="'+escapeHtml(pin)+'" readonly><small class="subtext">PIN is regenerated only if the date of birth changes.</small></div><div id="singleStudentMessage"></div><button class="primary full" type="submit">Save Changes</button></form>');
  view.querySelector("#studentFormBack").onclick=()=>renderClassDetails(cls);
  const form=view.querySelector("#editSingleStudent"),dobInput=form.elements.dob,pinInput=form.querySelector("#singleStudentPin");
  dobInput.onchange=()=>{try{pinInput.value=makeMasterPin(dobInput.value);}catch{pinInput.value="";}pinInput.type="password";};
  form.onsubmit=async e=>{
    e.preventDefault();const button=form.querySelector('[type="submit"]'),message=form.querySelector("#singleStudentMessage");button.disabled=true;
    try{
      const name=form.elements.name.value.trim(),gender=form.elements.gender.value,dob=dobInput.value;
      if(name.length<2||name.length>80||!["Boy","Girl"].includes(gender))throw new Error("Enter a valid student name and choose Boy or Girl.");
      const ref=doc(db,"classes",cls.id),snap=await getDoc(ref);if(!snap.exists())throw new Error("Class record not found.");
      const latest=snap.data(),list=latest.students||[],index=list.findIndex(s=>String(s.studentId||s.rollNumber)===identity);
      if(index<0)throw new Error("Student record changed. Refresh and try again.");
      let updated={...list[index],name,gender,dob};
      if(list[index].dob!==dob){const code=makeMasterPin(dob),hashed=await hashStudentSecurityCode(code);updated={...updated,...hashed};}
      const next=list.map((s,i)=>i===index?updated:s);
      await updateDoc(ref,{students:next,strength:next.length,updatedAt:serverTimestamp()});
      const refreshed=await getDoc(ref);renderClassDetails({id:cls.id,...refreshed.data()});
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message||"Could not update student.")+'</p>';button.disabled=false;}
  };
}
async function renderEditClass(cls){
  activeScreenRenderer=()=>renderEditClass(cls);
  rememberPage("headmaster-dashboard");
  const original=cls.students||[];
  const pad2=n=>String(n).padStart(2,"0");
  const makeRows=(count,values=original)=>Array.from({length:count},(_,i)=>{
    const st=values[i]||{},pin=(()=>{try{return makeMasterPin(st.dob);}catch{return "";}})();
    return '<article class="student-row-card"><div class="student-row-number">'+pad2(i+1)+'</div><div class="student-row-id"><small>STUDENT ID</small><strong>'+(st.studentId||String(cls.academicYearStart||new Date().getFullYear())+pad2(cls.classLevel||1)+pad2(i+1))+'</strong></div><div class="student-row-name"><label>Student Name</label><input name="studentName" value="'+escapeHtml(st.name||"")+'" required maxlength="80"></div><div class="student-row-gender"><label>Gender</label><select name="studentGender"><option value="">Select</option><option value="Boy" '+(st.gender==="Boy"?"selected":"")+'>Boy</option><option value="Girl" '+(st.gender==="Girl"?"selected":"")+'>Girl</option></select></div><div class="student-row-dob"><label>Date of Birth</label><input name="studentDob" type="date" value="'+escapeHtml(st.dob||"")+'" required></div><div class="student-row-pin"><label>Security PIN</label><div class="student-pin-control"><input name="studentCodePreview" type="password" value="'+escapeHtml(pin)+'" placeholder="After DOB" readonly autocomplete="off"><button type="button" class="student-pin-eye" data-edit-pin-toggle aria-label="Show security PIN" title="Show PIN" '+(!pin?'disabled':'')+'>◉</button></div></div></article>';
  }).join("");
  shell("", "", '<button class="back" id="back">← Back to dashboard</button><form class="form-card class-create-form" id="editClassForm"><div class="class-create-heading"><span class="teacher-create-kicker">CLASSROOM REGISTER</span><h2>Edit '+escapeHtml(cls.className||"Class")+'</h2><p class="subtext">Update student details. Existing PINs remain unchanged unless the date of birth is edited.</p></div><div class="class-setup-grid edit-class-setup"><div class="field"><label>Student Strength</label><input name="strength" type="number" min="1" max="99" value="'+original.length+'" required></div></div><div class="student-register-toolbar"><div><h3>Student Register</h3></div><span class="student-register-count">'+original.length+' STUDENTS</span></div><div class="student-register-table-head"><span>ROLL</span><span>STUDENT ID</span><span>STUDENT NAME</span><span>GENDER</span><span>DATE OF BIRTH</span><span>SECURITY PIN</span></div><div id="editStudentRows">'+makeRows(original.length)+'</div><button class="primary full" type="submit">Save Class Changes</button><div id="formMessage"></div></form>');
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#editClassForm"),host=f.querySelector("#editStudentRows");
  const bindPinControls=()=>{
    host.querySelectorAll('[name="studentDob"]').forEach(input=>input.addEventListener("change",()=>{
      const row=input.closest(".student-row-card"),pin=row.querySelector('[name="studentCodePreview"]'),eye=row.querySelector("[data-edit-pin-toggle]");
      let code="";try{code=makeMasterPin(input.value);}catch{}
      pin.value=code;pin.type="password";eye.textContent="◉";eye.disabled=!code;
      
    }));
    host.querySelectorAll("[data-edit-pin-toggle]").forEach(button=>button.addEventListener("click",()=>{
      const pin=button.parentElement.querySelector("input");if(!pin.value)return;
      const reveal=pin.type==="password";pin.type=reveal?"text":"password";button.textContent=reveal?"◎":"◉";
      button.setAttribute("aria-label",reveal?"Hide security PIN":"Show security PIN");button.title=reveal?"Hide PIN":"Show PIN";
    }));
  };
  bindPinControls();
  f.elements.strength.onchange=()=>{
    const count=Math.min(99,Math.max(1,Number(f.elements.strength.value)||1));
    const current=[...host.querySelectorAll(".student-row-card")].map(row=>({name:row.querySelector('[name="studentName"]').value,gender:row.querySelector('[name="studentGender"]').value,dob:row.querySelector('[name="studentDob"]').value}));
    host.innerHTML=makeRows(count,current);bindPinControls();
    f.querySelector(".student-register-count").textContent=count+" STUDENTS";
  };
  f.onsubmit=async e=>{
    e.preventDefault();const b=f.querySelector('button[type="submit"]'),message=f.querySelector("#formMessage");b.disabled=true;
    try{
      const rows=[...host.querySelectorAll(".student-row-card")];
      const updated=await Promise.all(rows.map(async(row,i)=>{
        const old=original[i]||{},name=row.querySelector('[name="studentName"]').value.trim(),gender=row.querySelector('[name="studentGender"]').value,dob=row.querySelector('[name="studentDob"]').value;
        if(name.length<2||!dob||!["Boy","Girl","Male","Female","Other"].includes(gender))throw new Error("Complete every student name, gender and date of birth.");
        const studentId=old.studentId||String(cls.academicYearStart||new Date().getFullYear())+pad2(cls.classLevel||1)+pad2(i+1);
        if(old.dob===dob&&old.securityCodeHash)return {...old,rollNumber:i+1,studentId,name,gender,dob};
        const code=makeMasterPin(dob),{securityCodeSalt,securityCodeHash}=await hashStudentSecurityCode(code);
        return {rollNumber:i+1,studentId,name,gender,dob,securityCodeSalt,securityCodeHash};
      }));
      await updateDoc(doc(db,"classes",cls.id),{students:updated,strength:updated.length,updatedAt:serverTimestamp()});
      renderHeadMasterDashboard();
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message)+'</p>';b.disabled=false;}
  };
}

async function renderCreateClass(existing){
  activeScreenRenderer=()=>renderCreateClass(existing);
  rememberPage("create-class");
  const currentYear=new Date().getFullYear();
  shell("", "", '<button class="back" id="back">← Back to dashboard</button><form class="form-card class-create-form" id="classForm"><div class="class-create-heading"><span class="teacher-create-kicker">CLASSROOM SETUP</span><h2>Create Classroom</h2><p class="subtext">Enter the class strength to generate the student register automatically.</p></div><div class="class-setup-grid"><div class="field"><label>Academic Year Start</label><input name="academicYearStart" type="number" min="2000" max="2099" value="'+currentYear+'" required></div><div class="field"><label>Class</label><select name="level" required><option value="">Select class</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">Class '+n+'</option>').join("")+'</select></div><div class="field"><label>Student Strength</label><input name="strength" type="number" min="1" max="99" placeholder="e.g. 30" required></div></div><div id="students"></div><button class="primary full" id="saveClassButton" type="submit">Save Classroom</button><div id="formMessage"></div></form>');
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#classForm"),studentHost=view.querySelector("#students"),pad2=n=>String(n).padStart(2,"0");
  const studentId=roll=>String(f.academicYearStart.value||currentYear)+pad2(f.level.value||0)+pad2(roll);
  const updateStudentIds=()=>studentHost.querySelectorAll(".student-row-card").forEach((card,i)=>{card.querySelector(".student-id-value").textContent=f.level.value?studentId(i+1):"Select class";});
  const renderRows=()=>{
    const n=Math.min(99,Math.max(0,Number(f.strength.value)||0));if(!n){studentHost.innerHTML="";return;}
    let html='<div class="student-register-toolbar"><div><h3>Student Register</h3><p>Enter each student’s name, gender and date of birth.</p></div><span class="student-register-count">'+n+' STUDENTS</span></div><div class="student-register-table-head"><span>ROLL</span><span>STUDENT ID</span><span>STUDENT NAME</span><span>GENDER</span><span>DATE OF BIRTH</span><span>SECURITY PIN</span></div>';
    for(let i=0;i<n;i++){
      const roll=i+1;
      html+='<article class="student-row-card"><div class="student-row-number">'+pad2(roll)+'</div><div class="student-row-id"><small>STUDENT ID</small><strong class="student-id-value">'+(f.level.value?studentId(roll):"Select class")+'</strong></div><div class="student-row-name"><label>Student Name</label><input name="studentName" placeholder="Enter student '+roll+' name" required maxlength="80"></div><div class="student-row-gender"><label>Gender</label><select name="studentGender" aria-label="Student '+roll+' gender" required><option value="">Select</option><option value="Boy">Boy</option><option value="Girl">Girl</option></select></div><div class="student-row-dob"><label>Date of Birth</label><input name="studentDob" type="date" aria-label="Student '+roll+' date of birth" required></div><div class="student-row-pin"><label>Security PIN</label><div class="student-pin-control"><input name="studentCodePreview" type="password" placeholder="After DOB" readonly autocomplete="off"><button type="button" class="student-pin-eye" aria-label="Show security PIN" title="Show PIN" data-pin-toggle>◉</button></div></div></article>';
    }
    studentHost.innerHTML=html;
    studentHost.querySelectorAll('input[name="studentDob"]').forEach(input=>input.addEventListener("change",()=>{
      const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value),code=m?String(919720-Number(m[3]+m[2]+m[1].slice(-2))):"";
      const row=input.closest(".student-row-card"),pin=row.querySelector('input[name="studentCodePreview"]');
      pin.value=/^\d{6}$/.test(code)?code:"";
      const eye=row.querySelector("[data-pin-toggle]");eye.textContent="◉";eye.setAttribute("aria-label","Show security PIN");eye.title="Show PIN";pin.type="password";
    }));
    studentHost.querySelectorAll("[data-pin-toggle]").forEach(button=>button.addEventListener("click",()=>{
      const pin=button.parentElement.querySelector('input[name="studentCodePreview"]');if(!pin.value)return;
      const reveal=pin.type==="password";pin.type=reveal?"text":"password";button.textContent=reveal?"◎":"◉";
      button.setAttribute("aria-label",reveal?"Hide security PIN":"Show security PIN");button.title=reveal?"Hide PIN":"Show PIN";
    }));
  };
  f.strength.addEventListener("change",renderRows);f.level.addEventListener("change",updateStudentIds);f.academicYearStart.addEventListener("change",updateStudentIds);
  f.onsubmit=async e=>{
    e.preventDefault();
    const b=f.querySelector("#saveClassButton"),message=f.querySelector("#formMessage"),level=Number(f.level.value),yearStart=Number(f.academicYearStart.value);
    const students=[...studentHost.querySelectorAll(".student-row-card")].map((row,i)=>{
      const name=row.querySelector('[name="studentName"]').value.trim(),dob=row.querySelector('[name="studentDob"]').value||"",m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(dob),code=m?String(919720-Number(m[3]+m[2]+m[1].slice(-2))):"";
      return {rollNumber:i+1,studentId:studentId(i+1),name,dob,gender:row.querySelector('[name="studentGender"]').value,securityCode:/^\d{6}$/.test(code)?code:""};
    });
    if(!Number.isInteger(yearStart)||yearStart<2000||yearStart>2099||!level||!students.length||students.some(s=>s.name.length<2||!s.dob||!s.securityCode||!["Boy","Girl"].includes(s.gender))){
      message.innerHTML='<p class="error">Complete the academic year, class, student names, gender and valid date of birth for every student.</p>';return;
    }
    b.disabled=true;
    try{
      const classId="class-"+level,classRef=doc(db,"classes",classId),existingClass=await getDoc(classRef);
      if(existingClass.exists())throw new Error("This class already exists. Please use the existing class record.");
      const teachersSnap=await getDocs(collection(db,"teachers"));
      const teacherUids=teachersSnap.docs.filter(d=>(d.data().assignments||[]).some(a=>a.classId===classId)).map(d=>d.data().uid).filter(Boolean);
      const savedStudents=await Promise.all(students.map(async s=>{const {securityCodeSalt,securityCodeHash}=await hashStudentSecurityCode(s.securityCode);return {rollNumber:s.rollNumber,studentId:s.studentId,name:s.name,dob:s.dob,gender:s.gender,securityCodeSalt,securityCodeHash};}));
      await setDoc(classRef,{classId,className:"Class "+level,classLevel:level,academicYearStart:yearStart,strength:students.length,students:savedStudents,teacherUids,status:"active",createdBy:currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
      const rows=students.map(s=>'<tr><td>'+s.rollNumber+'</td><td><b>'+escapeHtml(s.studentId)+'</b></td><td>'+escapeHtml(s.name)+'</td><td>'+escapeHtml(s.gender)+'</td><td><div class="student-pin-control"><input type="password" value="'+escapeHtml(s.securityCode)+'" readonly autocomplete="off"><button type="button" class="student-pin-eye" aria-label="Show security PIN" title="Show PIN" data-result-pin-toggle>◉</button></div></td></tr>').join("");
      shell("", "", '<section class="form-card"><h2>Class '+level+' created successfully</h2><p class="notice">Student IDs and security PINs have been generated.</p><div class="table-wrap"><table><thead><tr><th>Roll No.</th><th>Student ID</th><th>Student Name</th><th>Gender</th><th>Security PIN</th></tr></thead><tbody>'+rows+'</tbody></table></div><button class="primary full" id="done">Back to dashboard</button></section>');
      view.querySelectorAll("[data-result-pin-toggle]").forEach(button=>button.addEventListener("click",()=>{
        const pin=button.parentElement.querySelector("input"),reveal=pin.type==="password";pin.type=reveal?"text":"password";button.textContent=reveal?"◎":"◉";
        button.setAttribute("aria-label",reveal?"Hide security PIN":"Show security PIN");
      }));
      view.querySelector("#done").onclick=renderHeadMasterDashboard;
    }catch(error){message.innerHTML='<p class="error">'+escapeHtml(error.message)+'</p>';b.disabled=false;}
  };
}
async function renderTeacherDashboard(mobile){
  activeScreenRenderer=()=>renderTeacherDashboard(mobile);
  rememberPage("teacher-dashboard",{mobile});
  shell("", "", '<div class="loading">Loading your classes…</div>');
  let loadingStage="teacher profile";
  let loadingClassId="";
  try {
    const snap=await getDoc(doc(db,"teachers",mobile));
    if(!snap.exists())throw new Error("Teacher profile not found.");
    const teacher={id:snap.id,...snap.data()};
    const classIds=(teacher.assignments||[]).map(a=>a.classId);
    const classRows=[];
    for(const id of classIds){
      loadingStage="class";
      loadingClassId=id;
      try {
        const c=await getDoc(doc(db,"classes",id));
        if(c.exists())classRows.push({id:c.id,...c.data()});
      } catch(classError) {
        // Teacher authentication is based on the teacher profile, not class membership.
        // A class the teacher cannot read must not block the entire teacher dashboard.
        if(classError.code==="permission-denied") {
          console.warn("Skipping inaccessible teacher class:",id);
          continue;
        }
        throw classError;
      }
    }
    activeScreenRenderer=()=>mountRoleDashboard({
      view,role:"teacher",language,teacher,classes:classRows,
      onHome:switchRoleSelection,
      onLearning:()=>renderLearningAndInspiration(()=>renderTeacherDashboard(mobile),mobile),
      onLogout:lockCurrentRole
    });
    activeScreenRenderer();
  } catch(error) {
    const detail=error.code==="permission-denied"
      ? (loadingStage==="class"
        ? "Firestore permission denied while loading "+loadingClassId+". Check that this teacher UID is included in that class document's teacherUids array."
        : "Firestore permission denied while loading the teacher profile. Check the teachers document read rule.")
      : error.message;
    shell("", "", '<p class="error">'+escapeHtml(detail)+'</p><button class="secondary" id="retry">Retry</button> <button class="secondary" id="logout">Log out</button>');
    view.querySelector("#retry").onclick=()=>renderTeacherDashboard(mobile);
    view.querySelector("#logout").onclick=lockCurrentRole;
  }
}
function renderLearningAndInspiration(onBack,mobile=teacherLoginId){
  rememberPage(currentUser && teacherMobileForUser() ? "learning-teacher" : "learning-headmaster",{mobile});
  activeScreenRenderer=()=>mountLettersPractice({view,language,onBack:()=>{activeScreenRenderer=null;onBack();}});
  activeScreenRenderer();
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function routeAfterAuthReady(){
  if(!authStateResolved||!splashReady)return;
  const savedPage=readPage();
  if(savedPage?.page==="parent-dashboard" && parentAuth.currentUser){
    currentRole="parent";
    if(!hasParentStudentVerification()){
      getParentProfile().then(profile=>profile.registered?renderParentStudentPinVerification(profile):renderWelcome()).catch(()=>renderWelcome());
    }else if(hasPinSession()){appPinUnlocked=true;restoreLastPage().catch(()=>renderWelcome());}
    else if(hasAppPin())renderAppPinUnlock();
    else renderAppPinSetup();
    return;
  }
  // Do not wait for Firestore during anonymous-session startup.
  // Parent status is checked after the user selects Parent.
  if(currentUser?.isAnonymous&&!hasAppPin()){
    renderWelcome();
    return;
  }
  if(currentUser){
    if(hasPinSession()){
      appPinUnlocked=true;
      restoreLastPage().catch(error=>{
        console.error("Unable to restore the previous Digital Mana Badi screen:",error);
        try{sessionStorage.removeItem(PIN_SESSION_KEY);}catch{}
        appPinUnlocked=false;
        renderWelcome();
      });
    }
    else if(hasAppPin())renderAppPinUnlock();
    else renderAppPinSetup();
  } else renderWelcome();
}
onAuthStateChanged(auth,user=>{
  currentUser=user||null;
  authStateResolved=true;
  if(authFlowInProgress)return;
  if(splashReady)routeAfterAuthReady();
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}
const footerTrigger=document.querySelector("#footerTrigger");
const contactPopup=document.querySelector("#giContactPopup");
const closeContactPopup=()=>{
  if(!contactPopup)return;
  contactPopup.hidden=true;
  document.body.classList.remove("contact-popup-open");
  footerTrigger?.focus();
};
function updateContactPopupLanguage(){
  if(!contactPopup)return;
  const te=language==="te";
  const title=document.querySelector("#giContactTitle");
  const description=document.querySelector("#giContactDescription");
  const tagline=document.querySelector("#giContactTagline");
  const whatsapp=document.querySelector("#giWhatsappLabel");
  const link=document.querySelector("#giWhatsappLink");
  if(title)title.textContent=te?"మీ పాఠశాల డిజిటల్ అవసరాల కోసం":"For Your School's Digital Needs";
  if(description)description.textContent=te
    ?"మీ పాఠశాల కోసం వెబ్‌సైట్లు, యాప్స్ మరియు సృజనాత్మక డిజిటల్ పరిష్కారాలను రూపొందించుకుందాం."
    :"Let's create websites, apps and creative digital solutions for your school.";
  if(tagline)tagline.textContent=te?"మీ ఆలోచనలకు డిజిటల్ రూపం":"Turning Ideas into Digital Experiences";
  if(whatsapp)whatsapp.textContent=te?"WhatsApp ద్వారా సంప్రదించండి":"Chat with us on WhatsApp";
  if(link)link.href=te
    ?"https://wa.me/918985361991?text="+encodeURIComponent("నమస్కారం GI Creative Space, మా పాఠశాల డిజిటల్ అవసరాల గురించి మాట్లాడాలనుకుంటున్నాము.")
    :"https://wa.me/918985361991?text="+encodeURIComponent("Hello GI Creative Space, I would like to discuss digital solutions for my school.");
}
if(footerTrigger&&contactPopup){
  const openContactPopup=()=>{updateContactPopupLanguage();contactPopup.hidden=false;document.body.classList.add("contact-popup-open");document.querySelector("#giContactClose")?.focus();};
  footerTrigger.addEventListener("click",openContactPopup);
  footerTrigger.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openContactPopup();}});
  document.querySelector("#giContactClose")?.addEventListener("click",closeContactPopup);
  contactPopup.addEventListener("click",event=>{if(event.target===contactPopup)closeContactPopup();});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!contactPopup.hidden)closeContactPopup();});
  updateContactPopupLanguage();
}

showTributeSplash(() => {
  splashReady=true;
  routeAfterAuthReady();
}, 2000);
