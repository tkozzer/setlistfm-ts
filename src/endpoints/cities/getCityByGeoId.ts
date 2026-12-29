/**
 * @file getCityByGeoId.ts
 * @description Retrieves a city by its unique GeoNames geoId.
 * @author tkozzer
 * @module cities
 */

import type { HttpClient } from "@utils/http";

import type { City } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { CityGeoIdParamSchema } from "./validation";

/**
 * Retrieves a city by its unique GeoNames geoId (`GET /1.0/city/{geoId}`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {string} geoId - The city's GeoNames geoId.
 * @returns {Promise<City>} A promise that resolves to the city object.
 * @throws {ValidationError} If the geoId is invalid or missing.
 * @throws {NotFoundError} If the city with the given geoId is not found.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getCityByGeoId(httpClient: HttpClient, geoId: string): Promise<City> {
  const validatedGeoId = validateWithSchema(CityGeoIdParamSchema, geoId, "city geoId");
  const endpoint = `/city/${encodeURIComponent(validatedGeoId)}`;

  try {
    return await httpClient.get<City>(endpoint);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve city");
  }
}
