import type { SampleReason } from "./food-data";

const EXAMPLE_NOTICE =
  "These are example places to try the app. They have no address, phone or directions.";

/**
 * Formats the explanation shown when a Dine Out room uses sample restaurants.
 * Unknown or omitted reasons never ask for location permissions.
 */
export function sampleRoomNoticeText(reason?: SampleReason, isHost?: boolean): string {
  if (reason === "busy") {
    return `Restaurants are busy right now — try again in a minute. ${EXAMPLE_NOTICE}`;
  }
  if (reason === "lookup-failed") {
    return `We couldn't look up restaurants just now. ${EXAMPLE_NOTICE} Try Dine Out again in a little while.`;
  }
  if (reason === "no-restaurants") {
    const why = isHost
      ? "No open restaurants were found near you"
      : "No open restaurants were found near the host";
    return `${why}. ${EXAMPLE_NOTICE} Try a larger distance in Dine Out for more places.`;
  }
  if (reason === "no-location") {
    const why = isHost
      ? "Your location was unavailable"
      : "The host’s location was unavailable";
    return `${why}. ${EXAMPLE_NOTICE} Allow location in Dine Out to see places nearby.`;
  }
  return `This room couldn't find real restaurants nearby. ${EXAMPLE_NOTICE} Try Dine Out again in a little while.`;
}
