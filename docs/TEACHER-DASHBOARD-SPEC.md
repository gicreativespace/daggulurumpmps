# Teacher Dashboard — Premium Interface Specification

Date: 2026-12-19
Branch: main
Status: UI preview updated; live data and functional workflows pending.

## Design goals
- Create a premium, calm, teacher-first classroom workspace consistent with Digital Mana Badi's white and light-green visual identity.
- Make the next daily action immediately obvious.
- Responsive desktop, tablet and mobile layouts with readable type and comfortable touch targets.
- Continue to use the app's existing Telugu/English language selection.
- Do not show invented class, student, attendance or diary values as real records. Empty states must clearly explain when data is unavailable.

## Teacher dashboard overview
1. Welcome panel with concise classroom-focused greeting.
2. Three status cards: assigned classes, today's attendance, today's diary. Until live data is connected, show a neutral dash and explanatory text, never fabricated counts.
3. Four quick actions: Take Attendance, Class Diary, My Classes, Notices.
4. My Classes & Subjects summary.
5. Today's Work Status summary.
6. School Updates / notices.

## Navigation and workflows
- Overview
- Attendance: teacher selects only an assigned class and school-local date, then marks every student Present or Absent (Leave only if approved by school). Incomplete marking must remain visibly incomplete. A teacher may correct the same day's record under the school's approved correction policy; audit updatedBy/updatedAt.
- Class Diary: teacher selects an assigned class and enters subjects/topics, homework and important notes. The teacher may directly edit their own submitted diary to correct mistakes without Head Master approval. Every edit updates updatedAt/updatedBy and appends an audit-history entry. Do not provide destructive delete.
- My Classes: list all assigned classes and subjects; one teacher may have multiple class and subject assignments. Selecting a class should scope attendance and diary work to that assignment.
- Notices: show school notices intended for teachers.
- All writes and reads must be authorized against the authenticated teacher identity and server-side class assignments. Never trust browser-provided teacherUid or classId.

## Existing authentication constraints
- Preserve the existing Teacher mobile + PIN login implementation and PIN setup flow.
- Development login bypass remains active until all agreed role features are complete and the user explicitly approves re-enabling authentication.
- Do not deploy Firebase Functions, Firestore rules or production app without explicit approval.

## Current preview status
- Updated the teacher overview with a premium welcome panel, three honest placeholder metrics, quick-action cards, assignment summary, daily work status and school notices.
- Updated My Classes page messaging and teacher-specific Class Diary heading/instructions.
- Quick actions navigate to the corresponding preview sections.
- Existing attendance and diary forms remain preview-only. They do not load assigned rosters, save records or update Firestore.
- No real class assignments, student names, attendance figures or diary records are displayed.
- Responsive styles were added. Browser/device visual QA and Firebase Emulator authorization tests are still pending.

## Next steps
1. Connect teacher identity to server-verified class/subject assignments.
2. Implement attendance roster loading, complete marking, submission, correction and audit history.
3. Implement diary create/edit, own-entry restriction and audit history.
4. Connect teacher-scoped notices.
5. Test multi-class and multi-subject teachers, unauthorized class access, duplicate submissions, school-local date handling, Telugu/English, mobile/tablet/desktop and offline states.


## Principal dashboard and parent leave requests — 2026-12-19
- Principal dashboard now uses the premium Teacher Workspace visual language: leadership welcome panel, neutral placeholder metrics, and quick-access cards for teachers, classes, leave requests and reports.
- Added Parent navigation entry and preview form for leave requests: linked-child selector, leave type, from/to dates and reason.
- Added Head Master-only Leave Requests navigation and a status guide: Pending, Approved, Rejected. Rejection remarks are part of the planned live workflow.
- The leave form validates that the end date is not earlier than the start date. It explicitly tells users that submission is preview-only and is not sent or stored.
- Live request storage, Head Master approval/rejection actions, parent status notifications, and attendance integration are not implemented. Login bypass remains active.
- Previously approved Welcome, Tribute Splash, role cards and existing login code are not intentionally changed.
