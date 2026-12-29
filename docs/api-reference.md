# API Reference

Complete reference for all public exports of `setlistfm-ts` (`src/index.ts`) and all [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html) endpoints.

An offline mirror of the official setlist.fm v1.0 spec and sample JSON fixture is also preserved in [`docs/setlist-fm-docs/`](./setlist-fm-docs/setlistfm-api.md).

---

## Endpoint Coverage Matrix

All **14 callable** setlist.fm REST API v1.0 endpoints are implemented on both `SetlistFMClient` and as standalone tree-shakable functions.

| Resource | Upstream Route | Client Method | Standalone Export | Status |
| --- | --- | --- | --- | --- |
| Artists | `GET /1.0/artist/{mbid}` | `client.getArtist(mbid)` | `getArtist(http, mbid)` | Supported |
| Artists | `GET /1.0/artist/{mbid}/setlists` | `client.getArtistSetlists(mbid, page?)` | `getArtistSetlists(http, mbid, params?)` | Supported |
| Artists | `GET /1.0/search/artists` | `client.searchArtists(params)` | `searchArtists(http, params)` | Supported |
| Cities | `GET /1.0/city/{geoId}` | `client.getCityByGeoId(geoId)` | `getCityByGeoId(http, geoId)` | Supported |
| Cities | `GET /1.0/search/cities` | `client.searchCities(params?)` | `searchCities(http, params?)` | Supported |
| Countries | `GET /1.0/search/countries` | `client.searchCountries()` | `searchCountries(http, params?)` | Supported |
| Setlists | `GET /1.0/setlist/{setlistId}` | `client.getSetlist(id)` | `getSetlist(http, setlistId)` | Supported |
| Setlists | `GET /1.0/search/setlists` | `client.searchSetlists(params)` | `searchSetlists(http, params)` | Supported |
| Setlists | `GET /1.0/setlist/version/{versionId}` | — | — | Deprecated upstream — permanently returns `404` |
| Venues | `GET /1.0/venue/{venueId}` | `client.getVenue(id)` | `getVenue(http, venueId)` | Supported |
| Venues | `GET /1.0/venue/{venueId}/setlists` | `client.getVenueSetlists(id, page?)` | `getVenueSetlists(http, venueId, params?)` | Supported |
| Venues | `GET /1.0/search/venues` | `client.searchVenues(params?)` | `searchVenues(http, params?)` | Supported |
| Users | `GET /1.0/user/{userId}` | `client.getUser(userId)` | `getUser(http, userId)` | Deprecated upstream — always returns `200` |
| Users | `GET /1.0/user/{userId}/attended` | `client.getUserAttended(userId, page?)` | `getUserAttended(http, userId, params?)` | Supported |
| Users | `GET /1.0/user/{userId}/edited` | `client.getUserEdited(userId, page?)` | `getUserEdited(http, userId, params?)` | Supported |

---

## Client

### `createSetlistFMClient(config)` & `SetlistFMClient`

Creates a configured client implementing `SetlistFMClientPublic`.

```ts
import { createSetlistFMClient, SetlistFMClient } from "setlistfm-ts";
import type { SetlistFMClientConfig, SetlistFMClientPublic } from "setlistfm-ts";

const client: SetlistFMClientPublic = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "my-app/1.0 (contact@example.com)",
});
```

#### `SetlistFMClientConfig`

| Property | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `apiKey` | `string` | Yes | — | Non-empty setlist.fm API key (sent as `x-api-key`). |
| `userAgent` | `string` | Yes | — | Non-empty `User-Agent` header identifying your app. |
| `timeout` | `number` | No | `10000` | Request timeout in milliseconds. |
| `language` | `string` | No | — | ISO 639-1 2-letter lowercase code (sent as `Accept-Language`). |
| `baseUrl` | `string` | No | `API_BASE_URL` | Override API base URL (useful for local mocks or proxies). |
| `rateLimit` | `RateLimitConfig` | No | `{ profile: RateLimitProfile.STANDARD }` | Client-side rate limiter configuration. |
| `fetch` | `typeof globalThis.fetch` | No | `globalThis.fetch` | Custom `fetch` implementation for testing or non-standard runtimes. |

