import React from "react";
import { StyleSheet, Text as NativeText, type TextProps } from "react-native";
import { useSafeAreaFrame } from "react-native-safe-area-context";

// Use the window, not the device name. A narrow split-screen pane and a
// phone in landscape both need the compact layout.
export function useTabletLayout() {
  const { width, height } = useSafeAreaFrame();
  return Math.min(width, height) >= 600;
}

// Set a larger starting size on tablets. Native Text still applies the
// user's own Dynamic Type / Android font scale, including changes at runtime.
export function Text({ style, ...props }: TextProps) {
  const tablet = useTabletLayout();
  const base = tablet ? StyleSheet.flatten(style) : undefined;
  if (!base?.fontSize) return <NativeText {...props} style={style} />;
  const fontSize = base.fontSize + (base.fontSize >= 24 ? 6 : 4);
  const lineHeight = base.lineHeight && Math.round(base.lineHeight * fontSize / base.fontSize);
  return <NativeText {...props} style={[base, { fontSize, lineHeight }]} />;
}
