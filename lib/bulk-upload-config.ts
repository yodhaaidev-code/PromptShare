// Matches the analyze rate limit exactly (lib/rate-limit.ts: 5/60s, fixed
// window) — waiting a full window on a 429 is simple and always safe, even
// though the actual remaining wait could sometimes be shorter. Its own
// module so tests can mock it to a near-instant value instead of fighting
// fake-timer/microtask interleaving to skip a real 60s wait.
export const RATE_LIMIT_WAIT_MS = 60_000;
