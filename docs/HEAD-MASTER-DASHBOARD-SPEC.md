# Head Master Dashboard — Locked Design & Functional Specification
Date: 2026-12-19
Status: APPROVED DESIGN BASELINE — implementation and verification pending

## 1. Scope and protected areas
- This specification locks the Head Master Dashboard information architecture and responsive design.
- Preserve the existing Tribute Splash, Welcome screen, four role cards, shared header/footer, language/theme controls, and all existing login implementations.
- Keep the current development-mode role routing and login bypass until the user explicitly approves re-enabling authentication after feature completion.
- The fourth Alumni & Sponsors card remains visible and must show: "ఈ విభాగం తదుపరి దశలో అందుబాటులోకి వస్తుంది."
- Do not change Teacher, Parent, GI Super Admin, Learning & Inspiration, or Welcome/Login behavior as collateral work.
- Never show invented attendance, diary, teacher, student, or notice records as real data. Preview fixtures must be clearly marked as sample; production dashboard must use Firestore data.

## 2. Visual direction
- Identity: existing Digital Mana Badi white + light-green visual language; preserve existing theme support.
- Desktop: premium, spacious dashboard; balanced two-column summary area; readable tables and class monitoring.
- Mobile: single-column cards, comfortable touch targets, compact summaries, no horizontal page overflow.
- Use consistent typography, restrained green/neutral accents, clear status labels, accessible focus states, and loading/empty/error states.
- The dashboard must not rely on color alone to communicate attendance or diary status.

## 3. Locked dashboard order
1. Welcome/header row: Head Master greeting, school identity, current date, profile/logout.
2. Daily overview: two primary cards side by side on desktop and stacked on mobile:
   - Today's Attendance: present, absent, total/expected, attendance percentage, last updated.
   - Today's E-Diary: submitted classes, pending classes, latest submission time.
3. Class-wise monitoring: Classes 1–5, each with attendance summary and E-Diary submission status. Selecting a class opens its detailed Attendance and E-Diary views.
4. Notice Board: latest active notices and a prominent Create Notice action.
5. Teachers Overview: active teacher count and class/subject assignment summary.
6. Pending Activities: classes with attendance not submitted, diary not submitted, and notices awaiting publication if drafts exist.
7. Monthly Reports: attendance trend and diary submission history.
8. Recent Activity: latest attendance/diary submissions and notice publications.

## 4. Attendance behavior
- A teacher can submit attendance only for a class assigned to that teacher.
- One attendance record per class per school-local date. A later correction must update the existing record and preserve updatedBy/updatedAt audit fields; do not silently create duplicate daily records.
- Attendance is recorded per student using the stable student roll number/ID, with Present, Absent, and (if the school approves later) Leave status. Do not infer a status for a student who was not marked; show the record as incomplete until all students are accounted for.
- Head Master can view all classes, class detail, student-level marks, submission teacher, submitted time, and correction history.
- Dashboard percentage must be computed from the actual submitted student statuses and clearly distinguish "not submitted" from 0% attendance.
- Use school-local date (Asia/Kolkata for this school) consistently for day boundaries and date labels.

## 5. E-Diary behavior
- Teacher can submit a daily class diary only for an assigned class.
- **LOCKED POLICY: the submitting teacher can edit their own class diary directly to correct mistakes; Head Master approval is not required.**
- Diary fields: class, school date, teacher, subjects, topics/lesson covered, homework, important notes, optional attachment/poster metadata.
- Head Master can view all entries, filter by class/date/teacher, and see pending classes.
- Parents' access is not part of this Head Master implementation phase; future parent access must be restricted to their linked child/class.
- A diary is unique per class/date/teacher submission policy; implementation must prevent accidental duplicate submissions.
- Every edit must update updatedAt and updatedByUid/updatedByName and append an audit-history entry with the changed fields and timestamp. The latest version is shown by default; authorized Head Master users can inspect history.
- Teachers may edit only diary entries they authored and only for classes currently assigned to them. Server-side authorization must enforce this; do not trust browser-supplied teacher or class IDs.
- Do not expose destructive delete actions. A correction should be made by editing the entry; retain prior versions in audit history.
## 6. Notice Board behavior
- Head Master can create, save as draft, preview, publish, edit, archive, and view notices.
- Fields: title, body, publish date/time, optional expiry date, audience (Teachers, Parents, Both), scope (whole school or selected classes), optional attachment/poster metadata, status (Draft, Published, Archived).
- Published notices are read-only to recipients; edits are audit-tracked.
- Expired/archived notices must not appear as active notices.
- Do not claim WhatsApp delivery or push notification unless an actual integration is configured and verified. In-app publication is the baseline.

## 7. Suggested Firestore model
Use school-scoped paths if/when the project becomes multi-school. For the current single-school app, keep the schema consistent and document any migration before changing existing collections.
- attendance/{classId_YYYY-MM-DD}: classId, dateKey, className, records[{studentId/rollNumber, status}], presentCount, absentCount, totalCount, percentage, submittedByUid, submittedByName, submittedAt, updatedByUid, updatedAt.
- classDiaries/{classId_YYYY-MM-DD}: classId, dateKey, teacherUid, teacherName, subjects[{subject, topics}], homework, importantNotes, attachment metadata, status, createdAt, updatedAt, updatedByUid.
- notices/{noticeId}: title, body, audience, scope, classIds[], publishAt, expiresAt, status, createdByUid, createdByName, createdAt, updatedAt, archivedAt.
- activityLogs/{eventId}: eventType, actorUid, actorName, classId, targetId, occurredAt, safe summary fields only.
- Keep sensitive student data out of public/client-readable collections. Do not store PINs or credentials in these records.

## 8. Security requirements
- All privileged writes must be authenticated and authorized on the server or by strict Firestore rules.
- Head Master can read school-wide attendance, diaries, notices, teachers, and classes; only active Head Master can create/publish/archive school notices.
- Teacher can write attendance and diary only for assigned classes and only as their own authenticated identity.
- Parent access is excluded until parent-child linking and authorization are implemented.
- Never trust classId, teacherUid, audience, or role values supplied by the browser without checking them against authenticated server-side records.
- Add Firestore indexes and rules together with any query that requires them.
- Do not expose full student lists to unauthorized roles.

## 9. Required states and quality checks
- Loading, no classes yet, no attendance submitted, partially marked attendance, no diary submitted, no notices, expired notice, permission denied, offline/network error, and retry states.
- Telugu and English language modes must both work; dark/light themes must remain readable.
- Test desktop, tablet, mobile browser, and installed PWA layouts.
- Test Head Master and Teacher authorization boundaries, assigned-class restrictions, duplicate prevention, date rollover, incomplete attendance, and notice audience/scope.
- Run syntax/build checks and Firebase Emulator tests where available before declaring functionality complete.
- Do not deploy Firebase functions/rules or claim production readiness until tests pass and the user approves deployment.

## 10. Delivery phases
1. Dashboard shell and responsive layout using explicitly labelled preview data only.
2. Secure attendance submission and Head Master monitoring.
3. E-Diary submission, monitoring, filtering, and edit policy.
4. Notice create/draft/preview/publish/edit/archive.
5. Reports, pending activities, and activity history.
6. Emulator/security tests, responsive regression tests, and user review.
7. Re-enable existing Head Master/Teacher login only after all feature work is complete and the user explicitly approves.

This document locks the agreed design and behavior. It does not claim that the features are implemented, tested, or deployed.