#### Client Utility Methods (`SetlistFMClientPublic`)

| Method | Signature | Description |
| --- | --- | --- |
| `setLanguage` | `setLanguage(language: string): void` | Updates `Accept-Language` (validates 2-letter lowercase ISO 639-1 code). |
| `getBaseUrl` | `getBaseUrl(): string` | Returns the configured API base URL. |
| `getHttpClient` | `getHttpClient(): HttpClient` | Returns the underlying `HttpClient` instance. |
| `getRateLimitStatus` | `getRateLimitStatus(): RateLimitStatus` | Returns current request counters, limits, and active profile. |

---

## Endpoints

All path parameters are percent-encoded with `encodeURIComponent`, and query parameters are serialized via `URLSearchParams`. Client methods wrap the corresponding standalone functions (on paginated sub-resources, client methods accept `page?: number` while standalone functions accept `params?: { p?: number }`).

### Artists

- `client.getArtist(mbid: string): Promise<Artist>` / `getArtist(httpClient: HttpClient, mbid: MBID): Promise<Artist>`
  - `mbid`: Valid UUID v4 MusicBrainz identifier.
- `client.getArtistSetlists(mbid: string, page?: number): Promise<Setlists>` / `getArtistSetlists(httpClient: HttpClient, mbid: MBID, params?: GetArtistSetlistsParams): Promise<Setlists>`
  - `page` / `params.p`: Optional positive integer (`>= 1`). Passing `0` throws `ValidationError`.
- `client.searchArtists(params: SearchArtistsParams): Promise<Artists>` / `searchArtists(httpClient: HttpClient, params: SearchArtistsParams): Promise<Artists>`
  - `SearchArtistsParams`: `{ artistMbid?: string; artistName?: string; artistTmid?: number; p?: number; sort?: "sortName" | "relevance" }` — requires at least one of `artistMbid`, `artistName`, or `artistTmid`. (`artistTmid` is deprecated upstream.)

### Cities

- `client.getCityByGeoId(geoId: string): Promise<City>` / `getCityByGeoId(httpClient: HttpClient, geoId: string): Promise<City>`
  - `geoId`: Non-empty numeric GeoNames ID string (e.g., `"5357527"`).
- `client.searchCities(params?: SearchCitiesParams): Promise<Cities>` / `searchCities(httpClient: HttpClient, params?: SearchCitiesParams): Promise<Cities>`
  - `SearchCitiesParams`: `{ country?: string; name?: string; p?: number; state?: string; stateCode?: string }`.

### Countries

- `client.searchCountries(): Promise<Countries>` / `searchCountries(httpClient: HttpClient, params?: SearchCountriesParams): Promise<Countries>`
  - Returns all supported countries (`SearchCountriesParams` is `Record<string, never>`).

### Setlists

- `client.getSetlist(id: string): Promise<Setlist>` / `getSetlist(httpClient: HttpClient, setlistId: string): Promise<Setlist>`
  - `setlistId`: 7–8 lowercase hexadecimal string (e.g., `"63de4613"`). Also exports `GetSetlistParams` (`{ setlistId: string }`).
- `client.searchSetlists(params: SearchSetlistsParams): Promise<Setlists>` / `searchSetlists(httpClient: HttpClient, params: SearchSetlistsParams): Promise<Setlists>`
  - `SearchSetlistsParams`: requires at least one search filter (passing only `p` throws `ValidationError`):
    - Artist: `artistMbid?: string`, `artistName?: string`, `artistTmid?: number` *(deprecated upstream)*
    - Location: `cityId?: string`, `cityName?: string`, `countryCode?: string`, `state?: string`, `stateCode?: string`
    - Venue/Tour: `venueId?: string`, `venueName?: string`, `tourName?: string`
    - Time: `date?: string` (`dd-MM-yyyy`), `year?: number | string`, `lastUpdated?: string` (`yyyyMMddHHmmss` UTC)
    - Other: `lastFm?: number` *(deprecated upstream)*, `p?: number`

