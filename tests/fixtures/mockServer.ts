/**
 * @file mockServer.ts
 * @description Reusable offline-first synthetic Setlist.fm API v1.0 router,
 * in-memory native `fetch` mock transport, and local `127.0.0.1` loopback HTTP
 * fixture server shared by contract tests, regression tests, and the local
 * developer playground.
 * @author tkozzer
 * @module tests/fixtures/mockServer
 */

import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { createServer } from "node:http";

import {
  SYNTHETIC_ARTISTS,
  SYNTHETIC_CITIES,
  SYNTHETIC_COUNTRIES,
  SYNTHETIC_SETLISTS,
  SYNTHETIC_USERS,
  SYNTHETIC_VENUES,
} from "./syntheticData";

/** Recorded request metadata captured by the synthetic mock transport or server. */
export type RecordedSyntheticRequest = {
  method: string;
  url: string;
  pathname: string;
  search: string;
  headers: Record<string, string | undefined>;
};

/** Response emitted by the pure synthetic API router. */
export type SyntheticRouterResponse = {
  status: number;
  headers?: Record<string, string>;
  body: string;
};

/** Optional custom handler for fault injection in tests. */
export type SyntheticOverrideHandler = (
  req: RecordedSyntheticRequest,
) => SyntheticRouterResponse | Promise<SyntheticRouterResponse> | undefined;

/** Configuration options for the synthetic API router and transports. */
export type SyntheticMockOptions = {
  /** Number of items per page for paginated endpoints (default: 2 for multi-page determinism) */
  itemsPerPage?: number;
  /** Optional custom fault-injection handler invoked before default routing */
  overrideHandler?: SyntheticOverrideHandler;
};

const BASE_PREFIX = "/rest/1.0";

function jsonResponse(
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): SyntheticRouterResponse {
  return {
    status,
    headers: { "content-type": "application/json", ...extraHeaders },
    body: JSON.stringify(payload),
  };
}

function notFoundResponse(message = "not found"): SyntheticRouterResponse {
  return jsonResponse(404, { code: 404, status: "Not Found", message });
}

function paginate<T>(
  items: readonly T[],
  pageParam: string | null,
  itemsPerPage: number,
): { page: number; total: number; itemsPerPage: number; slice: T[] } | null {
  const page = pageParam ? Number.parseInt(pageParam, 10) : 1;
  if (!Number.isInteger(page) || page < 1) {
    return null;
  }
  const total = items.length;
  if (total === 0) {
    return null;
  }
  const start = (page - 1) * itemsPerPage;
  const slice = items.slice(start, start + itemsPerPage);
  if (slice.length === 0) {
    return null;
  }
  return { page, total, itemsPerPage, slice };
}

function normalizeHeaderMap(
  rawHeaders: IncomingMessage["headers"] | HeadersInit | undefined,
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  if (!rawHeaders) return out;
  if (rawHeaders instanceof Headers) {
    rawHeaders.forEach((value, key) => {
      out[key.toLowerCase()] = value;
    });
    return out;
  }
  if (Array.isArray(rawHeaders)) {
    for (const [key, value] of rawHeaders) {
      out[key.toLowerCase()] = value;
    }
    return out;
  }
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (Array.isArray(value)) {
      out[key.toLowerCase()] = value.join(", ");
    } else if (typeof value === "string") {
      out[key.toLowerCase()] = value;
    }
  }
  return out;
}

