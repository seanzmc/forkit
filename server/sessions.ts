import { timingSafeEqual } from "node:crypto";
import { WebSocket } from "ws";
import type { Deck, Dish, Meal, SampleReason, SessionMode } from "../lib/food-data";
import { checkForMatch } from "./matching";
import type { RoundSearch } from "./places";
import { sendMatchPush, type PushTarget } from "./push";

// How long a member whose socket closed (app backgrounded, killed, or lost
// signal) stays in the room as "away": their swipes still count and they still
// count toward the majority, so a quick trip to another app can neither close
// the room nor let the others decide without them. Leaving on purpose drops
// them at once.
export const AWAY_GRACE_MS = 15 * 60_000;
// Rooms nobody has touched for this long are swept, matched ones included (a
// matched room stays so members coming back to the app still see the result).
export const IDLE_SESSION_MS = 60 * 60_000;

export interface SessionMember {
  id: string;
  name: string;
  ws: WebSocket;
  supportsSwipeCounts: boolean;
  swipes: Record<string, "like" | "pass">;
  // Unbroadcast secret bound to this member on join; required to reclaim
  // this member slot on reconnect. Absent for legacy pre-1.0.7 clients.
  reconnectToken?: string;
  // Set while the member's socket is closed; drops them when it fires.
  awayTimer?: ReturnType<typeof setTimeout>;
}

export function isValidReconnectToken(value: unknown): value is string {
  return typeof value === "string" && value.length >= 16 && value.length <= 128;
}

export function reconnectTokensMatch(expected: string, actual: unknown): boolean {
  if (!isValidReconnectToken(actual)) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface Session {
  code: string;
  hostId: string;
  members: Map<string, SessionMember>;
  dishes: Dish[];
  status: "lobby" | "swiping" | "matched";
  mode: SessionMode;
  meal?: Meal;
  // Dine-out only: one card per place (its dishes flipped through on it) or
  // one per dish. Cook-in is always one card per recipe.
  deck?: Deck;
  radius?: number;
  // Set when a dine-out room fell back to the made-up DISHES restaurants:
  // the host sent no location, or Places found nothing (or failed).
  sample?: SampleReason;
  matchedRestaurant?: string;
  matchedDish?: Dish;
  createdAt: number;
  // Last message or join from anyone, for the idle sweep.
  lastActive: number;
  // Expo push tokens by member id. Kept when a member disconnects (away),
  // since members who backgrounded the app are who match notifications are
  // for; removed when a member explicitly leaves the group.
  pushTokens: Map<string, PushTarget>;
  // Starts at 1; a room where everyone swiped through without a match can
  // ask for another round with fresh places (or the same deck reshuffled).
  round: number;
  // Whether this round's deck is the last one's reshuffled, because there
  // were no new places (or it's cook-in, or sample restaurants).
  repeat?: boolean;
  // Set while the next round's places are being fetched.
  refreshing?: boolean;
  // Where a real dine-out room searched, for the next round's search.
  search?: RoundSearch;
  // Place ids and lowercased names already dealt in this room, so a new
  // round doesn't deal them again.
  seenPlaces: Set<string>;
}

export const sessions = new Map<string, Session>();

export function generateCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  "$": "s",
  "!": "i",
};

// Whole-word matches avoid false positives on ordinary names like Cassandra,
// Dickens, Scunthorpe, or Shiloh.
const BLOCKED_WORDS = new Set([
  "ass",
  "asses",
  "asshole",
  "assholes",
  "bastard",
  "bastards",
  "bitch",
  "bitches",
  "cock",
  "cocks",
  "cum",
  "cunt",
  "cunts",
  "dick",
  "dicks",
  "dildo",
  "dyke",
  "fag",
  "fags",
  "faggot",
  "faggots",
  "fuck",
  "fucked",
  "fucker",
  "fuckers",
  "fucking",
  "fucks",
  "jizz",
  "kike",
  "motherfucker",
  "nazi",
  "nazis",
  "nigga",
  "niggas",
  "nigger",
  "niggers",
  "piss",
  "porn",
  "pussy",
  "rape",
  "rapist",
  "retard",
  "retarded",
  "shit",
  "shits",
  "shitty",
  "slut",
  "sluts",
  "spic",
  "tits",
  "titty",
  "tranny",
  "twat",
  "whore",
  "whores",
]);

// Severe unambiguous roots checked on the stripped letters-only form so
// spacing or punctuation bypasses (e.g. "f.u.c.k", "a$$hole") are caught.
const BLOCKED_ROOTS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "nigger",
  "nigga",
  "faggot",
  "kike",
  "wetback",
  "tranny",
  "hitler",
  "rapist",
  "pedophile",
  "blowjob",
  "handjob",
  "jackoff",
];

function normalizeForFilter(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[013457@$!]/g, (ch) => LEET_MAP[ch] ?? ch);
}

