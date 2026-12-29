/**
 * @file getVenueSetlists.ts
 * @description Retrieves setlists for a venue by its unique venue ID.
 * @author tkozzer
 * @module venues
 */

import type { Setlists } from "@endpoints/setlists/types";
import type { HttpClient } from "@utils/http";

import type { GetVenueSetlistsParams } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { GetVenueSetlistsParamsSchema, VenueIdParamSchema } from "./validation";

/**
 * Retrieves setlists for a venue by its unique venue ID (`GET /1.0/venue/{venueId}/setlists`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {string} venueId - The venue's unique identifier.
 * @param {GetVenueSetlistsParams} [params] - Optional pagination parameters.
 * @returns {Promise<Setlists>} A promise that resolves to the paginated setlists response.
 * @throws {ValidationError} If the venueId or parameters are invalid.
 * @throws {NotFoundError} If the venue with the given venueId is not found.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getVenueSetlists(
  httpClient: HttpClient,
  venueId: string,
  params: GetVenueSetlistsParams = {},
): Promise<Setlists> {
  const validatedVenueId = validateWithSchema(VenueIdParamSchema, venueId, "venue ID");
  const validatedParams = validateWithSchema(
    GetVenueSetlistsParamsSchema,
    params,
    "pagination parameters",
  );
  const endpoint = `/venue/${encodeURIComponent(validatedVenueId)}/setlists`;

  try {
    return await httpClient.get<Setlists>(endpoint, validatedParams);
  } catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve venue setlists");
  }
}