function includesCi(haystack: string | undefined, needle: string | null): boolean {
  if (!needle) return true;
  if (!haystack) return false;
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

function equalsCi(value: string | undefined, expected: string | null): boolean {
  if (!expected) return true;
  if (!value) return false;
  return value.toLowerCase() === expected.toLowerCase();
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Pure deterministic Setlist.fm REST API v1.0 router backed solely by original
 * synthetic fixtures. Supports all 14 callable endpoints, real filtering,
 * deterministic pagination, auth error simulation, and upstream deprecation behavior.
 */
export function routeSyntheticApiRequest(
  req: RecordedSyntheticRequest,
  itemsPerPage = 2,
): SyntheticRouterResponse {
  // Enforce API key header semantics
  const apiKey = req.headers["x-api-key"];
  if (!apiKey || apiKey === "invalid-key") {
    return jsonResponse(401, { code: 401, status: "Unauthorized", message: "Invalid API key" });
  }
  if (apiKey === "forbidden-key") {
    return jsonResponse(403, { code: 403, status: "Forbidden", message: "Access denied" });
  }

  const relativePath = req.pathname.startsWith(BASE_PREFIX)
    ? req.pathname.slice(BASE_PREFIX.length)
    : req.pathname;
  const searchParams = new URLSearchParams(req.search);

  // 1. GET /artist/{mbid}
  const artistMatch = /^\/artist\/([^/]+)$/.exec(relativePath);
  if (artistMatch) {
    const mbid = decodeSegment(artistMatch[1]);
    const artist = SYNTHETIC_ARTISTS.find((a) => a.mbid.toLowerCase() === mbid.toLowerCase());
    return artist ? jsonResponse(200, structuredClone(artist)) : notFoundResponse();
  }

  // 2. GET /artist/{mbid}/setlists
  const artistSetlistsMatch = /^\/artist\/([^/]+)\/setlists$/.exec(relativePath);
  if (artistSetlistsMatch) {
    const mbid = decodeSegment(artistSetlistsMatch[1]);
    const matches = SYNTHETIC_SETLISTS.filter(
      (s) => s.artist.mbid.toLowerCase() === mbid.toLowerCase(),
    );
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "setlists",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      setlist: structuredClone(paged.slice),
    });
  }

  // 3. GET /search/artists
  if (relativePath === "/search/artists") {
    const artistMbid = searchParams.get("artistMbid");
    const artistName = searchParams.get("artistName");
    const sort = searchParams.get("sort");
    let matches = SYNTHETIC_ARTISTS.filter(
      (a) => equalsCi(a.mbid, artistMbid) && includesCi(a.name, artistName),
    );
    if (sort === "sortName") {
      matches = [...matches].sort((a, b) => a.sortName.localeCompare(b.sortName));
    }
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "artists",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      artist: structuredClone(paged.slice),
    });
  }

  // 4. GET /city/{geoId}
  const cityMatch = /^\/city\/([^/]+)$/.exec(relativePath);
  if (cityMatch) {
    const geoId = decodeSegment(cityMatch[1]);
    const city = SYNTHETIC_CITIES.find((c) => c.id === geoId);
    return city ? jsonResponse(200, structuredClone(city)) : notFoundResponse();
  }

  // 5. GET /search/cities
  if (relativePath === "/search/cities") {
    const matches = SYNTHETIC_CITIES.filter(
      (c) =>
        includesCi(c.name, searchParams.get("name")) &&
        equalsCi(c.country.code, searchParams.get("country")) &&
        includesCi(c.state, searchParams.get("state")) &&
        equalsCi(c.stateCode, searchParams.get("stateCode")),
    );
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "cities",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      cities: structuredClone(paged.slice),
    });
  }

  // 6. GET /search/countries
  if (relativePath === "/search/countries") {
    return jsonResponse(200, {
      type: "countries",
      itemsPerPage: 250,
      page: 1,
      total: SYNTHETIC_COUNTRIES.length,
      country: structuredClone(SYNTHETIC_COUNTRIES),
    });
  }

  // Deprecated upstream route: GET /setlist/version/{versionId} always returns 404
  if (/^\/setlist\/version\/[^/]+$/.test(relativePath)) {
    return notFoundResponse("deprecated endpoint");
  }

  // 7. GET /setlist/{setlistId}
  const setlistMatch = /^\/setlist\/([^/]+)$/.exec(relativePath);
  if (setlistMatch) {
    const setlistId = decodeSegment(setlistMatch[1]);
    const setlist = SYNTHETIC_SETLISTS.find((s) => s.id === setlistId);
    return setlist ? jsonResponse(200, structuredClone(setlist)) : notFoundResponse();
  }

  // 8. GET /search/setlists
  if (relativePath === "/search/setlists") {
    const matches = SYNTHETIC_SETLISTS.filter((s) => {
      const yearParam = searchParams.get("year");
      const eventYear = s.eventDate.split("-")[2];
      return (
        equalsCi(s.artist.mbid, searchParams.get("artistMbid")) &&
        includesCi(s.artist.name, searchParams.get("artistName")) &&
        equalsCi(s.venue.id, searchParams.get("venueId")) &&
        includesCi(s.venue.name, searchParams.get("venueName")) &&
        equalsCi(s.venue.city?.id, searchParams.get("cityId")) &&
        includesCi(s.venue.city?.name, searchParams.get("cityName")) &&
        includesCi(s.venue.city?.state, searchParams.get("state")) &&
        equalsCi(s.venue.city?.stateCode, searchParams.get("stateCode")) &&
        equalsCi(s.venue.city?.country.code, searchParams.get("countryCode")) &&
        includesCi(s.tour?.name, searchParams.get("tourName")) &&
        equalsCi(s.eventDate, searchParams.get("date")) &&
        (!yearParam || eventYear === yearParam)
      );
    });
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "setlists",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      setlist: structuredClone(paged.slice),
    });
  }

  // 9. GET /venue/{venueId}
  const venueMatch = /^\/venue\/([^/]+)$/.exec(relativePath);
  if (venueMatch) {
    const venueId = decodeSegment(venueMatch[1]);
    const venue = SYNTHETIC_VENUES.find((v) => v.id === venueId);
    return venue ? jsonResponse(200, structuredClone(venue)) : notFoundResponse();
  }

  // 10. GET /venue/{venueId}/setlists
  const venueSetlistsMatch = /^\/venue\/([^/]+)\/setlists$/.exec(relativePath);
  if (venueSetlistsMatch) {
    const venueId = decodeSegment(venueSetlistsMatch[1]);
    const matches = SYNTHETIC_SETLISTS.filter((s) => s.venue.id === venueId);
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "setlists",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      setlist: structuredClone(paged.slice),
    });
  }

  // 11. GET /search/venues
  if (relativePath === "/search/venues") {
    const matches = SYNTHETIC_VENUES.filter(
      (v) =>
        includesCi(v.name, searchParams.get("name")) &&
        equalsCi(v.city?.id, searchParams.get("cityId")) &&
        includesCi(v.city?.name, searchParams.get("cityName")) &&
        includesCi(v.city?.state, searchParams.get("state")) &&
        equalsCi(v.city?.stateCode, searchParams.get("stateCode")) &&
        equalsCi(v.city?.country.code, searchParams.get("country")),
    );
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "venues",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      venue: structuredClone(paged.slice),
    });
  }

  // 12. GET /user/{userId} (deprecated upstream: always returns 200 even if user doesn't exist)
  const userMatch = /^\/user\/([^/]+)$/.exec(relativePath);
  if (userMatch) {
    const userId = decodeSegment(userMatch[1]);
    const record = SYNTHETIC_USERS.find((u) => u.profile.userId === userId);
    return jsonResponse(200, structuredClone(record?.profile ?? { userId }));
  }

  // 13. GET /user/{userId}/attended
  const userAttendedMatch = /^\/user\/([^/]+)\/attended$/.exec(relativePath);
  if (userAttendedMatch) {
    const userId = decodeSegment(userAttendedMatch[1]);
    const record = SYNTHETIC_USERS.find((u) => u.profile.userId === userId);
    if (!record) return notFoundResponse();
    const matches = record.attendedIds
      .map((id) => SYNTHETIC_SETLISTS.find((s) => s.id === id))
      .filter((s): s is (typeof SYNTHETIC_SETLISTS)[number] => s !== undefined);
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "setlists",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      setlist: structuredClone(paged.slice),
    });
  }

  // 14. GET /user/{userId}/edited
  const userEditedMatch = /^\/user\/([^/]+)\/edited$/.exec(relativePath);
  if (userEditedMatch) {
    const userId = decodeSegment(userEditedMatch[1]);
    const record = SYNTHETIC_USERS.find((u) => u.profile.userId === userId);
    if (!record) return notFoundResponse();
    const matches = record.editedIds
      .map((id) => SYNTHETIC_SETLISTS.find((s) => s.id === id))
      .filter((s): s is (typeof SYNTHETIC_SETLISTS)[number] => s !== undefined);
    const paged = paginate(matches, searchParams.get("p"), itemsPerPage);
    if (!paged) return notFoundResponse();
    return jsonResponse(200, {
      type: "setlists",
      itemsPerPage: paged.itemsPerPage,
      page: paged.page,
      total: paged.total,
      setlist: structuredClone(paged.slice),
    });
  }

  return notFoundResponse();
}

