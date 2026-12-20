import { parentAuth, parentDb } from "../firebase-client.js";
import {
  doc, getDoc, collection, addDoc, getDocs, query, where, limit, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const te=()=>localStorage.getItem("dmb-language")!=="en";
const t=(a,b)=>te()?a:b;
const say=value=>{if(!("speechSynthesis" in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(value);u.lang=te()?"te-IN":"en-IN";u.rate=.9;window.speechSynthesis.speak(u);};
const section=(title,sub,body)=>'<section class="dmb-parent-card"><div class="dmb-parent-section-head"><h2>'+title+'</h2><p>'+sub+'</p></div>'+body+'</section>';

async function getOwnParentRequests(){
  const uid=parentAuth.currentUser?.uid;
  if(!uid)return [];
  const q=query(collection(parentDb,"parentLinkRequests"),where("parentUid","==",uid),limit(10));
  const snap=await getDocs(q);
  return snap.docs.map(item=>({id:item.id,...item.data()}));
}
const parentCacheKey=uid=>"dmb-parent-profile-cache-v1:"+uid;
function cacheParentProfile(uid,profile){
  try{
    const safeProfile={parentUid:uid,parentName:profile.parentName||"",linkedChildren:(profile.linkedChildren||[]).map(child=>({
      classId:child.classId,classLevel:child.classLevel,rollNumber:child.rollNumber,studentName:child.studentName,relation:child.parentRelation
    })),cachedAt:Date.now()};
    localStorage.setItem(parentCacheKey(uid),JSON.stringify(safeProfile));
  }catch{}
}
function cacheParentRequest(uid,request){
  try{
    localStorage.setItem(parentCacheKey(uid),JSON.stringify({
      parentUid:uid,parentName:request.parentName||"",relation:request.relation||"",
      request:{classLevel:request.classLevel,rollNumber:request.rollNumber,status:request.status||"pending"},
      cachedAt:Date.now()
    }));
  }catch{}
}
export function getCachedParentProfile(){
  const uid=parentAuth.currentUser?.uid;
  if(!uid)return null;
  try{
    const cached=JSON.parse(localStorage.getItem(parentCacheKey(uid))||"null");
    return cached&&cached.parentUid===uid?cached:null;
  }catch{return null;}
}
export async function getParentProfile(){
  const uid=parentAuth.currentUser?.uid;
  if(!uid)return {registered:false};
  const profileSnap=await getDoc(doc(parentDb,"parents",uid));
  if(profileSnap.exists()){
    const profile={registered:true,...profileSnap.data()};
    const children=Array.isArray(profile.linkedChildren)?profile.linkedChildren:[];
    if(children.some(child=>!child.securityCodeHash)){
      const requests=await getOwnParentRequests();
      const approved=requests.find(item=>item.status==="approved"&&children.some(child=>
        child.classId==="class-"+Number(item.classLevel)&&Number(child.rollNumber)===Number(item.rollNumber)
      ));
      if(approved){profile.verificationDob=approved.dob||"";profile.verificationClassLevel=Number(approved.classLevel);profile.verificationRollNumber=Number(approved.rollNumber);}
    }
    cacheParentProfile(uid,profile);
    return profile;
  }
  const requests=await getOwnParentRequests();
  const pending=requests.find(item=>item.status==="pending");
  if(pending){cacheParentRequest(uid,pending);return {registered:false,pending:true,request:pending};}
  const approved=requests.find(item=>item.status==="approved");
  if(approved){cacheParentRequest(uid,approved);return {registered:false,approved:true,request:approved};}
  const rejected=requests.find(item=>item.status==="rejected");
  if(rejected){cacheParentRequest(uid,rejected);return {registered:false,rejected:true,request:rejected};}
  return {registered:false};
}
export async function verifyParentStudentPin(profile,pin){
  const code=String(pin||"");
  if(!/^\d{6}$/.test(code))return false;
  const children=profile?.linkedChildren||[];
  const child=children.find(item=>item.securityCodeSalt&&item.securityCodeHash)||children.find(item=>item.classId==="class-"+Number(profile?.verificationClassLevel)&&Number(item.rollNumber)===Number(profile?.verificationRollNumber))||children[0];
  if(child?.securityCodeSalt&&child?.securityCodeHash){
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(child.securityCodeSalt+":"+code));
    const actual=btoa(String.fromCharCode(...new Uint8Array(digest)));
    return actual===child.securityCodeHash;
  }
  const dob=String(profile?.verificationDob||"");
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if(!match)return false;
  const expected=String(919720-Number(match[3]+match[2]+match[1].slice(-2)));
  return /^\d{6}$/.test(expected)&&expected===code;
}
function renderParentApprovedNotice(view,onBack,request,onApproved){
  const dateValue=request?.reviewedAt?.toDate?request.reviewedAt.toDate():request?.reviewedAt?new Date(request.reviewedAt):null;
  const approvedDate=dateValue&&!Number.isNaN(dateValue.getTime())?new Intl.DateTimeFormat(te()?"te-IN":"en-IN",{day:"numeric",month:"short",year:"numeric"}).format(dateValue):"";
  view.innerHTML='<section class="dmb-parent-portal dmb-parent-status-page"><div class="dmb-parent-hero"><span class="dmb-parent-kicker">DIGITAL MANA BADI · PARENT</span><h1>'+t("Parent Linking","Parent Linking")+'</h1><p>'+t("మీ అభ్యర్థనపై పాఠశాల నిర్ణయం","School decision on your request")+'</p></div><section class="dmb-parent-status-card"><div class="dmb-parent-status-top"><span class="dmb-parent-status-icon">✓</span><span class="dmb-parent-status-pill approved">'+t("ఆమోదించబడింది","Approved")+'</span></div><h2>'+t("ప్రధానోపాధ్యాయులు మీ అభ్యర్థనను ఆమోదించారు","The Head Master has approved your request")+'</h2><p>'+t("మీ ఖాతా అనుసంధానం పూర్తవుతోంది. మళ్లీ Registration చేయాల్సిన అవసరం లేదు. స్థితిని Refresh చేయండి లేదా పాఠశాలను సంప్రదించండి.","Your request is approved. Do not register again. Refresh the status or contact the school to complete account linking.")+'</p>'+(approvedDate?'<small>'+t("ఆమోదించిన తేదీ","Approved on")+' · '+approvedDate+'</small>':"")+'</section><div class="dmb-parent-status-actions"><button type="button" class="dmb-parent-back" id="parentBackToHome">'+t("← హోమ్‌కు వెనక్కి","← Back to home")+'</button><button type="button" class="dmb-parent-refresh" id="parentRefreshStatus">'+t("స్థితిని మళ్లీ చూడండి ↻","Refresh status ↻")+'</button></div></section>';
  view.querySelector("#parentBackToHome").onclick=()=>onBack?.();
  view.querySelector("#parentRefreshStatus").onclick=async e=>{
    const button=e.currentTarget;button.disabled=true;
    try{
      const latest=await getParentProfile();
      if(latest.registered){onApproved?.(latest);return;}
      if(latest.pending){renderParentRequestStatus(view,"pending",onBack,latest.request,onApproved);return;}
      if(latest.approved){renderParentApprovedNotice(view,onBack,latest.request,onApproved);return;}
      button.disabled=false;button.textContent=t("మళ్లీ ప్రయత్నించండి","Try again");
    }catch{button.disabled=false;button.textContent=t("మళ్లీ ప్రయత్నించండి","Try again");}
  };
}
function renderParentRequestStatus(view,status,onBack,request=null,onApproved=null){
  const pending=status==="pending";
  const dateValue=request?.createdAt?.toDate?request.createdAt.toDate():request?.createdAt?new Date(request.createdAt):new Date();
  const submittedDate=Number.isNaN(dateValue.getTime())?"—":new Intl.DateTimeFormat(te()?"te-IN":"en-IN",{day:"numeric",month:"short",year:"numeric"}).format(dateValue);
  const detail=(label,value)=>'<div class="dmb-parent-status-detail"><small>'+label+'</small><strong>'+esc(value||"—")+'</strong></div>';
  const timeline='<div class="dmb-parent-timeline"><div class="dmb-parent-step done"><i>✓</i><span><strong>'+t("అభ్యర్థన పంపబడింది","Request submitted")+'</strong><small>'+submittedDate+'</small></span></div><div class="dmb-parent-step '+(pending?"current":"done")+'"><i>'+(pending?"2":"✓")+'</i><span><strong>'+t("పాఠశాల ధృవీకరణ","School verification")+'</strong><small>'+(pending?t("ప్రధానోపాధ్యాయుల పరిశీలనలో ఉంది","Awaiting Head Master review"):t("పాఠశాల పరిశీలన పూర్తయింది","School review completed"))+'</small></span></div><div class="dmb-parent-step '+(pending?"upcoming":"rejected")+'"><i>'+(pending?"3":"!")+'</i><span><strong>'+t("ఖాతా అనుసంధానం","Account linking")+'</strong><small>'+(pending?t("ఆమోదం తర్వాత అందుబాటులోకి వస్తుంది","Available after approval"):t("ఆమోదం లభించలేదు — పాఠశాలను సంప్రదించండి","Not approved — contact the school"))+'</small></span></div></div>';
  view.innerHTML='<section class="dmb-parent-portal dmb-parent-status-page"><div class="dmb-parent-hero"><span class="dmb-parent-kicker">DIGITAL MANA BADI · PARENT</span><h1>'+t("Parent Linking","Parent Linking")+'</h1><p>'+t("మీ అభ్యర్థన స్థితిని ఇక్కడ తెలుసుకోండి.","Track your parent-linking request here.")+'</p></div><section class="dmb-parent-status-card"><div class="dmb-parent-status-top"><span class="dmb-parent-status-icon">'+(pending?"⌛":"!")+'</span><span class="dmb-parent-status-pill '+(pending?"pending":"rejected")+'">'+(pending?t("ఆమోదం కోసం వేచి ఉంది","Approval pending"):t("ఆమోదం లభించలేదు","Not approved"))+'</span></div><h2>'+(pending?t("మీ అభ్యర్థన పాఠశాలకు చేరింది","Your request is with the school"):t("అభ్యర్థనపై పాఠశాల సమీక్ష అవసరం","School follow-up required"))+'</h2><p>'+(pending?t("ప్రధానోపాధ్యాయులు విద్యార్థి వివరాలను పరిశీలిస్తున్నారు. ఆమోదం పూర్తయ్యే వరకు మళ్లీ నమోదు చేయాల్సిన అవసరం లేదు.","The Head Master is reviewing the student details. You do not need to register again while this request is pending."):t("దయచేసి పాఠశాల సిబ్బందిని సంప్రదించి వివరాలను సరిచూసుకోండి.","Please contact the school to verify the submitted details."))+'</p></section><section class="dmb-parent-card"><div class="dmb-parent-section-head"><h2>'+t("అభ్యర్థన వివరాలు","Request details")+'</h2><p>'+t("మీరు సమర్పించిన సమాచారం","Information you submitted")+'</p></div><div class="dmb-parent-status-grid">'+detail(t("తల్లిదండ్రుల పేరు","Parent name"),request?.parentName)+detail(t("సంబంధం","Relation"),request?.relation)+detail(t("తరగతి","Class"),request?.classLevel)+detail(t("రోల్ నంబర్","Roll number"),request?.rollNumber)+detail(t("సమర్పించిన తేదీ","Submitted on"),submittedDate)+'</div></section><section class="dmb-parent-card"><div class="dmb-parent-section-head"><h2>'+t("ప్రాసెస్ స్థితి","Request progress")+'</h2><p>'+t("మీ అభ్యర్థన ప్రయాణం","Your request journey")+'</p></div>'+timeline+'</section><div class="dmb-parent-status-actions"><button type="button" class="dmb-parent-back" id="parentBackToHome">'+t("← హోమ్‌కు వెనక్కి","← Back to home")+'</button><button type="button" class="dmb-parent-refresh" id="parentRefreshStatus">'+t("స్థితిని మళ్లీ చూడండి ↻","Refresh status ↻")+'</button></div></section>';
  view.querySelector("#parentBackToHome").onclick=()=>{if(typeof onBack==="function")onBack();};
  view.querySelector("#parentRefreshStatus").onclick=async e=>{const button=e.currentTarget;button.disabled=true;button.textContent=t("చూస్తున్నాం…","Checking…");try{const latest=await getParentProfile();if(latest.registered){if(typeof onApproved==="function"){onApproved(latest);return;}button.textContent=t("ఆమోదం పూర్తయింది","Approved");return;}if(latest.approved){renderParentApprovedNotice(view,onBack,latest.request,onApproved);return;}if(latest.pending||latest.rejected){renderParentRequestStatus(view,latest.pending?"pending":"rejected",onBack,latest.request,onApproved);return;}button.textContent=t("రిక్వెస్ట్ కనిపించలేదు","No request found");}catch(error){button.disabled=false;button.textContent=t("మళ్లీ ప్రయత్నించండి","Try again");}};
}
export function mountParentRegistration({view,onComplete,onBack,initialProfile=null}){
  let stage=1,level="",roll="",dob="";
  const render=()=>{
    const stepTitle=stage===1?t("విద్యార్థి వివరాలు","Student details"):t("తల్లిదండ్రుల వివరాలు","Parent details");
    let body="";
    if(stage===1) body='<form class="dmb-parent-form" id="parentStep"><label>'+t("తరగతి","Class")+'<select name="level" required><option value="">'+t("తరగతి ఎంచుకోండి","Choose class")+'</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">Class '+n+'</option>').join("")+'</select></label><label>'+t("రోల్ నంబర్","Roll Number")+'<input name="roll" inputmode="numeric" pattern="[0-9]{1,2}" required></label><label>'+t("విద్యార్థి పుట్టిన తేదీ","Student date of birth")+'<input name="dob" type="date" required></label><p class="dmb-parent-empty">'+t("విద్యార్థి పేరు వెంటనే చూపించబడదు. పాఠశాల రికార్డులతో వివరాలు ధృవీకరించబడతాయి.","The student name is not exposed here. The school will verify these details against its records.")+'</p><button class="primary full" type="submit">'+t("తదుపరి","Continue")+'</button></form>';
    if(stage===2) body='<form class="dmb-parent-form" id="parentStep"><label>'+t("మీ పేరు","Your name")+'<input name="parentName" maxlength="100" required></label><label>'+t("విద్యార్థితో మీ సంబంధం","Your relation to the student")+'<select name="relation" required><option value="">'+t("సంబంధం ఎంచుకోండి","Choose relation")+'</option><option value="తల్లి">'+t("తల్లి","Mother")+'</option><option value="తండ్రి">'+t("తండ్రి","Father")+'</option><option value="సంరక్షకులు">'+t("సంరక్షకులు","Guardian")+'</option><option value="ఇతరులు">'+t("ఇతరులు","Other")+'</option></select></label><button class="primary full" type="submit">'+t("ధృవీకరణకు పంపండి","Send for verification")+'</button></form>';
    view.innerHTML='<section class="dmb-parent-portal"><div class="dmb-parent-hero"><span class="dmb-parent-kicker">DIGITAL MANA BADI · PARENT</span><h1>'+t("తల్లిదండ్రుల నమోదు","Parent Registration")+'</h1><p>'+t("మీ పిల్లల పాఠశాల సమాచారాన్ని ఒకేచోట చూడండి.","Stay connected with your child’s school.")+'</p><div class="dmb-parent-progress"><i class="active"></i><i class="'+(stage===2?"active":"")+'"></i></div></div>'+section(stepTitle,t("దశ","Step")+' '+stage+' / 2',body)+'<button type="button" class="dmb-parent-back" id="parentBack">← '+t("వెనక్కి","Back")+'</button><div class="dmb-parent-message" id="parentMessage" aria-live="polite"></div></section>';
    view.querySelector("#parentBack").onclick=()=>stage===1?onBack(): (stage--,render());
    const form=view.querySelector("#parentStep");
    form.onsubmit=async e=>{
      e.preventDefault();const button=form.querySelector("button[type=submit]"),msg=view.querySelector("#parentMessage");button.disabled=true;
      try{
        if(stage===1){
          level=Number(form.elements.level.value);roll=form.elements.roll.value.trim();dob=form.elements.dob.value;
          if(!Number.isInteger(level)||level<1||level>5||!/^[0-9]{1,2}$/.test(roll)||Number(roll)<1||!/^\d{4}-\d{2}-\d{2}$/.test(dob))throw new Error(t("వివరాలను సరిచూసుకోండి.","Please check the details."));
          stage=2;render();
        }else{
          const uid=parentAuth.currentUser?.uid;
          if(!uid)throw new Error(t("లాగిన్ సెషన్ లేదు. మళ్లీ Parent ఎంచుకోండి.","No sign-in session. Please select Parent again."));
          const parentName=form.elements.parentName.value.trim(),relation=form.elements.relation.value;
          if(!parentName||parentName.length>100||!relation||relation.length>50)throw new Error(t("తల్లిదండ్రుల వివరాలను సరిచూసుకోండి.","Please check the parent details."));
          const existing=await getOwnParentRequests();
          const existingPending=existing.find(item=>item.status==="pending");
          if(existingPending){renderParentRequestStatus(view,"pending",onBack,existingPending,onComplete);return;}
          const existingApproved=existing.find(item=>item.status==="approved");
          if(existingApproved){renderParentApprovedNotice(view,onBack,existingApproved,onComplete);return;}
          const request={parentUid:uid,parentName,relation,classLevel:level,rollNumber:roll,dob,status:"pending",createdAt:serverTimestamp()};
          await addDoc(collection(parentDb,"parentLinkRequests"),request);
          cacheParentRequest(uid,{parentName,relation,classLevel:level,rollNumber:roll,status:"pending"});
          renderParentRequestStatus(view,"pending",onBack,{parentName,relation,classLevel:level,rollNumber:roll,createdAt:new Date()},onComplete);
        }
      }catch(error){msg.textContent=error?.message||t("దయచేసి మళ్లీ ప్రయత్నించండి.","Please try again.");button.disabled=false;}
    };
  };
  const showProfile=profile=>{
    if(profile?.pending)renderParentRequestStatus(view,"pending",onBack,profile.request,onComplete);
    else if(profile?.approved)renderParentApprovedNotice(view,onBack,profile.request,onComplete);
    else if(profile?.rejected)renderParentRequestStatus(view,"rejected",onBack,profile.request,onComplete);
    else render();
  };
  if(initialProfile)showProfile(initialProfile);
  else getParentProfile().then(showProfile).catch(error=>{
    view.innerHTML='<p class="error">'+esc(error.message||"Unable to load Parent registration.")+'</p><button type="button" class="dmb-parent-back" id="parentRetryHome">'+t("హోమ్‌కు వెనక్కి","Back to home")+'</button>';
    view.querySelector("#parentRetryHome")?.addEventListener("click",()=>onBack?.());
  });
}
export async function mountParentDashboard({view,profile,onAddChild,onLogout}){
  let page="home",child=profile.linkedChildren?.[0]||null;
  const render=()=>{
    const name=esc(profile.parentName||t("తల్లిదండ్రులు","Parent"));
    const children=(profile.linkedChildren||[]);
    const selected=child||children[0];
    const nav=[["home",t("హోమ్","Home"),"⌂"],["attendance",t("హాజరు","Attendance"),"✓"],["diary",t("ఈ-డైరీ","E-Diary"),"▤"],["notices",t("నోటీసు బోర్డు","Notice Board"),"▣"],["leave",t("సెలవు దరఖాస్తు","Apply Leave"),"✎"]];
    let content="";
    if(page==="home") content='<div class="dmb-parent-welcome"><span>'+t("స్వాగతం","Welcome")+'</span><h2>'+name+'</h2><p>'+t("మీ పిల్లల పాఠశాల ప్రయాణంలో భాగస్వామి అవ్వండి.","Be a part of your child’s learning journey.")+'</p></div><div class="dmb-parent-child-grid">'+children.map((c,i)=>'<button class="dmb-parent-child '+(selected===c?"selected":"")+'" data-child="'+i+'"><span class="dmb-parent-child-icon">✦</span><small>'+t("తరగతి","Class")+' '+esc(c.classLevel)+'</small><strong>'+esc(c.studentName)+'</strong><span>'+t("రోల్ నంబర్","Roll No.")+' '+esc(c.rollNumber)+'</span><em>'+t("డాష్‌బోర్డ్ తెరవండి","Open dashboard")+' ↗</em></button>').join("")+'</div><button class="primary" id="addChild">'+t("+ మరో పిల్లలను జోడించండి","+ Add another child")+'</button>';
    else if(page==="attendance") content=section(t("హాజరు వివరాలు","Attendance"),t("విద్యార్థి హాజరు సమాచారం","Student attendance information"),'<div class="dmb-parent-empty">'+t("హాజరు నమోదు అందుబాటులోకి వచ్చిన తర్వాత ఇక్కడ చూపబడుతుంది.","Attendance will appear here when the school enables attendance records.")+'</div>');
    else if(page==="diary") content=section(t("ఈ-డైరీ","E-Diary"),t("తరగతి పాఠాలు మరియు హోంవర్క్","Class lessons and homework"),'<div class="dmb-parent-empty">'+t("ఉపాధ్యాయులు నమోదు చేసిన డైరీ ఇక్కడ కనిపిస్తుంది.","Teacher-posted diary entries will appear here.")+'</div>');
    else if(page==="notices") content=section(t("నోటీసు బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు","School announcements"),'<div class="dmb-parent-empty">'+t("పాఠశాల నోటీసులు ఇక్కడ కనిపిస్తాయి.","School notices will appear here.")+'</div>');
    else content=section(t("సెలవు దరఖాస్తు","Apply Leave"),t("పిల్లల తరఫున సెలవు అభ్యర్థన","Request leave for your child"),'<form class="dmb-parent-form" id="parentLeave"><label>'+t("పిల్లల పేరు","Child")+'<select name="child">'+children.map(c=>'<option>'+esc(c.studentName)+'</option>').join("")+'</select></label><label>'+t("ప్రారంభ తేదీ","From date")+'<input name="from" type="date" required></label><label>'+t("ముగింపు తేదీ","To date")+'<input name="to" type="date" required></label><label>'+t("కారణం","Reason")+'<textarea name="reason" required maxlength="500"></textarea></label><p class="dmb-parent-empty">'+t("ఇది ప్రస్తుతం ఫారం ప్రివ్యూ మాత్రమే; పాఠశాలకు ఇంకా పంపబడదు.","This form is a preview; it is not yet submitted to the school.")+'</p><button class="primary full" type="submit">'+t("దరఖాస్తును సమీక్షించండి","Review application")+'</button></form>');
    view.innerHTML='<section class="dmb-parent-dashboard"><header class="dmb-parent-dashboard-head"><div><span>DIGITAL MANA BADI</span><h1>'+t("తల్లిదండ్రుల డాష్‌బోర్డ్","Parent Dashboard")+'</h1><p>'+name+'</p></div><button id="parentLogout" class="dmb-parent-logout">'+t("లాక్","Lock")+'</button></header><nav class="dmb-parent-nav">'+nav.map(([id,label,ico])=>'<button data-page="'+id+'" class="'+(page===id?"active":"")+'"><span>'+ico+'</span>'+label+'</button>').join("")+'</nav><main class="dmb-parent-main">'+content+'</main><button class="dmb-suri" id="parentSuri" aria-label="Suri help">S</button><div class="dmb-suri-panel" id="suriPanel" hidden><strong>'+t("నేను సూరిని. మీకు ఏ విషయంలో సహాయం కావాలి?","I’m Suri. What would you like help with?")+'</strong><div>'+nav.map(([id,label])=>'<button data-help="'+id+'">'+label+'</button>').join("")+'</div><p id="suriAnswer"></p></div></section>';
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page;render();});
    view.querySelectorAll("[data-child]").forEach(b=>b.onclick=()=>{child=children[Number(b.dataset.child)];page="home";render();});
    view.querySelector("#addChild")?.addEventListener("click",onAddChild);
    view.querySelector("#parentLogout").onclick=onLogout;
    const suri=view.querySelector("#parentSuri"),panel=view.querySelector("#suriPanel");
    suri.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)say(t("నమస్తే. మీకు ఏ విషయంలో సహాయం కావాలి?","Hello. What can I help you with?"));};
    view.querySelectorAll("[data-help]").forEach(b=>b.onclick=()=>{const answers={home:t("హోమ్‌లో మీ పిల్లల వివరాలు కనిపిస్తాయి. పిల్లల పేరును ఎంచుకుంటే వారి వివరాలు తెరుచుకుంటాయి.","Home shows your linked children. Select a child to open their details."),attendance:t("హాజరు విభాగంలో పాఠశాల నమోదు చేసిన హాజరు వివరాలు కనిపిస్తాయి.","Attendance shows records entered by the school."),diary:t("ఈ-డైరీలో పాఠాలు, హోంవర్క్ మరియు తరగతి గమనికలు ఉంటాయి.","E-Diary contains lessons, homework and class notes."),notices:t("నోటీసు బోర్డులో పాఠశాల ప్రకటనలు చూడవచ్చు.","Notice Board contains school announcements."),leave:t("సెలవు దరఖాస్తులో తేదీలు, కారణం నమోదు చేసి అభ్యర్థన సమర్పించవచ్చు. ప్రస్తుతం ఇది ప్రివ్యూ మాత్రమే.","Enter dates and a reason in Apply Leave. Submission is not connected yet.")};view.querySelector("#suriAnswer").textContent=answers[b.dataset.help];say(answers[b.dataset.help]);});
    view.querySelector("#parentLeave")?.addEventListener("submit",e=>{e.preventDefault();view.querySelector("#parentLeave .dmb-parent-empty").textContent=t("ఫారం సిద్ధంగా ఉంది. నిజమైన సమర్పణ తదుపరి దశలో అనుసంధానించబడుతుంది.","Form validated. Live submission will be connected in a later phase.");});
  };
  render();
}
