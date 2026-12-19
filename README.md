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


## Development mode (temporary)

- The existing Welcome screen design, four role cards, and login screen implementations are preserved as the locked baseline.
- During feature development, Head Master, Teacher, and Parent role selections open role-specific demo dashboards directly; authentication is temporarily bypassed.
- The Alumni & Sponsors card remains visible and shows the message: "ఈ విభాగం తదుపరి దశలో అందుబాటులోకి వస్తుంది."
- Demo dashboards use preview-only UI and do not connect to or modify live Firebase records.
- Authentication must be re-enabled only after the agreed core features are complete and tested.
- Do not use real student or personal data in demo mode.
- Baseline backup: `backup/locked-main-2026-12-19`.
