const tokenStore = require("../utils/tokenStore");

/**
 * Guards any route that needs Strava data. Because tokenStore is keyed by
 * sessionID, this also enforces "only the logged-in athlete's data is visible" -
 * there's no global token to accidentally leak between users.
 */
function requireAuth(req, res, next) {
  const token = tokenStore.get(req.sessionID);
  if (!token) {
    return res.redirect("/");
  }
  req.stravaToken = token;
  next();
}

module.exports = requireAuth;
