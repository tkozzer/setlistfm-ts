/**
 * @file searchVenues.ts
 * @description Search for venues by name, city, country, state, or state code.
 * @author tkozzer
 * @module venues
 */

import type { HttpClient } from "@utils/http";

import type { SearchVenuesParams, Venues } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { SearchVenuesParamsSchema } from "./validation";

/**
 * Search for venues by name, city, country, state, or state code (`GET /1.0/search/venues`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {SearchVenuesParams} [params] - Optional search parameters object.
 * @returns {Promise<Venues>} A promise that resolves to the paginated venues search results.
 * @throws {ValidationError} If the search parameters are invalid.
 * @throws {NotFoundError} If no venues are found matching the criteria.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function searchVenues(
  httpClient: HttpClient,
  params: SearchVenuesParams = {},
): Promise<Venues> {
  const validatedParams = validateWithSchema(SearchVenuesParamsSchema, params, "search parameters");
  const endpoint = "/search/venues";

  try {
    return await httpClient.get<Venues>(endpoint, validatedParams);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to search venues");
  }
}
