/**
 * @file validation.ts
 * @description Validation schemas specific to setlists endpoints.
 * @author tkozzer
 * @module setlists
 */

import type { Set, Setlist, Song, Tour } from "@shared/types";
import type { Schema } from "@shared/validation";
import type { GetSetlistParams, SearchSetlistsParams, Setlists } from "./types";

import { ArtistSchema } from "@endpoints/artists/validation";
import { VenueSchema } from "@endpoints/venues/validation";
import {
  BooleanSchema,
  CountryCodeSchema,
  createArraySchema,
  createIntegerSchema,
  createObjectSchema,
  createPaginatedSchema,
  createSchema,
  fail,
  isValidCalendarDate,
  isValidUtcDateTime,
  MbidSchema,
  NonEmptyStringSchema,
  ok,
  PageNumberSchema,
  RequiredUrlSchema,
} from "@shared/validation";

const SETLIST_ID_REGEX = /^[a-f0-9]{7,8}$/;
const SETLIST_DATE_REGEX = /^(\d{2})-(\d{2})-(\d{4})$/;
const LAST_UPDATED_QUERY_REGEX = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/;
const LAST_UPDATED_RESPONSE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{4}$/;

const TrimmedStringSchema: Schema<string> = createSchema((input) =>
  typeof input === "string" ? ok(input.trim()) : fail("Expected string"),
);

const PositiveIntSchema = createIntegerSchema({ min: 1 });

const EventYearSchema: Schema<number> = createSchema((input) => {
  const maxYear = new Date().getUTCFullYear() + 10;
  return createIntegerSchema({
    typeMessage: "Year must be a number",
    intMessage: "Year must be an integer",
    min: 1900,
    minMessage: "Number must be greater than or equal to 1900",
    max: maxYear,
    maxMessage: `Number must be less than or equal to ${maxYear}`,
  }).safeParse(input);
});

const ResponseLastUpdatedSchema: Schema<string> = createSchema((input) =>
  typeof input === "string" && LAST_UPDATED_RESPONSE_REGEX.test(input)
    ? ok(input)
    : fail("lastUpdated must be in yyyy-MM-ddTHH:mm:ss.SSSZZZZZ format"),
);

/**
 * Schema for setlist ID validation.
 */
export const SetlistIdSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Setlist ID must be a string");
  }
  if (input.length === 0) {
    return fail("Setlist ID is required");
  }
  return SETLIST_ID_REGEX.test(input)
    ? ok(input)
    : fail("Setlist ID must be a 7-8 character hexadecimal string");
});

/**
 * Schema for setlist version ID validation.
 */
export const VersionIdSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Version ID must be a string");
  }
  if (input.length === 0) {
    return fail("Version ID is required");
  }
  if (input.length < 7) {
    return fail("Version ID must be at least 7 characters");
  }
  if (input.length > 9) {
    return fail("Version ID must be at most 9 characters");
  }
  return ok(input);
});

/**
 * Schema for date in `dd-MM-yyyy` format (setlist.fm format).
 */
export const SetlistDateSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Date must be in dd-MM-yyyy format");
  }
  const match = SETLIST_DATE_REGEX.exec(input);
  if (!match) {
    return fail("Date must be in dd-MM-yyyy format");
  }
  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);
  return isValidCalendarDate(year, month, day) ? ok(input) : fail("Date must be a valid date");
});

/**
 * Schema for UTC `lastUpdated` query timestamp (`yyyyMMddHHmmss`).
 * Validates in UTC so DST transitions in the host timezone never cause false rejections.
 */
export const LastUpdatedSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Last updated must be in yyyyMMddHHmmss format");
  }
  const match = LAST_UPDATED_QUERY_REGEX.exec(input);
  if (!match) {
    return fail("Last updated must be in yyyyMMddHHmmss format");
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = Number.parseInt(match[4], 10);
  const minute = Number.parseInt(match[5], 10);
  const second = Number.parseInt(match[6], 10);

  return isValidUtcDateTime(year, month, day, hour, minute, second)
    ? ok(input)
    : fail("Last updated must be a valid timestamp");
});

/**
 * Schema for tour validation.
 */
