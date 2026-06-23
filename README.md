# Strava Sync

A Node + Express + EJS app that connects to Strava via OAuth, shows your activities
on a calendar with stats/streaks/badges, supports manual sync, and lets you edit an
activity from the panel with the change reflected live on Strava.

## Setup

1. **Create a Strava API application:** go to https://www.strava.com/settings/api,
   create an app, and set:
   - Authorization Callback Domain: `localhost`
   - Note your Client ID and Client Secret.

2. **Install dependencies** (requires internet access on your machine):
   ```
   npm install
   ```

3. **Configure environment:**
   ```
   cp .env.example .env
   ```
   Fill in `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, and a random `SESSION_SECRET`.
   Leave `STRAVA_REDIRECT_URI` as `http://localhost:3000/auth/strava/callback` unless
   you change the port.

4. **Run it:**
   ```
   npm start
   ```
   Visit http://localhost:3000, click **Connect to Strava**, and authorize.

5. **Get data showing up:** if your account has no activities, log one in the
   Strava mobile app (even a short manual entry works), then click **Sync now**
   on the dashboard.

6. **Try the edit flow:** click any activity chip on the calendar, change the name/
   type/description/visibility, save — then check the Strava app or website; the
   change is live there too, because the edit is a PUT straight to Strava's API,
   not a local copy.

## Architecture

Express renders server-side EJS views (per the brief). Strava OAuth tokens are
exchanged/refreshed in `services/stravaService.js` and persisted in a session-keyed
in-memory store (`utils/tokenStore.js`) — never in a cookie, never sent to the
browser. `routes/auth.js` handles the OAuth dance (state-checked for CSRF);
`routes/activities.js` handles rendering the dashboard, manual sync, and the
PUT-to-Strava edit endpoint. `utils/calendarUtils.js` is pure data-shaping (grid,
stats, streaks, badges) with no Strava or Express knowledge, so it's independently
testable. Static assets (`public/`) hold the CSS theme and the small amount of
client JS needed for the modal/sync/theme-toggle interactions.


**Architecture & approach**
- Server-rendered EJS per the brief, not a separate API + SPA — keeps round trips
  simple and matches "Node & EJS" handling the empty-state requirement directly
  in the template logic (`hasActivities` flag).
- Clear layering: routes (HTTP concerns) → services (Strava API calls) → utils
  (pure data shaping, token storage). Each layer can be tested or swapped alone.

**Assumptions made**
- One browser session = one Strava-connected athlete; no multi-account switching
  inside a single session.
- "Manually sync" means a button the user clicks (rather than a cron); a
  scheduled background sync would be a small addition (see Sync strategy below).
- Editing supports the fields Strava's update-activity endpoint actually accepts
  (name, type, description, visibility, gear) — not GPS/route data, which Strava
  doesn't allow editing via API either.

**Edge cases considered**
- No activities yet → dedicated empty state, not a blank grid.
- User cancels the Strava authorization screen → friendly message, not a crash.
- OAuth `state` mismatch (possible CSRF / stale link) → rejected before token exchange.
- Access token expired mid-session → transparently refreshed before every Strava call.
- Refresh token itself invalid/revoked (e.g., user revoked access on Strava's side) →
  surfaced as `reauth_required`, prompts reconnect rather than looping errors.
- Strava 429 rate limit → automatic short backoff retry, then a clear error if it
  still fails, instead of a silent hang.
- Editing an activity that's been deleted on Strava since the page loaded → 404
  handled explicitly with a specific message.
- Activities spanning a calendar month boundary are bucketed by local start date
  per activity, not the server's timezone.

**Authentication flow & token handling**
- Standard OAuth2 authorization-code flow per Strava's docs. `state` param defends
  against CSRF on the redirect.
- Access token (~6h life) + refresh token stored server-side only, keyed by session
  ID — this is also what scopes "only this user's activities" rather than a global
  shared token.
- Token refresh is centralized in one helper (`getValidToken`) called before every
  Strava request, so expiry is handled in one place, not scattered across routes.

**Security**
- Client secret lives only in `.env` / server process, never sent to the browser.
- Session cookie is `httpOnly` (no JS access) and `sameSite: lax`; `secure: true`
  would be added once served over HTTPS.
- No global token — request isolation comes from the session, preventing
  cross-user data leakage by construction rather than by an extra permission check.
- Edit endpoint only forwards fields explicitly provided, avoiding accidental
  destructive overwrites of fields the user didn't touch.

**Sync strategy & update mechanisms**
- Implemented: manual "Sync now" button that re-fetches from Strava on demand.
- Designed but not built (good to mention as the production extension): Strava
  webhook subscriptions (push events on activity create/update/delete) would give
  near-real-time sync without polling, at the cost of needing a public HTTPS
  callback URL — out of scope for a local demo but the right answer at scale.
- `fetchActivities` already accepts an `after` timestamp so an incremental
  "what changed since last sync" approach is a small follow-on, not a rewrite.

**Error handling approach**
- Every Strava call is wrapped; failures degrade to a specific, user-readable
  state (empty + error banner, modal-level error, or redirect-to-reconnect) rather
  than an unhandled exception.
- Rate-limit (429) gets a retry-with-backoff before surfacing an error.

**Scalability & maintainability**
- Token store and session store both have a one-file swap path to Redis/Postgres
  for multi-instance production deployments (noted directly in the code comments).
- Pagination already implemented for `fetchActivities` (Strava caps at 100-200/page).
- Calendar/stat logic is pure functions with no I/O, so they're trivially unit-testable
  and reusable if the UI ever moves to a client framework.

## limitations
- In-memory token + session store — restarting the server logs everyone out and
  loses connected accounts; called out in code comments as the production swap point.
- No automated test suite included given the 2-3 hour scope; `calendarUtils.js`
  is written as pure functions specifically so tests could be added quickly.
- No webhook-based real-time sync (see Sync strategy above).
