/**
 * Builds a month-grid (array of weeks, each an array of day cells) for the given
 * year/month, with activities bucketed onto the day they happened (local time,
 * using each activity's own start_date_local so a late-night run shows on the
 * right day regardless of server timezone).
 */
function buildMonthGrid(year, month, activities) {
  const byDate = {};
  for (const a of activities) {
    const dateKey = (a.start_date_local || a.start_date).slice(0, 10);
    if (!byDate[dateKey]) byDate[dateKey] = [];
    byDate[dateKey].push(a);
  }

  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({
      day,
      dateKey,
      activities: byDate[dateKey] || [],
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

function metersToKm(m) {
  return (m / 1000).toFixed(1);
}

function secondsToHM(s) {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Aggregate stats for the "Activity summary" panel - total distance, time,
 * activity count, and a breakdown by sport type.
 */
function buildSummary(activities) {
  const totalDistanceKm = activities.reduce((sum, a) => sum + a.distance, 0) / 1000;
  const totalMovingTime = activities.reduce((sum, a) => sum + a.moving_time, 0);
  const byType = {};
  for (const a of activities) {
    byType[a.type] = (byType[a.type] || 0) + 1;
  }
  return {
    count: activities.length,
    totalDistanceKm: totalDistanceKm.toFixed(1),
    totalTime: secondsToHM(totalMovingTime),
    byType,
  };
}

/**
 * Current streak = consecutive days (ending today or yesterday) with at least
 * one activity. Simple gamification touch the brief explicitly invited.
 */
function buildStreak(activities) {
  const dateSet = new Set(
    activities.map((a) => (a.start_date_local || a.start_date).slice(0, 10))
  );

  let streak = 0;
  let cursor = new Date();
  // allow the streak to still "count" if today has no activity yet but yesterday does
  if (!dateSet.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dateSet.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function toDateKey(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * A few lightweight badges purely for delight - not meant to be exhaustive.
 */
function buildBadges(activities) {
  const badges = [];
  if (activities.length >= 1) badges.push({ label: "First sync", icon: "🎉" });
  if (activities.length >= 10) badges.push({ label: "10 activities logged", icon: "🏅" });
  const longRide = activities.find((a) => a.type === "Ride" && a.distance >= 50000);
  if (longRide) badges.push({ label: "50km+ ride", icon: "🚴" });
  const longRun = activities.find((a) => a.type === "Run" && a.distance >= 10000);
  if (longRun) badges.push({ label: "10km+ run", icon: "🏃" });
  return badges;
}

module.exports = {
  buildMonthGrid,
  buildSummary,
  buildStreak,
  buildBadges,
  metersToKm,
  secondsToHM,
};
