import { showTributeSplash } from "./shared/tribute-splash.js";
import { mountLettersPractice } from "./modules/letters-practice.js";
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
    renderDemoDashboard(role);
  }));
}
function renderDemoDashboard(role) {
  activeScreenRenderer = () => renderDemoDashboard(role);
  const config = {
    headmaster: { title: t("ప్రధానోపాధ్యాయుల డాష్‌బోర్డ్","Head Master Dashboard"), subtitle: t("పాఠశాల నిర్వహణ","School administration"), items: [["＋","ఉపాధ్యాయుడిని చేర్చండి","Add Teacher"],["▦","తరగతిని సృష్టించండి","Create Classroom"],["♙","ఉపాధ్యాయుల జాబితా","Teachers List"],["▤","తరగతుల జాబితా","Classrooms List"],["✓","హాజరు పర్యవేక్షణ","Attendance Monitoring"],["✎","క్లాస్ డైరీ పర్యవేక్షణ","Class Diary Monitoring"],["▣","నోటీసుల నిర్వహణ","Notice Management"]] },
    teacher: { title: t("ఉపాధ్యాయుల డాష్‌బోర్డ్","Teacher Dashboard"), subtitle: t("బోధన మరియు తరగతి కార్యకలాపాలు","Teaching and classroom activities"), items: [["▦","నా తరగతులు","My Classes"],["✓","రోజువారీ హాజరు","Daily Attendance"],["✎","క్లాస్ డైరీ","Class Diary"],["▣","నోటీసులు","Notices"]] },
    parent: { title: t("తల్లిదండ్రుల డాష్‌బోర్డ్","Parent Dashboard"), subtitle: t("మీ పిల్లల పాఠశాల సమాచారం","Your child's school information"), items: [["♙","పిల్లల వివరాలు","Child Profile"],["✓","హాజరు వివరాలు","Attendance"],["✎","క్లాస్ డైరీ","Class Diary"],["▣","పాఠశాల నోటీసులు","School Notices"]] }
  }[role];
  if (!config) return renderWelcome();
  const cards = config.items.map(([icon,te,en],index) => '<button type="button" class="panel demo-feature-card" data-demo-feature="' + index + '"><span class="learning-entry-icon" aria-hidden="true">' + icon + '</span><strong>' + t(te,en) + '</strong><span aria-hidden="true">›</span></button>').join("");
  shell("", "", '<div class="dashboard-head"><div><h1>' + config.title + '</h1><p>' + config.subtitle + '</p></div><button class="secondary" id="demoHome">' + t("హోమ్","Home") + '</button></div><p class="notice">' + t("డెమో మోడ్ — ప్రస్తుతం నమూనా స్క్రీన్ మాత్రమే. లాగిన్ మరియు నిజమైన డేటా కనెక్షన్ అన్ని ఫీచర్లు పూర్తయ్యాక ప్రారంభిస్తాము.","DEMO MODE — Preview screens only. Login and live data connections will be enabled after all features are completed.") + '</p><section class="demo-feature-grid">' + cards + '</section>' + (role !== "parent" ? '<section class="panel learning-entry-panel"><div class="learning-entry-copy"><span class="learning-entry-icon" aria-hidden="true">✎</span><div><h2>' + t("అభ్యాసం & ప్రేరణ","Learning & Inspiration") + '</h2><p>' + t("అక్షరాల రాత అభ్యాసం","Letter-writing practice") + '</p></div></div><button class="primary" id="openLearning">' + t("ప్రారంభించండి","Open") + '</button></section>' : ''));
  view.querySelector("#demoHome").onclick = renderWelcome;
  view.querySelectorAll("[data-demo-feature]").forEach(button => button.addEventListener("click", () => { const item = config.items[Number(button.dataset.demoFeature)]; showMessage(t("ఈ ఫీచర్ డెవలప్‌మెంట్‌లో ఉంది: ","This feature is being developed: ") + t(item[1],item[2])); }));
  const learningButton = view.querySelector("#openLearning");
  if (learningButton) learningButton.onclick = () => renderLearningAndInspiration(() => renderDemoDashboard(role));
}
function showMessage(message, kind="notice") {
  const old = view.querySelector(".notice,.error,.success");
  if (old) old.remove();
  const p = document.createElement("p"); p.className = kind; p.textContent = message;
  view.prepend(p);
}
function renderHeadMasterLogin() { renderAdminLogin("HEAD_MASTER"); }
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
      const credential=await signInWithEmailAndPassword(auth,form.elements.email.value.trim(),form.elements.password.value);
      const snap=await getDoc(doc(db,"platformAdmins",credential.user.uid));
      const data=snap.exists()?snap.data():{};
      if(!snap.exists()||data.role!==expectedRole||data.status!=="active"){
        await signOut(auth);
        throw new Error(isSuper?t("ఈ ఖాతాకు GI Super Admin అనుమతి లేదు.","This account is not an active GI Super Admin."):t("ఈ ఖాతాకు ప్రధానోపాధ్యాయుల అనుమతి లేదు.","This account is not an active Head Master."));
      }
      currentUser=credential.user;
      if(isSuper)renderSuperAdminDashboard();else renderHeadMasterDashboard();
    }catch(error){form.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;button.disabled=false;}
  });
}
function renderSuperAdminDashboard(){
  shell("", "", `
    <div class="dashboard-head"><div><h1>${t("GI సూపర్ అడ్మిన్ డాష్‌బోర్డ్","GI Super Admin Dashboard")}</h1><p>${t("GI Education ప్లాట్‌ఫామ్ నిర్వహణ","GI Education platform administration")}</p></div><button class="secondary" id="logout">${t("లాగ్ అవుట్","Log out")}</button></div>
    <section class="panel"><h2>${t("స్వాగతం","Welcome")}</h2><p class="subtext">${t("మీ GI Super Admin ఖాతా విజయవంతంగా ధృవీకరించబడింది.","Your GI Super Admin account has been verified.")}</p><p class="notice">${t("పాఠశాలల నిర్వహణ మరియు GI స్థాయి ఫీచర్లు తదుపరి దశల్లో జోడించబడతాయి.","School management and GI-level tools will be added in upcoming phases.")}</p></section>`);
  view.querySelector("#logout").onclick=async()=>{await signOut(auth);currentUser=null;renderWelcome();};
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
      teacherLoginId=form.mobile.value.trim();
      const result=await httpsCallable(functions,"teacherLogin")({mobile:teacherLoginId,pin:form.pin.value});
      if(result.data.requiresPinSetup) return renderTeacherPinSetup(teacherLoginId,form.pin.value);
      const {user}=await import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js");
      const {signInWithCustomToken}=await import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js");
      const credential=await signInWithCustomToken(auth,result.data.customToken);
      currentUser=credential.user; renderTeacherDashboard(teacherLoginId);
    } catch(error) { form.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`; button.disabled=false; }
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
      const credential=await signInWithCustomToken(auth,result.data.customToken);currentUser=credential.user;renderTeacherDashboard(mobile);
    }catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function renderHeadMasterDashboard() {
  shell("", "", '<div class="loading">Loading school dashboard…</div>');
  try{
    const [teachers,classes]=await Promise.all([getDocs(collection(db,"teachers")),getDocs(collection(db,"classes"))]);
    const teacherRows=teachers.docs.map(d=>({id:d.id,...d.data()}));
    const classRows=classes.docs.map(d=>({id:d.id,...d.data()}));
    shell("", "", `
      <div class="dashboard-head"><div><h1>${t("ప్రధానోపాధ్యాయుల డాష్‌బోర్డ్","Head Master Dashboard")}</h1><p>${t("పాఠశాల నిర్వహణ","School administration")}</p></div><button class="secondary" id="logout">${t("లాగ్ అవుట్","Log out")}</button></div>
      <section class="panel learning-entry-panel"><div class="learning-entry-copy"><span class="learning-entry-icon" aria-hidden="true">✎</span><div><h2>${t("అభ్యాసం & ప్రేరణ","Learning & Inspiration")}</h2><p>${t("విద్యార్థుల కోసం అక్షరాల రాత అభ్యాసం","Letter-writing practice for students")}</p></div></div><button class="primary" id="openLearning">${t("అభ్యాసం ప్రారంభించండి","Open Learning")}</button></section>
      <div class="action-row"><button class="primary" id="newTeacher">＋ ${t("ఉపాధ్యాయుడిని చేర్చండి","Add Teacher")}</button><button class="secondary" id="newClass">＋ ${t("తరగతిని సృష్టించండి","Create Class")}</button></div>
      <section class="panel"><div class="panel-head"><h2>${t("తరగతులు","Classes")}</h2><b>${classRows.length}</b></div><div class="data-list">${classRows.length?classRows.map(c=>`<div class="data-item"><div><strong>${escapeHtml(c.className||c.id)}</strong><small>${Number(c.strength)||0} students</small></div><span>›</span></div>`).join(""):'<div class="empty">No classes created yet.</div>'}</div></section>
      <section class="panel"><div class="panel-head"><h2>${t("ఉపాధ్యాయులు","Teachers")}</h2><b>${teacherRows.length}</b></div><div class="data-list">${teacherRows.length?teacherRows.map(x=>`<div class="data-item"><div><strong>${escapeHtml(x.name||"Teacher")}</strong><small>${escapeHtml(x.mobile||x.id)} · ${(x.assignments||[]).length} classes</small></div><span>${escapeHtml(x.status||"active")}</span></div>`).join(""):'<div class="empty">No teachers added yet.</div>'}</div></section>`);
    view.querySelector("#logout").onclick=async()=>{await signOut(auth);currentUser=null;renderWelcome();};
    view.querySelector("#openLearning").onclick=()=>renderLearningAndInspiration(renderHeadMasterDashboard);
    view.querySelector("#newTeacher").onclick=renderCreateTeacher;
    view.querySelector("#newClass").onclick=()=>renderCreateClass(classRows);
  }catch(error){shell("", "", `<p class="error">${escapeHtml(error.message)}</p><button class="secondary" id="retry">Retry</button>`);view.querySelector("#retry").onclick=renderHeadMasterDashboard;}
}
async function renderCreateTeacher(){
  const classesSnap=await getDocs(collection(db,"classes"));
  const classes=classesSnap.docs.map(d=>({id:d.id,...d.data()}));
  const subjects=["Telugu","Hindi","English","Maths","EVS","Computers","GS","Social","Vedic Maths"];
  shell("", "", `<button class="back" id="back">← Back to dashboard</button><form class="form-card" id="teacherForm"><h2>Add Teacher</h2><p class="subtext">Create teacher account and assign classes and subjects.</p><div class="field"><label>Teacher Name</label><input name="name" required maxlength="80"></div><div class="form-grid"><div class="field"><label>Gender</label><select name="gender" required><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></div><div class="field"><label>Mobile Number</label><input name="mobile" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required></div></div><div class="field"><label>Date of Birth</label><input name="dob" type="date" required></div><div class="field"><label>Class and Subject Assignments</label><div class="check-grid">${classes.map(c=>`<label class="check-item"><input type="checkbox" name="class" value="${escapeHtml(c.id)}"> ${escapeHtml(c.className||c.id)}</label>`).join("")}</div></div><div id="subjectArea"></div><button class="primary full">Create Teacher</button><div id="formMessage"></div></form>`);
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#teacherForm");
  f.querySelectorAll('input[name="class"]').forEach(ch=>ch.addEventListener("change",()=>{
    const selected=[...f.querySelectorAll('input[name="class"]:checked')];
    view.querySelector("#subjectArea").innerHTML=selected.map(c=>`<div class="field"><label>${escapeHtml(classes.find(x=>x.id===c.value)?.className||c.value)} — Subjects</label><div class="check-grid">${subjects.map(s=>`<label class="check-item"><input type="checkbox" name="subject-${escapeHtml(c.value)}" value="${s}"> ${s}</label>`).join("")}</div></div>`).join("");
  }));
  f.onsubmit=async e=>{
    e.preventDefault();const b=f.querySelector("button[type=submit]")||f.querySelector("button.primary");b.disabled=true;
    const assignments=[...f.querySelectorAll('input[name="class"]:checked')].map(c=>({classId:c.value,subjects:[...f.querySelectorAll('input[name="subject-'+CSS.escape(c.value)+'"]:checked')].map(s=>s.value)}));
    if(!assignments.length||assignments.some(a=>!a.subjects.length)){f.querySelector("#formMessage").innerHTML='<p class="error">Select at least one class and one subject for each class.</p>';b.disabled=false;return;}
    try{const result=await httpsCallable(functions,"createTeacher")({name:f.elements.namedItem("name").value.trim(),gender:f.gender.value,mobile:f.mobile.value.trim(),dob:f.dob.value,assignments});
      shell("", "", `<section class="form-card"><h2>Teacher created</h2><p class="success">Save this initial Master PIN and share it privately with the teacher. It will not be shown again.</p><div class="notice">Mobile: <b>${escapeHtml(result.data.mobile)}</b><br>Master PIN: <b>${escapeHtml(result.data.masterPin)}</b></div><button class="primary full" id="done">Back to dashboard</button></section>`);view.querySelector("#done").onclick=renderHeadMasterDashboard;
    }catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function renderCreateClass(existing){
  shell("", "", `<button class="back" id="back">← Back to dashboard</button><form class="form-card" id="classForm"><h2>Create Class</h2><p class="subtext">Classes 1–5 only. No sections or academic year.</p><div class="field"><label>Class</label><select name="level" required><option value="">Select class</option>${[1,2,3,4,5].map(n=>`<option value="${n}">Class ${n}</option>`).join("")}</select></div><div class="field"><label>Student Strength</label><input name="strength" type="number" min="1" max="100" required></div><div id="students"></div><button class="primary full">Save Class</button><div id="formMessage"></div></form>`);
  view.querySelector("#back").onclick=renderHeadMasterDashboard;
  const f=view.querySelector("#classForm");
  f.strength.addEventListener("input",()=>{const n=Math.min(100,Math.max(0,Number(f.strength.value)||0));view.querySelector("#students").innerHTML=Array.from({length:n},(_,i)=>`<div class="student-row"><input name="studentName" placeholder="Roll ${i+1} — Student name" required><input name="studentDob" type="date" aria-label="Date of birth"></div>`).join("");});
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector(".primary");b.disabled=true;
    const level=Number(f.level.value),students=[...f.querySelectorAll('input[name="studentName"]')].map((el,i)=>({rollNumber:i+1,name:el.value.trim(),dob:f.querySelectorAll('input[name="studentDob"]')[i].value||""}));
    try{await httpsCallable(functions,"createClass")({classLevel:level,strength:students.length,students});renderHeadMasterDashboard();}
    catch(error){f.querySelector("#formMessage").innerHTML=`<p class="error">${escapeHtml(error.message)}</p>`;b.disabled=false;}
  };
}
async function renderTeacherDashboard(mobile){
  shell("", "", '<div class="loading">Loading your classes…</div>');
  try{const snap=await getDoc(doc(db,"teachers",mobile));if(!snap.exists())throw new Error("Teacher profile not found.");
    const teacher=snap.data();const classIds=(teacher.assignments||[]).map(a=>a.classId);
    shell("", "", `<div class="dashboard-head"><div><h1>Welcome, ${escapeHtml(teacher.name)}</h1><p>Teacher Dashboard</p></div><button class="secondary" id="logout">Log out</button></div><section class="panel"><h2>Your Assigned Classes</h2><div class="data-list">${(teacher.assignments||[]).map(a=>`<div class="data-item"><div><strong>${escapeHtml(a.className||a.classId)}</strong><small>${a.subjects.map(escapeHtml).join(" · ")}</small></div></div>`).join("")||'<div class="empty">No classes assigned.</div>'}</div></section><section class="panel learning-entry-panel"><div class="learning-entry-copy"><span class="learning-entry-icon" aria-hidden="true">✎</span><div><h2>${t("అభ్యాసం & ప్రేరణ","Learning & Inspiration")}</h2><p>${t("విద్యార్థులతో కలిసి అక్షరాల రాత అభ్యాసం చేయండి","Practice letter writing together with students")}</p></div></div><button class="primary" id="openLearning">${t("అభ్యాసం ప్రారంభించండి","Start Practice")}</button></section>`);
    view.querySelector("#logout").onclick=async()=>{await signOut(auth);renderWelcome();};
    view.querySelector("#openLearning").onclick=()=>renderLearningAndInspiration(()=>renderTeacherDashboard(mobile));
  }catch(error){shell("", "", `<p class="error">${escapeHtml(error.message)}</p><button class="secondary" id="logout">Log out</button>`);view.querySelector("#logout").onclick=async()=>{await signOut(auth);renderWelcome();};}
}
function renderLearningAndInspiration(onBack){
  activeScreenRenderer=()=>mountLettersPractice({view,language,onBack:()=>{activeScreenRenderer=null;onBack();}});
  activeScreenRenderer();
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
onAuthStateChanged(auth,user=>{if(!user){currentUser=null;return;}currentUser=user;});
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

showTributeSplash(renderWelcome, 2000);
