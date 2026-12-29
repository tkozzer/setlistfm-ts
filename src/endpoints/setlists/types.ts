/**
 * @file types.ts
 * @description Type definitions specific to setlists endpoints.
 * @author tkozzer
 * @module setlists
 */

import type {
  PaginationMetadata,
  PaginationParams,
  Set,
  Setlist,
  Song,
  Tour,
} from "@shared/types";

export type { Set, Setlist, Song, Tour };

/**
 * Represents a paginated response containing setlists.
 */
export type Setlists = PaginationMetadata & {
  /** Array of setlist objects */
  setlist: Setlist[];
};

/**
 * Parameters for searching setlists via `GET /1.0/search/setlists`.
 */
export type SearchSetlistsParams = PaginationParams & {
  /** The artist's MusicBrainz Identifier (mbid) */
  artistMbid?: string;
  /** The artist's name */
  artistName?: string;
  /** The artist's Ticketmaster Identifier (deprecated on setlist.fm API) */
  artistTmid?: number;
  /** The city's geoId */
  cityId?: string;
  /** The name of the city */
  cityName?: string;
  /** The country code (ISO 3166-1 alpha-2) */
  countryCode?: string;
  /** The date of the event (format `dd-MM-yyyy`) */
  date?: string;
  /** The event's Last.fm Event ID (deprecated on setlist.fm API) */
  lastFm?: number;
  /** The date and time (UTC) when this setlist was last updated (format `yyyyMMddHHmmss`) */
  lastUpdated?: string;
  /** The state */
  state?: string;
  /** The state code */
  stateCode?: string;
  /** The tour name */
  tourName?: string;
  /** The venue id */
  venueId?: string;
  /** The name of the venue */
  venueName?: string;
  /** The year of the event */
  year?: number;
};

/**
 * Parameters for getting a setlist by ID via `GET /1.0/setlist/{setlistId}`.
 */
export type GetSetlistParams = {
  /** The setlist ID */
  setlistId: string;
};
