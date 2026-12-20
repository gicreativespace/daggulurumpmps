const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const crypto = require("crypto");
admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();
const REGION = "asia-south1";
const cleanMobile = value => String(value || "").replace(/\D/g, "").slice(-10);
const pinHash = (pin, salt) => crypto.scryptSync(String(pin), salt, 64).toString("hex");
const makePinHash = pin => { const salt=crypto.randomBytes(16).toString("hex"); return {salt,hash:pinHash(pin,salt)}; };
const matches = (pin, account) => {
  const actual=Buffer.from(pinHash(pin,account.pinSalt),"hex");
  const expected=Buffer.from(account.pinHash||"","hex");
  return actual.length===expected.length && crypto.timingSafeEqual(actual,expected);
};
async function requireHeadMaster(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated","Please sign in.");
  const snap=await db.collection("platformAdmins").doc(request.auth.uid).get();
  if(!snap.exists || snap.data().role!=="HEAD_MASTER" || snap.data().status!=="active")
    throw new HttpsError("permission-denied","Active Head Master access required.");
  return request.auth.uid;
}
function masterPinFromDob(dob) {
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob||""));
  if(!m) throw new HttpsError("invalid-argument","Valid date of birth is required.");
  const dd=m[3],mm=m[2],yy=m[1].slice(-2);
  const n=919720-Number(dd+mm+yy);
  if(n<100000||n>999999) throw new HttpsError("invalid-argument","Date of birth cannot generate a valid Master PIN.");
  return String(n);
}
function validateAssignments(assignments) {
  if(!Array.isArray(assignments)||!assignments.length) throw new HttpsError("invalid-argument","Assign at least one class.");
  const common=["Telugu","English","Maths"];
  for(const a of assignments) {
    if(!/^class-[1-5]$/.test(String(a.classId)) || !Array.isArray(a.subjects) || !a.subjects.length)
      throw new HttpsError("invalid-argument","Select at least one subject for every assigned class.");
    const level=Number(String(a.classId).replace("class-",""));
    const allowed=level<=2?common:[...common,"EVS"];
    if(a.subjects.some(s=>typeof s!=="string"||!allowed.includes(s)))
      throw new HttpsError("invalid-argument",`Invalid subject selection for Class ${level}.`);
  }
}
exports.createTeacher = onCall({region:REGION,maxInstances:5},async request=>{
  const creator=await requireHeadMaster(request);
  const name=String(request.data?.name||"").trim().slice(0,80),gender=String(request.data?.gender||"").trim();
  const mobile=cleanMobile(request.data?.mobile),dob=String(request.data?.dob||""),assignments=request.data?.assignments;
  if(name.length<2||!/^[0-9]{10}$/.test(mobile)||!["Male","Female","Other"].includes(gender))throw new HttpsError("invalid-argument","Enter valid teacher details.");
  validateAssignments(assignments);
  const masterPin=masterPinFromDob(dob),teacherRef=db.collection("teachers").doc(mobile),accountRef=db.collection("teacherAccounts").doc(mobile);
  const existing=await teacherRef.get();if(existing.exists)throw new HttpsError("already-exists","A teacher with this mobile number already exists.");
  const uid="teacher_"+mobile,hashed=makePinHash(masterPin);
  const normalized=assignments.map(a=>({classId:a.classId,className:"Class "+Number(String(a.classId).replace("class-","")),subjects:[...new Set(a.subjects)]}));
  const batch=db.batch();
  batch.create(teacherRef,{uid,name,gender,mobile,dob,assignments:normalized,status:"active",createdBy:creator,createdAt:admin.firestore.FieldValue.serverTimestamp()});
  batch.create(accountRef,{uid,mobile,pinSalt:hashed.salt,pinHash:hashed.hash,mustChangePin:true,status:"active",createdAt:admin.firestore.FieldValue.serverTimestamp()});
  for(const a of normalized){const classRef=db.collection("classes").doc(a.classId),classSnap=await classRef.get();if(classSnap.exists)batch.update(classRef,{teacherUids:admin.firestore.FieldValue.arrayUnion(uid)});}
  await batch.commit();return {mobile,masterPin};
});
exports.createClass = onCall({region:REGION,maxInstances:5},async request=>{
  const creator=await requireHeadMaster(request);
  const level=Number(request.data?.classLevel),yearStart=Number(request.data?.academicYearStart),students=request.data?.students;
  if(!Number.isInteger(level)||level<1||level>5||!Number.isInteger(yearStart)||yearStart<2000||yearStart>2099||!Array.isArray(students)||students.length<1||students.length>99||Number(request.data?.strength)!==students.length)
    throw new HttpsError("invalid-argument","Choose a valid academic year, Class 1–5 and enter the correct student strength (1–99).");
  const cleanStudents=students.map((s,i)=>{
    const name=String(s?.name||"").trim().slice(0,80),dob=String(s?.dob||""),gender=String(s?.gender||"").trim(),m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
    if(name.length<2||!m||!["Male","Female","Other"].includes(gender))throw new HttpsError("invalid-argument","Every student must have a name, valid date of birth, and selected gender.");
    const year=m[1],month=m[2],day=m[3],date=new Date(Date.UTC(Number(year),Number(month)-1,Number(day)));
    if(date.getUTCFullYear()!==Number(year)||date.getUTCMonth()!==Number(month)-1||date.getUTCDate()!==Number(day)||date.getTime()>Date.now())throw new HttpsError("invalid-argument","Enter a valid student date of birth.");
    const securityCode=String(919720-Number(day+month+year.slice(-2)));
    if(!/^\d{6}$/.test(securityCode)||String(s?.securityCode||"")!==securityCode)throw new HttpsError("invalid-argument","Student security code does not match the DOB formula.");
    const studentId=String(yearStart)+String(level).padStart(2,"0")+String(i+1).padStart(2,"0");
    if(String(s?.studentId||"")!==studentId)throw new HttpsError("invalid-argument","Student ID does not match the selected academic year, class and roll number.");
    const hashed=makePinHash(securityCode);
    return {rollNumber:i+1,studentId,name,dob,gender,securityCodeSalt:hashed.salt,securityCodeHash:hashed.hash,_displayCode:securityCode};
  });
  const ref=db.collection("classes").doc("class-"+level),snap=await ref.get();
  if(snap.exists)throw new HttpsError("already-exists","This class already exists. Edit support will be added next.");
  const teachersSnap=await db.collection("teachers").get();
  const teacherUids=teachersSnap.docs.filter(d=>(d.data().assignments||[]).some(a=>a.classId==="class-"+level)).map(d=>d.data().uid).filter(Boolean);
  await ref.create({classId:ref.id,className:"Class "+level,classLevel:level,academicYearStart:yearStart,strength:cleanStudents.length,students:cleanStudents.map(({_displayCode,...student})=>student),teacherUids,status:"active",createdBy:creator,createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp()});
  return {classId:ref.id,students:cleanStudents.map(s=>({rollNumber:s.rollNumber,studentId:s.studentId,name:s.name,gender:s.gender,securityCode:s._displayCode}))};
});
async function loginRateLimit(mobile) {
  const ref=db.collection("teacherLoginLimits").doc(crypto.createHash("sha256").update(mobile).digest("hex"));
  const now=Date.now();
  await db.runTransaction(async tx=>{
    const snap=await tx.get(ref),data=snap.exists?snap.data():{};
    const start=Number(data.start||0),count=start&&now-start<60000?Number(data.count||0):0;
    if(count>=5) throw new HttpsError("resource-exhausted","Too many attempts. Try again after 60 seconds.");
    tx.set(ref,{start:count?start:now,count:count+1,expiresAt:admin.firestore.Timestamp.fromMillis(now+60000)});
  });
  return ref;
}
exports.teacherLogin = onCall({region:REGION,maxInstances:10},async request=>{
  const mobile=cleanMobile(request.data?.mobile),pin=String(request.data?.pin||"");
  if(!/^[0-9]{10}$/.test(mobile)||!/^[0-9]{4,6}$/.test(pin)) throw new HttpsError("invalid-argument","Enter mobile number and valid PIN.");
  const limit=await loginRateLimit(mobile);
  const ref=db.collection("teacherAccounts").doc(mobile),snap=await ref.get();
  if(!snap.exists||snap.data().status!=="active") throw new HttpsError("unauthenticated","Invalid login details.");
  const account=snap.data();
  if(!matches(pin,account)) throw new HttpsError("unauthenticated","Invalid login details.");
  await limit.delete().catch(()=>{});
  if(account.mustChangePin) return {requiresPinSetup:true};
  return {requiresPinSetup:false,customToken:await auth.createCustomToken(account.uid,{loginRole:"teacher",loginId:mobile})};
});
exports.setTeacherPin = onCall({region:REGION,maxInstances:10},async request=>{
  const mobile=cleanMobile(request.data?.mobile),masterPin=String(request.data?.masterPin||""),newPin=String(request.data?.newPin||"");
  if(!/^[0-9]{10}$/.test(mobile)||!/^[0-9]{6}$/.test(masterPin)||!/^[0-9]{4}$/.test(newPin)) throw new HttpsError("invalid-argument","Enter valid PIN details.");
  const limit=await loginRateLimit(mobile);
  const ref=db.collection("teacherAccounts").doc(mobile);
  const snap=await ref.get();
  if(!snap.exists||snap.data().status!=="active"||!snap.data().mustChangePin||!matches(masterPin,snap.data()))
    throw new HttpsError("unauthenticated","Invalid Master PIN or account.");
  await limit.delete().catch(()=>{});
  const hashed=makePinHash(newPin);
  await ref.update({pinSalt:hashed.salt,pinHash:hashed.hash,mustChangePin:false,pinUpdatedAt:admin.firestore.FieldValue.serverTimestamp()});
  return {customToken:await auth.createCustomToken(snap.data().uid,{loginRole:"teacher",loginId:mobile})};
});

