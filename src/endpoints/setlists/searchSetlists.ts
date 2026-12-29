/**
 * @file searchSetlists.ts
 * @description Searches for setlists using various criteria.
 * @author tkozzer
 * @module setlists
 */

import type { HttpClient } from "@utils/http";

import type { SearchSetlistsParams, Setlists } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { SearchSetlistsParamsSchema, SetlistsSchema } from "./validation";

/**
 * Searches for setlists using filters such as artist, city, country, date, venue, or year (`GET /1.0/search/setlists`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {SearchSetlistsParams} params - Search parameters (at least one filter required).
 * @returns {Promise<Setlists>} A promise that resolves to the validated paginated setlists response.
 * @throws {ValidationError} If the search parameters or response are invalid.
 * @throws {NotFoundError} If no setlists match the criteria.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function searchSetlists(
  httpClient: HttpClient,
  params: SearchSetlistsParams,
): Promise<Setlists> {
  const validatedParams = validateWithSchema(
    SearchSetlistsParamsSchema,
    params,
    "search parameters",
  );
  const endpoint = "/search/setlists";

  try {
    const response = await httpClient.get<Setlists>(endpoint, validatedParams);
    return validateWithSchema(SetlistsSchema, response, "setlists search response");
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to search setlists");
  }
}