export function containsProfanity(name: string): boolean {
  const normalized = normalizeForFilter(name);
  const words = normalized.split(/[^a-z]+/).filter(Boolean);
  for (const word of words) {
    const collapsed = word.replace(/(.)\1{2,}/g, "$1$1");
    const deduped = word.replace(/(.)\1+/g, "$1");
    if (BLOCKED_WORDS.has(word) || BLOCKED_WORDS.has(collapsed) || BLOCKED_WORDS.has(deduped)) {
      return true;
    }
  }
  const lettersOnly = words.join("");
  const collapsedLetters = lettersOnly.replace(/(.)\1{2,}/g, "$1$1");
  const dedupedLetters = lettersOnly.replace(/(.)\1+/g, "$1");
  return BLOCKED_ROOTS.some(
    (root) =>
      lettersOnly.includes(root) ||
      collapsedLetters.includes(root) ||
      dedupedLetters.includes(root)
  );
}

export function cleanMemberName(name: unknown): string {
  if (typeof name !== "string") return "Guest";
  const cleaned = name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24);
  if (!cleaned || containsProfanity(cleaned)) return "Guest";
  return cleaned;
}

export function getSessionState(session: Session) {
  return {
    code: session.code,
    hostId: session.hostId,
    status: session.status,
    mode: session.mode,
    meal: session.meal,
    deck: session.deck,
    radius: session.radius,
    sample: session.sample,
    round: session.round,
    repeat: session.repeat,
    members: Array.from(session.members.values()).map((m) => ({
      id: m.id,
      name: m.name,
      // Lets a client that reconnects, or missed swipe_updates while its
      // socket was down, resync everyone's progress.
      swiped: Object.keys(m.swipes).length,
      away: !!m.awayTimer,
    })),
    matchedRestaurant: session.matchedRestaurant,
    matchedDish: session.matchedDish,
  };
}

export function rememberPlaces(session: Session) {
  for (const d of session.dishes) {
    if (d.placeId) session.seenPlaces.add(d.placeId);
    session.seenPlaces.add(d.restaurant.trim().toLowerCase());
  }
}

export function broadcastToSession(session: Session, message: object, excludeId?: string) {
  const payload = JSON.stringify(message);
  session.members.forEach((member) => {
    if (member.id !== excludeId && member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(payload);
    }
  });
}

export function broadcastSwipeCount(session: Session, member: SessionMember, decreased = false) {
  const progress = JSON.stringify({
    type: "swipe_update",
    memberId: member.id,
    swiped: Object.keys(member.swipes).length,
  });
  let snapshot: string | undefined;
  for (const peer of session.members.values()) {
    if (peer === member || peer.ws.readyState !== WebSocket.OPEN) continue;
    // Build 9 increments on swipe_update. For an undo it can already read
    // absolute counts from the same public snapshot it uses on a rejoin.
    if (decreased && !peer.supportsSwipeCounts) {
      snapshot ??= JSON.stringify({ type: "member_joined", session: getSessionState(session) });
      peer.ws.send(snapshot);
    } else {
      peer.ws.send(progress);
    }
  }
}

export function announceMatch(session: Session) {
  // No excludeId, so this already reaches the member who triggered it
  broadcastToSession(session, {
    type: "match",
    session: getSessionState(session),
    dish: session.matchedDish,
  });
  // Everyone with a token, including connected members: the app hides the
  // banner in the foreground, and a backgrounded phone's socket can look open
  // for a while after iOS suspends it.
  void sendMatchPush(
    session.pushTokens.values(),
    session.code,
    session.matchedDish!,
    session.meal,
    session.sample
  );
}

export function cleanupStaleSessions() {
  const now = Date.now();
  sessions.forEach((session, code) => {
    if (now - session.lastActive > IDLE_SESSION_MS) {
      session.members.forEach((m) => clearTimeout(m.awayTimer));
      sessions.delete(code);
    }
  });
}

// Hosting only matters in the lobby (only the host can start), so it moves
// to a connected member when the host goes away or leaves there. Once the
// game is on, the host's lobby socket closing just before their swipe screen
// rejoins would otherwise hand the role to someone else.
export function passHostIfAway(session: Session) {
  if (session.status !== "lobby") return;
  const host = session.members.get(session.hostId);
  if (host && !host.awayTimer) return;
  const next = [...session.members.values()].find((m) => !m.awayTimer);
  if (next) session.hostId = next.id;
}

// Takes a member out of the room for good: they left on purpose, or stayed
// away too long. An empty room closes, unless it matched: members coming back
// to it still get the result, until the idle sweep.
export function removeMember(session: Session, memberId: string) {
  const member = session.members.get(memberId);
  if (!member) return;
  clearTimeout(member.awayTimer);
  session.members.delete(memberId);

  if (session.members.size === 0) {
    if (session.status !== "matched") sessions.delete(session.code);
    return;
  }

  passHostIfAway(session);
  broadcastToSession(session, {
    type: "member_left",
    memberId,
    session: getSessionState(session),
  });
  // One fewer member lowers the majority, so the likes already in may now
  // be enough.
  if (session.status === "swiping" && !session.refreshing && checkForMatch(session)) {
    announceMatch(session);
  }
}
