import { showTributeSplash } from "./shared/tribute-splash.js";
import { mountLettersPractice } from "./modules/letters-practice.js";
import { mountRoleDashboard } from "./modules/role-dashboards.js";
import { APP_CONFIG } from "../config/school-config.js";
import { auth, db, functions } from "./firebase-client.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { doc, getDoc, getDocs, collection, query, where } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-functions.js";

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
function appPinStorageKey() { return currentUser?.uid ? `${APP_PIN_KEY}:${currentUser.uid}` : APP_PIN_KEY; }
function markPinUnlocked() { appPinUnlocked=true; try{if(currentUser?.uid)sessionStorage.setItem(PIN_SESSION_KEY,currentUser.uid);}catch{} }
function hasPinSession() { try{return !!currentUser?.uid && sessionStorage.getItem(PIN_SESSION_KEY)===currentUser.uid;}catch{return false;} }
function clearPinSession(){try{sessionStorage.removeItem(PIN_SESSION_KEY);sessionStorage.removeItem(PAGE_STATE_KEY);}catch{}appPinUnlocked=false;}
async function restoreLastPage() {
  const saved=readPage();
  if(!saved || !currentUser) return renderWelcome();
  switch(saved.page) {
    case "welcome": return renderWelcome();
    case "headmaster-login": return renderHeadMasterLogin();
    case "headmaster-dashboard": {
      const adminSnap=await getDoc(doc(db,"platformAdmins",currentUser.uid));
      const adminData=adminSnap.exists()?adminSnap.data():{};
      if(adminData.role!=="HEAD_MASTER"||adminData.status!=="active") return renderWelcome();
      return renderHeadMasterDashboard();
    }
    case "teacher-dashboard": {
      const mobile=String(currentUser.uid||"").startsWith("teacher_")?String(currentUser.uid).slice(8):"";
      if(!mobile || mobile!==(saved.data.mobile||"")) return renderWelcome();
      return renderTeacherDashboard(mobile);
    }
    case "create-teacher": return renderCreateTeacher();
    case "create-class": return renderCreateClass([]);
    case "learning-headmaster": return renderLearningAndInspiration(renderHeadMasterDashboard,"");
    case "learning-teacher": {
      const mobile=String(currentUser.uid||"").startsWith("teacher_")?String(currentUser.uid).slice(8):"";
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
  if(!currentUser?.uid) throw new Error("Sign in before setting your App PIN.");
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = btoa(String.fromCharCode(...saltBytes));
  const hash = await hashAppPin(pin,salt);
  localStorage.setItem(appPinStorageKey(),JSON.stringify({salt,hash}));
}
function readStoredAppPin() {
  try {
    const key=appPinStorageKey();
    let raw=localStorage.getItem(key);
    if(!raw && currentUser?.uid){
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
function renderAppPinSetup() {
  activeScreenRenderer=null;
  shell("", "", `<form class="form-card" id="devicePinSetup"><h2>${t("ఫోన్ App PIN సెట్ చేయండి","Set Your Phone App PIN")}</h2><p class="subtext">${t("ఈ ఫోన్‌లో App తెరిచినప్పుడు అడిగే 4 అంకెల PIN సెట్ చేయండి.","Create a 4-digit PIN required whenever this app is opened on this phone.")}</p><div class="field"><label>${t("కొత్త 4 అంకెల PIN","New 4-digit PIN")}</label><input name="pin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="new-password" required></div><div class="field"><label>${t("PIN మళ్లీ నమోదు చేయండి","Confirm PIN")}</label><input name="confirm" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="new-password" required></div><button class="primary full" type="submit">${t("PIN సేవ్ చేయండి","Save App PIN")}</button><div id="formMessage"></div></form>`);
  view.querySelector("#devicePinSetup").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");
    if(f.pin.value!==f.confirm.value){f.querySelector("#formMessage").innerHTML='<p class="error">PINs do not match.</p>';return;}
    b.disabled=true;
    try{await saveAppPin(f.pin.value);markPinUnlocked();renderWelcome();}
    catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
function renderAppPinUnlock() {
  activeScreenRenderer=null; appPinUnlocked=false;
  shell("", "", `<form class="form-card" id="devicePinUnlock"><h2>${t("App PIN నమోదు చేయండి","Enter App PIN")}</h2><p class="subtext">${t("మీ ఫోన్‌లో Digital Mana Badi తెరవడానికి 4 అంకెల PIN నమోదు చేయండి.","Enter your 4-digit phone App PIN to continue.")}</p><div class="field"><label>4-digit App PIN</label><input name="pin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="current-password" required autofocus></div><button class="primary full" type="submit">${t("తెరవండి","Unlock")}</button><div id="formMessage"></div></form>`);
  view.querySelector("#devicePinUnlock").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;
    if(await verifyAppPin(f.pin.value)){markPinUnlocked();restoreLastPage();}
    else{f.querySelector("#formMessage").innerHTML='<p class="error">Incorrect App PIN. Try again.</p>';b.disabled=false;f.pin.value="";f.pin.focus();}
  };
}
async function openSelectedRole(role) {
  if(!currentUser) {
    if(role==="headmaster")return renderHeadMasterLogin();
    if(role==="teacher")return renderTeacherLogin();
    if(role==="parent")return showMessage(t("తల్లిదండ్రుల నిజమైన లాగిన్ తదుపరి దశలో ప్రారంభమవుతుంది.","Parent sign-in will be enabled in the next implementation step."));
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
      const mobile=String(currentUser.uid||"").startsWith("teacher_")?String(currentUser.uid).slice(8):"";
      if(!mobile)throw new Error("This signed-in account is not a Teacher account.");
      return renderTeacherDashboard(mobile);
    }
    if(role==="parent")return showMessage(t("తల్లిదండ్రుల లాగిన్ ఇంకా అందుబాటులో లేదు.","Parent login is not available yet."));
  } catch(error){showMessage(escapeHtml(error.message),"error");}
}


function updateHeaderControls() {
  const languageButton = document.querySelector("#languageToggle");
  const themeButton = document.querySelector("#themeToggle");
  languageButton.textContent = language === "te" ? "అ" : "A";
  languageButton.setAttribute("aria-label", language === "te" ? "Switch to English" : "తెలుగులోకి మార్చండి");
  languageButton.title = language === "te" ? "English" : "తెలుగు";
  const dark = document.documentElement.dataset.theme === "dark";
  themeButton.textContent = dark ? "☀" : "☾";
  themeButton.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  themeButton.title = dark ? "Light theme" : "Soft green theme";
}
document.documentElement.dataset.theme = localStorage.getItem("dmb-theme") === "dark" ? "dark" : "light";
document.querySelector("#languageToggle").addEventListener("click", () => {
  language = language === "te" ? "en" : "te";
  localStorage.setItem("dmb-language", language);
  if (activeScreenRenderer) activeScreenRenderer(); else renderWelcome();
  updateHeaderControls();
});
document.querySelector("#themeToggle").addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem("dmb-theme", nextTheme);
  updateHeaderControls();
});
updateHeaderControls();
document.querySelector("#homeLink").addEventListener("click", e => { e.preventDefault(); renderWelcome(); });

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
      <div class="welcome-honourees" aria-label="B. V. Raju, C. V. P. Murthy Raju and D. N. Raju">
        <h2>${t("శ్రీ బి.వి. రాజు","Sri B. V. Raju")}</h2>
        <h2>${t("శ్రీ సి.వి.పి. మూర్తి రాజు","Sri C. V. P. Murthy Raju")}</h2>
        <h2>${t("శ్రీ దంతులూరి నారాయణ రాజు","Sri D. N. Raju")}</h2>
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
  const isSuper=expectedRole==="GI_SUPER_ADMIN";
  const heading=isSuper?t("GI సూపర్ అడ్మిన్ లాగిన్","GI Super Admin Login"):t("ప్రధానోపాధ్యాయుల లాగిన్","Head Master Login");
  const subtitle=isSuper?t("GI Education నిర్వాహక ఖాతాతో లాగిన్ అవ్వండి","Sign in with your GI Super Admin account"):t("మీ పాఠశాల నిర్వాహక ఖాతాతో లాగిన్ అవ్వండి","Sign in with your school administrator account");
  shell("", "", `
    <button class="back" id="back">← ${t("వెనక్కి","Back")}</button>
    <form class="form-card" id="adminLogin">
      <h2>${heading}</h2><p class="subtext">${subtitle}</p>
      <div class="field"><label>${t("ఇమెయిల్","Email")}</label><input name="email" type="email" autocomplete="username" required></div>
      <div class="field"><label>${t("పాస్‌వర్డ్","Password")}</label><input name="password" type="password" autocomplete="current-password" required></div>
      <button class="primary full" type="submit">${t("లాగిన్","Sign in")}</button><div id="formMessage"></div>
    </form>`);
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
      authFlowInProgress=false;
      if(!hasAppPin()) return renderAppPinSetup();
      if(!appPinUnlocked) return renderAppPinUnlock();
      if(isSuper)renderSuperAdminDashboard();else renderHeadMasterDashboard();
    }catch(error){authFlowInProgress=false;form.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;button.disabled=false;}
  });
}
function renderSuperAdminDashboard(){
  shell("", "", `
    <div class="dashboard-head"><div><h1>${t("GI సూపర్ అడ్మిన్ డాష్‌బోర్డ్","GI Super Admin Dashboard")}</h1><p>${t("GI Education ప్లాట్‌ఫామ్ నిర్వహణ","GI Education platform administration")}</p></div><button class="secondary" id="logout">${t("లాగ్ అవుట్","Log out")}</button></div>
    <section class="panel"><h2>${t("స్వాగతం","Welcome")}</h2><p class="subtext">${t("మీ GI Super Admin ఖాతా విజయవంతంగా ధృవీకరించబడింది.","Your GI Super Admin account has been verified.")}</p><p class="notice">${t("పాఠశాలల నిర్వహణ మరియు GI స్థాయి ఫీచర్లు తదుపరి దశల్లో జోడించబడతాయి.","School management and GI-level tools will be added in upcoming phases.")}</p></section>`);
  view.querySelector("#logout").onclick=async()=>{await signOut(auth);currentUser=null;clearPinSession();renderWelcome();};
}
function renderTeacherLogin() {
  shell("", "", `
    <button class="back" id="back">← ${t("వెనక్కి","Back")}</button>
    <form class="form-card" id="teacherLogin">
      <h2>${t("ఉపాధ్యాయుల లాగిన్","Teacher Login")}</h2><p class="subtext">${t("మొబైల్ నంబర్ మరియు PIN నమోదు చేయండి","Enter your mobile number and PIN")}</p>
      <div class="field"><label>${t("మొబైల్ నంబర్","Mobile Number")}</label><input name="mobile" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required></div>
      <div class="field"><label>PIN</label><input name="pin" inputmode="numeric" maxlength="6" pattern="[0-9]{4,6}" required></div>
      <button class="primary full" type="submit">${t("కొనసాగించండి","Continue")}</button><div id="formMessage"></div>
    </form>`);
  view.querySelector("#back").onclick=renderWelcome;
  view.querySelector("#teacherLogin").addEventListener("submit",async e=>{
    e.preventDefault(); const form=e.currentTarget; const button=form.querySelector("button[type=submit]"); button.disabled=true;
    try {
      authFlowInProgress=true;
      teacherLoginId=form.mobile.value.trim();
      const result=await httpsCallable(functions,"teacherLogin")({mobile:teacherLoginId,pin:form.pin.value});
      if(result.data.requiresPinSetup) return renderTeacherPinSetup(teacherLoginId,form.pin.value);
      const {user}=await import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js");
      const {signInWithCustomToken}=await import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js");
      const credential=await signInWithCustomToken(auth,result.data.customToken);
      currentUser=credential.user; authFlowInProgress=false; if(!hasAppPin())return renderAppPinSetup(); if(!appPinUnlocked)return renderAppPinUnlock(); renderWelcome();
    } catch(error) { authFlowInProgress=false; form.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`; button.disabled=false; }
  });
}
function renderTeacherPinSetup(mobile,masterPin) {
  shell("", "", `<form class="form-card" id="pinSetup"><h2>${t("కొత్త PIN సెట్ చేయండి","Set Your New PIN")}</h2><p class="subtext">${t("మొదటి లాగిన్ కోసం మీ వ్యక్తిగత 4 అంకెల PIN సెట్ చేయండి.","Create your personal 4-digit PIN for future logins.")}</p><div class="field"><label>${t("కొత్త 4 అంకెల PIN","New 4-digit PIN")}</label><input name="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></div><div class="field"><label>${t("PIN మళ్లీ నమోదు చేయండి","Confirm PIN")}</label><input name="confirm" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></div><button class="primary full">${t("PIN సేవ్ చేయండి","Save PIN")}</button><div id="formMessage"></div></form>`);
  view.querySelector("#pinSetup").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button");
    if(f.pin.value!==f.confirm.value){f.querySelector("#formMessage").innerHTML='<p class="error">PINs do not match.</p>';return;}
    b.disabled=true;
    try{const result=await httpsCallable(functions,"setTeacherPin")({mobile,masterPin,newPin:f.pin.value});
      const {signInWithCustomToken}=await import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js");
      const credential=await signInWithCustomToken(auth,result.data.customToken);
      currentUser=credential.user;authFlowInProgress=false;
      if(!hasAppPin()) return renderAppPinSetup();
      if(!appPinUnlocked) return renderAppPinUnlock();
      return renderWelcome();
    }catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function renderHeadMasterDashboard() {
  rememberPage("headmaster-dashboard");
  shell("", "", '<div class="loading">Loading school dashboard…</div>');
  try {
    const [teachersSnap, classesSnap] = await Promise.all([
      getDocs(collection(db, "teachers")),
      getDocs(collection(db, "classes"))
    ]);
    const teacherRows = teachersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const classRows = classesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    activeScreenRenderer = () => mountRoleDashboard({
      view, role: "headmaster", language,
      onHome: renderWelcome,
      onLearning: () => renderLearningAndInspiration(renderHeadMasterDashboard),
      onAddTeacher: renderCreateTeacher,
      onCreateClass: () => renderCreateClass(classRows)
    });
    activeScreenRenderer();
  } catch (error) {
    shell("", "", `<p class="error">${escapeHtml(error.message)}</p><button class="secondary" id="retry">Retry</button>`);
    view.querySelector("#retry").onclick = renderHeadMasterDashboard;
  }
}
async function renderCreateTeacher(){
  rememberPage("create-teacher");
  const classesSnap=await getDocs(collection(db,"classes"));
  const classes=classesSnap.docs.map(d=>({id:d.id,...d.data()}));
  const subjectsForClass=classId=>Number(String(classId).replace("class-",""))<=2?["Telugu","English","Maths"]:["Telugu","English","Maths","EVS"];
  const assignmentsByClass=new Map();
  const classLabel=c=>c.className||c.name||c.id;
  const subjectAreaMarkup=()=>{
    if(!assignmentsByClass.size)return '<div class="teacher-assignment-empty"><span>＋</span><strong>No classes added yet</strong><small>Select a class above and add it to assign subjects.</small></div>';
    return [...assignmentsByClass.entries()].map(([classId,selectedSubjects])=>{
      const cls=classes.find(c=>c.id===classId);
      const label=escapeHtml(cls?classLabel(cls):classId);
      return '<section class="teacher-assignment-card" data-assignment-class="'+escapeHtml(classId)+'"><div class="teacher-assignment-card-head"><div><span class="teacher-assignment-kicker">CLASS ASSIGNMENT</span><h3>'+label+'</h3><p>Choose the subjects this teacher will handle.</p></div><button type="button" class="teacher-remove-class" data-remove-class="'+escapeHtml(classId)+'" aria-label="Remove '+label+'">Remove</button></div><div class="teacher-subject-options">'+subjectsForClass(classId).map(subject=>'<label class="teacher-subject-option '+(selectedSubjects.has(subject)?"is-selected":"")+'"><input type="checkbox" data-assignment-subject="'+escapeHtml(classId)+'" value="'+subject+'" '+(selectedSubjects.has(subject)?"checked":"")+'><span class="teacher-subject-check" aria-hidden="true">✓</span><span>'+subject+'</span></label>').join("")+'</div><div class="teacher-assignment-foot"><span>'+selectedSubjects.size+' selected</span><small>'+subjectsForClass(classId).length+' available subjects</small></div></section>';
    }).join("");
  };
  shell("", "", '<button class="back" id="back">← Back to dashboard</button><form class="form-card teacher-create-form" id="teacherForm"><div class="teacher-create-heading"><span class="teacher-create-icon" aria-hidden="true">＋</span><div><span class="teacher-create-kicker">SCHOOL TEAM</span><h2>Add Teacher</h2><p class="subtext">Create a teacher account and assign classes and subjects.</p></div></div><div class="teacher-form-section"><div class="teacher-form-section-title"><span>01</span><div><h3>Teacher Details</h3><p>Enter the teacher personal and contact information.</p></div></div><div class="field"><label>Teacher Name</label><input name="name" required maxlength="80" autocomplete="name" placeholder="Enter full name"></div><div class="form-grid"><div class="field"><label>Gender</label><select name="gender" required><option value="">Select gender</option><option>Female</option><option>Male</option><option>Other</option></select></div><div class="field"><label>Mobile Number</label><input name="mobile" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required placeholder="10-digit mobile number"></div></div><div class="field"><label>Date of Birth</label><input name="dob" type="date" required></div></div><div class="teacher-form-section teacher-assignment-section"><div class="teacher-form-section-title"><span>02</span><div><h3>Class & Subject Assignment</h3><p>Add one or more classes, then tick the subjects assigned to this teacher.</p></div></div>'+(classes.length?'<div class="teacher-class-picker"><div class="field"><label for="teacherClassSelect">Choose Class</label><select id="teacherClassSelect"><option value="">Select a class to add</option>'+classes.map(c=>'<option value="'+escapeHtml(c.id)+'">'+escapeHtml(classLabel(c))+'</option>').join("")+'</select></div><button type="button" class="teacher-add-class" id="addTeacherClass" disabled><span>＋</span> Add Class</button></div><div class="teacher-assignment-list" id="subjectArea">'+subjectAreaMarkup()+'</div>':'<p class="notice">No classes are available yet. Create a class first, then return here to assign subjects.</p>')+'</div><div class="teacher-assignment-summary" id="teacherAssignmentSummary"><span class="teacher-summary-icon">✓</span><span><strong id="teacherAssignmentCount">0 classes added</strong><small>At least one subject is required for every assigned class.</small></span></div><button class="primary full teacher-create-submit" type="submit" '+(classes.length?"":"disabled")+'>Create Teacher <span aria-hidden="true">→</span></button><div id="formMessage"></div></form>');
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#teacherForm");
  const classSelect=f.querySelector("#teacherClassSelect");
  const addClassButton=f.querySelector("#addTeacherClass");
  const subjectArea=f.querySelector("#subjectArea");
  const updateAssignmentUI=()=>{
    if(subjectArea)subjectArea.innerHTML=subjectAreaMarkup();
    const count=assignmentsByClass.size;
    const countNode=f.querySelector("#teacherAssignmentCount");
    if(countNode)countNode.textContent=count+" "+(count===1?"class":"classes")+" added";
    if(classSelect){
      const current=classSelect.value;
      [...classSelect.options].forEach(option=>{if(option.value)option.disabled=assignmentsByClass.has(option.value);});
      if(current&&assignmentsByClass.has(current))classSelect.value="";
      addClassButton.disabled=!classSelect.value||assignmentsByClass.has(classSelect.value);
    }
  };
  if(classSelect){
    classSelect.addEventListener("change",()=>{addClassButton.disabled=!classSelect.value||assignmentsByClass.has(classSelect.value);});
    addClassButton.addEventListener("click",()=>{
      const classId=classSelect.value;
      if(!classId||assignmentsByClass.has(classId))return;
      assignmentsByClass.set(classId,new Set());
      updateAssignmentUI();
    });
    subjectArea.addEventListener("change",event=>{
      const input=event.target.closest("input[data-assignment-subject]");
      if(!input)return;
      const selected=assignmentsByClass.get(input.dataset.assignmentSubject);
      if(!selected)return;
      if(input.checked)selected.add(input.value);else selected.delete(input.value);
      const card=input.closest(".teacher-assignment-card");
      const count=card?.querySelector(".teacher-assignment-foot span");
      if(count)count.textContent=selected.size+" selected";
      input.closest(".teacher-subject-option")?.classList.toggle("is-selected",input.checked);
    });
    subjectArea.addEventListener("click",event=>{
      const remove=event.target.closest("[data-remove-class]");
      if(!remove)return;
      assignmentsByClass.delete(remove.dataset.removeClass);
      updateAssignmentUI();
    });
  }
  f.onsubmit=async e=>{
    e.preventDefault();
    const b=f.querySelector("button[type=submit]");
    const assignments=[...assignmentsByClass.entries()].map(([classId,subjects])=>({classId,subjects:[...subjects]}));
    const message=f.querySelector("#formMessage");
    if(!assignments.length||assignments.some(a=>!a.subjects.length)){
      message.innerHTML='<p class="error">Add at least one class and select one or more subjects for every class.</p>';
      f.querySelector(".teacher-assignment-section")?.scrollIntoView({behavior:"smooth",block:"center"});
      return;
    }
    b.disabled=true;
    try{
      const fd=new FormData(f);
      const result=await httpsCallable(functions,"createTeacher")({name:String(fd.get("name")||"").trim(),gender:String(fd.get("gender")||""),mobile:String(fd.get("mobile")||"").replace(/\D/g,""),dob:String(fd.get("dob")||""),assignments});
      shell("", "", '<section class="form-card"><h2>Teacher created</h2><p class="success">Save this initial Master PIN and share it privately with the teacher. It will not be shown again.</p><div class="notice">Mobile: <b>'+escapeHtml(result.data.mobile)+'</b><br>Master PIN: <b>'+escapeHtml(result.data.masterPin)+'</b></div><button class="primary full" id="done">Back to dashboard</button></section>');
      view.querySelector("#done").onclick=renderHeadMasterDashboard;
    }catch(error){
      message.innerHTML='<p class="error">'+escapeHtml(error.message)+'</p>';
      b.disabled=false;
    }
  };
}
async function renderCreateClass(existing){
  rememberPage("create-class");
  shell("", "", `<button class="back" id="back">← Back to dashboard</button><form class="form-card" id="classForm"><h2>Create Class</h2><p class="subtext">Classes 1–5 only. No sections or academic year.</p><div class="field"><label>Class</label><select name="level" required><option value="">Select class</option>${[1,2,3,4,5].map(n=>`<option value="${n}">Class ${n}</option>`).join("")}</select></div><div class="field"><label>Student Strength</label><input name="strength" type="number" min="1" max="100" required></div><div id="students"></div><button class="primary full">Save Class</button><div id="formMessage"></div></form>`);
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#classForm");
  f.strength.addEventListener("input",()=>{const n=Math.min(100,Math.max(0,Number(f.strength.value)||0));view.querySelector("#students").innerHTML=Array.from({length:n},(_,i)=>`<div class="student-row"><label>Roll Number ${i+1}</label><input name="studentName" placeholder="Student ${i+1} name" required maxlength="80"><input name="studentDob" type="date" aria-label="Roll ${i+1} date of birth" required><div class="field"><label>Gender</label><select name="studentGender" aria-label="Roll ${i+1} gender" required><option value="">Select gender</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option></select></div><div class="field"><label>Auto-generated Security Code</label><input name="studentCodePreview" placeholder="Enter DOB" readonly></div></div>`).join("");view.querySelectorAll('input[name="studentDob"]').forEach(input=>input.addEventListener("change",()=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value);const code=m?String(919720-Number(m[3]+m[2]+m[1].slice(-2))):"";input.closest(".student-row").querySelector('input[name="studentCodePreview"]').value=/^\d{6}$/.test(code)?code:"";}));});
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector(".primary");b.disabled=true;
    const level=Number(f.level.value),students=[...f.querySelectorAll('input[name="studentName"]')].map((el,i)=>{const dob=f.querySelectorAll('input[name="studentDob"]')[i].value||"",m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(dob),code=m?String(919720-Number(m[3]+m[2]+m[1].slice(-2))):"";return {rollNumber:i+1,name:el.value.trim(),dob,gender:f.querySelectorAll('select[name="studentGender"]')[i].value,securityCode:/^\d{6}$/.test(code)?code:""};});
    if(students.some(s=>!s.dob||!s.securityCode||!["Male","Female","Other"].includes(s.gender))){f.querySelector("#formMessage").innerHTML='<p class="error">Enter a valid date of birth and select gender for every student.</p>';b.disabled=false;return;}
    try{const result=await httpsCallable(functions,"createClass")({classLevel:level,strength:students.length,students});const rows=(result.data.students||[]).map(s=>`<tr><td>${s.rollNumber}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.gender)}</td><td><b>${escapeHtml(s.securityCode)}</b></td></tr>`).join("");shell("", "", `<section class="form-card"><h2>Class ${level} created successfully</h2><p class="notice">Save these student security codes securely. They are shown once and should be shared privately with each parent.</p><div class="table-wrap"><table><thead><tr><th>Roll No.</th><th>Student Name</th><th>Gender</th><th>Security Code</th></tr></thead><tbody>${rows}</tbody></table></div><button class="primary full" id="done">Back to dashboard</button></section>`);view.querySelector("#done").onclick=renderHeadMasterDashboard;}
    catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function renderTeacherDashboard(mobile){
  rememberPage("teacher-dashboard",{mobile});
  shell("", "", '<div class="loading">Loading your classes…</div>');
  try{const snap=await getDoc(doc(db,"teachers",mobile));if(!snap.exists())throw new Error("Teacher profile not found.");
    const teacher=snap.data();const classIds=(teacher.assignments||[]).map(a=>a.classId);
    shell("", "", `<div class="dashboard-head"><div><h1>Welcome, ${escapeHtml(teacher.name)}</h1><p>Teacher Dashboard</p></div><div><button class="secondary" id="teacherHome">${t("హోమ్","Home")}</button> <button class="secondary" id="logout">Log out</button></div></div><section class="panel"><h2>Your Assigned Classes</h2><div class="data-list">${(teacher.assignments||[]).map(a=>`<div class="data-item"><div><strong>${escapeHtml(a.className||a.classId)}</strong><small>${a.subjects.map(escapeHtml).join(" · ")}</small></div></div>`).join("")||'<div class="empty">No classes assigned.</div>'}</div></section><section class="panel learning-entry-panel"><div class="learning-entry-copy"><span class="learning-entry-icon" aria-hidden="true">✎</span><div><h2>${t("అభ్యాసం & ప్రేరణ","Learning & Inspiration")}</h2><p>${t("విద్యార్థులతో కలిసి అక్షరాల రాత అభ్యాసం చేయండి","Practice letter writing together with students")}</p></div></div><button class="primary" id="openLearning">${t("అభ్యాసం ప్రారంభించండి","Start Practice")}</button></section>`);
    view.querySelector("#logout").onclick=async()=>{await signOut(auth);currentUser=null;clearPinSession();renderWelcome();};
    view.querySelector("#openLearning").onclick=()=>renderLearningAndInspiration(()=>renderTeacherDashboard(mobile),mobile);
  }catch(error){shell("", "", `<p class="error">${escapeHtml(error.message)}</p><button class="secondary" id="logout">Log out</button>`);view.querySelector("#logout").onclick=async()=>{await signOut(auth);renderWelcome();};}
}
function renderLearningAndInspiration(onBack,mobile=teacherLoginId){
  rememberPage(currentUser && String(currentUser.uid||"").startsWith("teacher_") ? "learning-teacher" : "learning-headmaster",{mobile});
  activeScreenRenderer=()=>mountLettersPractice({view,language,onBack:()=>{activeScreenRenderer=null;onBack();}});
  activeScreenRenderer();
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function routeAfterAuthReady(){
  if(!authStateResolved||!splashReady)return;
  if(currentUser){
    if(hasPinSession()){appPinUnlocked=true;restoreLastPage();}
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
if(footerTrigger){
  let holdTimer=null;
  const cancelHold=()=>{if(holdTimer)clearTimeout(holdTimer);holdTimer=null;};
  footerTrigger.addEventListener("pointerdown",()=>{cancelHold();holdTimer=setTimeout(()=>{currentRole="superadmin";renderSuperAdminLogin();},900);});
  ["pointerup","pointerleave","pointercancel"].forEach(name=>footerTrigger.addEventListener(name,cancelHold));
  footerTrigger.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();currentRole="superadmin";renderSuperAdminLogin();}});
}

showTributeSplash(() => { splashReady=true; routeAfterAuthReady(); }, 2000);