### Users

- `client.getUser(userId: string): Promise<User>` / `getUser(httpClient: HttpClient, userId: UserId): Promise<User>`
  - **`@deprecated` upstream:** Setlist.fm always returns `200 OK` even when the user does not exist. Prefer `getUserAttended` or `getUserEdited`. Also exports `GetUserParams` (`{ userId: UserId }`).
- `client.getUserAttended(userId: string, page?: number): Promise<Setlists>` / `getUserAttended(httpClient: HttpClient, userId: UserId, params?: GetUserAttendedParams): Promise<Setlists>`
- `client.getUserEdited(userId: string, page?: number): Promise<Setlists>` / `getUserEdited(httpClient: HttpClient, userId: UserId, params?: GetUserEditedParams): Promise<Setlists>`

### Venues

- `client.getVenue(id: string): Promise<Venue>` / `getVenue(httpClient: HttpClient, venueId: string): Promise<Venue>`
  - `venueId`: 8-character lowercase hexadecimal string (e.g., `"6bd6ca6e"`).
- `client.getVenueSetlists(id: string, page?: number): Promise<Setlists>` / `getVenueSetlists(httpClient: HttpClient, venueId: string, params?: GetVenueSetlistsParams): Promise<Setlists>`
- `client.searchVenues(params?: SearchVenuesParams): Promise<Venues>` / `searchVenues(httpClient: HttpClient, params?: SearchVenuesParams): Promise<Venues>`
  - `SearchVenuesParams`: `{ cityId?: string; cityName?: string; country?: string; name?: string; p?: number; state?: string; stateCode?: string }`.

---

## Errors

