/**
 * @file cli.ts
 * @description Small, offline-first local developer playground and agent-friendly
 * CLI harness for `setlistfm-ts`. Defaults to local synthetic fixtures (no API key
 * required). Supports deliberate, bounded, process-env-only `--live` opt-in.
 * @author tkozzer
 * @module playground/cli
 */

import type { SetlistFMClientPublic } from "setlistfm-ts";

import { pathToFileURL } from "node:url";
import {
  createSetlistFMClient,
  extractPaginationInfo,
  getNextPageParams,
  NotFoundError,
  RateLimitProfile,
  ValidationError,
} from "setlistfm-ts";

import { createSyntheticFetch, startSyntheticServer } from "../tests/fixtures/mockServer";
import { SYNTHETIC_IDS } from "../tests/fixtures/syntheticData";

export type PlaygroundScenario =
  | "overview"
  | "artists"
  | "cities"
  | "countries"
  | "setlists"
  | "users"
  | "venues"
  | "pagination"
  | "errors"
  | "all";

export type PlaygroundEndpoint =
  | "getArtist"
  | "getArtistSetlists"
  | "searchArtists"
  | "getCityByGeoId"
  | "searchCities"
  | "searchCountries"
  | "getSetlist"
  | "searchSetlists"
  | "getUser"
  | "getUserAttended"
  | "getUserEdited"
  | "getVenue"
  | "getVenueSetlists"
  | "searchVenues";

export type PlaygroundOptions = {
  scenario: PlaygroundScenario;
  endpoint?: PlaygroundEndpoint;
  id?: string;
  query?: string;
  country?: string;
  year?: number;
  page?: number;
  transport: "http" | "fetch";
  json: boolean;
  list: boolean;
  help: boolean;
  live: boolean;
  maxRequests: number;
};

export type PlaygroundResult = {
  mode: "offline" | "live";
  transport: "http" | "fetch" | "live-fetch";
  target: string;
  requestsMade: number;
  data: unknown;
};

const SCENARIOS: readonly PlaygroundScenario[] = [
  "overview",
  "artists",
  "cities",
  "countries",
  "setlists",
  "users",
  "venues",
  "pagination",
  "errors",
  "all",
];

const ENDPOINTS: readonly PlaygroundEndpoint[] = [
  "getArtist",
  "getArtistSetlists",
  "searchArtists",
  "getCityByGeoId",
  "searchCities",
  "searchCountries",
  "getSetlist",
  "searchSetlists",
  "getUser",
  "getUserAttended",
  "getUserEdited",
  "getVenue",
  "getVenueSetlists",
  "searchVenues",
];

const MAX_LIVE_REQUEST_CAP = 5;

function readFlagValue(args: readonly string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

/**
 * Parses CLI flags into validated {@link PlaygroundOptions}.
 */
export function parsePlaygroundArgs(args: readonly string[]): PlaygroundOptions {
  const opts: PlaygroundOptions = {
    scenario: "overview",
    transport: "http",
    json: false,
    list: false,
    help: false,
    live: false,
    maxRequests: 2,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case "--":
        break;
      case "--help":
      case "-h":
        opts.help = true;
        break;
      case "--list":
        opts.list = true;
        break;
      case "--json":
        opts.json = true;
        break;
      case "--live":
        opts.live = true;
        break;
      case "--scenario": {
        const val = readFlagValue(args, i, arg);
        i++;
        if (!SCENARIOS.includes(val as PlaygroundScenario)) {
          throw new Error(`Unknown scenario "${val}". Valid: ${SCENARIOS.join(", ")}`);
        }
        opts.scenario = val as PlaygroundScenario;
        break;
      }
      case "--endpoint": {
        const val = readFlagValue(args, i, arg);
        i++;
        if (!ENDPOINTS.includes(val as PlaygroundEndpoint)) {
          throw new Error(`Unknown endpoint "${val}". Valid: ${ENDPOINTS.join(", ")}`);
        }
        opts.endpoint = val as PlaygroundEndpoint;
        break;
      }
      case "--transport": {
        const val = readFlagValue(args, i, arg);
        i++;
        if (val !== "http" && val !== "fetch") {
          throw new Error(`Unknown transport "${val}". Valid: http, fetch`);
        }
        opts.transport = val;
        break;
      }
      case "--id":
        opts.id = readFlagValue(args, i, arg);
        i++;
        break;
      case "--query":
        opts.query = readFlagValue(args, i, arg);
        i++;
        break;
      case "--country":
        opts.country = readFlagValue(args, i, arg);
        i++;
        break;
      case "--year": {
        const raw = Number.parseInt(readFlagValue(args, i, arg), 10);
        i++;
        if (!Number.isInteger(raw)) throw new TypeError("--year must be an integer");
        opts.year = raw;
        break;
      }
      case "--page": {
        const raw = Number.parseInt(readFlagValue(args, i, arg), 10);
        i++;
        if (!Number.isInteger(raw)) throw new TypeError("--page must be an integer");
        opts.page = raw;
        break;
      }
      case "--max-requests": {
        const raw = Number.parseInt(readFlagValue(args, i, arg), 10);
        i++;
        if (!Number.isInteger(raw) || raw < 1 || raw > MAX_LIVE_REQUEST_CAP) {
          throw new Error(
            `--max-requests must be an integer between 1 and ${MAX_LIVE_REQUEST_CAP}`,
          );
        }
        opts.maxRequests = raw;
        break;
      }
      default:
        throw new Error(`Unknown option "${arg}". Pass --help for usage.`);
    }
  }

  return opts;
}

