/**
 * @file searchCities.ts
 * @description Search for cities by name, country, state, or state code.
 * @author tkozzer
 * @module cities
 */

import type { HttpClient } from "@utils/http";

import type { Cities, SearchCitiesParams } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { SearchCitiesParamsSchema } from "./validation";

/**
 * Search for cities by name, country, state, or state code (`GET /1.0/search/cities`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {SearchCitiesParams} [params] - Optional search parameters object.
 * @returns {Promise<Cities>} A promise that resolves to the paginated cities search results.
 * @throws {ValidationError} If the search parameters are invalid.
 * @throws {NotFoundError} If no cities are found matching the criteria.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function searchCities(
  httpClient: HttpClient,
  params: SearchCitiesParams = {},
): Promise<Cities> {
  const validatedParams = validateWithSchema(SearchCitiesParamsSchema, params, "search parameters");
  const endpoint = "/search/cities";

  try {
    return await httpClient.get<Cities>(endpoint, validatedParams);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to search cities");
  }
}