export const TourSchema: Schema<Tour> = createObjectSchema<Tour>(
  {
    name: { schema: NonEmptyStringSchema },
  },
  { objectMessage: "Tour must be an object" },
);

/**
 * Schema for song validation.
 */
export const SongSchema: Schema<Song> = createObjectSchema<Song>(
  {
    name: { schema: NonEmptyStringSchema },
    with: { schema: ArtistSchema, optional: true },
    cover: { schema: ArtistSchema, optional: true },
    info: { schema: TrimmedStringSchema, optional: true },
    tape: { schema: BooleanSchema, optional: true },
  },
  { objectMessage: "Song must be an object" },
);

/**
 * Schema for set validation.
 */
export const SetSchema: Schema<Set> = createObjectSchema<Set>(
  {
    name: { schema: TrimmedStringSchema, optional: true },
    encore: { schema: PositiveIntSchema, optional: true },
    song: {
      schema: createArraySchema(SongSchema, "song must be an array"),
    },
  },
  { objectMessage: "Set must be an object" },
);

const SetsContainerSchema: Schema<{ set: Set[] }> = createObjectSchema<{ set: Set[] }>(
  {
    set: {
      schema: createArraySchema(SetSchema, "sets.set must be an array"),
    },
  },
  { objectMessage: "Sets must be an object" },
);

/**
 * Schema for setlist validation.
 */
export const SetlistSchema: Schema<Setlist> = createObjectSchema<Setlist>(
  {
    artist: { schema: ArtistSchema },
    venue: { schema: VenueSchema },
    tour: { schema: TourSchema, optional: true },
    sets: { schema: SetsContainerSchema },
    info: { schema: TrimmedStringSchema, optional: true },
    url: { schema: RequiredUrlSchema },
    id: { schema: SetlistIdSchema },
    versionId: { schema: VersionIdSchema },
    eventDate: { schema: SetlistDateSchema },
    lastUpdated: { schema: ResponseLastUpdatedSchema },
  },
  { objectMessage: "Setlist must be an object" },
);

/**
 * Schema for setlists collection response validation.
 */
export const SetlistsSchema: Schema<Setlists> = createPaginatedSchema(
  "setlist",
  SetlistSchema,
  "Setlists response",
);

/**
 * Schema for search setlists parameters.
 * Requires at least one search filter parameter (excluding pagination `p`).
 */
export const SearchSetlistsParamsSchema: Schema<SearchSetlistsParams> =
  createObjectSchema<SearchSetlistsParams>(
    {
      p: { schema: PageNumberSchema, optional: true },
      artistMbid: { schema: MbidSchema, optional: true },
      artistName: { schema: NonEmptyStringSchema, optional: true },
      artistTmid: { schema: PositiveIntSchema, optional: true },
      cityId: { schema: NonEmptyStringSchema, optional: true },
      cityName: { schema: NonEmptyStringSchema, optional: true },
      countryCode: { schema: CountryCodeSchema, optional: true },
      date: { schema: SetlistDateSchema, optional: true },
      lastFm: { schema: PositiveIntSchema, optional: true },
      lastUpdated: { schema: LastUpdatedSchema, optional: true },
      state: { schema: NonEmptyStringSchema, optional: true },
      stateCode: { schema: NonEmptyStringSchema, optional: true },
      tourName: { schema: NonEmptyStringSchema, optional: true },
      venueId: { schema: NonEmptyStringSchema, optional: true },
      venueName: { schema: NonEmptyStringSchema, optional: true },
      year: { schema: EventYearSchema, optional: true },
    },
    {
      objectMessage: "Search parameters must be an object",
      refine: (data) => {
        const hasFilter = Object.entries(data).some(
          ([key, value]) => key !== "p" && value !== undefined,
        );
        return hasFilter ? null : "At least one search parameter must be provided";
      },
    },
  );

/**
 * Schema for get setlist parameters.
 */
export const GetSetlistParamsSchema: Schema<GetSetlistParams> =
  createObjectSchema<GetSetlistParams>(
    {
      setlistId: { schema: SetlistIdSchema },
    },
    { objectMessage: "Setlist parameters must be an object" },
  );
