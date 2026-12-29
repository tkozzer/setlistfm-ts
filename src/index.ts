/**
 * @file index.ts
 * @description Main public entry point for the zero-dependency setlistfm-ts library.
 * @author tkozzer
 * @module index
 */

// Main client exports
export { createSetlistFMClient, SetlistFMClient } from "./client";
export type { SetlistFMClientConfig } from "./client";
export type { SetlistFMClientPublic } from "./client.types";

// Tree-shakable modular endpoint functions and request/response types
export { getArtist, getArtistSetlists, searchArtists } from "./endpoints/artists";
export type { Artists, GetArtistSetlistsParams, SearchArtistsParams } from "./endpoints/artists";

export { getCityByGeoId, searchCities } from "./endpoints/cities";
export type { Cities, SearchCitiesParams } from "./endpoints/cities";

export { searchCountries } from "./endpoints/countries";
export type { Countries, SearchCountriesParams } from "./endpoints/countries";

export { getSetlist, searchSetlists } from "./endpoints/setlists";
export type { GetSetlistParams, SearchSetlistsParams, Setlists } from "./endpoints/setlists";

export { getUser, getUserAttended, getUserEdited } from "./endpoints/users";
export type { GetUserAttendedParams, GetUserEditedParams, GetUserParams } from "./endpoints/users";

export { getVenue, getVenueSetlists, searchVenues } from "./endpoints/venues";
export type { GetVenueSetlistsParams, SearchVenuesParams, Venues } from "./endpoints/venues";

// Shared canonical types, unified errors, pagination, metadata, and validation helpers
export * from "./shared";

// Core utilities (native Fetch HTTP client, atomic rate limiter, logger)
export * from "./utils";
