/**
 * @file userActivity.ts
 * @description Example demonstrating user attended and edited setlist endpoints.
 * @author tkozzer
 * @module examples/users
 */

import { pathToFileURL } from "node:url";
import { createSetlistFMClient, extractPaginationInfo, NotFoundError } from "setlistfm-ts";

async function userActivityExample(): Promise<void> {
  const client = createSetlistFMClient({
    apiKey: process.env.SETLISTFM_API_KEY!,
    userAgent: "setlistfm-ts-examples/1.0 (https://github.com/tkozzer/setlistfm-ts)",
  });

  const userId = process.env.SETLISTFM_EXAMPLE_USER ?? "concertfan";

  console.log(`=== User Activity Example (${userId}) ===\n`);

  try {
    // 1. Fetch setlists attended by the user (page 1)
    const attended = await client.getUserAttended(userId, 1);
    const attendedPage = extractPaginationInfo(attended);

    console.log(
      `Attended setlists: ${attendedPage.totalItems} total (page ${attendedPage.currentPage}/${attendedPage.totalPages})`,
    );
    for (const setlist of attended.setlist.slice(0, 5)) {
      const city = setlist.venue.city?.name ?? "Unknown city";
      console.log(
        `  - ${setlist.eventDate}: ${setlist.artist.name} @ ${setlist.venue.name} (${city})`,
      );
    }
  } catch (error: unknown) {
    if (error instanceof NotFoundError) {
      console.log(`No attended setlists found for user "${userId}".`);
    } else {
      throw error;
    }
  }

  try {
    // 2. Fetch setlists edited by the user (page 1)
    const edited = await client.getUserEdited(userId, 1);
    const editedPage = extractPaginationInfo(edited);

    console.log(
      `\nEdited setlists: ${editedPage.totalItems} total (page ${editedPage.currentPage}/${editedPage.totalPages})`,
    );
    for (const setlist of edited.setlist.slice(0, 5)) {
      console.log(`  - ${setlist.eventDate}: ${setlist.artist.name} @ ${setlist.venue.name}`);
    }
  } catch (error: unknown) {
    if (error instanceof NotFoundError) {
      console.log(`No edited setlists found for user "${userId}".`);
    } else {
      throw error;
    }
  }

  // Note: client.getUser(userId) is also available for legacy compatibility,
  // but GET /1.0/user/{userId} is deprecated upstream and always returns HTTP 200.
  const rateLimit = client.getRateLimitStatus();
  console.log(
    `\nRate limit status: ${rateLimit.requestsThisSecond}/${rateLimit.secondLimit} this second, ${rateLimit.requestsThisDay}/${rateLimit.dayLimit} today`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void userActivityExample();
}
