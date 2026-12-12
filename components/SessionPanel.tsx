import React, { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Colors from "@/constants/colors";
import { SheetButton, sheetStyles as s } from "./SwipeSheet";
import { VersionLabel } from "./VersionLabel";
import { likesNeeded } from "@/shared/voting";
import { getApiUrl } from "@/lib/query-client";
import type { SessionState } from "@/lib/websocket";

export function SessionPanel({
  session,
  canInvite,
  shared,
  connected,
  userId,
  total,
  count,
  busy,
  onRerollAlias,
  onInvite,
  onJoin,
  onLeave,
  onHelp,
  onHistory,
  onClose,
  tourTarget,
}: {
  session: SessionState | null;
  canInvite: boolean;
  shared: boolean;
  connected: boolean;
  userId: string;
  total: number;
  count: number;
  busy: boolean;
  onRerollAlias: () => void;
  onInvite: () => void;
  onJoin: (code: string) => void;
  onLeave: () => void;
  onHelp: () => void;
  onHistory: () => void;
  onClose: () => void;
  tourTarget?: React.Ref<React.ComponentRef<typeof View>>;
}) {
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState("");
  const valid = /^[A-Z0-9]{4,8}$/.test(code.trim().toUpperCase());
  const me = session?.members.find((m) => m.id === userId);
  return (
    <>
      {shared && session?.members.some((m) => m.id === userId) && (
        <>
          <Text style={s.label}>Room code</Text>
          <Text selectable style={styles.code}>
            {session.code}
          </Text>
        </>
      )}
      {canInvite ? <SheetButton
        ref={tourTarget}
        cue
        primary
        label={shared ? "Share invite" : "Invite a friend"}
        onPress={onInvite}
        disabled={busy || (shared && !connected)}
      /> : <Text style={s.secondary}>Find places first to share a restaurant deck.</Text>}
      <View pointerEvents={tourTarget ? "none" : "auto"} aria-hidden={!!tourTarget}
        importantForAccessibility={tourTarget ? "no-hide-descendants" : "auto"} style={styles.fields}>
        {!shared &&
          (joining ? (
            <>
              <TextInput
                accessibilityLabel="Room code"
                placeholder="Room code"
                placeholderTextColor={Colors.textSecondary}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                value={code}
                onChangeText={setCode}
                onSubmitEditing={() => {
                  if (valid && !busy) onJoin(code);
                }}
                returnKeyType="go"
                style={s.input}
              />
              <SheetButton label="Join and swipe" disabled={busy || !valid} onPress={() => onJoin(code)} />
            </>
          ) : (
            <SheetButton label="Join with a code" onPress={() => setJoining(true)} disabled={busy} />
          ))}
        {shared && me ? (
          <>
            <Text style={s.label}>Your alias</Text>
            <View style={styles.aliasRow}>
              <Text numberOfLines={1} style={styles.aliasName}>
                {me.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Pick a new alias"
                disabled={busy || !connected}
                onPress={onRerollAlias}
                style={({ pressed }) => [
                  styles.rerollButton,
                  (pressed || busy || !connected) && styles.rerollDim,
                ]}
              >
                <Ionicons name="shuffle-outline" size={18} color={Colors.accent} />
                <Text style={styles.rerollText}>New alias</Text>
              </Pressable>
            </View>
          </>
        ) : (
          !shared && (
            <Text style={s.secondary}>
              You’ll get a fun food alias when you join a room, and you can reroll it anytime.
            </Text>
          )
        )}
        {shared && session && (
          <>
            <Text style={s.label}>Members ({session.members.length})</Text>
            {session.members.map((m) => (
              <View key={m.id} style={styles.member}>
                <Text numberOfLines={2} style={[s.secondary, styles.memberName]}>
                  {m.name}
                  {m.id === userId ? " (you)" : ""}
                  {m.id === session.hostId ? " · Host" : ""}
                  {m.away ? " · Away" : ""}
                </Text>
                <Text style={s.secondary}>
                  {m.id === userId ? count : (m.swiped ?? 0)}/{total}
                </Text>
              </View>
            ))}
            <Text style={s.secondary}>Your votes are private. {likesNeeded(session.members.length)} people must like the same {session.mode === "cook-in" ? "recipe" : "restaurant, even if they choose different dishes"}.</Text>
          </>
        )}
        {shared && <SheetButton label="Leave group" onPress={onLeave} disabled={busy} />}
        {count > 0 && <SheetButton label="Review your swipes" onPress={onHistory} />}
        <View style={styles.links}>
          <Pressable accessibilityRole="button" onPress={onHelp} style={styles.link}>
            <Text style={s.link}>How it works</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL(new URL("/terms", getApiUrl()).href)}
            style={styles.link}
          >
            <Text style={s.link}>Terms and privacy</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              onClose();
              router.push("/notices");
            }}
            style={styles.link}
          >
            <Text style={s.link}>Notices</Text>
          </Pressable>
        </View>
        <VersionLabel />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 12 },
  code: { fontSize: 30, color: Colors.accent, letterSpacing: 5, fontFamily: "Poppins_700Bold" },
  aliasRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 6,
    minHeight: 48,
  },
  aliasName: { flex: 1, color: Colors.text, fontFamily: "Poppins_600SemiBold", fontSize: 16 },
  rerollButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rerollText: { color: Colors.accent, fontFamily: "Poppins_600SemiBold", fontSize: 13 },
  rerollDim: { opacity: 0.5 },
  member: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  memberName: { flex: 1 },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around", gap: 8 },
  link: { minHeight: 44, justifyContent: "center" },
});
