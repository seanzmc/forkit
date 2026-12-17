// The website service (https://forkit.seanzmc.com). It holds no state, so it
// can restart at any time. The app server is server/index.ts.
import express from "express";
import * as path from "path";
import { DEFAULT_PRODUCTION_ORIGIN, resolvePublicOrigin } from "../server/origin";
import { registerWebsite } from "./site";

const port = parseInt(process.env.PORT || "5001", 10);
const publicOrigin = resolvePublicOrigin(
  {
    ...process.env,
    PUBLIC_BASE_URL:
      process.env.PUBLIC_BASE_URL ||
      (process.env.NODE_ENV === "production" ? "https://forkit.seanzmc.com" : ""),
  },
  port,
);

const app = express();

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "website",
    // Set by Railway for deploys from GitHub; verify-website-deploy.yml reads it.
    commit: process.env.RAILWAY_GIT_COMMIT_SHA || null,
  });
});

// Invites belong to the app server, but old links may use the website's address.
app.get("/join/:code", (req, res) => {
  res.redirect(302, `${DEFAULT_PRODUCTION_ORIGIN}/join/${encodeURIComponent(req.params.code)}`);
});

// Send typed codes straight to the room server, bypassing the website's access logs.
registerWebsite(app, publicOrigin, DEFAULT_PRODUCTION_ORIGIN);

// The pages use a few of the app's own icons and sounds.
app.use("/assets", express.static(path.resolve(process.cwd(), "assets"), { maxAge: "7d" }));

app.listen({ port, host: "0.0.0.0" }, () => {
  console.log(`website serving on port ${port}`);
});
