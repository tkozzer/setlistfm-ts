/**
 * @file validation.ts
 * @description Validation schemas specific to cities endpoints.
 * @author tkozzer
 * @module cities
 */

import type { City, Coords, Country } from "@shared/types";
import type { Schema } from "@shared/validation";
import type { Cities, Countries, SearchCitiesParams } from "./types";

import {
  CountryCodeSchema,
  createObjectSchema,
  createPaginatedSchema,
  createSchema,
  fail,
  NonEmptyStringSchema,
  ok,
  PageNumberSchema,
  StringSchema,
} from "@shared/validation";

export { CountryCodeSchema };

const NUMERIC_STRING_REGEX = /^\d+$/;

const LongitudeSchema: Schema<number> = createSchema((input) =>
  typeof input === "number" && !Number.isNaN(input) && input >= -180 && input <= 180
    ? ok(input)
    : fail("Longitude must be a number between -180 and 180"),
);

const LatitudeSchema: Schema<number> = createSchema((input) =>
  typeof input === "number" && !Number.isNaN(input) && input >= -90 && input <= 90
    ? ok(input)
    : fail("Latitude must be a number between -90 and 90"),
);

/**
 * Schema for validating city geoId parameter (GeoNames ID).
 */
export const CityGeoIdParamSchema: Schema<string> = createSchema((input) => {
  const parsed = NonEmptyStringSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return NUMERIC_STRING_REGEX.test(parsed.data)
    ? ok(parsed.data)
    : fail("GeoId must be a numeric string");
});

/**
 * Schema for search cities parameters.
 */
export const SearchCitiesParamsSchema: Schema<SearchCitiesParams> =
  createObjectSchema<SearchCitiesParams>(
    {
      p: { schema: PageNumberSchema, optional: true },
      country: { schema: CountryCodeSchema, optional: true },
      name: { schema: NonEmptyStringSchema, optional: true },
      state: { schema: NonEmptyStringSchema, optional: true },
      stateCode: { schema: NonEmptyStringSchema, optional: true },
    },
    { objectMessage: "Search parameters must be an object" },
  );

/**
 * Schema for coordinates validation.
 */
export const CoordsSchema: Schema<Coords> = createObjectSchema<Coords>(
  {
    long: { schema: LongitudeSchema },
    lat: { schema: LatitudeSchema },
  },
  { objectMessage: "Coordinates must be an object" },
);

/**
 * Schema for country validation.
 */
export const CountrySchema: Schema<Country> = createObjectSchema<Country>(
  {
    code: { schema: CountryCodeSchema },
    name: { schema: NonEmptyStringSchema },
  },
  { objectMessage: "Country must be an object" },
);

/**
 * Schema for city response validation.
 * `state` and `stateCode` are optional to support international cities where GeoNames omits them.
 */
export const CitySchema: Schema<City> = createObjectSchema<City>(
  {
    id: { schema: NonEmptyStringSchema },
    name: { schema: NonEmptyStringSchema },
    stateCode: { schema: StringSchema, optional: true },
    state: { schema: StringSchema, optional: true },
    coords: { schema: CoordsSchema },
    country: { schema: CountrySchema },
  },
  { objectMessage: "City must be an object" },
);

/**
 * Schema for cities collection response validation.
 */
export const CitiesSchema: Schema<Cities> = createPaginatedSchema(
  "cities",
  CitySchema,
  "Cities response",
);

/**
 * Schema for countries collection response validation.
 */
export const CountriesSchema: Schema<Countries> = createPaginatedSchema(
  "country",
  CountrySchema,
  "Countries response",
);
