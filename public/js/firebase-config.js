/**
 * Firebase Configuration — Caliber Interconnect Placement Drive Assessment
 */

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCVpUPwmV9EuHj7ZQJxfj5dwTKZSLrZ7ko",
  authDomain: "caliber-interconnect.firebaseapp.com",
  projectId: "caliber-interconnect",
  storageBucket: "caliber-interconnect.firebasestorage.app",
  messagingSenderId: "751343840275",
  appId: "1:751343840275:web:72ad077656d5da2e7363e6",
  measurementId: "G-J3ZPENYQLP"
};

export const OFFICIAL_FIREBASE_VERIFY_URL = `https://${FIREBASE_CONFIG.projectId}.web.app/verify`;

/**
 * Checks whether an admin runtime override exists, otherwise returns live FIREBASE_CONFIG.
 */
export function getEffectiveFirebaseConfig() {
  try {
    const saved = localStorage.getItem('ci_firebase_config_override');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.apiKey && !String(parsed.apiKey).startsWith('REPLACE_WITH_')) {
        return parsed;
      }
    }
  } catch (_) {
    // ignore storage errors
  }
  return FIREBASE_CONFIG;
}

export function isFirebaseConfigured(cfg = getEffectiveFirebaseConfig()) {
  return Boolean(
    cfg &&
    cfg.apiKey &&
    cfg.projectId &&
    !String(cfg.apiKey).startsWith('REPLACE_WITH_') &&
    !String(cfg.projectId).startsWith('REPLACE_WITH_')
  );
}

/**
 * Admin Credentials Policy
 * When using Firebase Auth, any user registered in Firebase Console Auth can administer.
 */
export const ADMIN_ACCESS = Object.freeze({
  allowAnyFirebaseUser: true,
  allowedEmails: [
    '814725105050@trp.srmtrichy.edu.in',
    '814725105014@trp.srmtrichy.edu.in',
    'admin@caliberinterconnect.com'
  ],
  allowedEmail: '814725105050@trp.srmtrichy.edu.in',
  allowedPasswordHashes: [
    '7a30dae5a454c2ca1899a3b575496d3526b82ea70baf20f8e733895538d59515',
    '02ec78533da916a8a24392b408d3a32aa4a5d766bf5632b40f08a5d230c4f920'
  ],
  passwordSha256: '7a30dae5a454c2ca1899a3b575496d3526b82ea70baf20f8e733895538d59515'
});

/**
 * Default Portal & Placement Drive Assessment Settings
 */
export const DEFAULT_PORTAL_SETTINGS = {
  quizOpen: true,
  activeSlot: 1, // 1 | 2 | 3 ...
  totalSlots: 2, // can be dynamically configured (2, 3, 4, 5, etc.)
  slot1Open: true,
  slot2Open: false,
  slot1UnlockAt: '', // ISO datetime string or empty
  slot2UnlockAt: '', // ISO datetime string or empty
  slotStatusMap: { "1": true, "2": false }, // map of slot -> boolean open/closed
  slotUnlockMap: {}, // map of slot -> ISO datetime unlock
  assessmentId: 'default', // unique assessment drive id e.g. CI-ASSESS-2026-1
  assessmentDrives: [], // list of created drives [{ id, title, createdAt, active }]
  quizTitle: 'Placement Drive Assessment',
  workshopName: 'Caliber Interconnect Placement Assessment',
  courseDuration: 'Placement Drive',
  conductedBy: 'Caliber Interconnect',
  organizationName: 'Caliber Interconnect',
  logoUrl: '/assets/caliber-logo.svg',
  durationMinutes: 30,
  minSubmissionMinutes: 0,
  maxWarnings: 2,
  returnGraceSeconds: 20,
  submitCountdownSeconds: 5, // auto-submit countdown on the confirmation button (0 = off)
  shuffleQuestions: true,
  shuffleOptions: true,
  requireFullscreen: true,
  canvasAntiSearch: true,
  watermarkRegNo: true,
  allowDuplicateEmail: false,
  examAccessCode: '',
  // Student post-submit display: 'score_only' | 'receipt_only' | 'full_answers'
  resultVisibility: 'score_only',
  // Certificate system removed
  camsEnabled: false,
  camsWebhookUrl: '',
  camsVerificationUrl: OFFICIAL_FIREBASE_VERIFY_URL,
  camsApiSecret: ''
};