All SDK errors extend `SetlistFMError`, and all HTTP/API errors extend `SetlistFMAPIError`. See [Guides — Error Handling](./guides.md#error-handling) for usage examples.

| Export | Constructor / Signature | Status Code |
| --- | --- | --- |
| `SetlistFMError` | `new SetlistFMError(message, statusCode?, response?, endpoint?)` | optional |
| `SetlistFMAPIError` | `new SetlistFMAPIError(message, statusCode?, endpoint?, response?)` | optional |
| `ValidationError` | `new ValidationError(message, field?, endpoint?, response?)` | `400` |
| `AuthenticationError` | `new AuthenticationError(message?, statusCode = 401, endpoint?, response?)` | `401` / `403` |
| `NotFoundError` | `new NotFoundError(resource, identifier, endpoint?, response?)` | `404` |
| `RateLimitError` | `new RateLimitError(message?, endpoint?, response?, retryAfter?)` | `429` |
| `ServerError` | `new ServerError(message?, statusCode = 500, endpoint?, response?)` | `5xx` |
| `TimeoutError` | `new TimeoutError(message?, endpoint?)` | `undefined` |
| `createErrorFromResponse` | `createErrorFromResponse(statusCode, message, endpoint?, response?, retryAfter?): SetlistFMAPIError` | mapped |

---

## Utilities

### HTTP (`HttpClient`)

- **Constants:** `API_BASE_URL` (`"https://api.setlist.fm/rest/1.0"`), `DEFAULT_TIMEOUT` (`10000`)
- **Class:** `new HttpClient(config: HttpClientConfig)`
  - `get<T = unknown>(endpoint: string, params?: Record<string, QueryParamValue>, options?: HttpRequestOptions): Promise<T>`
  - `setLanguage(language: string): void`, `getLanguage(): string | undefined`
  - `getBaseUrl(): string`, `getRateLimiter(): RateLimiter`, `getRateLimitStatus(): RateLimitStatus`
- **Types:** `HttpClientConfig`, `HttpRequestOptions` (`{ signal?: AbortSignal; timeout?: number }`), `QueryParamValue` (`string | number | boolean | undefined`)

### Rate Limiting (`RateLimiter`)

- **Enum:** `RateLimitProfile` (`STANDARD = "standard"`, `PREMIUM = "premium"`, `DISABLED = "disabled"`)
- **Function:** `getProfileSettings(profile: RateLimitProfile): Pick<RateLimitConfig, "requestsPerSecond" | "requestsPerDay">`
- **Class:** `new RateLimiter(config: RateLimitConfig)`
  - `canMakeRequest(): boolean`, `recordRequest(): void`, `waitForNextSlot(): Promise<void>`
  - `getRetryAfter(): number`, `getNextResetTime(): number`, `getStatus(): RateLimitStatus`
- **Types:** `RateLimitConfig`, `RateLimitStatus`

### Logging (`Logger`)

- **Enum:** `LogLevel` (`SILENT = -1`, `ERROR = 0`, `WARN = 1`, `INFO = 2`, `DEBUG = 3`)
- **Class:** `new Logger(config: LoggerConfig)` (`error`, `warn`, `info`, `debug`)
- **Helpers & Constant:** `createLogger(config: LoggerConfig): Logger`, `createSilentLogger(): Logger`, `defaultLogger: Logger`
- **Type:** `LoggerConfig`

### Pagination & Metadata

- **Pagination functions:**
  - `extractPaginationInfo(response: PaginationMetadata): PaginationInfo`
  - `getNextPageParams(info: PaginationInfo): PaginationParams | null`
  - `getPrevPageParams(info: PaginationInfo): PaginationParams | null`
  - `validatePaginationParams(params: PaginationParams): void`
  - `delay(ms: number): Promise<void>`
- **Pagination types:** `PaginationParams`, `PaginationMetadata`, `PaginatedResponse<T>`, `ExtendedPaginationParams`, `PaginationInfo`
- **Metadata functions & types:**
  - `getLibraryInfo(): LibraryInfo`
  - `createResponseMetadata(headers: Record<string, string>, apiVersion = "1.0"): ResponseMetadata`
  - Types: `LibraryInfo`, `ResponseMetadata`

---

## Validation Utilities & Shared Schemas

The SDK uses lightweight zero-dependency `Schema<T>` validators internally and exports shared validation primitives:

- **Error class:** `SchemaError(issues: SchemaIssue[])` (exposes `.issues` and `.errors`)
- **Helpers:**
  - `validateWithSchema<T>(schema: ParseableSchema<T>, data: unknown, context: string): T` *(throws `ValidationError`; structurally compatible with external validators exposing `.issues` or `.errors`)*
  - `safeValidate<T>(schema: Schema<T>, data: unknown): SafeParseResult<T>`
- **Shared schemas (11):** `CountryCodeSchema`, `DateRangeSchema`, `DateSchema`, `ExtendedPaginationSchema`, `LanguageSchema`, `MbidSchema`, `NonEmptyStringSchema`, `OptionalStringSchema`, `PaginationSchema`, `SortOrderSchema`, `UrlSchema`
- **Types:** `Schema<T>`, `ParseableSchema<T>`, `SafeParseResult<T>`, `SchemaIssue`

---

## Canonical Domain Types

All domain types live in `src/shared/types.ts` and are re-exported from `setlistfm-ts`:

- **Identifier aliases:** `MBID`, `GeoId`, `UserId`, `VenueId`, `SetlistId`, `VersionId`
- **Entities:** `Artist`, `City`, `Coordinates`, `Coords`, `Country`, `Set`, `Setlist`, `Song`, `Tour`, `User`, `Venue`
- **Paginated collections:** `Artists`, `Cities`, `Countries`, `Setlists`, `Venues`

Key shape notes matching the official setlist.fm v1.0 JSON schema:

- `Setlist.eventDate` is formatted as `dd-MM-yyyy` (for example, `"31-12-2023"`).
- `Setlist.sets.set` holds the array of `Set` objects; `Set.encore` is `number | undefined`.
- `Venue.city`, `City.state`, and `City.stateCode` are optional (many international venues/cities omit state fields).
- `User` requires `userId` and optional fields (`fullname?`, `lastFm?`, `mySpace?`, `twitter?`, `flickr?`, `website?`, `about?`, `url?`).
