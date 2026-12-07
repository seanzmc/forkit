import express from "express";
import type { Request, Response, NextFunction } from "express";
import { DISHES, RECIPES } from "../lib/food-data";
import { ingredientText, RECIPE_DETAILS } from "../lib/recipes";
import { describeRequestError } from "./error-log";
import { TRUST_PROXY_HOPS } from "./limits";
import { escapeHtml, escapeJsString, resolvePublicOrigin, type PublicOrigin } from "./origin";
import { registerRoutes } from "./routes";
import * as fs from "fs";
import * as path from "path";

const app = express();
// Railway sits behind TRUST_PROXY_HOPS reverse proxy hop(s) (default 1); keep
// Express req.ip aligned with WebSocket clientIpFromIncoming() for rate limits.
app.set("trust proxy", TRUST_PROXY_HOPS);
const log = console.log;

// Bump this when the privacy policy text changes.
const PRIVACY_LAST_UPDATED = "7 December 2026";
const PRIVACY_CONTACT_EMAIL =
  process.env.PRIVACY_CONTACT_EMAIL || "seanzmc9613@gmail.com";
const APP_STORE_URL = process.env.APP_STORE_URL ||
  "https://apps.apple.com/us/app/forkit-swipe-to-decide/id6819387031";
const PLAY_STORE_URL = process.env.PLAY_STORE_URL;
// Until the Play listing is public, Android people request the closed test.
const ANDROID_SIGNUP_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSdT20TuugOF8F2Axs1h2ID_9IR5RMJs584phhH9FrKOma3EMA/viewform";

