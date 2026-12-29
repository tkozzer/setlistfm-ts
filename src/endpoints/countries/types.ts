/**
 * @file types.ts
 * @description TypeScript type definitions for countries from the setlist.fm API.
 * @author tkozzer
 * @module countries
 */

import type { Country, PaginationMetadata } from "@shared/types";

export type { Country };

/**
 * Represents a paginated result consisting of a list of countries
 * returned by `GET /1.0/search/countries`.
 */
export type Countries = PaginationMetadata & {
  /** Result list of countries */
  country: Country[];
};

/**
 * Query parameters for searching countries.
 * The `GET /1.0/search/countries` endpoint does not accept query parameters.
 */
export type SearchCountriesParams = Record<string, never>;
