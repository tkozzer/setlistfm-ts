/**
 * @file types.ts
 * @description TypeScript type definitions for venues from the setlist.fm API.
 * @author tkozzer
 * @module venues
 */

import type { PaginationMetadata, PaginationParams, Venue } from "@shared/types";

export type { Venue };

/**
 * Represents a paginated result consisting of a list of venues.
 */
export type Venues = PaginationMetadata & {
  /** Result list of venues */
  venue: Venue[];
};

/**
 * Query parameters for searching venues via `GET /1.0/search/venues`.
 */
export type SearchVenuesParams = PaginationParams & {
  /** The city's geoId */
  cityId?: string;
  /** Name of the city where the venue is located */
  cityName?: string;
  /** The city's country (ISO 3166-1 alpha-2 code) */
  country?: string;
  /** Name of the venue */
  name?: string;
  /** The city's state */
  state?: string;
  /** The city's state code */
  stateCode?: string;
};

/**
 * Query parameters for getting setlists by venue via `GET /1.0/venue/{venueId}/setlists`.
 */
export type GetVenueSetlistsParams = PaginationParams;
