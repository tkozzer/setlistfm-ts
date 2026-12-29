/**
 * @file getArtistSetlists.ts
 * @description Retrieves setlists for an artist by their MusicBrainz MBID.
 * @author tkozzer
 * @module artists
 */

import type { MBID } from "@shared/types";
import type { HttpClient } from "@utils/http";

import type { GetArtistSetlistsParams, Setlists } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";

import { ArtistMbidParamSchema, GetArtistSetlistsParamsSchema } from "./validation";

/**
 * Retrieves setlists for an artist by their MusicBrainz MBID (`GET /1.0/artist/{mbid}/setlists`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {MBID} mbid - MusicBrainz MBID of the artist.
 * @param {GetArtistSetlistsParams} [params] - Optional pagination parameters.
 * @returns {Promise<Setlists>} A promise that resolves to the paginated setlists response.
 * @throws {ValidationError} If the MBID or parameters are invalid.
 * @throws {NotFoundError} If the artist with the given MBID is not found.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getArtistSetlists(
  httpClient: HttpClient,
  mbid: MBID,
  params: GetArtistSetlistsParams = {},
): Promise<Setlists> {
  const validatedMbid = validateWithSchema(ArtistMbidParamSchema, mbid, "artist MBID");
  const validatedParams = validateWithSchema(
    GetArtistSetlistsParamsSchema,
    params,
    "pagination parameters",
  );
  const endpoint = `/artist/${encodeURIComponent(validatedMbid)}/setlists`;

  try {
    return await httpClient.get<Setlists>(endpoint, validatedParams);
  } catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve artist setlists");
  }
}
