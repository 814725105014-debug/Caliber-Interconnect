# Caliber Interconnect · Placement Drive Assessment Portal

A modern, mobile-first, proctored online assessment web application built for **Caliber Interconnect** placement drives. Powered by **Firebase Hosting + Cloud Firestore + Firebase Authentication**.

---

## Key Features

### 1. Placement Assessment Experience
- **Mobile-First Responsive Design**: Optimized for phones, tablets, and desktop browsers.
- **Candidate Registration**: Captures full name, email, candidate ID, mobile number, and qualification/batch.
- **Deterministic Seeded Shuffling**: Shuffles question sequence and MCQ options per candidate while preserving order across page refreshes.
- **Real-Time Timer & Palette**: Sticky progress bar, remaining time countdown, and question navigator.
- **Submit Countdown**: The final confirmation button counts down (default 5 s) and auto-submits at zero; "Keep Checking" cancels. Configurable 0–60 s from the admin Settings tab.

### 2. Multi-Layer Anti-Cheat Proctoring
- **HiDPI Protected Canvas**: Questions are rendered onto a non-selectable HTML5 `<canvas>` with a diagonal watermark stamp containing the candidate's ID to prevent DOM inspection, screenshot scraping, and Circle-to-Search.
- **Instant Security Lockout Curtain**: The millisecond focus is lost, split-screen is triggered, or tabs are switched, an opaque lockout screen immediately covers the assessment.
- **2-Warning + 20-Second Policy**:
  - Violation 1: Warning 1 of 2 + 20-second return countdown.
  - Violation 2: Final Warning 2 of 2 + 20-second return countdown.
  - Violation 3 (or timeout): Test auto-submits immediately.
- **Blocked Actions**: Context menu, copy/paste, text selection, multi-finger gestures, DevTools shortcuts, and PrintScreen.

### 3. Administrator Console (`/admin`)
- **JSON Question Bank Upload**: Easily upload assessment questions directly via a `.json` file.
- **JSON Template & Export**: One-click download of the sample JSON structure and export of current questions.
- **Dynamic Portal Logo**: Change company logo directly from the admin panel (via file upload or URL) — updates immediately on both candidate and admin interfaces.
- **Live Monitor**: See active candidates taking the test in real time, with their progress and security warning status.
- **Results & Timeline**: View scores, percentage, time taken, proctoring violation logs, and export all responses to CSV.
- **Retake Reset**: 1-click clearance to allow a candidate to re-attempt the assessment if needed.

---

## Operating a drive

See **[RUNBOOK.md](RUNBOOK.md)** for the 10-minute operator checklist: deploy →
load questions → configure → open the slot → export results.

## JSON Question Format

You can upload questions to the assessment bank using a `.json` file. Supported format:

```json
[
  {
    "id": 1,
    "category": "Technical",
    "type": "mcq",
    "question": "What is the primary purpose of an index in a relational database?",
    "options": [
      "Speed up data retrieval operations",
      "Ensure permanent physical backup",
      "Encrypt sensitive columns",
      "Compress binary files"
    ],
    "correctIndex": 0,
    "explanation": "Indexes allow the database engine to find rows much faster without scanning entire tables."
  },
  {
    "id": 2,
    "category": "Logical Reasoning",
    "type": "tf",
    "question": "In Git, committing changes creates a repository snapshot.",
    "options": [
      "True",
      "False"
    ],
    "correctIndex": 0,
    "explanation": "Git stores changes as miniature filesystem snapshots."
  }
]
```

Alternatively, you can wrap them in a `"questions"` property:
```json
{
  "questions": [ ... ]
}
```

---

## Firebase Configuration

The live project is **`caliber-interconnect`**; it is wired in three places:

| File | Purpose |
| --- | --- |
| [`public/js/firebase-config.js`](public/js/firebase-config.js) | Web SDK config used by the browser (`FIREBASE_CONFIG`) |
| [`.firebaserc`](.firebaserc) | Default project for the Firebase CLI |
| [`firebase.json`](firebase.json) | Hosting (`public/`, clean URLs) + Firestore rules & indexes |

