import { collection, getDocs, doc, getDoc, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { syncStudentLinkRecords } from "./student-link-data.js";

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad2 = value => String(value).padStart(2,"0");
const normalizeHeader = value => String(value ?? "").trim().toLowerCase().replace(/[._-]/g," ").replace(/\s+/g," ");
const dateToISO = value => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return [value.getFullYear(),pad2(value.getMonth()+1),pad2(value.getDate())].join("-");
  }
  if (typeof value === "number" && Number.isFinite(value) && window.XLSX?.SSF) {
    const parsed = window.XLSX.SSF.parse_date_code(value);
    if (parsed?.y && parsed?.m && parsed?.d) return [parsed.y,pad2(parsed.m),pad2(parsed.d)].join("-");
  }
  const raw = String(value ?? "").trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
  if (m) return m[1]+"-"+pad2(m[2])+"-"+pad2(m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(raw);
  if (m) return m[3]+"-"+pad2(m[2])+"-"+pad2(m[1]);
  return "";
};
const makeMasterPin = dob => {
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob||""));
  if(!m) throw new Error("Enter a valid date of birth.");
  const pin=String(919720-Number(m[3]+m[2]+m[1].slice(-2)));
  if(!/^\d{6}$/.test(pin)) throw new Error("This date of birth cannot generate a valid 6-digit Student PIN.");
  return pin;
};
async function hashStudentSecurityCode(code) {
  const saltBytes=crypto.getRandomValues(new Uint8Array(16));
  const salt=btoa(String.fromCharCode(...saltBytes));
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(salt+":"+code));
  return {securityCodeSalt:salt,securityCodeHash:btoa(String.fromCharCode(...new Uint8Array(digest)))};
}
function readWorkbook(file, onlyClassLevel) {
  if (!window.XLSX) throw new Error("Excel reader is not loaded. Refresh the app and try again.");
  const workbook=window.XLSX.read(file,{type:"array",cellDates:true});
  const targets=onlyClassLevel ? [Number(onlyClassLevel)] : [1,2,3,4,5];
  const parsed=[];
  for (const level of targets) {
    const sheetName=workbook.SheetNames.find(name=>normalizeHeader(name)===("class "+level));
    if (!sheetName) {
      if (onlyClassLevel) throw new Error("The workbook must contain a sheet named Class "+level+".");
      continue;
    }
    const matrix=window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName],{header:1,defval:"",raw:true});
    const headerIndex=matrix.findIndex(row=>row.some(cell=>String(cell??"").trim()!==""));
    if (headerIndex<0) continue;
    const headers=matrix[headerIndex].map(normalizeHeader);
    const findColumn=names=>headers.findIndex(h=>names.includes(h));
    const rollIndex=findColumn(["roll no","roll number","roll"]);
    const nameIndex=findColumn(["student name","name"]);
    const genderIndex=findColumn(["gender","sex"]);
    const dobIndex=findColumn(["dob","date of birth","birth date"]);
    if ([rollIndex,nameIndex,genderIndex,dobIndex].some(i=>i<0)) throw new Error(sheetName+": required columns are Roll No, Student Name, Gender and DOB.");
    const students=[];
    for(let i=headerIndex+1;i<matrix.length;i++) {
      const row=matrix[i]||[];
      if(!row.some(cell=>String(cell??"").trim()!=="")) continue;
      const rawRoll=row[rollIndex], roll=Number(String(rawRoll??"").trim());
      const name=String(row[nameIndex]??"").trim();
      const rawGender=String(row[genderIndex]??"").trim().toLowerCase();
      const gender=["b","boy"].includes(rawGender)?"Boy":["g","girl"].includes(rawGender)?"Girl":"";
      const dob=dateToISO(row[dobIndex]);
      if(!Number.isInteger(roll)||roll<1||roll>999) throw new Error(sheetName+", row "+(i+1)+": Roll No must be a whole number from 1 to 999.");
      if(name.length<2||name.length>80) throw new Error(sheetName+", row "+(i+1)+": enter a student name between 2 and 80 characters.");
      if(!gender) throw new Error(sheetName+", row "+(i+1)+": Gender must be B (Boy) or G (Girl).");
      if(!dob) throw new Error(sheetName+", row "+(i+1)+": DOB is invalid. Use DD-MM-YYYY.");
      const date=new Date(dob+"T00:00:00");
      if(Number.isNaN(date.getTime())||date.getFullYear()!==Number(dob.slice(0,4))||date.getMonth()+1!==Number(dob.slice(5,7))||date.getDate()!==Number(dob.slice(8,10))||date>new Date(new Date().toDateString())) throw new Error(sheetName+", row "+(i+1)+": DOB is invalid or in the future.");
      const securityCode=makeMasterPin(dob);
      students.push({rollNumber:roll,name,gender,dob,securityCode});
    }
    if(students.length) parsed.push({level,students});
  }
  if(!parsed.length) throw new Error("No student rows found. Fill the Class sheets and try again.");
  return parsed;
}
function makeStudentId(level,roll,existing) {
  return String(existing?.academicYearStart||new Date().getFullYear())+pad2(level)+pad2(roll);
}
function validateAgainstExisting(parsed, existingByLevel) {
  const errors=[];
  for(const group of parsed) {
    const existing=existingByLevel.get(group.level);
    const rolls=new Set(group.level===1?[]:(existing?.students||[]).map(s=>Number(s.rollNumber)));
    const ids=new Set(group.level===1?[]:(existing?.students||[]).map(s=>String(s.studentId||"")));
    const incoming=new Set();
    for(const student of group.students) {
      if(rolls.has(student.rollNumber)||incoming.has(student.rollNumber)) errors.push("Class "+group.level+": Roll No "+student.rollNumber+" already exists or is repeated.");
      incoming.add(student.rollNumber);
      const id=makeStudentId(group.level,student.rollNumber,existing);
      if(ids.has(id)) errors.push("Class "+group.level+": Student ID "+id+" already exists.");
    }
  }
  return errors;
}
export async function mountStudentImport({view,db,currentUser,classLevel=null,onBack}) {
  let parsed=[], fileName="", existingByLevel=new Map();
  const onlyClass=classLevel?Number(classLevel):null;
  const title=onlyClass?"Import Students · Class "+onlyClass:"Bulk Student Import";
  const back=()=>onBack?.();
  const render=()=>{
    view.innerHTML='<button class="back" id="importBack">← Back</button><section class="form-card dmb-import-card"><div class="dmb-import-heading"><span class="teacher-create-kicker">STUDENT MANAGEMENT</span><h2>'+escapeHtml(title)+'</h2><p class="subtext">Upload one workbook for Classes 1–5. Class 1 demo records will be replaced; Classes 2–5 will receive new students only.</p></div><div class="dmb-import-rules"><b>CLASS 1 · REPLACE DEMO RECORDS</b><span>Class 1 existing student list will be replaced by its Excel sheet. Classes 2–5 remain Add Only; duplicate roll numbers stop those class imports.</span></div><label class="dmb-import-drop" for="studentExcelFile"><span class="dmb-import-icon">⇧</span><strong>Choose Excel Workbook</strong><small>Supported format: .xlsx or .xls</small><input id="studentExcelFile" type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"></label><div id="importFileName" class="dmb-import-file-name">'+(fileName?escapeHtml(fileName):"No file selected")+'</div><div id="importMessage" aria-live="polite"></div><div id="importPreview"></div><div class="dmb-import-actions"><button type="button" class="secondary" id="clearImport">Clear</button><button type="button" class="primary" id="confirmImport" disabled>Confirm Import</button></div></section>';
    view.querySelector("#importBack").onclick=back;
    view.querySelector("#studentExcelFile").onchange=handleFile;
    view.querySelector("#clearImport").onclick=()=>{parsed=[];fileName="";render();};
    view.querySelector("#confirmImport").onclick=commitImport;
  };
  const message=(text,kind="notice")=>{const node=view.querySelector("#importMessage");if(node)node.innerHTML='<p class="'+kind+'">'+escapeHtml(text)+'</p>';};
  const handleFile=async event=>{
    const file=event.target.files?.[0];if(!file)return;
    fileName=file.name;parsed=[];
    try {
      if(!/\.xlsx?$/i.test(file.name)) throw new Error("Please select an Excel .xlsx or .xls file.");
      const buffer=await file.arrayBuffer();
      parsed=readWorkbook(buffer,onlyClass);
      const levels=parsed.map(x=>x.level);
      const docs=await Promise.all(levels.map(level=>getDoc(doc(db,"classes","class-"+level))));
      existingByLevel=new Map(docs.map((snap,i)=>[levels[i],snap.exists()?{id:snap.id,...snap.data()}:null]));
      const errors=validateAgainstExisting(parsed,existingByLevel);
      view.querySelector("#importFileName").textContent=fileName;
      if(errors.length) {
        message(errors.slice(0,12).join(" ")+(errors.length>12?" And "+(errors.length-12)+" more issue(s).":""),"error");
        view.querySelector("#importPreview").innerHTML="";
        view.querySelector("#confirmImport").disabled=true;
        return;
      }
      const count=parsed.reduce((n,g)=>n+g.students.length,0);
      const body=parsed.map(group=>'<section class="dmb-import-class-preview"><h3>Class '+group.level+' <span>'+group.students.length+' new students</span></h3><div class="dmb-import-table-wrap"><table><thead><tr><th>Roll</th><th>Student Name</th><th>Gender</th><th>DOB</th><th>Student ID</th><th>PIN</th></tr></thead><tbody>'+group.students.map(s=>'<tr><td>'+s.rollNumber+'</td><td>'+escapeHtml(s.name)+'</td><td>'+s.gender+'</td><td>'+s.dob.split("-").reverse().join("-")+'</td><td>'+escapeHtml(makeStudentId(group.level,s.rollNumber,existingByLevel.get(group.level)))+'</td><td>Auto-generated</td></tr>').join("")+'</tbody></table></div></section>').join("");
      view.querySelector("#importPreview").innerHTML='<div class="dmb-import-summary"><strong>'+count+' students ready to import</strong><span>Class 1: Replace · Classes 2–5: Add Only</span></div>'+(parsed.some(g=>g.level===1)?'<p class="dmb-import-warning">Important: all currently saved Class 1 student records will be replaced by the Class 1 sheet. This cannot be undone from this screen.</p>':'')+body;
      message("Validation successful. Class 1 will be replaced; existing students in Classes 2–5 will remain unchanged.","success");
      view.querySelector("#confirmImport").disabled=false;
    } catch(error) {
      view.querySelector("#importFileName").textContent=fileName;
      message(error.message||"Could not read this Excel file.","error");
      view.querySelector("#importPreview").innerHTML="";
      view.querySelector("#confirmImport").disabled=true;
    }
  };
  const commitImport=async()=>{
    const button=view.querySelector("#confirmImport");button.disabled=true;button.textContent="Importing…";
    try {
      for(const group of parsed.filter(item=>item.level===1)){
        const oldStudents=existingByLevel.get(group.level)?.students||[];
        for(const oldStudent of oldStudents){
          if(!oldStudent.studentId)continue;
          const linked=await getDoc(doc(db,"familyStudentLinks",String(oldStudent.studentId)));
          if(linked.exists())throw new Error("Class 1 contains a student linked to a Parent account. Resolve the existing link before replacing Class 1 records.");
        }
      }
      const prepared=await Promise.all(parsed.map(async group=>({level:group.level,students:await Promise.all(group.students.map(async s=>({rollNumber:s.rollNumber,studentId:makeStudentId(group.level,s.rollNumber,existingByLevel.get(group.level)),name:s.name,dob:s.dob,gender:s.gender,...await hashStudentSecurityCode(s.securityCode)})))})));
      const teacherSnap=await getDocs(collection(db,"teachers"));
      const teachers=teacherSnap.docs.map(d=>d.data());
      const refs=prepared.map(g=>({level:g.level,ref:doc(db,"classes","class-"+g.level)}));
      const syncedStudentGroups=[];
      await runTransaction(db,async tx=>{
        const snapshots=[];
        for(const item of refs) snapshots.push(await tx.get(item.ref));
        const conflicts=[];
        for(let i=0;i<prepared.length;i++) {
          const group=prepared[i],snap=snapshots[i],old=snap.exists()?snap.data():{},existing=old.students||[];
          const used=new Set(group.level===1?[]:existing.map(s=>Number(s.rollNumber)));
          for(const student of group.students) if(used.has(student.rollNumber)) conflicts.push("Class "+group.level+" Roll No "+student.rollNumber);
        }
        if(conflicts.length) throw new Error("Import stopped because these roll numbers were added after preview: "+conflicts.join(", ")+". Refresh the file preview and try again.");
        for(let i=0;i<prepared.length;i++) {
          const group=prepared[i],snap=snapshots[i],old=snap.exists()?snap.data():{},existing=old.students||[];
          const additions=group.students;
          const combined=(group.level===1?additions:[...existing,...additions]).sort((a,b)=>Number(a.rollNumber)-Number(b.rollNumber));
          syncedStudentGroups.push({level:group.level,students:combined});
          if(snap.exists()) {
            tx.update(refs[i].ref,{students:combined,strength:combined.length,updatedAt:serverTimestamp()});
          } else {
            const classId="class-"+group.level;
            const teacherUids=teachers.filter(t=>(t.assignments||[]).some(a=>a.classId===classId)).map(t=>t.uid).filter(Boolean);
            tx.set(refs[i].ref,{classId,className:"Class "+group.level,classLevel:group.level,academicYearStart:new Date().getFullYear(),strength:combined.length,students:combined,teacherUids,status:"active",createdBy:currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
          }
        }
      });
      for(const group of syncedStudentGroups){
        await syncStudentLinkRecords(db,{classLevel:group.level,students:group.students},existingByLevel.get(group.level)?.students||[]);
      }
      view.innerHTML='<section class="form-card dmb-import-success"><span class="dmb-import-success-mark">✓</span><span class="teacher-create-kicker">IMPORT COMPLETED</span><h2>Students imported successfully</h2><p>'+prepared.reduce((n,g)=>n+g.students.length,0)+' new student record(s) have been added. Existing student data was preserved.</p><button type="button" class="primary full" id="importDone">Back to dashboard</button></section>';
      view.querySelector("#importDone").onclick=back;
    } catch(error) {
      message(error.message||"Import failed. No confirmation was received.","error");
      button.disabled=false;button.textContent="Confirm Import";
    }
  };
  render();
}
