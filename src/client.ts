/**
 * @file client.ts
 * @description Main SetlistFM client for accessing the setlist.fm REST API v1.0.
 * @author tkozzer
 * @module client
 */

import type { SetlistFMClientPublic } from "./client.types";
import type { Artists, SearchArtistsParams } from "./endpoints/artists";
import type { Cities, City, SearchCitiesParams } from "./endpoints/cities";
import type { Countries } from "./endpoints/countries";
import type { SearchSetlistsParams, Setlist, Setlists } from "./endpoints/setlists";
import type { User } from "./endpoints/users";
import type { SearchVenuesParams, Venue, Venues } from "./endpoints/venues";
import type { Artist } from "./shared/types";
import type { HttpClientConfig } from "./utils/http";
import type { RateLimitConfig, RateLimitStatus } from "./utils/rateLimiter";

import { getArtist, getArtistSetlists, searchArtists } from "./endpoints/artists";
import { getCityByGeoId, searchCities } from "./endpoints/cities";
import { searchCountries } from "./endpoints/countries";
import { getSetlist, searchSetlists } from "./endpoints/setlists";
import { getUser, getUserAttended, getUserEdited } from "./endpoints/users";
import { getVenue, getVenueSetlists, searchVenues } from "./endpoints/venues";
import { ValidationError } from "./shared/error";
import { HttpClient } from "./utils/http";
import { RateLimitProfile } from "./utils/rateLimiter";

/**
 * Configuration options for the SetlistFM client.
 */
export type SetlistFMClientConfig = {
  /** API key for authentication with setlist.fm */
  apiKey: string;
  /** User agent string for identifying your application */
  userAgent: string;
  /** Request timeout in milliseconds (defaults to 10000; 0 disables timeout) */
  timeout?: number;
  /** Language code for internationalization (e.g., "en", "es", "fr", "de", "pt", "tr", "it", "pl") */
  language?: string;
  /** Optional API base URL override (defaults to `https://api.setlist.fm/rest/1.0`) */
  baseUrl?: string;
  /** Rate limiting configuration (defaults to STANDARD profile if not provided) */
  rateLimit?: RateLimitConfig;
  /** Optional custom fetch implementation (defaults to global `fetch`) */
  fetch?: typeof globalThis.fetch;
};

/**
 * Main client for interacting with the setlist.fm REST API v1.0.
 *
 * Rate limiting is enabled by default using the STANDARD profile (2 req/sec, 1,440 req/day).
 * To use a different profile or disable rate limiting, explicitly pass `rateLimit`.
 */
export class SetlistFMClient implements SetlistFMClientPublic {
  private readonly httpClient: HttpClient;

  constructor(config: SetlistFMClientConfig) {
    if (!config || typeof config !== "object") {
      throw new ValidationError("Client configuration is required");
    }

    const rateLimit = config.rateLimit ?? {
      profile: RateLimitProfile.STANDARD,
    };

    const httpConfig: HttpClientConfig = {
      apiKey: config.apiKey,
      userAgent: config.userAgent,
      timeout: config.timeout,
      language: config.language,
      baseUrl: config.baseUrl,
      rateLimit,
      fetch: config.fetch,
    };

    this.httpClient = new HttpClient(httpConfig);
  }

  /**
   * Updates the `Accept-Language` header for subsequent API requests.
   *
   * @param {string} language - Two-letter ISO 639-1 lowercase language code (e.g., `"es"`).
   */
  setLanguage(language: string): void {
    this.httpClient.setLanguage(language);
  }

  /**
   * Gets the base URL being used for API requests.
   *
   * @returns {string} The base URL of the setlist.fm API.
   */
  getBaseUrl(): string {
    return this.httpClient.getBaseUrl();
  }

  /**
   * Gets the underlying HTTP client for advanced usage.
   *
   * @returns {HttpClient} The HTTP client instance.
   */
  getHttpClient(): HttpClient {
    return this.httpClient;
  }

  /**
   * Gets the current rate limit status snapshot.
   *
   * @returns {RateLimitStatus} Rate limit status information.
   */
  getRateLimitStatus(): RateLimitStatus {
    return this.httpClient.getRateLimitStatus();
  }

  // Artist methods

  /**
   * Searches for artists based on provided criteria (`GET /1.0/search/artists`).
   *
   * @param {SearchArtistsParams} params - Search parameters for finding artists.
   * @returns {Promise<Artists>} A promise that resolves to a paginated list of artists.
   */
  searchArtists(params: SearchArtistsParams): Promise<Artists> {
    return searchArtists(this.httpClient, params);
  }

  /**
   * Gets detailed information about a specific artist (`GET /1.0/artist/{mbid}`).
   *
   * @param {string} mbid - MusicBrainz ID of the artist.
   * @returns {Promise<Artist>} A promise that resolves to the artist details.
   */
  getArtist(mbid: string): Promise<Artist> {
    return getArtist(this.httpClient, mbid);
  }

  /**
   * Gets paginated setlists for a specific artist (`GET /1.0/artist/{mbid}/setlists`).
   *
   * @param {string} mbid - MusicBrainz ID of the artist.
   * @param {number} [page] - Optional 1-based page number.
   * @returns {Promise<Setlists>} A promise that resolves to a paginated list of setlists.
   */
  getArtistSetlists(mbid: string, page?: number): Promise<Setlists> {
    const params = page !== undefined
      ? { p: page }
      : {};
    return getArtistSetlists(this.httpClient, mbid, params);
  }