```javascript
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSy…",
  authDomain: "caliber-interconnect.firebaseapp.com",
  projectId: "caliber-interconnect",
  storageBucket: "caliber-interconnect.firebasestorage.app",
  messagingSenderId: "751343840275",
  appId: "1:751343840275:web:72ad077656d5da2e7363e6",
  measurementId: "G-J3ZPENYQLP"
};
```

> These Web SDK values are public by design (they ship to every browser). Access is
> enforced by Firestore security rules and Firebase Auth — never put a service
> account key or admin secret in this file.

---

## Publish Everything (one command)

Everything is driven by [`deploy.sh`](deploy.sh):

```bash
bash deploy.sh            # connect (if needed) + sync web config + deploy everything
```

That single command:

1. **Checks your setup** — Node 18+, `firebase.json`, `public/`, rules and indexes.
2. **Connects to Firebase** — opens the Google login (skipped if you already signed in).
3. **Verifies the project** — confirms `caliber-interconnect` is reachable and writes `.firebaserc`.
4. **Pulls the real Web SDK config** from the project into `public/js/firebase-config.js`.
5. **Deploys all targets** — Hosting, Firestore rules and Firestore indexes.

### Other commands

```bash
bash deploy.sh doctor          # check the local setup, touches nothing remote
bash deploy.sh connect         # login + verify project + sync the web config
bash deploy.sh config          # only refresh public/js/firebase-config.js
bash deploy.sh deploy          # only deploy hosting + rules + indexes
bash deploy.sh deploy --dry-run   # validate the deploy without publishing
bash deploy.sh all --project my-other-project
```

The same commands are available through npm:

```bash
npm run firebase:doctor
npm run deploy:all     # = bash deploy.sh all
npm run deploy         # = bash deploy.sh deploy
```

### First run on Windows / Git Bash

`deploy.sh` installs the Firebase CLI the first time (once, ~1–3 minutes, with npm
progress printed) and then reuses it, so later runs start instantly. If you prefer to
install it yourself first:

```bash
npm install -g firebase-tools
firebase --version
firebase login
```

If the browser does not open on Windows, use the copy-paste flow:

```bash
firebase login --no-localhost
```

### Deploying from CI (no browser)

```bash
npx firebase-tools login:ci          # prints a 1//… token
FIREBASE_TOKEN='1//…' bash deploy.sh all -y
```

On GitHub, add the `FIREBASE_SERVICE_ACCOUNT_CALIBER_INTERCONNECT` repository secret
(Project settings → Service accounts → Generate new private key). Every push to `main`
— or a manual **Deploy to Firebase** workflow run — then publishes Hosting, security
rules and indexes automatically. Without the secret the workflow skips cleanly.

### One-time console setup (only if the project is brand new)

- **Build → Firestore Database → Create database** (production mode, `asia-south1` is a good region for India).
- **Build → Authentication → Sign-in method → Email/Password → Enable**, then create the admin accounts under the **Users** tab.
- **Project settings → Your apps → Web (</>)** — register an app so `bash deploy.sh config` can pull its SDK config.

After deploying, the portal lives at:

- `https://caliber-interconnect.web.app/` — candidate assessment
- `https://caliber-interconnect.web.app/admin` — administrator console
- `https://caliber-interconnect.web.app/verify` — result verification

---

## Local Preview

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) for the candidate portal and
[http://localhost:3000/admin](http://localhost:3000/admin) for the admin console.
Without Firebase credentials the app falls back to local browser storage automatically.

---

## Security notes before a real drive

- `firestore.rules` currently allows public `create` on `active_sessions` and
  `reg_locks` (needed by the proctoring flow) — review before high-stakes use.
- Admin access is gated by Firebase Auth plus the `ADMIN_ACCESS` list in
  `public/js/firebase-config.js`; keep that list in sync with the Auth users.
