/**
 * @file client.types.ts
 * @description Type definitions for the SetlistFM client public interface.
 * @author tkozzer
 * @module client
 */

import type { Artists, SearchArtistsParams } from "./endpoints/artists";
import type { Cities, City, SearchCitiesParams } from "./endpoints/cities";
import type { Countries } from "./endpoints/countries";
import type { SearchSetlistsParams, Setlist, Setlists } from "./endpoints/setlists";
import type { User } from "./endpoints/users";
import type { SearchVenuesParams, Venue, Venues } from "./endpoints/venues";
import type { Artist } from "./shared/types";
import type { HttpClient } from "./utils/http";
import type { RateLimitStatus } from "./utils/rateLimiter";

/**
 * Public interface for the SetlistFM client.
 *
 * Exposes strongly typed methods for all callable setlist.fm REST API v1.0 endpoints
 * (artists, setlists, venues, cities, countries, and users).
 */
export type SetlistFMClientPublic = {
  // Artist methods

  /** Searches for artists based on provided criteria (`GET /1.0/search/artists`). */
  searchArtists: (params: SearchArtistsParams) => Promise<Artists>;

  /** Gets detailed information about a specific artist (`GET /1.0/artist/{mbid}`). */
  getArtist: (mbid: string) => Promise<Artist>;

  /** Gets paginated setlists for a specific artist (`GET /1.0/artist/{mbid}/setlists`). */
  getArtistSetlists: (mbid: string, page?: number) => Promise<Setlists>;

  // Setlist methods

  /** Gets a specific setlist by its ID (`GET /1.0/setlist/{setlistId}`). */
  getSetlist: (id: string) => Promise<Setlist>;

  /** Searches for setlists based on provided criteria (`GET /1.0/search/setlists`). */
  searchSetlists: (params: SearchSetlistsParams) => Promise<Setlists>;

  // Venue methods

  /** Gets detailed information about a specific venue (`GET /1.0/venue/{venueId}`). */
  getVenue: (id: string) => Promise<Venue>;

  /** Searches for venues based on provided criteria (`GET /1.0/search/venues`). */
  searchVenues: (params?: SearchVenuesParams) => Promise<Venues>;

  /** Gets paginated setlists for a specific venue (`GET /1.0/venue/{venueId}/setlists`). */
  getVenueSetlists: (id: string, page?: number) => Promise<Setlists>;

  // City methods

  /** Searches for cities based on provided criteria (`GET /1.0/search/cities`). */
  searchCities: (params?: SearchCitiesParams) => Promise<Cities>;

  /** Gets a city by its GeoNames ID (`GET /1.0/city/{geoId}`). */
  getCityByGeoId: (geoId: string) => Promise<City>;

  // Country methods

  /** Gets a list of all available countries (`GET /1.0/search/countries`). */
  searchCountries: () => Promise<Countries>;

  // User methods

  /**
   * Gets a user profile by userId (`GET /1.0/user/{userId}`).
   *
   * @deprecated Deprecated on the setlist.fm API: always returns a result even if the user does not exist.
   */
  getUser: (userId: string) => Promise<User>;

  /** Gets paginated setlists of concerts attended by a user (`GET /1.0/user/{userId}/attended`). */
  getUserAttended: (userId: string, page?: number) => Promise<Setlists>;

  /** Gets paginated setlists edited by a user (`GET /1.0/user/{userId}/edited`). */
  getUserEdited: (userId: string, page?: number) => Promise<Setlists>;

  // Utility methods

  /** Updates the `Accept-Language` header for subsequent API requests. */
  setLanguage: (language: string) => void;

  /** Gets the base URL being used for API requests. */
  getBaseUrl: () => string;

  /** Gets the underlying HTTP client for advanced usage. */
  getHttpClient: () => HttpClient;

  /** Gets the current rate limit status snapshot. */
  getRateLimitStatus: () => RateLimitStatus;
};
