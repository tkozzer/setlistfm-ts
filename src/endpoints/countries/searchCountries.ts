/**
 * @file searchCountries.ts
 * @description Get a complete list of all supported countries.
 * @author tkozzer
 * @module countries
 */

import type { HttpClient } from "@utils/http";

import type { Countries, SearchCountriesParams } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { SearchCountriesParamsSchema } from "./validation";

/**
 * Get a complete list of all supported countries (`GET /1.0/search/countries`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {SearchCountriesParams} [params] - Empty parameters object (no query params accepted).
 * @returns {Promise<Countries>} A promise that resolves to the paginated countries results.
 * @throws {ValidationError} If unexpected parameters are passed.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function searchCountries(
  httpClient: HttpClient,
  params: SearchCountriesParams = {},
): Promise<Countries> {
  const validatedParams = validateWithSchema(
    SearchCountriesParamsSchema,
    params,
    "search parameters",
  );
  const endpoint = "/search/countries";

  try {
    return await httpClient.get<Countries>(endpoint, validatedParams);
  } catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to search countries");
  }
}
