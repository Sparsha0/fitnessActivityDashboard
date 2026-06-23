const axios = require("axios");

const STRAVA_OAUTH_URL = "https://www.strava.com/oauth/token";
const STRAVA_API_BASE = "https://www.strava.com/api/v3";

const CLIENT_ID = process.env.STRAVA_CLIENT_ID;
const CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET;

/**
 * Exchange the OAuth "code" (from the redirect after the user approves access)
 * for an access_token + refresh_token pair.
 * https://developers.strava.com/docs/authentication/#token-exchange
 */
async function exchangeCodeForToken(code) {
  const res = await axios.post(STRAVA_OAUTH_URL, {
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    code,
    grant_type: "authorization_code",
  });
  return normalizeTokenResponse(res.data);
}

/**
 * Strava access tokens are short-lived (~6 hours). This exchanges a refresh_token
 * for a fresh access_token without requiring the user to re-approve anything.
 * https://developers.strava.com/docs/authentication/#refreshing-expired-access-tokens
 */
async function refreshAccessToken(refreshToken) {
  const res = await axios.post(STRAVA_OAUTH_URL, {
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  return normalizeTokenResponse(res.data);
}

function normalizeTokenResponse(data) {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at, // unix timestamp (seconds) - Strava gives us this directly
    athlete: data.athlete || null,
  };
}

/**
 * Given a token record from the store, returns a guaranteed-valid access token,
 * refreshing it first if it's expired or about to expire in the next 60 seconds.
 * Returns the (possibly updated) full token record so the caller can persist it.
 */
async function getValidToken(tokenRecord) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const isExpiringSoon = tokenRecord.expiresAt - nowSeconds < 60;

  if (!isExpiringSoon) {
    return tokenRecord;
  }

  const refreshed = await refreshAccessToken(tokenRecord.refreshToken);
  // Strava may or may not rotate the refresh_token on refresh - keep the old one as fallback
  return {
    ...tokenRecord,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken || tokenRecord.refreshToken,
    expiresAt: refreshed.expiresAt,
  };
}

/**
 * Fetches activities for the authenticated athlete.
 * Strava paginates at max 200 per page - we walk pages until we get a partial page.
 * `after` (unix seconds) lets the manual-sync endpoint ask for "what's new since X"
 * instead of always pulling full history.
 */
async function fetchActivities(accessToken, { after } = {}) {
  const perPage = 100;
  let page = 1;
  let all = [];

  while (true) {
    const res = await requestWithBackoff(() =>
      axios.get(`${STRAVA_API_BASE}/athlete/activities`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params: { page, per_page: perPage, after },
      })
    );

    all = all.concat(res.data);

    if (res.data.length < perPage) break;
    page += 1;

    // safety valve - don't loop forever against a misbehaving API
    if (page > 20) break;
  }

  return all;
}

/**
 * Updates an activity on Strava (name, type, description, visibility, etc.)
 * https://developers.strava.com/docs/reference/#api-Activities-updateActivityById
 * This is what makes edits made in our panel reflect back on the actual Strava app.
 */
async function updateActivity(accessToken, activityId, updates) {
  const res = await requestWithBackoff(() =>
    axios.put(`${STRAVA_API_BASE}/activities/${activityId}`, updates, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  );
  return res.data;
}

/**
 * Strava's rate limits (100 requests/15min, 1000/day per app, as of writing) mean
 * a 429 is a "when", not an "if". We retry with a short backoff before giving up
 * and surfacing a friendly error upstream.
 */
async function requestWithBackoff(fn, retries = 2) {
  try {
    return await fn();
  } catch (err) {
    const status = err.response && err.response.status;
    if (status === 429 && retries > 0) {
      await new Promise((r) => setTimeout(r, 1000));
      return requestWithBackoff(fn, retries - 1);
    }
    throw err;
  }
}

module.exports = {
  exchangeCodeForToken,
  refreshAccessToken,
  getValidToken,
  fetchActivities,
  updateActivity,
};
