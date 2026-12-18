# Placement Drive Runbook (operators)

Short checklist to go from "code deployed" to "students writing the test".

## 0. Deploy

```bash
cd ~/Caliber-Interconnect
git pull
bash deploy.sh all
```

Signed in? → Hosting, Firestore rules and indexes are published.
Portal: `https://caliber-interconnect.web.app/` · Console: `https://caliber-interconnect.web.app/admin`

## 1. One-time console checks

| Setting | Where | Value |
| --- | --- | --- |
| Firestore database | Build → Firestore Database | Created (production mode, `asia-south1`) |
| Email/Password sign-in | Build → Authentication → Sign-in method | Enabled |
| Admin users | Build → Authentication → Users | One account per coordinator |

> **Sign in to `/admin` with a Firebase Auth account**, not the master password.
> The master password still works, but that session has no Firebase identity, so
> Cloud Firestore rejects writes — a red/orange banner will tell you when this is
> the case. Firebase-auth sessions sync to every device.

## 2. Load questions

1. `/admin` → **Question Bank** tab.
2. Pick the slot (Slot 1 for the first sitting).
3. **⬇ Download JSON Template** → fill the `questions` array.
4. **⬆ Upload Questions JSON** → file picker → select your file.
5. Success toast: `Imported N questions into Slot 1`.

Accepted answer shapes for each question (any one of these):

```json
{ "question": "…", "options": ["A", "B", "C", "D"], "correctIndex": 2 }
{ "question": "…", "options": ["A", "B", "C", "D"], "correctAnswer": "C" }
{ "question": "…", "options": ["A", "B", "C", "D"], "correctAnswer": 3 }
{ "question": "…", "options": ["A", "B", "C", "D"], "correctAnswer": "exact option text" }
{ "question": "…", "type": "tf", "options": ["True", "False"], "correctIndex": 0 }
```

`correctIndex` is **0-based** (A=0, B=1, C=2, D=3). Wrapping the list in
`{ "questions": [ … ] }` also works.

## 3. Configure the assessment

**Settings** tab → title, duration, max warnings (2), return grace (20 s),
**submit button countdown (5 s)**, access code/PIN, shuffle options, fullscreen +
canvas shield → **Save**.

Submit countdown behaviour: when a candidate presses *Finish & Submit*, the
confirmation button counts `Yes, Submit (5)` → `(4)` → … and auto-submits at
zero. **Keep Checking** cancels it instantly. Set it to `0` to disable the
auto-submit and require an explicit click.

**Overview** tab → create/activate the drive → set the slot **OPEN**.

## 4. Share with students

`https://caliber-interconnect.web.app/` — they register with name, email,
candidate ID and mobile, then start when the slot is open.

## 5. During and after

- **Overview** → live sessions, warnings, auto-submits.
- **Submissions** → scores, per-question breakdown, retake reset.
- **Export CSV** → all slots / individual slot.

## 6. Branding

**Settings → Portal Logo** → upload PNG/JPG/SVG (≤ 5 MB, auto-resized) or paste
a URL; **Restore Default Logo** reverts. The change appears on the candidate
page and the console immediately.

## Troubleshooting

| Symptom | Meaning |
| --- | --- |
| Orange "Local-only session" banner | Signed in with master password → sign in with a Firebase Auth account |
| Red "Cloud sync is blocked" banner | Firestore rejected the write (`permission-denied`) → fix the session as above |
| Upload error listing problems | Fix those rows in the JSON; nothing was imported |
| Login fails with "No Firebase account exists" | Create the user in Authentication → Users |
| Submit button countdown too short/long | Settings → Submit Button Countdown (0–60 s, 0 = off) |
| Security-warning screen hard to read | Fixed: the warning card is now a forced high-contrast white panel (min 6.4:1 text contrast) that ignores browser dark-mode overrides |
