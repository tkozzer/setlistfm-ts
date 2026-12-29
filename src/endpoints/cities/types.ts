/**
 * @file types.ts
 * @description TypeScript type definitions for cities endpoints from the setlist.fm API.
 * @author tkozzer
 * @module cities
 */

import type { City, Coords, Country, PaginationMetadata, PaginationParams } from "@shared/types";

export type { City, Coords, Country };

/**
 * Represents a paginated result consisting of a list of cities.
 */
export type Cities = PaginationMetadata & {
  /** Result list of cities */
  cities: City[];
};

/**
 * Represents a paginated result consisting of a list of countries.
 */
export type Countries = PaginationMetadata & {
  /** Result list of countries */
  country: Country[];
};

/**
 * Query parameters for searching cities via `GET /1.0/search/cities`.
 */
export type SearchCitiesParams = PaginationParams & {
  /** The city's country (ISO 3166-1 alpha-2 code) */
  country?: string;
  /** Name of the city */
  name?: string;
  /** State the city lies in */
  state?: string;
  /** State code the city lies in */
  stateCode?: string;
};
