const express = require("express");
const crypto = require("crypto");
const router = express.Router();
const stravaService = require("../services/stravaService");
const tokenStore = require("../utils/tokenStore");

const SCOPES = "read,activity:read_all,activity:write";

/**
 * Step 1 of OAuth: send the user to Strava's authorize screen.
 *
 * Security note: we generate a random `state` value, stash it in the session,
 * and send it along to Strava. When Strava redirects back, we check the
 * returned state matches what we stored - this is the standard CSRF defense
 * for OAuth redirect flows (prevents an attacker from tricking a victim's
 * browser into completing an OAuth flow initiated by the attacker).
 */
router.get("/strava", (req, res) => {
  const state = crypto.randomBytes(16).toString("hex");
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID,
    redirect_uri: process.env.STRAVA_REDIRECT_URI,
    response_type: "code",
    approval_prompt: "auto",
    scope: SCOPES,
    state,
  });

  res.redirect(`https://www.strava.com/oauth/authorize?${params.toString()}`);
});

/**
 * Step 2: Strava redirects here with either ?code=... (approved) or
 * ?error=access_denied (user hit "Cancel" on the Strava consent screen) -
 * both are real, expected paths, not just the happy path.
 */
router.get("/strava/callback", async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    // User declined access on Strava's screen - send them home with a clear message,
    // not a stack trace.
    return res.redirect("/?auth_error=denied");
  }

  if (!state || state !== req.session.oauthState) {
    return res.redirect("/?auth_error=invalid_state");
  }
  delete req.session.oauthState;

  if (!code) {
    return res.redirect("/?auth_error=missing_code");
  }

  try {
    const tokenData = await stravaService.exchangeCodeForToken(code);
    tokenStore.set(req.sessionID, tokenData);
    req.session.athlete = tokenData.athlete;
    res.redirect("/dashboard");
  } catch (err) {
    console.error("Token exchange failed:", err.response?.data || err.message);
    res.redirect("/?auth_error=token_exchange_failed");
  }
});

router.post("/logout", (req, res) => {
  tokenStore.clear(req.sessionID);
  req.session.destroy(() => {
    res.redirect("/");
  });
});

module.exports = router;
