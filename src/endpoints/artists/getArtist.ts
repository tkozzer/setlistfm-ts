/**
 * @file getArtist.ts
 * @description Retrieves an artist by their MusicBrainz MBID.
 * @author tkozzer
 * @module artists
 */

import type { Artist, MBID } from "@shared/types";
import type { HttpClient } from "@utils/http";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";

import { ArtistMbidParamSchema } from "./validation";

/**
 * Retrieves an artist for a given MusicBrainz MBID (`GET /1.0/artist/{mbid}`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {MBID} mbid - MusicBrainz MBID of the artist.
 * @returns {Promise<Artist>} A promise that resolves to the artist object.
 * @throws {ValidationError} If the MBID is invalid or missing.
 * @throws {NotFoundError} If the artist with the given MBID is not found.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getArtist(httpClient: HttpClient, mbid: MBID): Promise<Artist> {
  const validatedMbid = validateWithSchema(ArtistMbidParamSchema, mbid, "artist MBID");
  const endpoint = `/artist/${encodeURIComponent(validatedMbid)}`;

  try {
    return await httpClient.get<Artist>(endpoint);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve artist");
  }
}
