// ONE slow, self-scheduling poller, with rate-limit backoff.
//
// Every "wait for the customer / wait for the screen" loop in the udhaar flow
// uses this. The reason is the platform's own limits: list() calls are capped
// per minute (entity_list 70/60s) and a tight setInterval over a filtered list
// is exactly what tripped "Rate limit exceeded: entity_list". So each waiting
// screen runs exactly ONE poller, at POLL_MS (a human typing a PIN — anything
// faster buys nothing), over a get-by-id, and stops the moment the state it
// waits for is final.
//
// A rate-limit answer never starts a retry storm: the wait is pushed out by
// the server's own "Retry after" when it sends one.

export const POLL_MS = 2500;

export function isRateLimited(text) {
  return /rate limit/i.test(String(text || ''));
}

/** How long to wait after a rate-limit answer (server hint, else 1.5s). */
export function rateLimitWait(text, fallbackMs = 1500) {
  const m = /retry[ -]?after[^0-9]{0,12}(\d+(?:\.\d+)?)/i.exec(String(text || ''));
  if (!m) return fallbackMs;
  return Math.min(30000, Math.max(500, Number(m[1]) * 1000));
}

/**
 * Run `tick` every `intervalMs`, one call at a time, until `tick` resolves
 * true (done) or the returned stop function is called.
 *
 * A tick that hits a rate limit throws (or lets the error bubble) and the next
 * run waits for the server's retry window instead of the normal interval.
 */
export function startPoll(tick, intervalMs = POLL_MS) {
  let stopped = false;
  let timer = null;

  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const run = async () => {
    timer = null;
    if (stopped) return;

    let wait = intervalMs;
    let done = false;
    try {
      done = (await tick()) === true;
    } catch (e) {
      const text = e?.message || e?.response?.data?.error || '';
      if (isRateLimited(text)) wait = rateLimitWait(text);
    }

    if (stopped || done) {
      stop();
      return;
    }
    timer = setTimeout(run, wait);
  };

  timer = setTimeout(run, intervalMs);
  return stop;
}