function createBoundedFetch(
  baseFetch: typeof globalThis.fetch,
  maxRequests: number,
  counter: { count: number },
): typeof globalThis.fetch {
  return (input, init) => {
    if (counter.count >= maxRequests) {
      return Promise.reject(
        new Error(
          `Playground request budget exceeded (${maxRequests} requests max in live mode). Refusing further outbound calls.`,
        ),
      );
    }
    counter.count += 1;
    return baseFetch(input, init);
  };
}

async function runEndpointCall(
  client: SetlistFMClientPublic,
  opts: PlaygroundOptions,
): Promise<unknown> {
  const ep = opts.endpoint!;
  switch (ep) {
    case "getArtist":
      return client.getArtist(opts.id ?? SYNTHETIC_IDS.artistPrimary);
    case "getArtistSetlists":
      return client.getArtistSetlists(opts.id ?? SYNTHETIC_IDS.artistPrimary, opts.page ?? 1);
    case "searchArtists":
      return client.searchArtists({
        artistName: opts.query ?? "The Signal Drift",
        p: opts.page ?? 1,
      });
    case "getCityByGeoId":
      return client.getCityByGeoId(opts.id ?? SYNTHETIC_IDS.cityWithState);
    case "searchCities":
      return client.searchCities({
        name: opts.query,
        country: opts.country,
        p: opts.page ?? 1,
      });
    case "searchCountries":
      return client.searchCountries();
    case "getSetlist":
      return client.getSetlist(opts.id ?? SYNTHETIC_IDS.setlistRich);
    case "searchSetlists":
      return client.searchSetlists({
        artistName: opts.query ?? "The Signal Drift",
        year: opts.year,
        p: opts.page ?? 1,
      });
    case "getUser":
      return client.getUser(opts.id ?? SYNTHETIC_IDS.userFull);
    case "getUserAttended":
      return client.getUserAttended(opts.id ?? SYNTHETIC_IDS.userFull, opts.page ?? 1);
    case "getUserEdited":
      return client.getUserEdited(opts.id ?? SYNTHETIC_IDS.userFull, opts.page ?? 1);
    case "getVenue":
      return client.getVenue(opts.id ?? SYNTHETIC_IDS.venueWithState);
    case "getVenueSetlists":
      return client.getVenueSetlists(opts.id ?? SYNTHETIC_IDS.venueWithState, opts.page ?? 1);
    case "searchVenues":
      return client.searchVenues({
        name: opts.query,
        country: opts.country,
        p: opts.page ?? 1,
      });
  }
}

