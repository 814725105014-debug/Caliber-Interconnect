#!/usr/bin/env bash
# =============================================================================
#  Caliber Interconnect · Placement Drive Assessment Portal
#  Firebase connect + deploy script
# -----------------------------------------------------------------------------
#  Usage
#    bash deploy.sh                 # connect (if needed) → sync web config → deploy ALL
#    bash deploy.sh all             # same as above
#    bash deploy.sh connect         # login + pick project + sync web config
#    bash deploy.sh config          # only pull the Web SDK config into the repo
#    bash deploy.sh deploy          # only deploy (hosting + firestore rules + indexes)
#    bash deploy.sh doctor          # check local setup, touches nothing remote
#
#  Options
#    --project <id>     Firebase project id (default: .firebaserc, or $FIREBASE_PROJECT_ID)
#    --token <ci>       CI token from `npx firebase-tools login:ci`
#    --skip-config      Do not rewrite public/js/firebase-config.js
#    --dry-run          Validate the deploy without publishing
#    -y, --yes          Fewer prompts
#    -h, --help         Show this help
#
#  Examples
#    bash deploy.sh --project caliber-interconnect
#    FIREBASE_TOKEN='1//abc…' bash deploy.sh all -y
# =============================================================================

set -Eeuo pipefail

if [[ -t 1 ]]; then
  B=$'\033[1m'; DIM=$'\033[2m'; R=$'\033[0m'
  RED=$'\033[31m'; GRN=$'\033[32m'; YEL=$'\033[33m'; CYA=$'\033[36m'
else
  B=''; DIM=''; R=''; RED=''; GRN=''; YEL=''; CYA=''
fi

step()  { printf '\n%s▸ %s%s\n' "$CYA$B" "$*" "$R"; }
ok()    { printf '  %s✔%s %s\n' "$GRN" "$R" "$*"; }
info()  { printf '  %s·%s %s\n' "$DIM" "$R" "$*"; }
warn()  { printf '  %s!%s %s\n' "$YEL" "$R" "$*"; }
die()   { printf '\n%s✖ %s%s\n\n' "$RED$B" "$*" "$R" >&2; exit 1; }

trap 'die "Aborted on line $LINENO. Re-run with: bash -x deploy.sh"' ERR

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_DIR"

ACTION="all"
PROJECT_OVERRIDE=""
TOKEN="${FIREBASE_TOKEN:-${FIREBASE_CI_TOKEN:-}}"
SKIP_CONFIG=0
DRY_RUN=0
ASSUME_YES=0
HELPER=(node scripts/fb-helper.mjs)
FB_BIN=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    all|connect|config|deploy|doctor|login) ACTION="$1"; shift ;;
    --project|-P) PROJECT_OVERRIDE="${2:-}"; shift 2 ;;
    --project=*) PROJECT_OVERRIDE="${1#*=}"; shift ;;
    --token) TOKEN="${2:-}"; shift 2 ;;
    --token=*) TOKEN="${1#*=}"; shift ;;
    --skip-config) SKIP_CONFIG=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --yes|-y) ASSUME_YES=1; shift ;;
    -h|--help) sed -n '2,26p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "Unknown argument: $1  (try: bash deploy.sh --help)" ;;
  esac
done

[[ -n "$TOKEN" ]] && export FIREBASE_TOKEN="$TOKEN"

# Prefer a real binary (global or project-local) over npx: npx re-resolves the
# package over the network on every call and prints nothing while it downloads,
# which looks exactly like the script hanging.
resolve_cli() {
  [[ -n "$FB_BIN" ]] && return 0
  if [[ -x node_modules/.bin/firebase ]]; then FB_BIN="node_modules/.bin/firebase"; return 0; fi
  if command -v firebase >/dev/null 2>&1; then FB_BIN="$(command -v firebase)"; return 0; fi
  return 1
}

fb() {
  if resolve_cli; then "$FB_BIN" "$@"; else npx --yes firebase-tools@latest "$@"; fi
}

ensure_cli() {
  step "Firebase CLI"

  if resolve_cli; then
    ok "Using ${FB_BIN} — $("$FB_BIN" --version 2>/dev/null || echo 'present')"
    return 0
  fi

  info "Not installed yet — installing firebase-tools once (1–3 minutes)."
  info "npm progress is printed below. On the first run this is the step"
  info "that can look like it is stuck; it is only downloading."
  echo

  if ! npm install -g --no-audit --no-fund firebase-tools@latest; then
    warn "Global install failed (usually a permissions issue) — trying a local install instead…"
    npm install -D --no-audit --no-fund firebase-tools@latest \
      || die "Could not install firebase-tools. Install Node.js LTS from https://nodejs.org and retry."
  fi

  hash -r 2>/dev/null || true
  resolve_cli || die "firebase-tools is installed but the 'firebase' command is not on PATH.
   Close and reopen Git Bash, then run: bash deploy.sh doctor"
  ok "Firebase CLI $("$FB_BIN" --version 2>/dev/null || echo 'installed')"
}

