import { parentAuth, parentDb } from "../firebase-client.js";
import {
  doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp, runTransaction
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const te=()=>localStorage.getItem("dmb-language")!=="en";
const t=(a,b)=>te()?a:b;
const say=value=>{if(!("speechSynthesis" in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(value);u.lang=te()?"te-IN":"en-IN";u.rate=.9;window.speechSynthesis.speak(u);};
const section=(title,sub,body)=>'<section class="dmb-parent-card"><div class="dmb-parent-section-head"><h2>'+title+'</h2><p>'+sub+'</p></div>'+body+'</section>';
const parentTabIcon=id=>({home:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>',attendance:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18m-13 6 2 2 5-5"/></svg>',diary:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 4.5V22m5-15h7m-7 4h7"/></svg>',notices:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>',leave:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18M9 13v6m-3-3h6"/></svg>'})[id]||'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>';
const parentSection=(id,title,sub,body)=>section('<span class="dmb-parent-title-icon">'+parentTabIcon(id)+'</span>'+title,sub,body);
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
      : '<form class="dmb-parent-form" id="parentStep"><label>'+t("Student ID","Student ID")+'<input name="studentId" inputmode="numeric" maxlength="8" pattern="[0-9]{8}" placeholder="20260101" required></label><label>'+t("పిల్లల 6 అంకెల Security PIN","Child 6-digit Security PIN")+'<input name="securityPin" type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="off" required></label><label>'+t("పిల్లలతో మీ సంబంధం","Your relation to the child")+'<select name="relation" required><option value="">'+t("సంబంధం ఎంచుకోండి","Choose relation")+'</option><option value="తల్లి">'+t("తల్లి","Mother")+'</option><option value="తండ్రి">'+t("తండ్రి","Father")+'</option><option value="సంరక్షకులు">'+t("సంరక్షకులు","Guardian")+'</option><option value="ఇతరులు">'+t("ఇతరులు","Other")+'</option></select></label><p class="dmb-parent-empty">'+t("పిల్లల పేరు, తరగతి వివరాలు సరైన PIN ధృవీకరణ తర్వాత మాత్రమే లింక్ అవుతాయి.","Child details are linked only after the existing school Security PIN is verified.")+'</p><button class="primary full" type="submit">'+t("పిల్లలను లింక్ చేయండి","Link Child")+'</button></form>';
    view.innerHTML='<section class="dmb-parent-portal"><div class="dmb-parent-hero"><span class="dmb-parent-kicker">DIGITAL MANA BADI · PARENT</span><h1>'+t("Parent Linking","Parent Linking")+'</h1><p>'+t("ఒకే ఖాతాలో మీ పిల్లలందరి వివరాలు","All your children in one account")+'</p></div>'+section(stage===1?t("పేరెంట్ ప్రొఫైల్","Parent Profile"):t("పిల్లలను జోడించండి","Add a Child"),stage===1?t("మీ పేరు ఒక్కసారి నమోదు చేయండి","Enter your name once"):t("పాఠశాల ఇచ్చిన Student ID మరియు ఇప్పటికే ఉన్న PIN ఉపయోగించండి","Use the Student ID and existing school PIN"),body)+'<button type="button" class="dmb-parent-back" id="parentBack">← '+t("వెనక్కి","Back")+'</button><div class="dmb-parent-message" id="parentMessage" aria-live="polite"></div></section>';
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
          if(existing.exists())throw new Error(t("ఈ పిల్లల వివరాలు ఇప్పటికే Parent Account‌కు లింక్ అయ్యాయి. పాఠశాలను సంప్రదించండి.","This child is already linked to a Parent Account. Please contact the school."));
          tx.set(linkRef,{parentUid:uid,studentId,classLevel:Number(student.classLevel),rollNumber:Number(student.rollNumber),studentName:String(student.studentName||""),parentName,relation,linkedAt:serverTimestamp()});
        });
        const latest=await getParentProfile();if(typeof onComplete==="function")onComplete(latest);
      }catch(error){
        const code=error?.code||"";
        if(code==="permission-denied")message.textContent=t("PIN సరిపోలలేదు, పిల్లలు ఇప్పటికే లింక్ అయ్యి ఉండవచ్చు లేదా 30 సెకన్లు వేచి ఉండాలి. వివరాలు సరిచూసుకోండి.","PIN did not match, the child may already be linked, or wait 30 seconds before retrying. Check the details.");
        else message.textContent=error?.message||t("లింకింగ్ విఫలమైంది. మళ్లీ ప్రయత్నించండి.","Linking failed. Please try again.");
        button.disabled=false;form.elements.securityPin.value="";
      }
    };
  };
  render();
}