async function runScenario(
  client: SetlistFMClientPublic,
  scenario: PlaygroundScenario,
): Promise<unknown> {
  switch (scenario) {
    case "overview": {
      const artist = await client.getArtist(SYNTHETIC_IDS.artistPrimary);
      const setlists = await client.searchSetlists({ artistMbid: artist.mbid, p: 1 });
      const venue = await client.getVenue(SYNTHETIC_IDS.venueWithState);
      const city = await client.getCityByGeoId(SYNTHETIC_IDS.cityInternational);
      const countries = await client.searchCountries();
      const attended = await client.getUserAttended(SYNTHETIC_IDS.userFull, 1);
      return {
        artist: { mbid: artist.mbid, name: artist.name },
        setlists: extractPaginationInfo(setlists),
        venue: { id: venue.id, name: venue.name },
        city: { id: city.id, name: city.name, state: city.state ?? null },
        countriesCount: countries.country.length,
        userAttended: extractPaginationInfo(attended),
      };
    }
    case "artists":
      return {
        artist: await client.getArtist(SYNTHETIC_IDS.artistPrimary),
        search: await client.searchArtists({ artistName: "Kestrel" }),
        setlistsPage1: await client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, 1),
      };
    case "cities":
      return {
        withState: await client.getCityByGeoId(SYNTHETIC_IDS.cityWithState),
        international: await client.getCityByGeoId(SYNTHETIC_IDS.cityInternational),
        search: await client.searchCities({ country: "XA" }),
      };
    case "countries":
      return await client.searchCountries();
    case "setlists":
      return {
        rich: await client.getSetlist(SYNTHETIC_IDS.setlistRich),
        sevenCharId: await client.getSetlist(SYNTHETIC_IDS.setlistSevenChar),
        emptySets: await client.getSetlist(SYNTHETIC_IDS.setlistEmptySets),
        search2025: await client.searchSetlists({ year: 2025, p: 1 }),
      };
    case "users":
      return {
        profile: await client.getUser(SYNTHETIC_IDS.userFull),
        encodedProfile: await client.getUser(SYNTHETIC_IDS.userEncoded),
        attended: await client.getUserAttended(SYNTHETIC_IDS.userFull, 1),
        edited: await client.getUserEdited(SYNTHETIC_IDS.userFull, 1),
      };
    case "venues":
      return {
        withCity: await client.getVenue(SYNTHETIC_IDS.venueWithState),
        withoutCity: await client.getVenue(SYNTHETIC_IDS.venueWithoutCity),
        search: await client.searchVenues({ name: "Harborline" }),
        setlists: await client.getVenueSetlists(SYNTHETIC_IDS.venueWithState, 1),
      };
    case "pagination": {
      const pages: Array<{ page: number; ids: string[]; hasNextPage: boolean }> = [];
      let page = 1;
      while (true) {
        const res = await client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, page);
        const info = extractPaginationInfo(res);
        pages.push({
          page: info.currentPage,
          ids: res.setlist.map((s) => s.id),
          hasNextPage: info.hasNextPage,
        });
        const next = getNextPageParams(info);
        if (!next?.p) break;
        page = next.p;
      }
      return { totalPagesTraversed: pages.length, pages };
    }
    case "errors": {
      const notFound = await client
        .getArtist(SYNTHETIC_IDS.artistMissing)
        .catch((err: unknown) => ({
          error: err instanceof NotFoundError ? err.name : String(err),
          statusCode: err instanceof NotFoundError ? err.statusCode : undefined,
          message: err instanceof Error ? err.message : String(err),
        }));
      const invalidPage = await client
        .getArtistSetlists(SYNTHETIC_IDS.artistPrimary, 0)
        .catch((err: unknown) => ({
          error: err instanceof ValidationError ? err.name : String(err),
          field: err instanceof ValidationError ? err.field : undefined,
          message: err instanceof Error ? err.message : String(err),
        }));
      return { notFound, invalidPage };
    }
    case "all": {
      return {
        overview: await runScenario(client, "overview"),
        pagination: await runScenario(client, "pagination"),
        errors: await runScenario(client, "errors"),
      };
    }
  }
}

/**
 * Executes the local developer playground in offline synthetic mode (default) or
 * strictly gated, bounded live mode.
 */
