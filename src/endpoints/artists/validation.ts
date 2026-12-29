/**
 * @file validation.ts
 * @description Validation schemas specific to artist endpoints.
 * @author tkozzer
 * @module artists
 */

import type { Artist } from "@shared/types";
import type { Schema } from "@shared/validation";
import type { Artists, GetArtistSetlistsParams, SearchArtistsParams } from "./types";

import {
  createIntegerSchema,
  createObjectSchema,
  createPaginatedSchema,
  createSchema,
  fail,
  MbidSchema,
  NonEmptyStringSchema,
  ok,
  PageNumberSchema,
  PaginationSchema,
  RequiredUrlSchema,
  StringSchema,
} from "@shared/validation";

const ArtistSortSchema: Schema<"sortName" | "relevance"> = createSchema((input) =>
  input === "sortName" || input === "relevance"
    ? ok(input)
    : fail("Sort must be either 'sortName' or 'relevance'"),
);

const PositiveTmidSchema = createIntegerSchema({
  typeMessage: "Ticketmaster ID must be a number",
  intMessage: "Ticketmaster ID must be an integer",
  min: 1,
  minMessage: "Ticketmaster ID must be positive",
});

/**
 * Schema for artist search parameters.
 */
export const SearchArtistsParamsSchema: Schema<SearchArtistsParams> =
  createObjectSchema<SearchArtistsParams>(
    {
      p: { schema: PageNumberSchema, optional: true },
      artistName: { schema: NonEmptyStringSchema, optional: true },
      artistMbid: { schema: MbidSchema, optional: true },
      artistTmid: { schema: PositiveTmidSchema, optional: true },
      sort: { schema: ArtistSortSchema, optional: true },
    },
    {
      objectMessage: "Search parameters must be an object",
      refine: (data) =>
        data.artistName || data.artistMbid || data.artistTmid !== undefined
          ? null
          : "At least one of artistName, artistMbid, or artistTmid must be provided",
    },
  );

/**
 * Schema for get artist setlists parameters.
 */
export const GetArtistSetlistsParamsSchema: Schema<GetArtistSetlistsParams> = PaginationSchema;

/**
 * Schema for validating artist MBID parameter.
 */
export const ArtistMbidParamSchema: Schema<string> = MbidSchema;

/**
 * Schema for artist response validation.
 */
export const ArtistSchema: Schema<Artist> = createObjectSchema<Artist>(
  {
    mbid: { schema: MbidSchema },
    name: { schema: NonEmptyStringSchema },
    sortName: { schema: NonEmptyStringSchema },
    disambiguation: { schema: StringSchema, optional: true },
    url: { schema: RequiredUrlSchema, optional: true },
  },
  { objectMessage: "Artist must be an object" },
);

/**
 * Schema for artists collection response validation.
 */
export const ArtistsSchema: Schema<Artists> = createPaginatedSchema(
  "artist",
  ArtistSchema,
  "Artists response",
);
