require("dotenv").config();
const express = require("express");
const session = require("express-session");
const path = require("path");

const authRoutes = require("./routes/auth");
const activityRoutes = require("./routes/activities");

const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

/**
 * Session config note for the walkthrough: the default MemoryStore (used here)
 * is fine for a single-process local demo but is explicitly not production-safe
 * (it leaks memory and doesn't share state across instances). In production
 * this would be swapped for connect-redis or connect-pg-simple - again, a
 * config-only change since nothing else depends on session internals.
 */
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      // secure: true should be enabled once served over HTTPS in production
      maxAge: 1000 * 60 * 60 * 24 * 7, // 1 week
    },
  })
);

app.get("/", (req, res) => {
  res.render("index", { authError: req.query.auth_error || null });
});

app.use("/auth", authRoutes);
app.use("/", activityRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Strava sync app running at http://localhost:${PORT}`);
});
