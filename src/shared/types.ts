/**
 * @file types.ts
 * @description Canonical core type definitions for the setlist.fm REST API v1.0.
 * @author tkozzer
 * @module types
 */

/**
 * Represents a MusicBrainz identifier.
 */
export type MBID = string;

/**
 * Represents a GeoNames identifier for cities.
 */
export type GeoId = string;

/**
 * Represents a setlist.fm user identifier.
 */
export type UserId = string;

/**
 * Represents a venue identifier.
 */
export type VenueId = string;

/**
 * Represents a setlist identifier.
 */
export type SetlistId = string;

/**
 * Represents a setlist version identifier.
 */
export type VersionId = string;

/**
 * Represents geographical coordinates for a city or location.
 */
export type Coordinates = {
  /** Latitude in decimal degrees (-90 to 90) */
  lat: number;
  /** Longitude in decimal degrees (-180 to 180) */
  long: number;
};

/**
 * Alias for {@link Coordinates} matching the setlist.fm API `coords` type name.
 */
export type Coords = Coordinates;

/**
 * Represents a country in the setlist.fm API.
 */
export type Country = {
  /** ISO 3166-1 alpha-2 country code */
  code: string;
  /** Localized name of the country */
  name: string;
};

/**
 * Represents a city where venues are located (sourced from GeoNames.org).
 */
export type City = {
  /** Unique GeoNames identifier for the city */
  id: GeoId;
  /** Localized name of the city (e.g., "Munich" or "München") */
  name: string;
  /** Name of the city's state or province (omitted by the API for some locations) */
  state?: string;
  /** Code of the city's state or province (omitted by the API for some locations) */
  stateCode?: string;
  /** Country information */
  country: Country;
  /** Geographical coordinates of the city center */
  coords: Coordinates;
};

/**
 * Represents an artist in the setlist.fm API.
 */
export type Artist = {
  /** MusicBrainz identifier */
  mbid: MBID;
  /** Artist display name */
  name: string;
  /** Sort name for the artist (e.g., "Beatles, The") */
  sortName: string;
  /** Disambiguation string to distinguish artists with identical names */
  disambiguation?: string;
  /** Attribution URL to the artist's setlists page on setlist.fm */
  url?: string;
};

/**
 * Represents a concert venue in the setlist.fm API.
 */
export type Venue = {
  /** Unique venue identifier */
  id: VenueId;
  /** Venue name */
  name: string;
  /** City where the venue is located (omitted if unavailable) */
  city?: City;
  /** Attribution URL to the venue page on setlist.fm */
  url: string;
};

/**
 * Represents a tour a setlist was part of.
 */
export type Tour = {
  /** Tour name */
  name: string;
};

/**
 * Represents a song performed in a setlist.
 */
export type Song = {
  /** Song title */
  name: string;
  /** Guest artist that joined the stage for this song */
  with?: Artist;
  /** Original artist if this song is a cover */
  cover?: Artist;
  /** Additional performance info (e.g., segue marker, debut, acoustic) */
  info?: string;
  /** Whether the song was played from tape rather than performed live */
  tape?: boolean;
};

/**
 * Represents a set within a setlist (e.g., main set or encore).
 */
export type Set = {
  /** Optional name or description of the set */
  name?: string;
  /** Encore number starting at 1, if this set is an encore */
  encore?: number;
  /** Songs performed in this set */
  song: Song[];
};

/**
 * Represents a complete setlist from the setlist.fm API.
 */
export type Setlist = {
  /** Unique setlist identifier */
  id: SetlistId;
  /** Unique version identifier for this revision */
  versionId: VersionId;
  /** Concert date in `dd-MM-yyyy` format */
  eventDate: string;
  /** Last update timestamp in `yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ` format */
  lastUpdated: string;
  /** Artist who performed */
  artist: Artist;
  /** Venue where the concert took place */
  venue: Venue;
  /** Tour information (if applicable) */
  tour?: Tour;
  /** Sets container wrapping the array of sets */
  sets: {
    /** Array of sets performed */
    set: Set[];
  };
  /** Additional concert notes */
  info?: string;
  /** Attribution URL on setlist.fm */
  url: string;
};

/**
 * Represents a setlist.fm user returned by `GET /1.0/user/{userId}`.
 */
export type User = {
  /** Unique user identifier */
  userId: UserId;
  /** User's full name */
  fullname?: string;
  /** Last.fm profile URL or username */
  lastFm?: string;
  /** MySpace profile URL or username */
  mySpace?: string;
  /** Twitter profile URL or handle */
  twitter?: string;
  /** Flickr profile URL or username */
  flickr?: string;
  /** Personal website URL */
  website?: string;
  /** Profile biography / about text */
  about?: string;
  /** URL to the user's profile on setlist.fm */
  url?: string;
};

/**
 * Common pagination parameters for API requests.
 */
export type PaginationParams = {
  /** Page number (1-based) */
  p?: number;
};

/**
 * Common pagination metadata fields included on paginated setlist.fm responses.
 */
export type PaginationMetadata = {
  /** Current page number (1-based) */
  page: number;
  /** Total number of matching items */
  total: number;
  /** Number of items returned per page */
  itemsPerPage: number;
  /** Optional response resource type discriminator returned by the API */
  type?: string;
};

/**
 * Generic paginated response wrapper.
 */
export type PaginatedResponse<T> = PaginationMetadata & {
  /** The data items */
  data: T;
};
