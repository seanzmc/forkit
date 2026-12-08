import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { createRequire } from "node:module";
import esbuild from "esbuild";
import React from "react";
import { sampleRoomNoticeText } from "../lib/sample-notice";
import type { SampleReason } from "../lib/food-data";
import { safeGoogleMapsUrl, safeHttpsUrl, safeTelUrl, safeWebUrl } from "../shared/safe-url";

const nodeRequire = createRequire(import.meta.url);
const { renderToStaticMarkup } = nodeRequire("react-dom/server") as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

describe("client-side URL and phone validation (#18)", () => {
  it("validates and normalizes tel: numbers while rejecting schemes, DTMF, and short codes", () => {
    assert.equal(safeTelUrl("(555) 123-4567"), "tel:5551234567");
    assert.equal(safeTelUrl(" +1 (555) 123-4567 "), "tel:+15551234567");
    assert.equal(safeTelUrl("+44 20 7946 0958"), "tel:+442079460958");

    for (const bad of [
      "",
      "   ",
      null,
      undefined,
      1234567,
      "911",
      "123456",
      "tel:+15551234567",
      "javascript:alert(1)",
      "+1 555-123-4567;123",
      "+1 555-123-4567,9",
      "555-123-FOOD",
      "*67 5551234567",
      "555#1234567",
      "555+1234567",
      "555\n1234567",
      "1".repeat(16),
      `(${"1".repeat(40)})`,
    ]) {
      assert.equal(safeTelUrl(bad), undefined, `Expected rejected phone: ${String(bad)}`);
    }
  });

  it("validates website, https, and Google Maps URLs including protocol-relative links", () => {
    assert.equal(safeWebUrl("https://bistro.example.com/menu"), "https://bistro.example.com/menu");
    assert.equal(safeWebUrl("http://bistro.example.com"), "http://bistro.example.com/");
    assert.equal(safeWebUrl("javascript:alert(1)"), undefined);
    assert.equal(safeWebUrl("data:text/html,hi"), undefined);
    assert.equal(safeWebUrl("tel:+15551234567"), undefined);

    assert.equal(
      safeHttpsUrl("//lh3.googleusercontent.com/avatar.png", { allowProtocolRelative: true }),
      "https://lh3.googleusercontent.com/avatar.png"
    );
    assert.equal(
      safeHttpsUrl("http://insecure.example/avatar.png", { allowProtocolRelative: true }),
      undefined
    );

    assert.equal(
      safeGoogleMapsUrl("//maps.google.com/maps/contrib/42", { allowProtocolRelative: true }),
      "https://maps.google.com/maps/contrib/42"
    );
    assert.equal(
      safeGoogleMapsUrl("https://www.google.com/maps/place/Test"),
      "https://www.google.com/maps/place/Test"
    );
    assert.equal(safeGoogleMapsUrl("https://evil.example/maps"), undefined);
  });
});

