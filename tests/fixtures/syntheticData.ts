/**
 * @file syntheticData.ts
 * @description Original, fictional synthetic dataset modeled strictly on official
 * setlist.fm REST API v1.0 schemas for offline contract tests, deterministic
 * regressions, and the local developer playground. Contains no real artists,
 * venues, users, or live concert datasets.
 * @author tkozzer
 * @module tests/fixtures/syntheticData
 */

import type { Artist, City, Country, Setlist, User, Venue } from "../../src/shared/types";

/**
 * Fictional country records using ISO 3166-1 user-assigned alpha-2 codes (`XA`-`XD`).
 */
export const SYNTHETIC_COUNTRIES: readonly Country[] = [
  { code: "XA", name: "Aurelia" },
  { code: "XB", name: "Boreal Republic" },
  { code: "XC", name: "Côte Méridien" },
  { code: "XD", name: "Dune Archipelago" },
];

/**
 * Fictional city records covering both present and omitted optional `state`/`stateCode`
 * fields, non-ASCII names, and positive/negative coordinates.
 */
export const SYNTHETIC_CITIES: readonly City[] = [
  {
    id: "9001001",
    name: "Port Meridian",
    state: "Cascadia",
    stateCode: "CS",
    coords: { lat: 47.61, long: -122.33 },
    country: SYNTHETIC_COUNTRIES[0],
  },
  {
    id: "9001002",
    name: "Méridien-sur-Lac",
    // Intentionally omits optional state & stateCode (international city pattern)
    coords: { lat: 43.71, long: 7.26 },
    country: SYNTHETIC_COUNTRIES[2],
  },
  {
    id: "9001003",
    name: "Northbridge",
    state: "Highlands",
    stateCode: "HL",
    coords: { lat: 55.95, long: -3.19 },
    country: SYNTHETIC_COUNTRIES[1],
  },
  {
    id: "9001004",
    name: "Solstice Bay",
    // Intentionally omits optional state & stateCode
    coords: { lat: -33.86, long: 151.21 },
    country: SYNTHETIC_COUNTRIES[3],
  },
];

/**
 * Fictional artist records with synthetic valid UUIDv4 MBIDs covering optional
 * `disambiguation` and `url` presence/absence and non-ASCII names.
 */
export const SYNTHETIC_ARTISTS: readonly Artist[] = [
  {
    mbid: "10000000-0000-4000-8000-000000000001",
    name: "The Signal Drift",
    sortName: "Signal Drift, The",
    disambiguation: "fictional synth-rock quartet",
    url: "https://example.invalid/setlists/the-signal-drift",
  },
  {
    mbid: "10000000-0000-4000-8000-000000000002",
    name: "Kestrel Choir",
    sortName: "Kestrel Choir",
    // Intentionally omits optional disambiguation & url
  },
  {
    mbid: "10000000-0000-4000-8000-000000000003",
    name: "Velvet Telemetry",
    sortName: "Velvet Telemetry",
    disambiguation: "fictional guest duo",
    url: "https://example.invalid/setlists/velvet-telemetry",
  },
  {
    mbid: "10000000-0000-4000-8000-000000000004",
    name: "Écho Boréal",
    sortName: "Écho Boréal",
    url: "https://example.invalid/setlists/echo-boreal",
  },
];

/**
 * Fictional venue records with synthetic 8-character lowercase hex IDs covering:
 * - city with state/stateCode (`a1b2c3d4`)
 * - international city without state/stateCode (`b2c3d4e5`)
 * - venue omitting optional `city` (`c3d4e5f6`)
 */
export const SYNTHETIC_VENUES: readonly Venue[] = [
  {
    id: "a1b2c3d4",
    name: "Harborline Hall",
    city: SYNTHETIC_CITIES[0],
    url: "https://example.invalid/venue/harborline-hall",
  },
  {
    id: "b2c3d4e5",
    name: "Pavillon Étoile",
    city: SYNTHETIC_CITIES[1],
    url: "https://example.invalid/venue/pavillon-etoile",
  },
  {
    id: "c3d4e5f6",
    name: "Signal Rooftop Stage",
    // Intentionally omits optional city
    url: "https://example.invalid/venue/signal-rooftop-stage",
  },
];

/**
 * Fictional setlist records (5 total, producing 3 deterministic pages when
 * paginated at 2 items per page). Covers 7-char and 8-char hex setlist IDs,
 * DST spring-forward UTC timestamps, tours, notes, covers, guest appearances,
 * taped intros, multiple encores, international/missing cities, and empty sets.
 */
