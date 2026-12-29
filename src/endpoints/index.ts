/**
 * @file index.ts
 * @description Main export file for all endpoint modules.
 * @author tkozzer
 * @module endpoints
 */

// Export artists (excluding Setlists exported from setlists)
export {
  ArtistMbidParamSchema,
  ArtistSchema,
  ArtistsSchema,
  getArtist,
  getArtistSetlists,
  GetArtistSetlistsParamsSchema,
  searchArtists,
  SearchArtistsParamsSchema,
} from "./artists";

export type {
  Artists,
  GetArtistSetlistsParams,
  SearchArtistsParams,
} from "./artists";

// Export cities (excluding Country/Countries exported from countries)
export {
  CitiesSchema,
  CityGeoIdParamSchema,
  CitySchema,
  CoordsSchema,
  getCityByGeoId,
  searchCities,
  SearchCitiesParamsSchema,
} from "./cities";

export type {
  Cities,
  City,
  Coords,
  SearchCitiesParams,
} from "./cities";

// Export countries
export {
  CountriesSchema,
  CountryCodeSchema,
  CountrySchema,
  searchCountries,
  SearchCountriesParamsSchema,
} from "./countries";

export type {
  Countries,
  Country,
  SearchCountriesParams,
} from "./countries";

// Export setlists
export {
  getSetlist,
  GetSetlistParamsSchema,
  LastUpdatedSchema,
  searchSetlists,
  SearchSetlistsParamsSchema,
  SetlistDateSchema,
  SetlistIdSchema,
  SetlistSchema,
  SetlistsSchema,
  SetSchema,
  SongSchema,
  TourSchema,
  VersionIdSchema,
} from "./setlists";

export type {
  GetSetlistParams,
  SearchSetlistsParams,
  Set,
  Setlist,
  Setlists,
  Song,
  Tour,
} from "./setlists";

// Export users
export {
  getUser,
  getUserAttended,
  GetUserAttendedParamsSchema,
  getUserEdited,
  GetUserEditedParamsSchema,
  UserIdParamSchema,
  UserSchema,
} from "./users";

export type {
  GetUserAttendedParams,
  GetUserEditedParams,
  GetUserParams,
  User,
  UserId,
} from "./users";

// Export venues
export {
  getVenue,
  getVenueSetlists,
  GetVenueSetlistsParamsSchema,
  searchVenues,
  SearchVenuesParamsSchema,
  VenueIdParamSchema,
  VenueSchema,
  VenuesSchema,
} from "./venues";

export type {
  GetVenueSetlistsParams,
  SearchVenuesParams,
  Venue,
  Venues,
} from "./venues";
