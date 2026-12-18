import { matchRoute } from "@/lib/match-route";
import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SwipeScreen } from "@/components/SwipeScreen";
import { takeLaunchMatch } from "@/lib/push";
import { getTabRoomCode, setTabRoomCode } from "@/lib/tab-storage";
import { normalizeRoomCode } from "@/shared/room-code";

export default function Home() {
  const { join, room } = useLocalSearchParams<{ join?: string; room?: string }>();
  const joinCode = normalizeRoomCode(join);
  const legacyWebRoom = Platform.OS === "web" && room !== "1" ? normalizeRoomCode(room) : undefined;
  // On the host's first invite the live screen stays mounted. A refresh
  // recovers the shared room from tab storage without putting the code in the URL.
  const [tabRecovery] = useState(() =>
    Platform.OS === "web" && room === "1" ? getTabRoomCode() : undefined
  );
  const [clearStaleParams] = useState(() =>
    Platform.OS === "web" &&
    ((room === "1" && !getTabRoomCode()) ||
      (room !== undefined && room !== "1" && !normalizeRoomCode(room)) ||
      (join !== undefined && !normalizeRoomCode(join)))
  );
  const webTargetCode = Platform.OS === "web" ? (joinCode ?? legacyWebRoom ?? tabRecovery) : undefined;

  useEffect(() => {
    if (Platform.OS === "web") {
      if (webTargetCode) {
        if (setTabRoomCode(webTargetCode)) {
          router.replace("/swipe");
        } else if (typeof window !== "undefined") {
          window.location.replace(`/swipe#${webTargetCode}`);
        }
      } else if (clearStaleParams) {
        router.setParams({ join: undefined, room: undefined });
      }
      return;
    }
    if (joinCode) return;
    takeLaunchMatch().then(match => {
      if (match) router.replace(matchRoute(match));
    });
  }, [clearStaleParams, joinCode, webTargetCode]);

  if (Platform.OS === "web") {
    return webTargetCode ? null : <SwipeScreen />;
  }
  return joinCode
    ? <Redirect href={{ pathname: "/swipe/[code]", params: { code: joinCode } }} />
    : <SwipeScreen />;
}
