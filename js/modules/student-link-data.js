import { doc, writeBatch } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Keeps a public, PIN-free student lookup record separate from the protected PIN proof.
export async function syncStudentLinkRecords(db, classRecord, previousStudents = []) {
  const current = Array.isArray(classRecord?.students) ? classRecord.students : [];
  const currentIds = new Set(current.map(s => String(s.studentId || "")).filter(Boolean));
  const previousById = new Map((previousStudents || []).map(s => [String(s.studentId || ""), s]));
  const changes = [];
  let skipped = 0;
  for (const student of current) {
    const studentId = String(student.studentId || "");
    if (!/^\d{8}$/.test(studentId) || !student.securityCodeSalt || !student.securityCodeHash) {
      skipped++;
      if (/^\d{8}$/.test(studentId)) {
        changes.push({ type: "delete", path: ["studentDirectory", studentId] });
        changes.push({ type: "delete", path: ["studentPinProofs", studentId] });
      }
      continue;
    }
    const previous = previousById.get(studentId);
    const unchanged = previous && String(previous.name || "") === String(student.name || "")
      && Number(previous.rollNumber) === Number(student.rollNumber)
      && Number(previous.classLevel ?? classRecord.classLevel) === Number(classRecord.classLevel)
      && previous.securityCodeSalt === student.securityCodeSalt
      && previous.securityCodeHash === student.securityCodeHash;
    if (unchanged) continue;
    changes.push({ type: "set", path: ["studentDirectory", studentId], data: {
      studentId, studentName: String(student.name || ""), classLevel: Number(classRecord.classLevel),
      rollNumber: Number(student.rollNumber), studentPinSalt: student.securityCodeSalt,
      updatedAt: new Date()
    }});
    changes.push({ type: "set", path: ["studentPinProofs", studentId], data: {
      studentId, securityCodeHash: student.securityCodeHash, updatedAt: new Date()
    }});
  }
  for (const old of previousStudents || []) {
    const studentId = String(old.studentId || "");
    if (studentId && !currentIds.has(studentId)) {
      changes.push({ type: "delete", path: ["studentDirectory", studentId] });
      changes.push({ type: "delete", path: ["studentPinProofs", studentId] });
    }
  }
  for (let start = 0; start < changes.length; start += 400) {
    const batch = writeBatch(db);
    for (const change of changes.slice(start, start + 400)) {
      const ref = doc(db, ...change.path);
      if (change.type === "delete") batch.delete(ref);
      else batch.set(ref, change.data, { merge: true });
    }
    await batch.commit();
  }
  return { skipped };
}