exports.parentPreviewStudent = onCall({region:REGION,maxInstances:10},async request=>{
  if(!request.auth?.uid) throw new HttpsError("unauthenticated","Parent device session required.");
  const level=Number(request.data?.classLevel),roll=Number(request.data?.rollNumber);
  if(!Number.isInteger(level)||level<1||level>5||!Number.isInteger(roll)||roll<1||roll>99)
    throw new HttpsError("invalid-argument","Choose a valid class and roll number.");
  const snap=await db.collection("classes").doc("class-"+level).get();
  const student=(snap.exists?snap.data().students||[]:[]).find(s=>Number(s.rollNumber)===roll);
  if(!student) throw new HttpsError("not-found","Student record was not found. Check the class and roll number.");
  return {studentName:String(student.name||"")};
});
exports.parentLinkStudent = onCall({region:REGION,maxInstances:10},async request=>{
  const uid=request.auth?.uid;
  if(!uid) throw new HttpsError("unauthenticated","Parent device session required.");
  const level=Number(request.data?.classLevel),roll=Number(request.data?.rollNumber);
  const dob=String(request.data?.dob||""),schoolPin=String(request.data?.schoolPin||"");
  const parentName=String(request.data?.parentName||"").trim().slice(0,80);
  const relation=String(request.data?.relation||"").trim().slice(0,40);
  if(!Number.isInteger(level)||level<1||level>5||!Number.isInteger(roll)||roll<1||roll>99||
     !/^\\d{4}-\\d{2}-\\d{2}$/.test(dob)||!/^[0-9]{6}$/.test(schoolPin)||
     parentName.length<2||!relation) throw new HttpsError("invalid-argument","Complete all parent and student details.");
  const classRef=db.collection("classes").doc("class-"+level),parentRef=db.collection("parents").doc(uid);
  let linkedStudent;
  await db.runTransaction(async tx=>{
    const [classSnap,parentSnap]=await Promise.all([tx.get(classRef),tx.get(parentRef)]);
    if(!classSnap.exists) throw new HttpsError("not-found","Class record was not found.");
    const data=classSnap.data(),students=[...(data.students||[])],index=students.findIndex(s=>Number(s.rollNumber)===roll);
    if(index<0) throw new HttpsError("not-found","Student record was not found.");
    const student=students[index];
    if(student.dob!==dob) throw new HttpsError("permission-denied","Date of birth does not match school records.");
    if(!student.securityCodeSalt||!student.securityCodeHash) throw new HttpsError("failed-precondition","Student Security PIN is not available. Contact the school.");
    const actual=Buffer.from(pinHash(schoolPin,student.securityCodeSalt),"hex"),expected=Buffer.from(student.securityCodeHash,"hex");
    if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))
      throw new HttpsError("permission-denied","School Security PIN is incorrect.");
    if(student.parentUid&&student.parentUid!==uid)
      throw new HttpsError("already-exists","This student is already linked to another Parent account. Contact the school.");
    const child={classId:classRef.id,classLevel:level,rollNumber:roll,studentId:String(student.studentId||""),studentName:String(student.name||""),relation};
    const profile=parentSnap.exists?parentSnap.data():{uid,parentName,linkedChildren:[],createdAt:admin.firestore.FieldValue.serverTimestamp()};
    const linked=[...(profile.linkedChildren||[])];
    const oldIndex=linked.findIndex(item=>item.classId===classRef.id&&Number(item.rollNumber)===roll);
    if(oldIndex>=0) linked[oldIndex]=child; else linked.push(child);
    students[index]={...student,parentUid:uid,parentName, parentRelation:relation,parentLinkedAt:admin.firestore.FieldValue.serverTimestamp()};
    tx.update(classRef,{students,updatedAt:admin.firestore.FieldValue.serverTimestamp()});
    tx.set(parentRef,{...profile,uid,parentName,linkedChildren:linked,updatedAt:admin.firestore.FieldValue.serverTimestamp()});
    linkedStudent=child;
  });
  return {success:true,student:linkedStudent};
});
exports.parentGetProfile = onCall({region:REGION,maxInstances:10},async request=>{
  const uid=request.auth?.uid;
  if(!uid) throw new HttpsError("unauthenticated","Parent device session required.");
  const snap=await db.collection("parents").doc(uid).get();
  if(!snap.exists) return {registered:false};
  const data=snap.data();
  return {registered:true,parentName:String(data.parentName||""),linkedChildren:Array.isArray(data.linkedChildren)?data.linkedChildren:[]};
});

exports.parentVerifyStudentDob = onCall({region:REGION,maxInstances:10},async request=>{
  if(!request.auth?.uid) throw new HttpsError("unauthenticated","Parent device session required.");
  const level=Number(request.data?.classLevel),roll=Number(request.data?.rollNumber),dob=String(request.data?.dob||"");
  if(!Number.isInteger(level)||level<1||level>5||!Number.isInteger(roll)||roll<1||roll>99||!/^\\d{4}-\\d{2}-\\d{2}$/.test(dob))
    throw new HttpsError("invalid-argument","Enter a valid date of birth.");
  const snap=await db.collection("classes").doc("class-"+level).get();
  const student=(snap.exists?snap.data().students||[]:[]).find(s=>Number(s.rollNumber)===roll);
  if(!student||student.dob!==dob) throw new HttpsError("permission-denied","Student details could not be verified. Check the date of birth.");
  return {verified:true,studentName:String(student.name||"")};
});
