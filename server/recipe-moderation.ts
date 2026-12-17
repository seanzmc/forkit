import { createHash } from "node:crypto";
import { chmodSync, lstatSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Dish } from "../lib/food-data";
import { MAX_RECIPE_BLOCKS, REPORT_REASONS } from "../shared/recipe-safety";

export const REPORT_TTL = 30 * 24 * 60 * 60_000;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// Never use the current host as the author. Hosting can change mid-vote.
export function publisherKey(secret: unknown) {
  return typeof secret === "string" && /^[0-9a-f]{64}$/.test(secret) ? digest(secret) : undefined;
}

// Share only a one-way block key with an authenticated member who asks to
// block. Each join carries hashes salted by room code, never the block keys.
export function blockKey(author: string) {
  return digest("block:" + author);
}

export function blocksPublisher(blocks: unknown, code: string, author: string) {
  if (blocks === undefined) return false;
  if (!Array.isArray(blocks) || blocks.length > MAX_RECIPE_BLOCKS ||
      !blocks.every(key => typeof key === "string" && /^[0-9a-f]{64}$/.test(key))) return true;
  return blocks.includes(digest(code + ":" + blockKey(author)));
}

// Check the actual outgoing text, including each ingredient and instruction.
// Do not apply this to private imports or send them to a filtering provider.
export function unsafeRecipe(dish: Dish) {
  if (!dish.notes) return false;
  const fields = [dish.name, ...dish.notes.ingredients, ...dish.notes.steps];
  const text = fields.join(" ").normalize("NFKD").toLowerCase()
    .replace(/[\p{M}\p{Cf}]/gu, "");
  if (/https?:|www\.|\S@[^\s@]+\.|(?:\d[ ().+-]*){10}/u.test(text)) return true;
  const substitutions: Record<string, string> = {
    "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s",
  };
  const words = text.replace(/[013457@$]/g, c => substitutions[c])
    .replace(/[^a-z]+/g, " ");
  const compact = words.replaceAll(" ", "");
  return /\b(?:fuck\w*|shit\w*|bitch\w*|cunt|nigg(?:a|er)s?|faggots?|rap(?:e|ing)|porn\w*|nudes?|kys)\b/.test(words)
    || /killyourself|killmyself|iwillkillyou|godieslowly|sendnudes|childporn|fuckyou|gofuckyourself|suckmydick|heilhitler/.test(compact);
}

export class RecipeModeration {
  private readonly db: DatabaseSync;
  constructor(file: string) {
    if (!isAbsolute(file)) throw new Error("Use an absolute private database path.");
    const existing = lstatSync(file, { throwIfNoEntry: false });
    if (existing && !existing.isFile()) throw new Error("Use a regular database file.");
    const parent = realpathSync(dirname(file)) + sep;
    if (parent.startsWith(realpathSync(".") + sep)) throw new Error("Keep the private database outside the app.");
    if (process.env.RAILWAY_SERVICE_ID && (!process.env.RAILWAY_VOLUME_MOUNT_PATH ||
        !parent.startsWith(realpathSync(process.env.RAILWAY_VOLUME_MOUNT_PATH) + sep)))
      throw new Error("A private Railway volume is required.");
    this.db = new DatabaseSync(file);
    chmodSync(file, 0o600);
    this.db.exec(`
      PRAGMA busy_timeout=1000;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created INTEGER NOT NULL, author TEXT NOT NULL,
        reason TEXT NOT NULL, recipe TEXT NOT NULL,
        UNIQUE(author, recipe, reason)
      );
      CREATE TABLE IF NOT EXISTS bans (
        id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL UNIQUE
      );
    `);
    this.purge();
  }

  purge(now = Date.now()) {
    // Sweep a minute early so the timer interval does not extend retention.
    this.db.prepare("DELETE FROM reports WHERE created <= ?").run(now - REPORT_TTL + 60_000);
  }

  banned(author: string) {
    return !!this.db.prepare("SELECT 1 FROM bans WHERE author = ?").get(author);
  }

  report(author: string, dish: Dish, reason: unknown) {
    if (!dish.notes || !REPORT_REASONS.some(value => value === reason)) return false;
    const { name, servings, notes } = dish;
    // No room IDs, votes, IPs, reporter identities, credentials or client-supplied text.
    this.db.prepare("INSERT OR IGNORE INTO reports(created, author, reason, recipe) VALUES(?, ?, ?, ?)")
      .run(Date.now(), author, String(reason), JSON.stringify({ name, servings, notes }));
    return true;
  }

  close() { this.db.close(); }
}
