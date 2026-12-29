/**
 * @file validation.ts
 * @description Validation schemas specific to countries endpoints.
 * @author tkozzer
 * @module countries
 */

import type { Schema } from "@shared/validation";
import type { SearchCountriesParams } from "./types";

import { CountriesSchema, CountryCodeSchema, CountrySchema } from "@endpoints/cities/validation";
import { createObjectSchema } from "@shared/validation";

export { CountriesSchema, CountryCodeSchema, CountrySchema };

/**
 * Schema for search countries parameters.
 * `GET /1.0/search/countries` accepts no query parameters.
 */
export const SearchCountriesParamsSchema: Schema<SearchCountriesParams> =
  createObjectSchema<SearchCountriesParams>(
    {},
    { objectMessage: "Search countries parameters must be an object", strict: true },
  );
