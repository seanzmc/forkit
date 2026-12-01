import React, { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Colors from "@/constants/colors";

// Matches the native launch screen and the matte of the AniCraft exports.
const SPLASH_BG = "#232121";
const LOGOS = {
  flight: require("@/assets/images/splash-fork-flight.webp"),
  forks: require("@/assets/images/splash-crossed-forks.webp"),
  heart: require("@/assets/images/splash-heart-fork.webp"),
};
// The one-shot cut runs for 1.83 s. Its final frame holds through the fade.
const FLIGHT_MS = 1830;
const STILL_MS = 600;
const FADE_OUT_MS = 220;
const LOGO_WAIT_MS = 1000;

function chosenLogo(reduceMotion: boolean): keyof typeof LOGOS {
  if (__DEV__ && Platform.OS === "web" && typeof window !== "undefined") {
    const param = new URLSearchParams(window.location.search).get("splash");
    if (param === "heart" || param === "forks") return param;
  }
  return reduceMotion ? "forks" : "flight";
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

export function LaunchSplash({ onDone }: { onDone: () => void }) {
  const requestedLogo = chosenLogo(useReducedMotion());
  const { width, height } = useWindowDimensions();
  const side = Math.min(width, height * 0.62, 360);
  const overlay = useSharedValue(1);
  const [useFallback, setUseFallback] = useState(false);
  const [logoReady, setLogoReady] = useState(false);
  const logo = useFallback ? "forks" : requestedLogo;
  const holdMs = logo === "flight" ? FLIGHT_MS : STILL_MS;
  const finish = useEffectEvent(onDone);

  function showFallback() {
    setUseFallback(true);
    setLogoReady(true);
  }

  useEffect(() => {
    if (logoReady) return;
    const timer = setTimeout(showFallback, LOGO_WAIT_MS);
    return () => clearTimeout(timer);
  }, [logoReady]);

  useEffect(() => {
    if (!logoReady) return;
    // Keep the still visible for its hold under Reduce Motion. Reanimated
    // otherwise skips both the delay and the fade while the overlay owns taps.
    overlay.set(withDelay(
      holdMs,
      withTiming(0, { duration: FADE_OUT_MS, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.Never }),
      ReduceMotion.Never
    ));
    // An interrupted fade must still release the match screen and its controls.
    const liftTimer = setTimeout(lift, holdMs);
    const doneTimer = setTimeout(finish, holdMs + FADE_OUT_MS);
    return () => {
      clearTimeout(liftTimer);
      clearTimeout(doneTimer);
    };
  }, [holdMs, logoReady, overlay]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));

  return (
    <Animated.View
      style={[styles.overlay, overlayStyle]}
      onLayout={() => SplashScreen.hideAsync()}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={LOGOS[logo]}
        placeholder={logo === "flight" ? LOGOS.forks : undefined}
        contentFit="contain"
        placeholderContentFit="contain"
        useAppleWebpCodec={false}
        priority="high"
        style={{ width: side, height: side }}
        onDisplay={() => setLogoReady(true)}
        onError={showFallback}
      />
      <View style={styles.wordmarkWrap}>
        <Text style={styles.wordmark}>
          Fork<Text style={{ color: Colors.accent }}>It</Text>
        </Text>
        <Text style={styles.motto}>Swipe right on dinner</Text>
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
