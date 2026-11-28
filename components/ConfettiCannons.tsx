import React, { useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Colors from "@/constants/colors";
import { useLaunchSplashLifted } from "@/components/LaunchSplash";

const COLORS = [Colors.accent, Colors.accentGold, "#FF4B3C", "#FFFFFF", "#FF6B9D", "#4ECDC4", "#FFD93D", "#9B5DE5"];

// Physics in px and seconds. Linear air drag (DRAG) makes each piece shoot
// out fast, stall near the top of its arc, then drift down at the terminal
// speed GRAVITY / DRAG (160 px/s) while it tumbles, the way paper confetti falls.
const GRAVITY = 512;
const DRAG = 3.2;
const TERMINAL = GRAVITY / DRAG;
const DURATION_MS = 5200;
// Whatever is still in the air fades out over the last stretch.
const FADE_MS = 900;
const PER_CANNON = 46;
// A second, smaller volley a beat later keeps the air full.
const VOLLEYS = [
  { delay: 0, share: 1 },
  { delay: 380, share: 0.55 },
];

type Piece = {
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  delay: number;
  w: number;
  h: number;
  round: boolean;
  color: string;
  spin: number;
  rot0: number;
  flip: number;
  sway: number;
  swayFreq: number;
  phase: number;
};

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

// Launch speed (negative is up) whose arc peaks `rise` px above the barrel.
// The peak is where drag and gravity cancel the upward speed; with
// u = TERMINAL - vy it is (u - T - T ln(u / T)) / DRAG, solved by Newton.
function launchSpeedFor(rise: number) {
  let u = DRAG * rise + 2 * TERMINAL;
  for (let i = 0; i < 12; i++) {
    const f = (u - TERMINAL - TERMINAL * Math.log(u / TERMINAL)) / DRAG - rise;
    u -= f / ((1 - TERMINAL / u) / DRAG);
  }
  return TERMINAL - u;
}

function makePieces(width: number, height: number): Piece[] {
  const pieces: Piece[] = [];
  // Out of the lower corners, angled up and in so the two streams cross
  // above the middle of the screen.
  const barrelY = height - 70;
  for (const volley of VOLLEYS) {
    const count = Math.round(PER_CANNON * volley.share);
    const second = volley.delay > 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        // Distance travelled sideways before drag stops it is vx / DRAG.
        const vx = -side * rand(0.2, 1.05) * width * DRAG;
        const vy = launchSpeedFor(rand(second ? 0.3 : 0.42, second ? 0.72 : 0.94) * barrelY);
        const strip = Math.random() < 0.72;
        pieces.push({
          x0: side < 0 ? rand(-6, 10) : width - rand(-6, 10),
          y0: barrelY + rand(-20, 20),
          vx,
          vy,
          delay: volley.delay + rand(0, 140),
          w: strip ? rand(6, 9) : rand(7, 10),
          h: strip ? rand(12, 18) : rand(7, 10),
          round: !strip && Math.random() < 0.5,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          spin: rand(-720, 720),
          rot0: rand(0, 360),
          flip: rand(6, 14),
          sway: rand(10, 34),
          swayFreq: rand(2.5, 5),
          phase: rand(0, Math.PI * 2),
        });
      }
    }
  }
  return pieces;
}

function ConfettiPiece({ piece, clock }: { piece: Piece; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, (clock.value - piece.delay) / 1000);
    const decay = 1 - Math.exp(-DRAG * t);
    // Sway grows as the piece slows, so it flutters on the way down rather
    // than wobbling out of the barrel.
    const x = piece.x0 + (piece.vx / DRAG) * decay
      + Math.sin(piece.phase + t * piece.swayFreq) * piece.sway * decay;
    const y = piece.y0 + TERMINAL * t + ((piece.vy - TERMINAL) / DRAG) * decay;
    const fadeOut = Math.min(1, (DURATION_MS - clock.value) / FADE_MS);
    return {
      // Hidden until its own volley fires.
      opacity: clock.value < piece.delay ? 0 : fadeOut,
      transform: [
        { translateX: x - piece.w / 2 },
        { translateY: y - piece.h / 2 },
        { rotate: `${piece.rot0 + piece.spin * t}deg` },
        // A flat piece tumbling end over end: its visible height swings
        // through zero, which reads as a flash of paper catching the light.
        { scaleY: Math.cos(piece.phase + t * piece.flip) },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.piece,
        { width: piece.w, height: piece.h, backgroundColor: piece.color, borderRadius: piece.round ? piece.w : 1.5 },
        style,
      ]}
    />
  );
}

function MuzzleFlash({ side, height, delay }: { side: -1 | 1; height: number; delay: number }) {
  const burst = useSharedValue(0);
  useEffect(() => {
    burst.set(withDelay(delay, withSequence(
      withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }),
      withTiming(2, { duration: 420, easing: Easing.out(Easing.cubic) })
    )));
  }, [burst, delay]);
  const style = useAnimatedStyle(() => {
    const v = burst.value;
    return {
      opacity: v <= 1 ? v * 0.9 : Math.max(0, 0.9 * (2 - v)),
      transform: [{ scale: 0.3 + Math.min(v, 1.6) * 0.9 }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.flash,
        { top: height - 140, [side < 0 ? "left" : "right"]: -70 },
        style,
      ]}
    />
  );
}

/**
 * Two confetti cannons fire from the lower corners when the match screen
 * opens (or, on a cold start into it, as the launch splash lifts), with a
 * second volley a beat later. Each piece follows a drag and gravity arc
 * computed on the UI thread from one shared clock.
 */
export function ConfettiCannons() {
  const lifted = useLaunchSplashLifted();
  const reduceMotion = useReducedMotion();
  return lifted && !reduceMotion ? <Cannons /> : null;
}

function Cannons() {
  const { width, height } = useWindowDimensions();
  const [pieces] = useState(() => makePieces(width, height));
  const [done, setDone] = useState(false);
  const clock = useSharedValue(0);

  useEffect(() => {
    clock.set(withTiming(DURATION_MS, { duration: DURATION_MS, easing: Easing.linear }));
    const timer = setTimeout(() => setDone(true), DURATION_MS + 100);
    return () => clearTimeout(timer);
  }, [clock]);

  if (done) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      {VOLLEYS.map((v) => (
        <React.Fragment key={v.delay}>
          <MuzzleFlash side={-1} height={height} delay={v.delay} />
          <MuzzleFlash side={1} height={height} delay={v.delay} />
        </React.Fragment>
      ))}
      {pieces.map((piece, i) => (
        <ConfettiPiece key={i} piece={piece} clock={clock} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    overflow: "hidden",
  },
  piece: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  flash: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(255,179,71,0.35)",
    boxShadow: "0 0 60px 30px rgba(255,107,53,0.35)",
  },
});