export const SYNTHETIC_SETLISTS: readonly Setlist[] = [
  {
    id: "a0000001",
    versionId: "v1a00001",
    eventDate: "14-05-2025",
    lastUpdated: "2025-05-15T09:15:00.000+0000",
    artist: SYNTHETIC_ARTISTS[0],
    venue: SYNTHETIC_VENUES[0],
    tour: { name: "Carrier Wave Tour" },
    sets: {
      set: [
        {
          name: "Main Set",
          song: [
            { name: "Beacon Prelude", tape: true, info: "Walk-on intro" },
            { name: "Static Horizon" },
            {
              name: "Glass Compass",
              cover: SYNTHETIC_ARTISTS[1],
              info: "Acoustic arrangement",
            },
            {
              name: "Meridian Pulse",
              with: SYNTHETIC_ARTISTS[2],
              info: "Extended outro",
            },
          ],
        },
        {
          encore: 1,
          song: [{ name: "Harbor Lights Reprise" }],
        },
      ],
    },
    info: "Fictional archive showcase recording",
    url: "https://example.invalid/setlist/the-signal-drift/2025/a0000001",
  },
  {
    // 7-character hex setlist ID (valid per SetlistIdSchema)
    id: "b000002",
    versionId: "v1b00002",
    eventDate: "28-02-2025",
    lastUpdated: "2025-03-01T18:40:00.000+0000",
    artist: SYNTHETIC_ARTISTS[0],
    venue: SYNTHETIC_VENUES[1],
    sets: {
      set: [
        {
          song: [{ name: "Night Harbor" }, { name: "Signal Drift" }],
        },
        {
          encore: 1,
          song: [{ name: "Paper Lanterns" }],
        },
        {
          encore: 2,
          song: [{ name: "Final Beacon" }],
        },
      ],
    },
    url: "https://example.invalid/setlist/the-signal-drift/2025/b000002",
  },
  {
    id: "c0000003",
    versionId: "v1c00003",
    eventDate: "09-03-2025",
    // Valid UTC timestamp during US DST spring-forward hour (deterministic UTC check)
    lastUpdated: "2025-03-09T02:30:00.000+0000",
    artist: SYNTHETIC_ARTISTS[0],
    venue: SYNTHETIC_VENUES[2],
    // Intentionally empty sets array
    sets: { set: [] },
    url: "https://example.invalid/setlist/the-signal-drift/2025/c0000003",
  },
  {
    id: "d0000004",
    versionId: "v1d00004",
    eventDate: "19-11-2024",
    lastUpdated: "2024-11-20T12:00:00.000+0000",
    artist: SYNTHETIC_ARTISTS[1],
    venue: SYNTHETIC_VENUES[0],
    sets: {
      set: [
        {
          song: [{ name: "Glass Compass" }, { name: "Winter Meridian" }],
        },
      ],
    },
    url: "https://example.invalid/setlist/kestrel-choir/2024/d0000004",
  },
  {
    id: "e0000005",
    versionId: "v1e00005",
    eventDate: "01-01-2026",
    lastUpdated: "2026-01-02T04:05:00.000+0000",
    artist: SYNTHETIC_ARTISTS[3],
    venue: SYNTHETIC_VENUES[1],
    tour: { name: "Solstice Drift" },
    sets: {
      set: [
        {
          name: "Midnight Set",
          song: [{ name: "Aurore" }, { name: "Nuit Polaire" }],
        },
      ],
    },
    url: "https://example.invalid/setlist/echo-boreal/2026/e0000005",
  },
];

/**
 * Fictional user profile with associated attended and edited setlist IDs.
 */
export type SyntheticUserRecord = {
  profile: User;
  attendedIds: readonly string[];
  editedIds: readonly string[];
};

/**
 * Fictional user records covering full optional fields and minimal profiles with
 * characters that require percent-encoding (`space` and `/`).
 */
export const SYNTHETIC_USERS: readonly SyntheticUserRecord[] = [
  {
    profile: {
      userId: "synth-listener",
      fullname: "Morgan Mercer",
      lastFm: "https://example.invalid/lastfm/synth-listener",
      twitter: "@synth_listener",
      website: "https://example.invalid/u/synth-listener",
      about: "Fictional live-archive curator",
      url: "https://example.invalid/user/synth-listener",
    },
    attendedIds: ["a0000001", "b000002", "c0000003"],
    editedIds: ["a0000001", "d0000004"],
  },
  {
    profile: {
      userId: "alex rivera/42",
      // Intentionally omits all optional profile fields
    },
    attendedIds: ["e0000005"],
    editedIds: ["b000002"],
  },
];

/** Convenience IDs exported for tests and playground defaults */
export const SYNTHETIC_IDS = {
  artistPrimary: SYNTHETIC_ARTISTS[0].mbid,
  artistMinimal: SYNTHETIC_ARTISTS[1].mbid,
  artistUnicode: SYNTHETIC_ARTISTS[3].mbid,
  artistMissing: "99999999-9999-4999-8999-999999999999",
  cityWithState: SYNTHETIC_CITIES[0].id,
  cityInternational: SYNTHETIC_CITIES[1].id,
  venueWithState: SYNTHETIC_VENUES[0].id,
  venueInternational: SYNTHETIC_VENUES[1].id,
  venueWithoutCity: SYNTHETIC_VENUES[2].id,
  setlistRich: SYNTHETIC_SETLISTS[0].id,
  setlistSevenChar: SYNTHETIC_SETLISTS[1].id,
  setlistEmptySets: SYNTHETIC_SETLISTS[2].id,
  userFull: SYNTHETIC_USERS[0].profile.userId,
  userEncoded: SYNTHETIC_USERS[1].profile.userId,
} as const;
