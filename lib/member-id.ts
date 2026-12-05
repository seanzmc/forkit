import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";

export interface RoomIdentity {
  memberId: string;
  reconnectToken: string;
}

const ROOM_IDENTITY_KEY = "lastRoomIdentity";
const LEGACY_KEY = "memberId";
const identities = new Map<string, RoomIdentity>();
let pendingWrite = Promise.resolve();

function randomUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return Crypto.randomUUID();
  // A phone reaching a dev server over Wi-Fi has getRandomValues but no
  // randomUUID. Set the UUID v4 version and variant bits on 16 random bytes.
  const bytes = Crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function randomReconnectToken(): string {
  const bytes = Crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function persistLatestIdentity(code: string, identity: RoomIdentity): Promise<void> {
  if (Platform.OS === "web") return Promise.resolve();
  pendingWrite = pendingWrite
    .then(() => AsyncStorage.setItem(ROOM_IDENTITY_KEY, JSON.stringify({ code, ...identity })))
    // Remove the legacy cross-room ID once a device upgrades to room-scoped IDs.
    .then(() => AsyncStorage.removeItem(LEGACY_KEY))
    .catch(() => {});
  return pendingWrite;
}

// Each room gets its own public memberId and a separate private reconnectToken
// that the server never broadcasts to other members. Keeping identities
// room-scoped prevents linking participation across rooms; native persists
// only the most recent room's credential so the device can reclaim its slot
// after the OS kills the app in the background. On the web, credentials live
// in memory per page load so two tabs remain distinct people.
export async function getRoomIdentity(rawCode: string): Promise<RoomIdentity> {
  const code = rawCode.toUpperCase();
  const cached = identities.get(code);
  if (cached) {
    // Refresh the persisted latest-room entry when switching back to a room
    // still in memory (e.g. A -> B -> A) so an OS kill can still reclaim it.
    await persistLatestIdentity(code, cached);
    return cached;
  }

  if (Platform.OS !== "web") {
    try {
      await pendingWrite;
      const stored = JSON.parse((await AsyncStorage.getItem(ROOM_IDENTITY_KEY)) ?? "null");
      if (
        stored?.code === code &&
        typeof stored.memberId === "string" &&
        stored.memberId.length > 0 &&
        typeof stored.reconnectToken === "string" &&
        stored.reconnectToken.length >= 16
      ) {
        const identity = { memberId: stored.memberId, reconnectToken: stored.reconnectToken };
        identities.set(code, identity);
        return identity;
      }
    } catch {
      /* Generate a fresh room credential if storage cannot be read. */
    }
  }

  const fresh: RoomIdentity = {
    memberId: randomUuid(),
    reconnectToken: randomReconnectToken(),
  };
  identities.set(code, fresh);
  await persistLatestIdentity(code, fresh);
  return fresh;
}

export function clearRoomIdentity(rawCode?: string) {
  if (!rawCode) return;
  const code = rawCode.toUpperCase();
  identities.delete(code);
  if (Platform.OS !== "web") {
    pendingWrite = pendingWrite
      .then(() => AsyncStorage.getItem(ROOM_IDENTITY_KEY))
      .then((raw) => {
        const stored = JSON.parse(raw ?? "null");
        if (stored?.code === code) return AsyncStorage.removeItem(ROOM_IDENTITY_KEY);
      })
      .catch(() => {});
  }
}
