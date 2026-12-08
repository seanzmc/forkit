import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { fetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";
import {
  enqueuePendingLeave,
  flushPendingLeaveQueue,
  parsePendingLeaves,
  type PendingLeave,
} from "./pending-leaves-logic";
import { getApiUrl } from "./query-client";

const PENDING_LEAVES_KEY = "forkit_pending_leaves";
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let queue: PendingLeave[] = [];
let hydrated = Platform.OS === "web";
let hydratePromise: Promise<void> | null = null;
let flushPromise: Promise<void> | null = null;
let flushRequested = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function setQueue(next: PendingLeave[]) {
  queue = next;
  notify();
}

async function persistQueue(next: PendingLeave[]): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    if (next.length === 0) {
      await SecureStore.deleteItemAsync(PENDING_LEAVES_KEY, SECURE_STORE_OPTIONS);
    } else {
      await SecureStore.setItemAsync(
        PENDING_LEAVES_KEY,
        JSON.stringify(next),
        SECURE_STORE_OPTIONS
      );
    }
  } catch {
    /* Best-effort persistence; in-memory queue stays active until next flush. */
  }
}

async function ensureHydrated(): Promise<void> {
  if (hydrated) return;
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const raw = await SecureStore.getItemAsync(PENDING_LEAVES_KEY, SECURE_STORE_OPTIONS);
        const parsed = parsePendingLeaves(raw, Date.now());
        let merged = parsed;
        for (const item of queue) {
          merged = enqueuePendingLeave(merged, item, item.queuedAt);
        }
        setQueue(merged);
        if (raw && merged.length === 0) {
          await SecureStore.deleteItemAsync(PENDING_LEAVES_KEY, SECURE_STORE_OPTIONS).catch(() => {});
        }
      } catch {
        /* Keep any in-memory queue items if SecureStore cannot be read. */
      } finally {
        hydrated = true;
      }
    })();
  }
  await hydratePromise;
}

async function deliverLeave(entry: PendingLeave): Promise<number | null> {
  try {
    const url = new URL(
      `/api/sessions/${encodeURIComponent(entry.code)}/leave`,
      getApiUrl()
    ).toString();
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: entry.memberId, reconnectToken: entry.reconnectToken }),
    });
    return res.status;
  } catch {
    return null;
  }
}

function mergeAfterFlush(
  snapshot: PendingLeave[],
  remaining: PendingLeave[],
  current: PendingLeave[]
): PendingLeave[] {
  const snapshotTime = new Map(
    snapshot.map((entry) => [`${entry.code}:${entry.memberId}`, entry.queuedAt])
  );
  let merged = remaining;
  for (const entry of current) {
    const prevTime = snapshotTime.get(`${entry.code}:${entry.memberId}`);
    if (prevTime === undefined || entry.queuedAt > prevTime) {
      merged = enqueuePendingLeave(merged, entry, entry.queuedAt);
    }
  }
  return merged;
}

/**
 * Loads persisted offline leave entries on launch and flushes any unexpired ones.
 */
export async function hydratePendingLeaves(): Promise<void> {
  await ensureHydrated();
  if (queue.length > 0) {
    await flushPendingLeaves();
  }
}

/**
 * Queues an offline Leave group request in protected storage and immediately
 * attempts delivery once back online.
 */
export async function queuePendingLeave(item: {
  code: string;
  memberId: string;
  reconnectToken: string;
}): Promise<void> {
  setQueue(enqueuePendingLeave(queue, item, Date.now()));
  await ensureHydrated();
  const next = enqueuePendingLeave(queue, item, Date.now());
  setQueue(next);
  await persistQueue(next);
  void flushPendingLeaves();
}

/**
 * Retries queued offline leaves via `POST /api/sessions/:code/leave` until
 * acknowledged, rejected as invalid/missing, or expired after 65 minutes.
 */
export function flushPendingLeaves(): Promise<void> {
  if (flushPromise) {
    flushRequested = true;
    return flushPromise;
  }
  flushPromise = (async () => {
    try {
      do {
        flushRequested = false;
        await ensureHydrated();
        const snapshot = queue;
        if (snapshot.length === 0) continue;
        const remaining = await flushPendingLeaveQueue(snapshot, Date.now(), deliverLeave);
        const merged = mergeAfterFlush(snapshot, remaining, queue);
        setQueue(merged);
        await persistQueue(merged);
      } while (flushRequested && queue.length > 0);
    } finally {
      flushPromise = null;
    }
  })();
  return flushPromise;
}

export function usePendingLeaveCount(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => queue.length,
    () => 0
  );
}