function setupCors(app: express.Application) {
  app.use((req, res, next) => {
    const origins = new Set<string>();

    // Comma-separated list of allowed origins, with or without scheme.
    // Primary mechanism for non-Replit deployments.
    if (process.env.ALLOWED_ORIGINS) {
      process.env.ALLOWED_ORIGINS.split(",").forEach((o) => {
        const trimmed = o.trim();
        if (!trimmed) return;
        origins.add(
          /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`,
        );
      });
    }

    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }

    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }

    const origin = req.header("origin");

    // Allow localhost origins for Expo web development (any port)
    const isLocalhost =
      origin?.startsWith("http://localhost:") ||
      origin?.startsWith("http://127.0.0.1:");

    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS",
      );
      res.header("Access-Control-Allow-Headers", "Content-Type");
      res.header("Access-Control-Allow-Credentials", "true");
    }

    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }

    next();
  });
}

function setupBodyParsing(app: express.Application) {
  app.use(express.json());

  app.use(express.urlencoded({ extended: false }));
}

function setupRequestLogging(app: express.Application) {
  app.use((req, res, next) => {
    const start = Date.now();
    const requestPath = req.path;

    res.on("finish", () => {
      if (requestPath !== "/api" && !requestPath.startsWith("/api/")) return;

      const duration = Date.now() - start;
      // Log the matched route template rather than the literal path (which
      // carries room codes on /api/sessions/:code) and never log response
      // bodies (which carry newly created room codes).
      const routePath =
        typeof req.route?.path === "string"
          ? `${req.baseUrl}${req.route.path}`
          : "/api/*";

      const logLine = `${req.method} ${routePath} ${res.statusCode} in ${duration}ms`;
      if (res.statusCode >= 500) {
        console.error(logLine);
      } else if (res.statusCode >= 400) {
        console.warn(logLine);
      } else {
        log(logLine);
      }
    });

    next();
  });
}

function getAppName(): string {
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const appJsonContent = fs.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || "App Landing Page";
  } catch {
    return "App Landing Page";
  }
}

function serveExpoManifest(platform: string, res: Response) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json",
  );

  if (!fs.existsSync(manifestPath)) {
    return res
      .status(404)
      .json({ error: `Manifest not found for platform: ${platform}` });
  }

  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");

  const manifest = fs.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}

function serveLandingPage({
  res,
  landingPageTemplate,
  appName,
  publicOrigin,
}: {
  res: Response;
  landingPageTemplate: string;
  appName: string;
  publicOrigin: PublicOrigin;
}) {
  const html = landingPageTemplate
    .replace(/EXPS_DEEP_LINK_JS_PLACEHOLDER/g, () =>
      escapeJsString(`exps://${publicOrigin.host}`),
    )
    .replace(/BASE_URL_PLACEHOLDER/g, () => escapeHtml(publicOrigin.origin))
    .replace(/EXPS_URL_PLACEHOLDER/g, () => escapeHtml(publicOrigin.host))
    .replace(/APP_NAME_PLACEHOLDER/g, () => escapeHtml(appName));

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}

function storeButtons(): string {
  const apple = `<a class="store-badge" href="${escapeHtml(APP_STORE_URL)}"><img src="/home-media/app-store-badge.svg" width="144" height="48" alt="Download on the App Store"></a>`;
  const android = PLAY_STORE_URL
    ? `<a class="play-link" href="${escapeHtml(PLAY_STORE_URL)}">Get it on Google Play</a>`
    : `<a class="play-link" href="${escapeHtml(ANDROID_SIGNUP_URL)}">Join the Android test</a>`;
  return apple + android;
}

function configureExpoAndLanding(app: express.Application, publicOrigin: PublicOrigin) {
  const templatePath = path.resolve(
    process.cwd(),
    "server",
    "templates",
    "landing-page.html",
  );
  const landingPageTemplate = fs.readFileSync(templatePath, "utf-8");
  const appName = getAppName();

  // Public home page, shown at / to ordinary browsers. The Expo Go preview
  // page (QR code) that used to live there is at /preview.
  const homeTemplate = fs.readFileSync(
    path.resolve(process.cwd(), "server", "templates", "home.html"),
    "utf-8",
  );
  // The homepage ships smaller local copies of these six app photos.
  const featuredIds = ["r7", "r2", "r3", "d2", "d3", "d8"];
  const featuredDishes = [...RECIPES, ...DISHES]
    .filter(({ id }) => featuredIds.includes(id))
    .map(({ id, name, description, cuisine, restaurant, cookTime, servings, mode }) => {
      const recipe = RECIPE_DETAILS[id];
      return {
        id, name, description, cuisine, restaurant, cookTime, servings, mode,
        recipe: recipe && {
          ingredients: recipe.ingredients.map(group => ({
            title: group.title,
            items: group.items.map(item => ingredientText(item)),
          })),
          steps: recipe.steps,
        },
      };
    })
    .sort((a, b) => featuredIds.indexOf(a.id) - featuredIds.indexOf(b.id));
  const homeDeck = JSON.stringify(featuredDishes).replace(/</g, "\\u003c");
  const serveHome = (_req: Request, res: Response) => {
    const html = homeTemplate
      .replace("HOME_DECK_PLACEHOLDER", () => homeDeck)
      .replace(/STORE_BUTTONS_PLACEHOLDER/g, () => storeButtons())
      .replace(/BASE_URL_PLACEHOLDER/g, () => escapeHtml(publicOrigin.origin))
      .replace(/CONTACT_EMAIL_PLACEHOLDER/g, () => escapeHtml(PRIVACY_CONTACT_EMAIL))
      .replace(/YEAR_PLACEHOLDER/g, String(new Date().getFullYear()))
      .replace(/APP_NAME_PLACEHOLDER/g, () => escapeHtml(appName));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(200).send(html);
  };

  // One link for social bios and ads: iPhones and iPads go to the App Store,
  // Android phones to Google Play (or the closed-test signup until the Play
  // listing is public), and everything else to the home page with both.
  app.get(["/get", "/download"], (req: Request, res: Response) => {
    const ua = req.header("user-agent") || "";
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Vary", "User-Agent");
    if (/iPhone|iPad|iPod/i.test(ua)) return res.redirect(302, APP_STORE_URL);
    if (/Android/i.test(ua)) {
      return res.redirect(302, PLAY_STORE_URL || ANDROID_SIGNUP_URL);
    }
    res.redirect(302, "/");
  });

  app.get("/preview", (_req: Request, res: Response) => {
    serveLandingPage({ res, landingPageTemplate, appName, publicOrigin });
  });

  // The App Store and Play Console both require a publicly reachable privacy
  // policy URL, so it is served from the same host as the API.
  const privacyPath = path.resolve(
    process.cwd(),
    "server",
    "templates",
    "privacy-policy.html",
  );
  const privacyTemplate = fs.readFileSync(privacyPath, "utf-8");
  const privacyHtml = privacyTemplate
    .replace(/APP_NAME_PLACEHOLDER/g, appName)
    .replace(/LAST_UPDATED_PLACEHOLDER/g, PRIVACY_LAST_UPDATED)
    .replace(/CONTACT_EMAIL_PLACEHOLDER/g, PRIVACY_CONTACT_EMAIL);

  app.get("/privacy", (_req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(200).send(privacyHtml);
  });

  app.get("/terms", (_req: Request, res: Response) => {
    res.sendFile(path.resolve(process.cwd(), "server", "templates", "terms.html"));
  });

  // Tester guides, which used to be Claude artifacts: /iphone installs from
  // the App Store, /android walks people through the Play closed test.
  const guidePages: Array<[string[], string]> = [
    [["/iphone", "/testers"], "testers-guide.html"],
    [["/android", "/android-testers"], "android-testers-guide.html"],
  ];
  for (const [routes, file] of guidePages) {
    const html = fs
      .readFileSync(path.resolve(process.cwd(), "server", "templates", file), "utf-8")
      .replaceAll("__ICON__", "/assets/images/icon.svg");
    app.get(routes, (_req: Request, res: Response) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(200).send(html);
    });
  }

  // Invite links: https://<host>/join/<code>. With the app installed, iOS
  // opens it straight into the session (universal link, via the
  // apple-app-site-association file below and the app's associatedDomains);
  // otherwise this page shows the code and an "Open in ForkIt" button.
  const joinTemplate = fs.readFileSync(
    path.resolve(process.cwd(), "server", "templates", "join.html"),
    "utf-8",
  );
  app.get("/join/:code", (req: Request, res: Response) => {
    const code = String(req.params.code).toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) {
      return res.redirect("/");
    }
    const html = joinTemplate
      .replace(/APP_NAME_PLACEHOLDER/g, appName)
      .replace(/CODE_PLACEHOLDER/g, code)
      .replace(/APP_LINK_PLACEHOLDER/g, `forkit://join/${code}`);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(200).send(html);
  });

  // Team ID N526K73K96 + bundle ID: the app allowed to open /join links.
  app.get("/.well-known/apple-app-site-association", (_req: Request, res: Response) => {
    res.json({
      applinks: {
        details: [
          {
            appIDs: ["N526K73K96.com.seandm.forkit"],
            components: [{ "/": "/join/*" }],
          },
        ],
      },
    });
  });

  // Android App Links: lets the app's autoVerify intent filter claim /join
  // links. ANDROID_CERT_SHA256 is the Play app-signing key's SHA-256
  // (Play Console → Test and release → App integrity), comma-separated to
  // also allow an upload or EAS dev key. Unset ⇒ 404, links open the browser.
  const androidCertFingerprints = (process.env.ANDROID_CERT_SHA256 || "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter(Boolean);
  app.get("/.well-known/assetlinks.json", (_req: Request, res: Response) => {
    if (androidCertFingerprints.length === 0) {
      return res.status(404).json([]);
    }
    res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.seandm.forkit",
          sha256_cert_fingerprints: androidCertFingerprints,
        },
      },
    ]);
  });

  log("Serving static Expo files with dynamic manifest routing");

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) {
      return next();
    }

    if (req.path !== "/" && req.path !== "/manifest") {
      return next();
    }

    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, res);
    }

    if (req.path === "/") {
      return serveHome(req, res);
    }

    next();
  });

  // Includes the example dish photos (assets/dishes). The app requests them
  // with a ?v=<content hash>, so a replaced photo gets a new URL and a week
  // of caching never pairs an old image with a new credit.
  app.use("/assets", express.static(path.resolve(process.cwd(), "assets"), { maxAge: "7d" }));
  app.use("/home-media", express.static(path.resolve(process.cwd(), "server", "public", "home"), { maxAge: "1d" }));
  app.use(express.static(path.resolve(process.cwd(), "static-build")));

  log("Expo routing: Checking expo-platform header on / and /manifest");
}

function setupErrorHandler(app: express.Application) {
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    // Never log the error object itself: a JSON parse failure carries the raw
    // request body (Dine Out coordinates). See server/error-log.ts.
    const routeTemplate =
      typeof req.route?.path === "string" ? `${req.baseUrl}${req.route.path}` : undefined;
    const { status, logLine, publicMessage } = describeRequestError(err, req.method, routeTemplate);

    if (status >= 500) console.error(logLine);
    else console.warn(logLine);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message: publicMessage });
  });
}

(async () => {
  const port = parseInt(process.env.PORT || "5000", 10);
  const publicOrigin = resolvePublicOrigin(process.env, port);

  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);

  configureExpoAndLanding(app, publicOrigin);

  const server = await registerRoutes(app);

  setupErrorHandler(app);

  server.listen(
    {
      port,
      host: "0.0.0.0",
      // SO_REUSEPORT is Linux-only; macOS and Windows throw ENOTSUP
      reusePort: process.platform === "linux",
    },
    () => {
      log(`express server serving on port ${port} (trust proxy hops: ${TRUST_PROXY_HOPS})`);
    },
  );
})();
