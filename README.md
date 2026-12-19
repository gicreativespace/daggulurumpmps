# Digital Mana Badi — Fresh Build

A fresh Vanilla JavaScript + Firebase PWA for Digital Mana Badi.

## Current scope

- Head Master email/password sign-in.
- Teacher mobile + DOB-derived Master PIN sign-in.
- First teacher sign-in requires a new 4-digit PIN.
- Head Master can create Classes 1–5 and add teachers.
- Teacher assignments are class-specific and subject-specific.
- No sections and no academic-year field.
- PIN hashes are generated server-side with scrypt. PIN values are never stored in Firestore as plain text.

## Firebase project

Project ID: `digital-mana-badi-5524a`

The frontend Firebase configuration is in `config/school-config.js`.

Enable **Email/Password** in Firebase Authentication for Head Master accounts. Cloud Functions use the `asia-south1` region and require a Firebase project plan that supports deployment of Functions.

## Create the first Head Master

1. In Firebase Authentication, create the Head Master email/password account.
2. Copy the account UID.
3. In Firestore, create `platformAdmins/{UID}` with:
   - `role`: `HEAD_MASTER`
   - `status`: `active`
4. Sign in through the Head Master role in the app.

The platform admin document must be created by a trusted Firebase Console/admin process. Client-side writes are denied by Firestore Rules.

## Deploy backend

From the repository root, install Firebase CLI and sign in, then run:

```bash
firebase use digital-mana-badi-5524a
cd functions
npm install
cd ..
firebase deploy --only functions,firestore:rules
```

Deploy Hosting/Pages only after backend deployment and a real sign-in test.

## Teacher Master PIN

The initial Master PIN follows the agreed DOB formula:

`919720 - DDMMYY`

Example: DOB 15-08-2010 → 919720 - 150810 = 768910.

The server stores only a salted scrypt hash. The teacher must set a personal 4-digit PIN on first login. Login attempts are rate-limited server-side.

## Data collections

- `platformAdmins`: trusted Head Master access records.
- `classes`: class-1 through class-5; student list and assigned teacher UIDs.
- `teachers`: teacher profile and class/subject assignments.
- `teacherAccounts`: server-only PIN hashes and login state.
- `teacherLoginLimits`: server-side temporary login attempt counters.

Direct client writes to protected collections are denied. All teacher/class creation goes through callable Cloud Functions.


## Role dashboard development — locked baseline

- The `main` branch remains the protected, working baseline and is not used for feature development.
- `backup/locked-main-2026-12-19` is the preserved baseline branch.
- Current development branch: `feature/role-dashboards-phase-1`.
- The active role set is Head Master, Teacher, and Parent. Student information is shown inside the shared Parent Dashboard; there is no separate Student Dashboard.
- Alumni and Sponsors are deferred until the core application is complete.
- Existing Welcome/tribute flow, Head Master email/password authentication, Teacher mobile/PIN authentication, Learning & Inspiration, language and theme controls must be preserved.
- Parent sign-in is not connected to Firebase yet. The current Parent screen is an informational placeholder only; do not treat it as a working authentication flow.
