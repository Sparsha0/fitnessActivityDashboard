const express = require("express");
const router = express.Router();
const requireAuth = require("../utils/requireAuth");
const stravaService = require("../services/stravaService");
const tokenStore = require("../utils/tokenStore");
const calendarUtils = require("../utils/calendarUtils");

/**
 * Shared helper: makes sure we have a non-expired access token before any
 * Strava call, refreshing + persisting if needed. Centralized here so every
 * route below gets the same "always valid token" guarantee for free.
 */
async function ensureFreshToken(req) {
  const current = req.stravaToken;
  const refreshed = await stravaService.getValidToken(current);
  if (refreshed.accessToken !== current.accessToken) {
    tokenStore.set(req.sessionID, refreshed);
  }
  return refreshed;
}

router.get("/dashboard", requireAuth, async (req, res) => {
  try {
    const token = await ensureFreshToken(req);

    const now = new Date();
    const year = parseInt(req.query.year) || now.getFullYear();
    const month = parseInt(req.query.month) || now.getMonth(); // 0-indexed

    const activities = await stravaService.fetchActivities(token.accessToken);

    const weeks = calendarUtils.buildMonthGrid(year, month, activities);
    const summary = calendarUtils.buildSummary(activities);
    const streak = calendarUtils.buildStreak(activities);
    const badges = calendarUtils.buildBadges(activities);

    res.render("dashboard", {
      athlete: req.session.athlete,
      weeks,
      summary,
      streak,
      badges,
      year,
      month,
      monthName: new Date(year, month, 1).toLocaleString("default", { month: "long" }),
      hasActivities: activities.length > 0,
      calendarUtils,
      error: null,
    });
  } catch (err) {
    console.error("Dashboard load failed:", err.response?.data || err.message);
    res.render("dashboard", {
      athlete: req.session.athlete,
      weeks: [],
      summary: { count: 0, totalDistanceKm: "0", totalTime: "0m", byType: {} },
      streak: 0,
      badges: [],
      year: new Date().getFullYear(),
      month: new Date().getMonth(),
      monthName: new Date().toLocaleString("default", { month: "long" }),
      hasActivities: false,
      calendarUtils,
      error: "We couldn't reach Strava right now. Please try syncing again in a moment.",
    });
  }
});

/**
 * Manual sync button. Returns JSON so the front-end can re-render the calendar
 * via fetch without a full page reload (used for the little spinner/micro-interaction).
 */
router.post("/api/sync", requireAuth, async (req, res) => {
  try {
    const token = await ensureFreshToken(req);
    const activities = await stravaService.fetchActivities(token.accessToken);
    res.json({ ok: true, count: activities.length });
  } catch (err) {
    console.error("Manual sync failed:", err.response?.data || err.message);
    const status = err.response?.status;
    if (status === 401) {
      return res.status(401).json({ ok: false, error: "reauth_required" });
    }
    res.status(502).json({ ok: false, error: "strava_unreachable" });
  }
});

/**
 * Edit an activity. This is the round-trip the brief asks for in Step 3:
 * PUT straight to Strava's updateActivity endpoint, so the change is visible
 * in the real Strava app immediately - we don't keep our own copy of the data,
 * Strava stays the single source of truth.
 */
router.put("/api/activities/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { name, type, description, visibility } = req.body;

  // Only forward fields that were actually provided - avoids accidentally
  // clearing fields on Strava the user didn't intend to touch.
  const updates = {};
  if (name !== undefined) updates.name = name;
  if (type !== undefined) updates.type = type;
  if (description !== undefined) updates.description = description;
  if (visibility !== undefined) updates.visibility = visibility;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ ok: false, error: "no_fields_to_update" });
  }

  try {
    const token = await ensureFreshToken(req);
    const updated = await stravaService.updateActivity(token.accessToken, id, updates);
    res.json({ ok: true, activity: updated });
  } catch (err) {
    console.error("Activity update failed:", err.response?.data || err.message);
    const status = err.response?.status;
    if (status === 404) {
      return res.status(404).json({ ok: false, error: "activity_not_found" });
    }
    if (status === 401) {
      return res.status(401).json({ ok: false, error: "reauth_required" });
    }
    res.status(502).json({ ok: false, error: "strava_unreachable" });
  }
});

module.exports = router;
