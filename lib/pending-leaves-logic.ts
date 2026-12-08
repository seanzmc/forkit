export const PENDING_LEAVE_TTL_MS = 65 * 60 * 1000;
export const MAX_PENDING_LEAVES = 8;

export interface PendingLeave {
  code: string;
  memberId: string;
  reconnectToken: string;
  queuedAt: number;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function pruneAndDedupe(entries: PendingLeave[], now: number): PendingLeave[] {
  const deduped = new Map<string, PendingLeave>();
  for (const entry of entries) {
    if (now - entry.queuedAt >= PENDING_LEAVE_TTL_MS) continue;
    const key = `${entry.code}:${entry.memberId}`;
    deduped.delete(key);
    deduped.set(key, entry);
  }
  const list = [...deduped.values()];
  return list.length > MAX_PENDING_LEAVES ? list.slice(-MAX_PENDING_LEAVES) : list;
}

export function parsePendingLeaves(
  raw: string | null | undefined,
  now: number
): PendingLeave[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const valid: PendingLeave[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Record<string, unknown>;
    if (
      !isNonEmptyString(candidate.code) ||
      !isNonEmptyString(candidate.memberId) ||
      !isNonEmptyString(candidate.reconnectToken) ||
      typeof candidate.queuedAt !== "number" ||
      !Number.isFinite(candidate.queuedAt)
    ) {
      continue;
    }
    valid.push({
      code: candidate.code.trim().toUpperCase(),
      memberId: candidate.memberId,
      reconnectToken: candidate.reconnectToken,
      queuedAt: candidate.queuedAt,
    });
  }
  return pruneAndDedupe(valid, now);
}

export function enqueuePendingLeave(
  queue: PendingLeave[],
  item: Omit<PendingLeave, "queuedAt">,
  now: number
): PendingLeave[] {
  const code = item.code.trim().toUpperCase();
  const pruned = pruneAndDedupe(queue, now);
  if (!code || !item.memberId || !item.reconnectToken) return pruned;
  return pruneAndDedupe(
    [
      ...pruned,
      {
        code,
        memberId: item.memberId,
        reconnectToken: item.reconnectToken,
        queuedAt: now,
      },
    ],
    now
  );
}

export function isTerminalLeaveStatus(status: number): boolean {
  return status === 200 || status === 400 || status === 403 || status === 404;
}

export async function flushPendingLeaveQueue(
  queue: PendingLeave[],
  now: number,
  deliver: (entry: PendingLeave) => Promise<number | null>
): Promise<PendingLeave[]> {
  const active = pruneAndDedupe(queue, now);
  const remaining: PendingLeave[] = [];
  for (const entry of active) {
    let status: number | null;
    try {
      status = await deliver(entry);
    } catch {
      status = null;
    }
    if (status !== null && isTerminalLeaveStatus(status)) {
      continue;
    }
    remaining.push(entry);
  }
  return remaining;
}
