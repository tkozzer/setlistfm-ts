/**
 * @file getVenue.ts
 * @description Retrieves a venue by its unique venue ID.
 * @author tkozzer
 * @module venues
 */

import type { HttpClient } from "@utils/http";

import type { Venue } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { VenueIdParamSchema } from "./validation";

/**
 * Retrieves a venue by its unique venue ID (`GET /1.0/venue/{venueId}`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {string} venueId - The venue's unique identifier.
 * @returns {Promise<Venue>} A promise that resolves to the venue object.
 * @throws {ValidationError} If the venueId is invalid or missing.
 * @throws {NotFoundError} If the venue with the given venueId is not found.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getVenue(httpClient: HttpClient, venueId: string): Promise<Venue> {
  const validatedVenueId = validateWithSchema(VenueIdParamSchema, venueId, "venue ID");
  const endpoint = `/venue/${encodeURIComponent(validatedVenueId)}`;

  try {
    return await httpClient.get<Venue>(endpoint);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve venue");
  }
}
