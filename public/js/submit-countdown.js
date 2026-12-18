/**
 * Countdown used by the final "Submit Your Assessment?" confirmation.
 *
 * When the confirmation opens, the primary button counts down (5 → 4 → 3 …) and
 * the assessment auto-submits when it reaches zero. "Keep Checking" cancels the
 * countdown and returns the candidate to the paper.
 */

export const DEFAULT_SUBMIT_COUNTDOWN_SECONDS = 5;
export const MAX_SUBMIT_COUNTDOWN_SECONDS = 60;

/** Clamps any admin-supplied value into a sane 0–60 second range. */
export function normalizeSubmitCountdown(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return DEFAULT_SUBMIT_COUNTDOWN_SECONDS;
  return Math.min(MAX_SUBMIT_COUNTDOWN_SECONDS, Math.max(0, Math.round(seconds)));
}

/**
 * Starts a countdown.
 *
 * @param {object} options
 * @param {number} options.seconds      Total seconds (0 disables the countdown).
 * @param {number} [options.intervalMs] Tick length, defaults to 1000 ms.
 * @param {(remaining:number,total:number)=>void} [options.onTick]
 * @param {()=>void} [options.onComplete] Called once when the countdown hits zero.
 * @returns {() => void} Cancel function (idempotent).
 */
export function startSubmitCountdown({ seconds, intervalMs = 1000, onTick, onComplete } = {}) {
  const total = normalizeSubmitCountdown(seconds);
  let remaining = total;
  let finished = false;
  let timerId = null;

  const stopTimer = () => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  try {
    if (typeof onTick === 'function') onTick(remaining, total);
  } catch (err) {
    console.error('[submit-countdown] onTick failed:', err);
  }

  if (total <= 0) {
    try {
      if (typeof onComplete === 'function') onComplete();
    } catch (err) {
      console.error('[submit-countdown] onComplete failed:', err);
    }
    return () => {};
  }

  timerId = setInterval(() => {
    if (finished) return;
    remaining -= 1;

    try {
      if (typeof onTick === 'function') onTick(Math.max(remaining, 0), total);
    } catch (err) {
      console.error('[submit-countdown] onTick failed:', err);
    }

    if (remaining <= 0) {
      finished = true;
      stopTimer();
      try {
        if (typeof onComplete === 'function') onComplete();
      } catch (err) {
        console.error('[submit-countdown] onComplete failed:', err);
      }
    }
  }, intervalMs);

  if (timerId && typeof timerId.unref === 'function') timerId.unref();

  return function cancel() {
    if (finished) return;
    finished = true;
    stopTimer();
  };
}