const parentPhotoDb=()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("dmb-parent-local-media-v1",1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("studentPhotos"))db.createObjectStore("studentPhotos",{keyPath:"key"});};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Local photo storage unavailable"));
});
async function saveLocalStudentPhoto(key,blob){const db=await parentPhotoDb();await new Promise((resolve,reject)=>{const tx=db.transaction("studentPhotos","readwrite");tx.objectStore("studentPhotos").put({key,blob,updatedAt:Date.now()});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});db.close();}
async function readLocalStudentPhoto(key){const db=await parentPhotoDb();const value=await new Promise((resolve,reject)=>{const tx=db.transaction("studentPhotos","readonly"),request=tx.objectStore("studentPhotos").get(key);request.onsuccess=()=>resolve(request.result?.blob||null);request.onerror=()=>reject(request.error);});db.close();return value;}
async function deleteLocalStudentPhoto(key){const db=await parentPhotoDb();await new Promise((resolve,reject)=>{const tx=db.transaction("studentPhotos","readwrite");tx.objectStore("studentPhotos").delete(key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});db.close();}
async function compressStudentPhoto(file){
  if(!file||!file.type?.startsWith("image/"))throw new Error(t("ఫోటో ఫైల్‌ను ఎంచుకోండి.","Choose an image file."));
  if(file.size>12*1024*1024)throw new Error(t("12 MB కంటే చిన్న ఫోటో ఎంచుకోండి.","Choose a photo smaller than 12 MB."));
  const bitmap=await createImageBitmap(file),scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.82));
  if(!blob)throw new Error(t("ఫోటో సిద్ధం కాలేదు. మరో ఫోటో ప్రయత్నించండి.","Could not prepare the photo. Please try another image."));
  return blob;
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
  let childPhotoUrl="";
  let photoBusy=false;
  const photoKey=c=>"dmb-parent-photo:"+parentUid+":"+childKey(c);
  const refreshChildPhoto=async()=>{if(childPhotoUrl){URL.revokeObjectURL(childPhotoUrl);childPhotoUrl="";}if(!child)return;try{const blob=await readLocalStudentPhoto(photoKey(child));if(blob)childPhotoUrl=URL.createObjectURL(blob);}catch(error){console.warn("Parent local photo read failed",error);}};
  const nav=[
    ["home",t("హోమ్","Home")],
    ["attendance",t("హాజరు","Attendance")],
    ["diary",t("ఈ-డైరీ","E-Diary")],
    ["notices",t("నోటీసు బోర్డు","Notice Board")],
    ["leave",t("సెలవు దరఖాస్తు","Apply Leave")]
  ];
  const persistChild=()=>{
    try{if(child)localStorage.setItem(activeKey,childKey(child));else localStorage.removeItem(activeKey);}catch{}
  };
  const childLabel=c=>c?esc(c.studentName||t("పిల్లలు","Child")):"";
  const childMeta=c=>c?[t("తరగతి","Class")+" "+esc(c.classLevel??"—")+" · "+t("రోల్ నంబర్","Roll No.")+" "+esc(c.rollNumber??"—")]: "";
  const contextBar=(showName=false)=>{
    if(!child)return "";
    const action=children.length>1
      ? '<button type="button" class="dmb-parent-switch-button" id="toggleChildSwitch" aria-expanded="'+(switchOpen?'true':'false')+'">'+t("⇄ పిల్లలను మార్చండి","⇄ Switch Child")+'</button><button type="button" class="dmb-parent-switch-button" id="addChildFromProfile">'+t("+ మరొకరిని జోడించండి","+ Add Child")+'</button>'
      : '<button type="button" class="dmb-parent-switch-button" id="addChildFromProfile">'+t("+ మరొకరిని జోడించండి","+ Add Child")+'</button>';
    const name=showName?'<div class="dmb-parent-child-info"><small>'+t("ఎంచుకున్న పిల్లలు","SELECTED CHILD")+'</small><strong>'+childLabel(child)+'</strong></div>':'';
    const picker=children.length>1&&switchOpen?'<label class="dmb-parent-switch-control"><span>'+t("పిల్లలను ఎంచుకోండి","Choose a child")+'</span><select id="parentChildSwitch" aria-label="'+t("పిల్లలను ఎంచుకోండి","Choose a child")+'">'+children.map(c=>'<option value="'+esc(childKey(c))+'" '+(childKey(c)===childKey(child)?"selected":"")+'>'+esc(c.studentName||c.studentId)+'</option>').join("")+'</select></label>':'';
    return '<div class="dmb-parent-childbar">'+name+'<div class="dmb-parent-child-actions">'+action+picker+'</div></div>';
  };
  const serviceCard=(id,title,description)=>'<button type="button" class="dmb-parent-service" data-page="'+id+'"><span class="dmb-parent-service-icon">'+parentTabIcon(id)+'</span><span><strong>'+title+'</strong><small>'+description+'</small></span><b aria-hidden="true">›</b></button>';
  const render=()=>{
    const name=esc(profile.parentName||t("తల్లిదండ్రులు","Parent"));
    const hour=new Date().getHours();
    const greeting=hour>=5&&hour<12?t("శుభోదయం","Good morning"):hour>=12&&hour<16?t("శుభ మధ్యాహ్నం","Good afternoon"):hour>=16&&hour<21?t("శుభ సాయంత్రం","Good evening"):t("శుభరాత్రి","Good night");
    const greetingIcon=hour>=5&&hour<12?"☀️":hour>=12&&hour<16?"🌤️":hour>=16&&hour<21?"🌇":"🌙";
    const selected=child;
    let content="";
    if(!children.length){
      content='<section class="dmb-parent-unified-card"></section><section class="dmb-parent-empty-state"><span>✦</span><h2>'+t("మీ పిల్లలను జోడించండి","Add your child")+'</h2><p>'+t("పిల్లలను లింక్ చేసిన తర్వాత వారి పాఠశాల వివరాలు ఇక్కడ కనిపిస్తాయి.","After linking a child, their school information will appear here.")+'</p><button class="primary" id="addChild">'+t("+ పిల్లలను జోడించండి","+ Add a child")+'</button></section>';
    }else if(page==="home"){
      const homeActions=children.length>1
        ? '<div class="dmb-parent-unified-actions"><button type="button" class="dmb-parent-switch-button" id="toggleChildSwitch" aria-expanded="'+(switchOpen?'true':'false')+'"><span aria-hidden="true">⇄</span> '+t("పిల్లలను మార్చండి","Switch Child")+'</button><button type="button" class="dmb-parent-switch-button" id="addChildFromProfile"><span aria-hidden="true">＋</span> '+t("పిల్లలను జోడించండి","Add Child")+'</button></div>'
        : '<div class="dmb-parent-unified-actions"><button type="button" class="dmb-parent-switch-button" id="addChildFromProfile"><span aria-hidden="true">＋</span> '+t("పిల్లలను జోడించండి","Add Child")+'</button></div>';
      const homePicker=children.length>1&&switchOpen
        ? '<label class="dmb-parent-switch-control dmb-parent-unified-picker"><span>'+t("పిల్లలను ఎంచుకోండి","Choose a child")+'</span><select id="parentChildSwitch" aria-label="'+t("పిల్లలను ఎంచుకోండి","Choose a child")+'">'+children.map(c=>'<option value="'+esc(childKey(c))+'" '+(childKey(c)===childKey(selected)?"selected":"")+'>'+esc(c.studentName||c.studentId)+'</option>').join("")+'</select></label>'
        : '';
      content='<section class="dmb-parent-unified-card"><div class="dmb-parent-unified-profile"><div class="dmb-parent-overview-heading"><div class="dmb-parent-student-photo">'+(childPhotoUrl?'<img src="'+childPhotoUrl+'" alt="'+childLabel(selected)+'">':'<span>✦</span>')+'<button type="button" id="parentPhotoPick" class="dmb-parent-photo-trigger" aria-label="Add or change child photo"><span aria-hidden="true">📷</span></button></div><div class="dmb-parent-student-details"><small>'+t("పిల్లల ప్రొఫైల్","CHILD PROFILE")+'</small><h2>'+childLabel(selected)+'</h2><p>'+childMeta(selected)+'</p><input id="parentPhotoInput" type="file" accept="image/*" hidden></div></div><div class="dmb-parent-idline"><span>'+t("Student ID","Student ID")+'</span><strong>'+esc(selected.studentId||selected.id||"—")+'</strong></div>'+homeActions+homePicker+'</div></section><div class="dmb-parent-services-heading"><div><h2>'+t("పాఠశాల సేవలు","School Services")+'</h2><p>'+t("మీ పిల్లల వివరాలను చూడటానికి ఎంచుకోండి","Choose a service to view your child’s details")+'</p></div></div><div class="dmb-parent-services">'+serviceCard("attendance",t("హాజరు","Attendance"),t("రోజువారీ హాజరు వివరాలు","Daily attendance"))+serviceCard("diary",t("ఈ-డైరీ","E-Diary"),t("పాఠాలు, హోంవర్క్","Lessons and homework"))+serviceCard("notices",t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు","School announcements"))+serviceCard("leave",t("సెలవు దరఖాస్తు","Apply Leave"),t("సెలవు అభ్యర్థన వివరాలు","Leave requests"))+'</div>';
    }else if(page==="attendance"){
      content=parentSection("attendance",t("హాజరు వివరాలు","Attendance"),t("పిల్లల హాజరు సమాచారం","Daily attendance information"),'<div class="dmb-parent-empty">'+t("హాజరు నమోదు అందుబాటులోకి వచ్చిన తర్వాత ఇక్కడ చూపబడుతుంది.","ఇంకా హాజరు వివరాలు నమోదు కాలేదు.")+'</div>');
    }else if(page==="diary"){
      content=parentSection("diary",t("ఈ-డైరీ","E-Diary"),t("పాఠాలు మరియు హోంవర్క్","Lessons and homework"),'<div class="dmb-parent-empty">'+t("ఉపాధ్యాయులు నమోదు చేసిన డైరీ ఇక్కడ కనిపిస్తుంది.","ఇంకా ఈ-డైరీ వివరాలు అందుబాటులో లేవు.")+'</div>');
    }else if(page==="notices"){
      content=parentSection("notices",t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు","School announcements"),'<div class="dmb-parent-empty">'+t("పాఠశాల నోటీసులు ఇక్కడ కనిపిస్తాయి.","ప్రస్తుతం కొత్త నోటీసులు లేవు.")+'</div>');
    }else{
      content=parentSection("leave",t("సెలవు దరఖాస్తు","Apply Leave"),t("పిల్లల తరఫున సెలవు అభ్యర్థన","Request leave for your child"),'<form class="dmb-parent-form" id="parentLeave"><input type="hidden" name="child" value="'+esc(selected?.studentId||selected?.id||"")+'"><label>'+t("ప్రారంభ తేదీ","From date")+'<input name="from" type="date" required></label><label>'+t("ముగింపు తేదీ","To date")+'<input name="to" type="date" required></label><label>'+t("కారణం","Reason")+'<textarea name="reason" required maxlength="500"></textarea></label><p class="dmb-parent-empty">'+t("ఈ ఫారం ప్రస్తుతం సమీక్ష కోసం మాత్రమే; పాఠశాలకు పంపబడదు.","This form is for review only and is not sent to the school yet.")+'</p><button class="primary full" type="submit">'+t("దరఖాస్తును సమీక్షించండి","Review application")+'</button></form>');
    }
    const childPagePicker=page!=="home"&&children.length>1?'<div class="dmb-parent-page-tools"><label class="dmb-parent-page-child"><span>'+t("పిల్లలు","Child")+'</span><select id="parentChildSwitch" aria-label="'+t("పిల్లలను ఎంచుకోండి","Choose a child")+'">'+children.map(c=>'<option value="'+esc(childKey(c))+'" '+(childKey(c)===childKey(child)?"selected":"")+'">'+esc(c.studentName||c.studentId)+'</option>').join("")+'</select></label></div>':"";
    view.innerHTML='<div class="dmb-parent-photo-editor" id="parentPhotoEditor" hidden><div class="dmb-parent-photo-editor-card" role="dialog" aria-modal="true" aria-labelledby="parentPhotoEditorTitle"><div class="dmb-parent-photo-editor-head"><div><small>DIGITAL MANA BADI</small><h2 id="parentPhotoEditorTitle">'+t("ఫోటో సర్దుబాటు","Adjust Photo")+'</h2></div><button type="button" id="parentPhotoCancel" aria-label="Close">×</button></div><p class="dmb-parent-photo-editor-help">'+t("ఫోటోను లాగి స్థానాన్ని మార్చండి. జూమ్ చేసి చతురస్రంలో కావలసిన భాగాన్ని ఎంచుకోండి.","Drag to position the photo. Zoom and choose the area inside the square.")+'</p><div class="dmb-parent-photo-crop"><canvas id="parentPhotoCanvas" width="360" height="360"></canvas></div><div class="dmb-parent-photo-zoom"><label for="parentPhotoZoom">'+t("జూమ్","Zoom")+'</label><strong id="parentPhotoZoomValue">100%</strong><input id="parentPhotoZoom" type="range" min="100" max="300" step="5" value="100"></div><div class="dmb-parent-photo-editor-actions"><button type="button" id="parentPhotoReset">'+t("మళ్లీ సర్దండి","Reset")+'</button><button type="button" id="parentPhotoRotate">↻ '+t("తిప్పండి","Rotate")+'</button></div><div class="dmb-parent-photo-editor-footer"><button type="button" id="parentPhotoCancelFooter">'+t("రద్దు","Cancel")+'</button><button type="button" class="primary" id="parentPhotoSave">'+t("ఫోటో సేవ్ చేయండి","Save Photo")+'</button></div></div></div>'+'<section class="dmb-parent-dashboard"><header class="dmb-parent-dashboard-head"><div class="dmb-parent-header-top"><div><span>DIGITAL MANA BADI · PARENT</span><h1>'+t("తల్లిదండ్రుల డాష్‌బోర్డ్","Parent Dashboard")+'</h1></div><button id="parentLogout" class="dmb-parent-logout" type="button">'+t("లాక్","Lock")+'</button></div><div class="dmb-parent-header-welcome"><span class="dmb-parent-header-greeting">'+greeting+' '+greetingIcon+'</span><h2>'+t("నమస్కారం, "+name+" గారు!","Welcome, "+name+"!")+'</h2><p>'+t("మీ పిల్లల విద్యా ప్రయాణానికి స్వాగతం.","Welcome to your child’s learning journey.")+'</p></div></header><main class="dmb-parent-main">'+(page!=="home"&&children.length?'<button type="button" class="dmb-parent-back-home" id="parentBackHome">← '+t("హోమ్‌కు తిరిగి వెళ్లండి","Back to Home")+'</button>'+childPagePicker:"")+content+'</main><button class="dmb-suri" id="parentSuri" aria-label="Suri help" type="button">S</button><div class="dmb-suri-panel" id="suriPanel" hidden><strong>'+t("నేను సూరిని. మీకు ఏ విషయంలో సహాయం కావాలి?","I’m Suri. What would you like help with?")+'</strong><div>'+nav.map(([id,label])=>'<button type="button" data-help="'+id+'"><span class="dmb-parent-help-icon">'+parentTabIcon(id)+'</span>'+label+'</button>').join("")+'</div><p id="suriAnswer"></p></div></section>';
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page;render();});
    view.querySelector("#toggleChildSwitch")?.addEventListener("click",()=>{switchOpen=!switchOpen;render();});
    const switcher=view.querySelector("#parentChildSwitch");
    if(switcher)switcher.onchange=async()=>{const next=children.find(c=>childKey(c)===switcher.value);if(!next)return;child=next;persistChild();switchOpen=false;await refreshChildPhoto();render();};
    const photoInput=view.querySelector("#parentPhotoInput");
    const editor=view.querySelector("#parentPhotoEditor"),canvas=view.querySelector("#parentPhotoCanvas");
    const zoomInput=view.querySelector("#parentPhotoZoom"),zoomValue=view.querySelector("#parentPhotoZoomValue");
    let editorImage=null,editorUrl="",editorZoom=1,editorRotation=0,dragging=false,lastX=0,lastY=0,offsetX=0,offsetY=0;
    const drawEditor=()=>{
      if(!canvas||!editorImage)return;
      const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
      ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2+offsetX,h/2+offsetY);ctx.rotate(editorRotation*Math.PI/180);
      const rotated=editorRotation%180!==0,displayWidth=rotated?editorImage.naturalHeight:editorImage.naturalWidth,displayHeight=rotated?editorImage.naturalWidth:editorImage.naturalHeight;
      const scale=Math.max(w/displayWidth,h/displayHeight)*editorZoom;
      ctx.drawImage(editorImage,-editorImage.naturalWidth*scale/2,-editorImage.naturalHeight*scale/2,editorImage.naturalWidth*scale,editorImage.naturalHeight*scale);
      ctx.restore();
    };
    const closeEditor=()=>{if(editor)editor.hidden=true;if(editorUrl)URL.revokeObjectURL(editorUrl);editorUrl="";editorImage=null;photoBusy=false;if(photoInput)photoInput.value="";};
    const openEditor=async file=>{
      if(!file||photoBusy)return;
      if(!file.type?.startsWith("image/")){window.alert(t("ఫోటో ఫైల్‌ను ఎంచుకోండి.","Choose an image file."));return;}
      if(file.size>12*1024*1024){window.alert(t("12 MB కంటే చిన్న ఫోటో ఎంచుకోండి.","Choose a photo smaller than 12 MB."));return;}
      photoBusy=true;editorZoom=1;editorRotation=0;offsetX=0;offsetY=0;
      try{editorUrl=URL.createObjectURL(file);editorImage=new Image();await new Promise((resolve,reject)=>{editorImage.onload=resolve;editorImage.onerror=reject;editorImage.src=editorUrl;});if(zoomInput)zoomInput.value="100";if(zoomValue)zoomValue.textContent="100%";if(editor)editor.hidden=false;drawEditor();}
      catch(error){closeEditor();window.alert(t("ఫోటో తెరవలేకపోయాం. మరో ఫోటో ప్రయత్నించండి.","Could not open this photo. Please try another."));}
    };
    view.querySelector("#parentPhotoPick")?.addEventListener("click",()=>photoInput?.click());
    if(photoInput)photoInput.onchange=()=>openEditor(photoInput.files?.[0]);
    zoomInput?.addEventListener("input",()=>{editorZoom=Number(zoomInput.value)/100;if(zoomValue)zoomValue.textContent=zoomInput.value+"%";drawEditor();});
    view.querySelector("#parentPhotoRotate")?.addEventListener("click",()=>{editorRotation=(editorRotation+90)%360;drawEditor();});
    view.querySelector("#parentPhotoReset")?.addEventListener("click",()=>{editorZoom=1;editorRotation=0;offsetX=0;offsetY=0;if(zoomInput)zoomInput.value="100";if(zoomValue)zoomValue.textContent="100%";drawEditor();});
    canvas?.addEventListener("pointerdown",e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
    canvas?.addEventListener("pointermove",e=>{if(!dragging)return;const rect=canvas.getBoundingClientRect();offsetX+=(e.clientX-lastX)*canvas.width/rect.width;offsetY+=(e.clientY-lastY)*canvas.height/rect.height;lastX=e.clientX;lastY=e.clientY;drawEditor();});
    canvas?.addEventListener("pointerup",()=>dragging=false);canvas?.addEventListener("pointercancel",()=>dragging=false);
    view.querySelector("#parentPhotoCancel")?.addEventListener("click",closeEditor);
    view.querySelector("#parentPhotoCancelFooter")?.addEventListener("click",closeEditor);
    view.querySelector("#parentPhotoSave")?.addEventListener("click",async()=>{
      if(!editorImage||!canvas)return;const saveButton=view.querySelector("#parentPhotoSave");if(saveButton)saveButton.disabled=true;
      try{const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.86));if(!blob)throw new Error("Photo crop failed");await saveLocalStudentPhoto(photoKey(child),blob);closeEditor();await refreshChildPhoto();render();}
      catch(error){window.alert(t("ఫోటో సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.","Could not save the photo. Please try again."));if(saveButton)saveButton.disabled=false;}
    });
    view.querySelector("#addChildFromProfile")?.addEventListener("click",onAddChild);
    view.querySelector("#parentBackHome")?.addEventListener("click",()=>{page="home";switchOpen=false;render();});
    view.querySelector("#addChild")?.addEventListener("click",onAddChild);
    view.querySelector("#parentLogout").onclick=onLogout;
    const suri=view.querySelector("#parentSuri"),panel=view.querySelector("#suriPanel");
    suri.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)say(t("నమస్తే. మీకు ఏ విషయంలో సహాయం కావాలి?","Hello. What can I help you with?"));};
    view.querySelectorAll("[data-help]").forEach(b=>b.onclick=()=>{const answers={home:t("హోమ్‌లో ప్రస్తుతం ఎంచుకున్న పిల్లల వివరాలు కనిపిస్తాయి.","Home shows the currently selected child."),attendance:t("హాజరు విభాగంలో ఎంచుకున్న పిల్లల హాజరు వివరాలు కనిపిస్తాయి.","Attendance is shown for the selected child."),diary:t("ఈ-డైరీలో ఎంచుకున్న పిల్లల పాఠాలు, హోంవర్క్ ఉంటాయి.","E-Diary contains the selected child’s lessons and homework."),notices:t("నోటీసు బోర్డులో మీ పిల్లలకు సంబంధించిన పాఠశాల ప్రకటనలు చూడవచ్చు.","Notice Board contains school announcements for your child."),leave:t("సెలవు దరఖాస్తు పంపే సదుపాయం ఇంకా అనుసంధానించబడలేదు.","Leave requests are not connected for submission yet.")};view.querySelector("#suriAnswer").textContent=answers[b.dataset.help];say(answers[b.dataset.help]);});
    view.querySelector("#parentLeave")?.addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;const from=form.elements.from.value,to=form.elements.to.value;if(to<from){form.querySelector(".dmb-parent-empty").textContent=t("ముగింపు తేదీ ప్రారంభ తేదీ కంటే ముందుగా ఉండకూడదు.","End date cannot be earlier than start date.");return;}form.querySelector(".dmb-parent-empty").textContent=t("ఫారం ధృవీకరించబడింది. నిజమైన సమర్పణ ఇంకా అనుసంధానించబడలేదు; ఏ డేటా సేవ్ కాలేదు.","Form validated. Live submission is not connected yet; nothing was saved.");});
  };
  persistChild();
  await refreshChildPhoto();
  render();
}
