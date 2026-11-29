import React, { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Colors from "@/constants/colors";

// The native splash (app.json) is only this background color with a blank
// image, so the logo lives here, can fade in, and can change in an update.
const SPLASH_BG = "#232121";

type SplashLogo = "heart" | "forks";
const SPLASH_LOGO: SplashLogo = "forks";

const FADE_IN_MS = 350;
// The logo is fully on screen at least this long before it starts to fade.
const HOLD_MS = 1000;
const FADE_OUT_MS = 350;
// When the overlay starts to fade and screens under it may begin.
const LIFT_AT = FADE_IN_MS + HOLD_MS;
// Longest the plain background waits for the logo before the animation
// starts anyway. On a phone the logo is a local file shown within a few
// frames; this only matters on the web over a slow connection.
const LOGO_WAIT_MS = 1500;

// On the web dev build `?splash=forks` or `?splash=heart` previews a logo.
function chosenLogo(): SplashLogo {
  if (__DEV__ && Platform.OS === "web" && typeof window !== "undefined") {
    const param = new URLSearchParams(window.location.search).get("splash");
    if (param === "heart" || param === "forks") return param;
  }
  return SPLASH_LOGO;
}

// Whether the splash has started to lift, for screens that open under it (a
// match notification can cold-start straight to /match) and should hold their
// entrance until it is seen. True on any launch that never showed it.
let lifted = false;
const listeners = new Set<() => void>();
function lift() {
  lifted = true;
  listeners.forEach((listener) => listener());
}
export function useLaunchSplashLifted() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => lifted,
    () => true
  );
}

/**
 * About a second and a half of logo on every cold start: once the logo is
 * loaded it fades and scales in over the plain native splash, holds, then
 * fades into the app already rendering underneath.
 */
export function LaunchSplash({ onDone }: { onDone: () => void }) {
  const reduceMotion = useReducedMotion();
  const logo = chosenLogo();
  const logoIn = useSharedValue(0);
  const wordmark = useSharedValue(0);
  const overlay = useSharedValue(1);
  // The animation starts once the logo is ready to draw, so it never fades in
  // as an empty space and pops in late.
  const [logoReady, setLogoReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLogoReady(true), LOGO_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Effect events read the latest onDone and reduceMotion without restarting
  // the splash when they change: _layout passes a new onDone every render.
  const finish = useEffectEvent(onDone);
  const animate = useEffectEvent(() => {
    // Reanimated skips animations (delays included) under Reduce Motion by
    // default, which would drop the splash at once while it still covers the
    // app until finish(). The fades stay; the styles below drop the motion.
    const always = ReduceMotion.Never;
    logoIn.set(reduceMotion
      ? withTiming(1, { duration: FADE_IN_MS, reduceMotion: always })
      : withSpring(1, { damping: 13, stiffness: 140, reduceMotion: always }));
    wordmark.set(withDelay(
      reduceMotion ? 0 : 180,
      withTiming(1, { duration: FADE_IN_MS, easing: Easing.out(Easing.cubic), reduceMotion: always }),
      always
    ));
    overlay.set(withDelay(
      LIFT_AT,
      withTiming(0, { duration: FADE_OUT_MS, easing: Easing.inOut(Easing.quad), reduceMotion: always }),
      always
    ));
  });

  useEffect(() => {
    if (!logoReady) return;
    // Timers, not animation callbacks, end it: an interrupted animation must
    // never leave the splash covering the app.
    const liftTimer = setTimeout(lift, LIFT_AT);
    const doneTimer = setTimeout(finish, LIFT_AT + FADE_OUT_MS + 50);
    animate();
    return () => {
      clearTimeout(liftTimer);
      clearTimeout(doneTimer);
    };
  }, [logoReady]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, logoIn.value * 1.4),
    transform: [{ scale: reduceMotion ? 1 : 0.82 + logoIn.value * 0.18 }],
  }));
  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmark.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - wordmark.value) * 14 }],
  }));

  return (
    <Animated.View
      style={[styles.overlay, overlayStyle]}
      // The native splash is the same plain color, so hiding it under this
      // is seamless.
      onLayout={() => SplashScreen.hideAsync()}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.stack}>
        <Animated.View style={logoStyle}>
          {logo === "heart" ? (
            // Full-bleed artwork on the same background; the heart-fork fills
            // its middle third, so it is drawn large and the edges overlap.
            <Image source={require("@/assets/images/splash-icon.png")} style={styles.heart} contentFit="contain" onDisplay={() => setLogoReady(true)} onError={() => setLogoReady(true)} />
          ) : (
            // Just the forks with a transparent background, trimmed to their
            // edges. The app icon's own dark tile would show as a box on
            // this background.
            <Image source={require("@/assets/images/splash-forks.png")} style={styles.forks} contentFit="contain" onDisplay={() => setLogoReady(true)} onError={() => setLogoReady(true)} />
          )}
        </Animated.View>
        <Animated.View style={[styles.wordmarkWrap, wordmarkStyle]}>
          <Text style={styles.wordmark}>
            Fork<Text style={{ color: Colors.accent }}>It</Text>
          </Text>
          <Text style={styles.motto}>Swipe right on dinner</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    backgroundColor: SPLASH_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  stack: {
    alignItems: "center",
  },
  heart: {
    width: 380,
    height: 380,
    // The artwork's own padding would push the wordmark far down.
    marginVertical: -110,
  },
  forks: {
    // splash-forks.png is 450 × 445, drawn at 3x.
    width: 150,
    height: 148,
    marginBottom: 18,
  },
  wordmarkWrap: {
    alignItems: "center",
    gap: 2,
  },
  wordmark: {
    fontSize: 34,
    fontFamily: "Poppins_700Bold",
    color: Colors.text,
    letterSpacing: 0.5,
  },
  motto: {
    fontSize: 15,
    fontFamily: "Poppins_500Medium",
    color: Colors.textSecondary,
  },
});
