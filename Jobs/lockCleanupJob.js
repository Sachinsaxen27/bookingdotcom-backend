const { releaseExpiredLocks } = require('../Services/bookingFlowService');

let timer = null;
let running = false;

// Call once after the database connects. Safe to run on several server instances:
// every step is idempotent and checks Razorpay before releasing.
function start(intervalMs = 60 * 1000) {
  if (timer) return;
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const s = await releaseExpiredLocks();
      if (s.released || s.confirmedAfterCheck || s.errors || s.orphanSeatsReleased) console.log('[lock-cleanup]', s);
    } catch (err) {
      console.error('[lock-cleanup] failed', err);
    } finally {
      running = false;
    }
  }, intervalMs);
  if (timer.unref) timer.unref();
}

module.exports = { start };