  // Setlist methods

  /**
   * Gets a specific setlist by its ID (`GET /1.0/setlist/{setlistId}`).
   *
   * @param {string} id - The setlist ID.
   * @returns {Promise<Setlist>} A promise that resolves to the setlist details.
   */
  getSetlist(id: string): Promise<Setlist> {
    return getSetlist(this.httpClient, id);
  }

  /**
   * Searches for setlists based on provided criteria (`GET /1.0/search/setlists`).
   *
   * @param {SearchSetlistsParams} params - Search parameters for finding setlists.
   * @returns {Promise<Setlists>} A promise that resolves to a paginated list of setlists.
   */
  searchSetlists(params: SearchSetlistsParams): Promise<Setlists> {
    return searchSetlists(this.httpClient, params);
  }

  // Venue methods

  /**
   * Gets detailed information about a specific venue (`GET /1.0/venue/{venueId}`).
   *
   * @param {string} id - The venue ID.
   * @returns {Promise<Venue>} A promise that resolves to the venue details.
   */
  getVenue(id: string): Promise<Venue> {
    return getVenue(this.httpClient, id);
  }

  /**
   * Searches for venues based on provided criteria (`GET /1.0/search/venues`).
   *
   * @param {SearchVenuesParams} [params] - Optional search parameters for finding venues.
   * @returns {Promise<Venues>} A promise that resolves to a paginated list of venues.
   */
  searchVenues(params: SearchVenuesParams = {}): Promise<Venues> {
    return searchVenues(this.httpClient, params);
  }

  /**
   * Gets paginated setlists for a specific venue (`GET /1.0/venue/{venueId}/setlists`).
   *
   * @param {string} id - The venue ID.
   * @param {number} [page] - Optional 1-based page number.
   * @returns {Promise<Setlists>} A promise that resolves to a paginated list of setlists.
   */
  getVenueSetlists(id: string, page?: number): Promise<Setlists> {
    const params = page !== undefined
      ? { p: page }
      : {};
    return getVenueSetlists(this.httpClient, id, params);
  }

  // City methods

  /**
   * Searches for cities based on provided criteria (`GET /1.0/search/cities`).
   *
   * @param {SearchCitiesParams} [params] - Optional search parameters for finding cities.
   * @returns {Promise<Cities>} A promise that resolves to a paginated list of cities.
   */
  searchCities(params: SearchCitiesParams = {}): Promise<Cities> {
    return searchCities(this.httpClient, params);
  }

  /**
   * Gets a city by its GeoNames ID (`GET /1.0/city/{geoId}`).
   *
   * @param {string} geoId - The GeoNames ID of the city.
   * @returns {Promise<City>} A promise that resolves to the city details.
   */
  getCityByGeoId(geoId: string): Promise<City> {
    return getCityByGeoId(this.httpClient, geoId);
  }

  // Country methods

  /**
   * Gets a list of all available countries (`GET /1.0/search/countries`).
   *
   * @returns {Promise<Countries>} A promise that resolves to a paginated list of countries.
   */
  searchCountries(): Promise<Countries> {
    return searchCountries(this.httpClient);
  }

  // User methods

  /**
   * Gets a user profile by userId (`GET /1.0/user/{userId}`).
   *
   * @deprecated Marked deprecated by the official setlist.fm API v1.0 documentation:
   * always returns a result even if the user does not exist.
   *
   * @param {string} userId - The user's unique setlist.fm userId.
   * @returns {Promise<User>} A promise that resolves to the user profile.
   */
  getUser(userId: string): Promise<User> {
    return getUser(this.httpClient, userId);
  }

  /**
   * Gets paginated setlists of concerts attended by a user (`GET /1.0/user/{userId}/attended`).
   *
   * @param {string} userId - The user's unique setlist.fm userId.
   * @param {number} [page] - Optional 1-based page number.
   * @returns {Promise<Setlists>} A promise that resolves to a paginated list of setlists.
   */
  getUserAttended(userId: string, page?: number): Promise<Setlists> {
    const params = page !== undefined
      ? { p: page }
      : {};
    return getUserAttended(this.httpClient, userId, params);
  }

  /**
   * Gets paginated setlists edited by a user (`GET /1.0/user/{userId}/edited`).
   *
   * @param {string} userId - The user's unique setlist.fm userId.
   * @param {number} [page] - Optional 1-based page number.
   * @returns {Promise<Setlists>} A promise that resolves to a paginated list of setlists.
   */
  getUserEdited(userId: string, page?: number): Promise<Setlists> {
    const params = page !== undefined
      ? { p: page }
      : {};
    return getUserEdited(this.httpClient, userId, params);
  }
}

/**
 * Creates a new SetlistFM client instance.
 *
 * Rate limiting is enabled by default using the STANDARD profile (2 req/sec, 1,440 req/day).
 *
 * @param {SetlistFMClientConfig} config - Configuration options for the client.
 * @returns {SetlistFMClientPublic} A new SetlistFM client instance with the public API.
 * @throws {ValidationError} If required configuration is missing or invalid.
 */
export function createSetlistFMClient(config: SetlistFMClientConfig): SetlistFMClientPublic {
  return new SetlistFMClient(config);
}

// Re-export for convenience
export { RateLimitProfile } from "./utils/rateLimiter";