/** Handle returned by {@link createSyntheticFetch}. */
export type SyntheticFetchTransport = {
  fetch: typeof globalThis.fetch;
  recorded: RecordedSyntheticRequest[];
  setOverride: (handler: SyntheticOverrideHandler | null) => void;
  reset: () => void;
};

/**
 * Creates a zero-socket, in-memory `fetch` mock transport backed by the synthetic
 * Setlist.fm API v1.0 router. Honors `AbortSignal` and supports custom fault injection.
 */
export function createSyntheticFetch(options: SyntheticMockOptions = {}): SyntheticFetchTransport {
  const itemsPerPage = options.itemsPerPage ?? 2;
  const recorded: RecordedSyntheticRequest[] = [];
  let overrideHandler: SyntheticOverrideHandler | null = options.overrideHandler ?? null;

  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    if (init?.signal?.aborted) {
      throw new DOMException("The operation was aborted", "AbortError");
    }

    const rawUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const parsed = new URL(rawUrl);
    const req: RecordedSyntheticRequest = {
      method: (init?.method ?? "GET").toUpperCase(),
      url: `${parsed.pathname}${parsed.search}`,
      pathname: parsed.pathname,
      search: parsed.search,
      headers: normalizeHeaderMap(init?.headers),
    };
    recorded.push(req);

    const routed =
      (overrideHandler ? await overrideHandler(req) : undefined) ??
      routeSyntheticApiRequest(req, itemsPerPage);

    return new Response(routed.body, {
      status: routed.status,
      headers: routed.headers,
    });
  };

  return {
    fetch: mockFetch,
    recorded,
    setOverride: (handler) => {
      overrideHandler = handler;
    },
    reset: () => {
      recorded.length = 0;
      overrideHandler = options.overrideHandler ?? null;
    },
  };
}