describe("sample room notice copy (N3 client)", () => {
  it("renders dedicated copy for busy, lookup-failed, no-restaurants, and no-location", () => {
    const busy = sampleRoomNoticeText("busy", true);
    assert.match(busy, /Restaurants are busy right now — try again in a minute\./);
    assert.doesNotMatch(busy, /Allow location/);

    const failed = sampleRoomNoticeText("lookup-failed", false);
    assert.match(failed, /couldn't look up restaurants just now/);
    assert.doesNotMatch(failed, /Allow location/);

    const noRestaurantsHost = sampleRoomNoticeText("no-restaurants", true);
    assert.match(noRestaurantsHost, /near you/);
    assert.match(noRestaurantsHost, /Try a larger distance/);
    assert.doesNotMatch(noRestaurantsHost, /Allow location/);

    const noRestaurantsGuest = sampleRoomNoticeText("no-restaurants", false);
    assert.match(noRestaurantsGuest, /near the host/);
    assert.doesNotMatch(noRestaurantsGuest, /Allow location/);

    const noLocHost = sampleRoomNoticeText("no-location", true);
    assert.match(noLocHost, /Your location was unavailable/);
    assert.match(noLocHost, /Allow location in Dine Out/);

    const noLocGuest = sampleRoomNoticeText("no-location", false);
    assert.match(noLocGuest, /host’s location was unavailable/);
    assert.match(noLocGuest, /Allow location in Dine Out/);
  });

  it("never prompts for location permissions on omitted or unrecognized reasons", () => {
    const omitted = sampleRoomNoticeText(undefined, true);
    assert.match(omitted, /couldn't find real restaurants nearby/);
    assert.match(omitted, /Try Dine Out again in a little while/);
    assert.doesNotMatch(omitted, /Allow location/);

    const future = sampleRoomNoticeText("future-reason" as SampleReason, true);
    assert.equal(future, omitted);
  });
});

describe("cold-start rejected font handling (#1)", () => {
  it("renders fallback UI and releases the native splash when useFonts returns a fontError", async () => {
    let fontResult: [boolean, Error | null] = [false, null];
    let preventCalls = 0;
    let hideCalls = 0;

    const stubs: Record<string, unknown> = {
      react: React,
      "react/jsx-runtime": nodeRequire("react/jsx-runtime"),
      "expo-router": {
        Stack: Object.assign(
          ({ children }: { children?: React.ReactNode }) =>
            React.createElement("div", { "data-testid": "stack" }, children),
          {
            Screen: ({ name }: { name: string }) =>
              React.createElement("div", { "data-screen": name }),
          }
        ),
        router: { push: () => {} },
      },
      "expo-splash-screen": {
        preventAutoHideAsync: () => {
          preventCalls += 1;
          return Promise.reject(new Error("splash already hidden"));
        },
        hide: () => {
          hideCalls += 1;
        },
        hideAsync: () => {
          hideCalls += 1;
          return Promise.resolve();
        },
      },
      "react-native": {
        Platform: { OS: "ios" },
      },
      "react-native-safe-area-context": {
        SafeAreaProvider: ({ children }: { children?: React.ReactNode }) =>
          React.createElement(React.Fragment, null, children),
      },
      "react-native-gesture-handler": {
        GestureHandlerRootView: ({ children }: { children?: React.ReactNode }) =>
          React.createElement("div", { "data-testid": "gesture-root" }, children),
      },
      "expo-status-bar": {
        StatusBar: () => React.createElement("div", { "data-testid": "status-bar" }),
      },
      "@tanstack/react-query": {
        QueryClientProvider: ({ children }: { children?: React.ReactNode }) =>
          React.createElement(React.Fragment, null, children),
      },
      "@expo-google-fonts/poppins/useFonts": {
        useFonts: () => fontResult,
      },
      "@expo-google-fonts/poppins/400Regular": { Poppins_400Regular: 1 },
      "@expo-google-fonts/poppins/500Medium": { Poppins_500Medium: 2 },
      "@expo-google-fonts/poppins/600SemiBold": { Poppins_600SemiBold: 3 },
      "@expo-google-fonts/poppins/700Bold": { Poppins_700Bold: 4 },
      "@/components/ErrorBoundary": {
        ErrorBoundary: ({ children }: { children?: React.ReactNode }) =>
          React.createElement("div", { "data-testid": "error-boundary" }, children),
      },
      "@/components/LaunchSplash": {
        LaunchSplash: () => {
          // Mirrors LaunchSplash's onLayout={() => SplashScreen.hideAsync()}
          void (stubs["expo-splash-screen"] as { hideAsync: () => Promise<void> }).hideAsync();
          return React.createElement("div", { "data-testid": "launch-splash" });
        },
      },
      "@/lib/query-client": { queryClient: {} },
      "@/lib/push": { onMatchTapped: () => () => {} },
      "@/lib/sounds": { warmSounds: () => {} },
      "@/constants/colors": { default: { background: "#0F0F0F" } },
    };

    const result = await esbuild.build({
      entryPoints: [path.resolve("app/_layout.tsx")],
      bundle: true,
      write: false,
      format: "cjs",
      platform: "node",
      jsx: "automatic",
      plugins: [
        {
          name: "stub-native",
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => {
              if (args.kind === "entry-point") return undefined;
              return { path: args.path, namespace: "stub" };
            });
            build.onLoad({ filter: /.*/, namespace: "stub" }, (args) => ({
              contents: `module.exports = globalThis.__layoutTestStubs[${JSON.stringify(args.path)}];`,
              loader: "js",
            }));
          },
        },
      ],
    });

    const mod = { exports: {} as { default?: React.ComponentType } };
    const globalWithStubs = globalThis as { __layoutTestStubs?: Record<string, unknown> };
    globalWithStubs.__layoutTestStubs = stubs;
    try {
      const compiled = new Function("exports", "require", "module", result.outputFiles[0].text);
      compiled(mod.exports, nodeRequire, mod);
      const RootLayout = mod.exports.default;
      assert.ok(RootLayout, "Expected default export from app/_layout.tsx");
      assert.equal(preventCalls, 1);

      // Still loading with no error -> returns null
      fontResult = [false, null];
      assert.equal(renderToStaticMarkup(React.createElement(RootLayout)), "");
      assert.equal(hideCalls, 0);

      // Rejected font load -> mounts ErrorBoundary, RootLayoutNav, and LaunchSplash, releasing native splash
      fontResult = [false, new Error("Poppins failed to load")];
      const errorHtml = renderToStaticMarkup(React.createElement(RootLayout));
      assert.match(errorHtml, /data-testid="error-boundary"/);
      assert.match(errorHtml, /data-testid="stack"/);
      assert.match(errorHtml, /data-testid="launch-splash"/);
      assert.equal(hideCalls, 1);

      // Normal loaded fonts -> renders full tree as well
      fontResult = [true, null];
      const loadedHtml = renderToStaticMarkup(React.createElement(RootLayout));
      assert.match(loadedHtml, /data-testid="error-boundary"/);
      assert.match(loadedHtml, /data-testid="launch-splash"/);
      assert.equal(hideCalls, 2);
    } finally {
      delete globalWithStubs.__layoutTestStubs;
    }
  });
});