project_id() {
  if [[ -n "$PROJECT_OVERRIDE" ]]; then printf '%s' "$PROJECT_OVERRIDE"; return; fi
  if [[ -n "${FIREBASE_PROJECT_ID:-}" ]]; then printf '%s' "$FIREBASE_PROJECT_ID"; return; fi
  local id
  id="$("${HELPER[@]}" project-id 2>/dev/null || true)"
  printf '%s' "${id:-caliber-interconnect}"
}

set_project() {
  "${HELPER[@]}" set-project "$1"
}

is_logged_in() {
  [[ -n "${FIREBASE_TOKEN:-}" ]] && return 0
  [[ -n "${GOOGLE_APPLICATION_CREDENTIALS:-}" ]] && return 0

  local out
  out="$(fb --json login:list 2>/dev/null || true)"
  printf '%s' "$out" | "${HELPER[@]}" is-logged-in >/dev/null 2>&1
}

preflight() {
  step "Checking local setup"

  command -v node >/dev/null 2>&1 || die "Node.js is required. Install Node 18+ from https://nodejs.org"
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  (( major >= 18 )) || die "Node 18+ required (found $(node -v))."
  ok "Node $(node -v)"

  command -v npx >/dev/null 2>&1 || die "npx not found — reinstall Node.js."
  ok "npx available"

  ensure_cli

  [[ -f firebase.json ]] || die "firebase.json is missing — cannot deploy."
  [[ -d public ]] || die "public/ is missing — nothing to host."
  [[ -f public/index.html ]] || die "public/index.html is missing."
  "${HELPER[@]}" valid-json firebase.json || die "firebase.json is not valid JSON."
  ok "firebase.json · public/ · index.html OK"

  [[ -f firestore.rules ]] && ok "firestore.rules present"
  [[ -f firestore.indexes.json ]] && ok "firestore.indexes.json present"
  [[ -f public/js/firebase-config.js ]] || warn "public/js/firebase-config.js missing — the site will run in local mode."
}

do_login() {
  step "Firebase authentication"

  info "Checking saved Firebase credentials…"
  if is_logged_in; then
    ok "Already signed in to Firebase CLI"
    return 0
  fi

  warn "Not signed in to Firebase yet."
  info "A browser window will open — sign in with the Google account that"
  info "owns or can edit the Firebase project, then paste the code back."
  echo

  if [[ "$ASSUME_YES" -eq 0 ]] && [[ -t 0 ]]; then
    read -r -p "  Press Enter to start the login flow (Ctrl-C to abort)… " _ || true
  else
    info "This shell is non-interactive, so the browser login cannot finish here."
    info "Run this on your own machine instead:"
    info "    npx firebase-tools login"
    info "Or connect with a CI token:"
    info "    npx firebase-tools login:ci"
    info "    FIREBASE_TOKEN='1//…' bash deploy.sh all -y"
    die "Firebase login required."
  fi

  if ! fb login --reauth; then
    warn "Browser login did not complete."
    echo
    info "Try the copy-paste flow instead (works everywhere, incl. Git Bash):"
    info "    firebase login --no-localhost"
    info "  → open the printed URL, approve, paste the code back here."
    info "Or use a CI token: firebase login:ci  →  FIREBASE_TOKEN='1//…' bash deploy.sh all -y"
    die "Firebase login failed."
  fi

  is_logged_in || die "Login reported success but no account was found. Try: npx firebase-tools login --reauth"
  ok "Signed in"
}

check_project_access() {
  local id="$1" out rc=0
  step "Verifying access to '${id}'"
  out="$(fb projects:list --json 2>&1)" || rc=$?

  if [[ $rc -ne 0 ]]; then
    warn "Could not list projects (offline, expired token, or no permission)."
    printf '%s\n' "$out" | tail -n 2 | sed 's/^/    /'
    warn "Continuing — the deploy step will surface any real permission error."
    return 0
  fi

  if printf '%s' "$out" | grep -q "\"$id\""; then
    ok "Project '${id}' is reachable"
  else
    warn "Project '${id}' was not found in your project list."
    printf '%s' "$out" | "${HELPER[@]}" list-projects 2>/dev/null | head -n 20 || true
    info "Create it at https://console.firebase.google.com/ or pass --project <id>."
  fi
}

