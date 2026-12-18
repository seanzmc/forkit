import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Redirect } from "expo-router";
import { SwipeScreen } from "@/components/SwipeScreen";
import { clearTabInviteCode, getTabRoomCode, setTabRoomCode } from "@/lib/tab-storage";
import { normalizeRoomCode } from "@/shared/room-code";

function readInitialWebRoom(): { code?: string; fromHash: boolean } {
  if (Platform.OS !== "web" || typeof window === "undefined") return { fromHash: false };
  const rawHash = window.location.hash.replace(/^#/, "").trim();
  if (rawHash) {
    return { code: normalizeRoomCode(rawHash), fromHash: true };
  }
  return { code: getTabRoomCode(), fromHash: false };
}

export default function ActiveRoomSwipe() {
  const [{ code, fromHash }] = useState(readInitialWebRoom);

  useEffect(() => {
    if (Platform.OS !== "web" || !fromHash) return;
    if (code) {
      setTabRoomCode(code);
      clearTabInviteCode();
    }
    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(window.history.state, "", "/swipe");
      } catch {
        // Ignore history restrictions in embedded webviews.
      }
    }
  }, [code, fromHash]);

  if (!code) return <Redirect href="/" />;
  return <SwipeScreen key={code} initialCode={code} />;
}
