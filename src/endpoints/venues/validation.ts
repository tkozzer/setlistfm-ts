/**
 * @file validation.ts
 * @description Validation schemas specific to venues endpoints.
 * @author tkozzer
 * @module venues
 */

import type { Venue } from "@shared/types";
import type { Schema } from "@shared/validation";
import type { GetVenueSetlistsParams, SearchVenuesParams, Venues } from "./types";

import { CityGeoIdParamSchema, CitySchema, CountryCodeSchema } from "@endpoints/cities/validation";
import {
  createObjectSchema,
  createPaginatedSchema,
  createSchema,
  fail,
  NonEmptyStringSchema,
  ok,
  PageNumberSchema,
  PaginationSchema,
  RequiredUrlSchema,
} from "@shared/validation";

const VENUE_ID_REGEX = /^[a-f0-9]{8}$/;

/**
 * Schema for validating venue ID parameter.
 */
export const VenueIdParamSchema: Schema<string> = createSchema((input) => {
  const parsed = NonEmptyStringSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return VENUE_ID_REGEX.test(parsed.data)
    ? ok(parsed.data)
    : fail("Venue ID must be an 8-character hexadecimal string");
});

/**
 * Schema for search venues parameters.
 */
export const SearchVenuesParamsSchema: Schema<SearchVenuesParams> =
  createObjectSchema<SearchVenuesParams>(
    {
      p: { schema: PageNumberSchema, optional: true },
      cityId: { schema: CityGeoIdParamSchema, optional: true },
      cityName: { schema: NonEmptyStringSchema, optional: true },
      country: { schema: CountryCodeSchema, optional: true },
      name: { schema: NonEmptyStringSchema, optional: true },
      state: { schema: NonEmptyStringSchema, optional: true },
      stateCode: { schema: NonEmptyStringSchema, optional: true },
    },
    { objectMessage: "Search parameters must be an object" },
  );

/**
 * Schema for venue setlists parameters.
 */
export const GetVenueSetlistsParamsSchema: Schema<GetVenueSetlistsParams> = PaginationSchema;

/**
 * Schema for venue response validation.
 */
export const VenueSchema: Schema<Venue> = createObjectSchema<Venue>(
  {
    id: { schema: NonEmptyStringSchema },
    name: { schema: NonEmptyStringSchema },
    url: { schema: RequiredUrlSchema },
    city: { schema: CitySchema, optional: true },
  },
  { objectMessage: "Venue must be an object" },
);

/**
 * Schema for venues collection response validation.
 */
export const VenuesSchema: Schema<Venues> = createPaginatedSchema(
  "venue",
  VenueSchema,
  "Venues response",
);
