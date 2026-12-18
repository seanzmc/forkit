import { extractRoomCodeFromUrlPath } from "@/shared/room-code";

// Every link that opens the app passes through here. Invite links
// (https://<host>/join#CODE, https://<host>/join/CODE, or forkit://join/CODE)
// open the shared swipe deck.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const room = extractRoomCodeFromUrlPath(path);
  return room ? `/swipe/${room}` : "/";
}