sync_web_config() {
  local id="$1"
  step "Pulling the Web SDK config for '${id}'"

  if [[ "$SKIP_CONFIG" -eq 1 ]]; then
    info "Skipped (--skip-config)."
    return 0
  fi

  local apps_json app_id rc=0
  apps_json="$(fb apps:list WEB --project "$id" --json 2>&1)" || rc=$?
  if [[ $rc -ne 0 ]]; then
    warn "Could not list web apps — keeping the config already in the repo."
    printf '%s\n' "$apps_json" | tail -n 2 | sed 's/^/    /'
    return 0
  fi

  app_id="$(printf '%s' "$apps_json" | "${HELPER[@]}" first-web-app 2>/dev/null || true)"

  if [[ -z "$app_id" ]]; then
    warn "No Web App is registered in this project."
    info "Firebase Console → Project settings → Your apps → Web (</>) → Register app"
    info "Keeping the current public/js/firebase-config.js untouched."
    return 0
  fi
  ok "Web app: ${app_id}"

  local tmp
  tmp="$(mktemp -d)"
  fb apps:sdkconfig web "$app_id" --project "$id" --out "$tmp/sdk.json" >/dev/null 2>&1 || true
  [[ -s "$tmp/sdk.json" ]] || fb apps:sdkconfig web "$app_id" --project "$id" >"$tmp/sdk.txt" 2>/dev/null || true

  if node scripts/sync-firebase-config.mjs "$tmp/sdk.json" "$tmp/sdk.txt"; then
    ok "public/js/firebase-config.js updated from Firebase"
  else
    warn "Could not read the SDK config — keeping the existing file."
  fi
  rm -rf "$tmp"
}

run_deploy() {
  local id="$1"
  step "Deploying to '${id}'"

  if ! is_logged_in; then
    warn "Not signed in to the Firebase CLI."
    die "Run this first: npx firebase-tools login
   Then: bash deploy.sh all        (connect + config + deploy in one go)"
  fi

  info "Targets: hosting · firestore:rules · firestore:indexes"

  local args=(deploy --only "hosting,firestore:rules,firestore:indexes" --project "$id")
  [[ "$ASSUME_YES" -eq 1 ]] && args+=(--non-interactive)
  [[ "$DRY_RUN" -eq 1 ]] && args+=(--dry-run)

  if ! fb "${args[@]}"; then
    echo
    die "Deploy failed. Common causes:
   • Not signed in         → npx firebase-tools login
   • Wrong project id      → bash deploy.sh --project <correct-id>
   • Firestore not created → Console → Build → Firestore Database → Create database
   • Auth not enabled      → Console → Build → Authentication → Email/Password → Enable
   • No permission         → ask the project owner for Editor access"
  fi

  if [[ "$DRY_RUN" -eq 1 ]]; then
    ok "Dry run passed — nothing was published."
    return 0
  fi

  ok "Deployed successfully"
  echo
  printf '  %sCandidate portal%s  https://%s.web.app/\n'        "$B" "$R" "$id"
  printf '  %sAdmin console%s     https://%s.web.app/admin\n'    "$B" "$R" "$id"
  printf '  %sVerification%s      https://%s.web.app/verify\n'   "$B" "$R" "$id"
  printf '  %sFirebase console%s  https://console.firebase.google.com/project/%s/overview\n' "$B" "$R" "$id"
}

doctor() {
  preflight
  local id; id="$(project_id)"
  step "Resolved configuration"
  ok "Project id: ${id}"
  "${HELPER[@]}" config-summary
  step "Web app config in repo"
  "${HELPER[@]}" web-config-summary 2>/dev/null || true
  step "Authentication"
  if is_logged_in; then ok "Firebase CLI is authenticated"; else warn "Not signed in — run: bash deploy.sh login   (or: firebase login)"; fi
  echo
  ok "Doctor finished — nothing remote was changed."
}

case "$ACTION" in
  doctor)
    doctor
    ;;
  login)
    preflight
    do_login
    ;;
  connect)
    preflight
    id="$(project_id)"
    do_login
    check_project_access "$id"
    set_project "$id"; ok ".firebaserc → ${id}"
    sync_web_config "$id"
    echo
    ok "Connected. Next: bash deploy.sh deploy"
    ;;
  config)
    preflight
    id="$(project_id)"
    set_project "$id"
    sync_web_config "$id"
    ;;
  deploy)
    preflight
    run_deploy "$(project_id)"
    ;;
  all)
    preflight
    id="$(project_id)"
    ok "Target project: ${id}"
    do_login
    check_project_access "$id"
    set_project "$id"
    sync_web_config "$id"
    run_deploy "$id"
    ;;
  *)
    die "Unknown action: $ACTION"
    ;;
esac
