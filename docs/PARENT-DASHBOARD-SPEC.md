# Parent Dashboard — Approved UX & Child Linking Specification

Date: 2026-12-19
Branch: main
Status: APPROVED DESIGN BASELINE — preview UI updated; secure backend implementation pending.

## Product decisions
- School scope: MPMP School, Dagguluru only for this phase.
- Parent sign-in: registered mobile number + PIN.
- One parent profile can link multiple children.
- Parent and Student role cards continue to lead to the shared Parent Dashboard.
- Preserve Welcome, login screens, existing role cards and temporary development login bypass. Do not re-enable authentication or deploy without explicit user approval.

## Parent-friendly experience
- Keep the interface simple enough for parents with limited reading ability.
- Use large, clearly labelled touch targets, plain Telugu/English, short instructions, consistent icons, and one primary action per step.
- Provide Telugu / English language toggle. The selected language must apply consistently to navigation, labels, instructions, validation messages and Suri voice.
- Suri is the in-app guide. Show a short contextual guide on Parent Dashboard pages and provide a Listen control for each section.
- Provide Auto Read On/Off, manual Listen, stop/pause and replay controls. Auto Read should speak the current section's short heading/instruction, not every control or the whole screen. Changing language stops the previous utterance.
- Prefer natural Telugu (te-IN) and English (en-IN) speech voices when supported by the device/browser; provide readable on-screen text if speech is unavailable.
- Keep the experience responsive and usable on low-cost Android phones.

## Secure Add Child workflow
1. Parent signs in using registered mobile number + PIN.
2. Parent selects the child's class (1–5).
3. Parent enters the school-issued roll number.
4. Parent enters the child's date of birth and school-issued Security PIN.
5. Server verifies class, roll number, DOB, PIN, school identity, and that the student can be linked.
6. Only after successful server verification, show the child's registered name and a minimal confirmation summary.
7. Parent confirms Add Child. The server creates the parent-child relationship.
8. Parent can repeat the same workflow using “Add Another Child”.
9. Parent can switch between linked children. Each child's attendance, diary and notices remain scoped to that child.

## Security and privacy requirements
- Do not reveal a student's full name, profile, or whether a roll number exists before the required verification succeeds. Use a generic failure message for invalid combinations.
- Never trust a parent-supplied class ID, roll number, DOB, PIN, parent UID or student UID without server-side verification.
- Store only a salted hash of the school Security PIN; never store or log the raw PIN. Deliver PINs privately through an approved school process.
- Rate-limit verification attempts, add temporary lockout/backoff, and log security events without recording secrets.
- Prevent a student from being linked to an unauthorized parent or to a conflicting parent relationship. Define and enforce the school's approved guardian/multiple-parent policy before enabling live linking.
- Parent reads must be restricted to children linked to the authenticated parent. No school-wide student list access.
- Parent cannot edit school-managed identity, DOB, class or roll-number records.
- All parent-child link creation and reads must be enforced by trusted server logic / strict Firestore rules. Client-side hiding is not authorization.

## Parent Dashboard sections
- Child profile and child switcher.
- Attendance.
- Class Diary / homework.
- School Notices relevant to the linked child's class and parent audience.
- Add Another Child.
- Clear loading, empty, error, offline and retry states.

## Current preview implementation
- Added Telugu/English controls, Auto Read toggle, browser speech for selected section labels, Suri guidance panel, section Listen controls, and a two-step Add Child UI preview (class + roll number, then DOB + Security PIN).
- The preview does not call Firebase, look up student records, reveal a student name, save a link, or authenticate a parent.
- Server-side verification, secure PIN storage, parent account lifecycle, Firestore rules, multiple-child linking, and live parent data are not implemented yet.
- Speech playback depends on browser/device speech support and voice availability.
- Do not describe this preview as a live parent linking feature.

## Next implementation sequence
1. Confirm parent account provisioning and guardian relationship policy with the school.
2. Add server-side parent sign-in and secure child verification/linking operations.
3. Add Firestore schema, rules and indexes for parent-child links and parent-scoped reads.
4. Connect attendance, class diary and notices to the linked-child selector.
5. Test unauthorized linking, wrong DOB/PIN, rate limits, multiple children, parent data isolation, Telugu/English, speech controls, offline and mobile layouts in Firebase Emulator and supported browsers.
6. Re-enable login only after all agreed features are complete and the user explicitly approves.
