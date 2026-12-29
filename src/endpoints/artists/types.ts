/**
 * @file types.ts
 * @description Type definitions specific to artist endpoints.
 * @author tkozzer
 * @module artists
 */

import type { Artist, PaginationMetadata, PaginationParams, Setlist } from "@shared/types";

export type { Artist };

/**
 * Parameters for searching artists via `GET /1.0/search/artists`.
 */
export type SearchArtistsParams = PaginationParams & {
  /** The artist's name */
  artistName?: string;
  /** The artist's MusicBrainz Identifier (mbid) */
  artistMbid?: string;
  /** The artist's Ticketmaster Identifier (deprecated on setlist.fm API) */
  artistTmid?: number;
  /** The sort of the result, either `sortName` (default) or `relevance` */
  sort?: "sortName" | "relevance";
};

/**
 * Parameters for retrieving setlists for a specific artist via `GET /1.0/artist/{mbid}/setlists`.
 */
export type GetArtistSetlistsParams = PaginationParams;

/**
 * Represents a paginated response containing artists from the search endpoint.
 */
export type Artists = PaginationMetadata & {
  /** Array of artist objects */
  artist: Artist[];
};

/**
 * Represents a paginated response containing setlists for an artist.
 */
export type Setlists = PaginationMetadata & {
  /** Array of setlist objects */
  setlist: Setlist[];
};
