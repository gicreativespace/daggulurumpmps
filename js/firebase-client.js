import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { FIREBASE_CONFIG } from "../config/school-config.js";
const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);
// Parent authentication is isolated from staff/admin sign-in so their sessions never replace one another.
const parentApp = getApps().find(item => item.name === "dmb-parent-auth") || initializeApp(FIREBASE_CONFIG, "dmb-parent-auth");
export const parentAuth = getAuth(parentApp);
export const parentDb = getFirestore(parentApp);
const provisioningApp = getApps().find(item => item.name === "dmb-teacher-provisioning") || initializeApp(FIREBASE_CONFIG, "dmb-teacher-provisioning");
const provisioningAuth = getAuth(provisioningApp);
export async function createTeacherAuthAccount(mobile, masterPin) {
  const email = String(mobile) + "@teachers.digitalmanabadi.app";
  const credential = await createUserWithEmailAndPassword(provisioningAuth, email, masterPin);
  await signOut(provisioningAuth);
  return credential.user.uid;
}