/** Raw Node HTTP override hook for low-level timeout/socket/redirect testing. */
export type RawHttpOverrideHandler = (req: IncomingMessage, res: ServerResponse) => void;

/** Handle returned by {@link startSyntheticServer}. */
export type SyntheticHttpServer = {
  server: Server;
  baseUrl: string;
  recorded: RecordedSyntheticRequest[];
  setOverride: (handler: SyntheticOverrideHandler | null) => void;
  setRawHandler: (handler: RawHttpOverrideHandler | null) => void;
  reset: () => void;
  close: () => Promise<void>;
};

/**
 * Starts a local loopback (`127.0.0.1` ephemeral port) HTTP fixture server backed
 * by the original synthetic Setlist.fm dataset.
 */
export async function startSyntheticServer(
  options: SyntheticMockOptions = {},
): Promise<SyntheticHttpServer> {
  const itemsPerPage = options.itemsPerPage ?? 2;
  const recorded: RecordedSyntheticRequest[] = [];
  let overrideHandler: SyntheticOverrideHandler | null = options.overrideHandler ?? null;
  let rawHandler: RawHttpOverrideHandler | null = null;

  const server = createServer((req, res) => {
    const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
    const rec: RecordedSyntheticRequest = {
      method: (req.method ?? "GET").toUpperCase(),
      url: req.url ?? "/",
      pathname: parsed.pathname,
      search: parsed.search,
      headers: normalizeHeaderMap(req.headers),
    };
    recorded.push(rec);

    if (rawHandler) {
      rawHandler(req, res);
      return;
    }

    void (async () => {
      const routed =
        (overrideHandler ? await overrideHandler(rec) : undefined) ??
        routeSyntheticApiRequest(rec, itemsPerPage);
      res.writeHead(routed.status, routed.headers);
      res.end(routed.body);
    })().catch((err: unknown) => {
      if (!res.writableEnded) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: String(err) }));
      }
    });
  });

  await new Promise<void>((resolveReady) => {
    server.listen(0, "127.0.0.1", () => resolveReady());
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}${BASE_PREFIX}`;

  return {
    server,
    baseUrl,
    recorded,
    setOverride: (handler) => {
      overrideHandler = handler;
    },
    setRawHandler: (handler) => {
      rawHandler = handler;
    },
    reset: () => {
      recorded.length = 0;
      overrideHandler = options.overrideHandler ?? null;
      rawHandler = null;
    },
    close: () =>
      new Promise<void>((resolveClose, rejectClose) => {
        server.close((err) => (err ? rejectClose(err) : resolveClose()));
      }),
  };
}