export async function runPlayground(
  opts: PlaygroundOptions,
  env: Record<string, string | undefined> = process.env,
): Promise<PlaygroundResult> {
  if (opts.live) {
    if (env.SETLISTFM_ALLOW_LIVE !== "1") {
      throw new Error(
        "Live mode is disabled by default. To opt in deliberately, pass --live AND set SETLISTFM_ALLOW_LIVE=1 and SETLISTFM_API_KEY in your local process environment.",
      );
    }
    const apiKey = env.SETLISTFM_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        "Live mode requires SETLISTFM_API_KEY in your local process environment (never commit keys or pass them as CLI arguments).",
      );
    }
    if (!opts.endpoint) {
      throw new Error(
        "Live mode requires an explicit --endpoint <name> call to keep outbound API usage strictly bounded.",
      );
    }

    const counter = { count: 0 };
    const client = createSetlistFMClient({
      apiKey,
      userAgent: "setlistfm-ts-local-playground/1.0",
      rateLimit: { profile: RateLimitProfile.STANDARD },
      fetch: createBoundedFetch(globalThis.fetch, opts.maxRequests, counter),
    });

    const data = await runEndpointCall(client, opts);
    return {
      mode: "live",
      transport: "live-fetch",
      target: opts.endpoint,
      requestsMade: counter.count,
      data,
    };
  }

  // Offline synthetic mode (default — zero external network calls, no credentials needed)
  if (opts.transport === "fetch") {
    const transport = createSyntheticFetch({ itemsPerPage: 2 });
    const client = createSetlistFMClient({
      apiKey: "offline-playground-key",
      userAgent: "setlistfm-ts-playground/1.0",
      fetch: transport.fetch,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    const data = opts.endpoint
      ? await runEndpointCall(client, opts)
      : await runScenario(client, opts.scenario);
    return {
      mode: "offline",
      transport: "fetch",
      target: opts.endpoint ?? opts.scenario,
      requestsMade: transport.recorded.length,
      data,
    };
  }

  const server = await startSyntheticServer({ itemsPerPage: 2 });
  try {
    const client = createSetlistFMClient({
      apiKey: "offline-playground-key",
      userAgent: "setlistfm-ts-playground/1.0",
      baseUrl: server.baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    const data = opts.endpoint
      ? await runEndpointCall(client, opts)
      : await runScenario(client, opts.scenario);
    return {
      mode: "offline",
      transport: "http",
      target: opts.endpoint ?? opts.scenario,
      requestsMade: server.recorded.length,
      data,
    };
  } finally {
    await server.close();
  }
}

function printHelp(): void {
  console.log(`setlistfm-ts Local Playground (offline synthetic fixtures by default)

Usage:
  pnpm playground [options]

Options:
  --list                     List available scenarios and endpoints
  --scenario <name>          Run an offline scenario (default: overview)
  --endpoint <name>          Call a single endpoint directly (all 14 supported)
  --transport <http|fetch>   Offline transport: local 127.0.0.1 HTTP (default) or mock fetch
  --id <value>               Resource ID for --endpoint (mbid, geoId, setlistId, venueId, userId)
  --query <text>             Search name/query for search endpoints
  --country <code>           ISO country code filter
  --year <yyyy>              Year filter for searchSetlists
  --page <n>                 1-based page number
  --json                     Emit machine-readable JSON (agent-friendly)
  --live                     Opt into live api.setlist.fm (requires SETLISTFM_ALLOW_LIVE=1,
                             SETLISTFM_API_KEY env var, and an explicit --endpoint)
  --max-requests <1..5>      Hard request cap for --live mode (default: 2)
  -h, --help                 Show this help message
`);
}

async function main(): Promise<void> {
  const opts = parsePlaygroundArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }
  if (opts.list) {
    const payload = {
      mode: "offline-default",
      scenarios: SCENARIOS,
      endpoints: ENDPOINTS,
      syntheticIds: SYNTHETIC_IDS,
    };
    if (opts.json) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      console.log("Scenarios:", SCENARIOS.join(", "));
      console.log("Endpoints:", ENDPOINTS.join(", "));
      console.log("Sample synthetic IDs:", JSON.stringify(SYNTHETIC_IDS, null, 2));
    }
    return;
  }

  const result = await runPlayground(opts);
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      `[setlistfm-ts playground] mode=${result.mode} transport=${result.transport} target=${result.target} requests=${result.requestsMade}`,
    );
    console.log(JSON.stringify(result.data, null, 2));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
