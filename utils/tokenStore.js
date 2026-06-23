/**
 * In-memory token store, keyed by the Express session ID.
 *
 * Why session-keyed and not a single global token:
 * This is what guarantees "only the logged-in person's activities are visible" -
 * each browser session gets its own isolated token record, so two people using
 * the app on the same server never see each other's data.
 *
 * Why in-memory and not a database:
 * Keeps the assessment self-contained and easy to run. The interface below
 * (get/set/clear) is intentionally the only thing the rest of the app touches,
 * so swapping this for Redis or a Postgres table in production is a one-file change -
 * nothing in routes/services needs to know where tokens actually live.
 *
 * Trade-off to call out in the walkthrough: this store is wiped on server restart
 * and won't work across multiple server instances/processes. A real production
 * deployment would back this with Redis (fast, supports TTL natively, shared across
 * instances) or a `strava_tokens` table keyed by athlete_id if you want tokens to
 * survive independently of any one browser session.
 */

const store = new Map();

function set(sessionId, tokenData) {
  store.set(sessionId, tokenData);
}

function get(sessionId) {
  return store.get(sessionId) || null;
}

function clear(sessionId) {
  store.delete(sessionId);
}

module.exports = { set, get, clear };
