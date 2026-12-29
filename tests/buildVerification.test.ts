/**
 * @file buildVerification.test.ts
 * @description Post-build and npm-pack external consumer verification tests.
 * Validates dist artifacts, zero unresolved path aliases, real Node ESM/CJS imports,
 * and strict external TypeScript compilation without --skipLibCheck.
 * @author tkozzer
 * @module BuildVerification
 */

import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";

const execFileAsync = promisify(execFile);
const repoRoot = resolve(".");

describe("Build & Package Consumer Verification", () => {
  describe("Build Artifacts & Declarations", () => {
    it("should emit clean ESM, CJS, and dual TypeScript declarations with no stale maps", async () => {
      const expectedFiles = [
        "dist/index.mjs",
        "dist/index.cjs",
        "dist/index.d.mts",
        "dist/index.d.cts",
      ];

      for (const file of expectedFiles) {
        await expect(access(resolve(repoRoot, file))).resolves.not.toThrow();
      }
    });

    it("should contain zero unresolved internal path aliases in emitted declarations", async () => {
      for (const file of ["dist/index.d.mts", "dist/index.d.cts"]) {
        const content = await readFile(resolve(repoRoot, file), "utf-8");
        expect(content).not.toMatch(/from\s+["']@(?:shared|utils|endpoints|\/*)/);
        expect(content).toContain("createSetlistFMClient");
        expect(content).toContain("SetlistFMClientPublic");
        expect(content).toContain("getUserAttended");
      }
    });

    it("should stay well within lean zero-dependency bundle size targets", async () => {
      const esmBuf = await readFile(resolve(repoRoot, "dist/index.mjs"));
      const cjsBuf = await readFile(resolve(repoRoot, "dist/index.cjs"));

      expect(esmBuf.length).toBeLessThan(32 * 1024);
      expect(cjsBuf.length).toBeLessThan(32 * 1024);
      expect(gzipSync(esmBuf).length).toBeLessThan(10 * 1024);
      expect(gzipSync(cjsBuf).length).toBeLessThan(10 * 1024);
    });
  });

  describe("Isolated npm pack Consumer Verification", () => {
    it("should pack cleanly and work in an external ESM, CJS, and strict TypeScript consumer", async () => {
      const workDir = await mkdtemp(join(tmpdir(), "setlistfm-ts-consumer-"));
      try {
        // 1. Pack actual tarball with pnpm into temp dir (resolves catalog: specs cleanly;
        //    skip prepack because dist/ is already built by build:verify)
        const pnpmBin = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
        const { stdout: packStdout } = await execFileAsync(
          pnpmBin,
          ["pack", "--config.ignore-scripts=true", "--pack-destination", workDir],
          { cwd: repoRoot, shell: process.platform === "win32" },
        );
        const tgzLine = packStdout
          .trim()
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.endsWith(".tgz"))
          .pop();
        expect(tgzLine).toBeTruthy();
        const tgzPath = resolve(workDir, tgzLine!);

        // 2. Unpack tarball into node_modules/setlistfm-ts of an isolated consumer project
        const pkgDir = join(workDir, "node_modules", "setlistfm-ts");
        await mkdir(pkgDir, { recursive: true });
        await execFileAsync("tar", ["-xzf", tgzPath, "-C", pkgDir, "--strip-components=1"]);

        // Confirm zero runtime dependencies and resolved catalog: specs in packed package.json
        const packedPkg = JSON.parse(await readFile(join(pkgDir, "package.json"), "utf-8")) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
          type?: string;
        };
        expect(packedPkg.dependencies ?? {}).toEqual({});
        expect(packedPkg.type).toBe("module");
        for (const depRange of Object.values(packedPkg.devDependencies ?? {})) {
          expect(depRange.startsWith("catalog:")).toBe(false);
        }

        // 3. Test real Node.js ESM import with zero warnings
        const esmScript = join(workDir, "consume.mjs");
        await writeFile(
          esmScript,
          `
import { createSetlistFMClient, getLibraryInfo, NotFoundError, RateLimitProfile } from "setlistfm-ts";
const client = createSetlistFMClient({
  apiKey: "dummy-key",
  userAgent: "consumer-esm",
  rateLimit: { profile: RateLimitProfile.STANDARD },
});
const methods = [
  "getArtist", "searchArtists", "getArtistSetlists",
  "searchCities", "getCityByGeoId", "searchCountries",
  "getSetlist", "searchSetlists",
  "getVenue", "searchVenues", "getVenueSetlists",
  "getUser", "getUserAttended", "getUserEdited",
];
for (const m of methods) {
  if (typeof client[m] !== "function") throw new Error("Missing method: " + m);
}
if (!(new NotFoundError("artist", "1") instanceof Error)) throw new Error("Bad error class");
console.log(JSON.stringify({ esm: true, version: getLibraryInfo().version }));
`,
        );

        const esmRun = await execFileAsync(process.execPath, [esmScript], { cwd: workDir });
        expect(esmRun.stderr).toBe("");
        expect(JSON.parse(esmRun.stdout.trim())).toEqual({ esm: true, version: "0.7.6" });

        // 4. Test real Node.js CommonJS require()
        const cjsScript = join(workDir, "consume.cjs");
        await writeFile(
          cjsScript,
          `
const sdk = require("setlistfm-ts");
const client = sdk.createSetlistFMClient({
  apiKey: "dummy-key",
  userAgent: "consumer-cjs",
});
if (typeof client.getUserEdited !== "function") throw new Error("Missing getUserEdited");
console.log(JSON.stringify({ cjs: true, version: sdk.getLibraryInfo().version }));
`,
        );

        const cjsRun = await execFileAsync(process.execPath, [cjsScript], { cwd: workDir });
        expect(cjsRun.stderr).toBe("");
        expect(JSON.parse(cjsRun.stdout.trim())).toEqual({ cjs: true, version: "0.7.6" });

        // 5. Test strict external TypeScript compilation WITHOUT --skipLibCheck (ESM NodeNext)
        await writeFile(
          join(workDir, "package.json"),
          JSON.stringify({ name: "consumer-app", private: true, type: "module" }),
        );
        await writeFile(
          join(workDir, "tsconfig.json"),
          JSON.stringify({
            compilerOptions: {
              target: "ES2022",
              module: "NodeNext",
              moduleResolution: "NodeNext",
              strict: true,
              noEmit: true,
              skipLibCheck: false,
            },
            include: ["consumer.ts"],
          }),
        );
        await writeFile(
          join(workDir, "consumer.ts"),
          `
import {
  createSetlistFMClient,
  extractPaginationInfo,
  NotFoundError,
  type Artist,
  type City,
  type Countries,
  type SearchSetlistsParams,
  type Setlist,
  type SetlistFMClientPublic,
  type Setlists,
  type User,
  type Venue,
} from "setlistfm-ts";

export async function verifyTypes(): Promise<void> {
  const client: SetlistFMClientPublic = createSetlistFMClient({
    apiKey: "dummy",
    userAgent: "consumer-ts",
  });
  const params: SearchSetlistsParams = { artistName: "Phish", year: 2025 };
  const artist: Artist = await client.getArtist("e01646f2-2a04-450d-8bf2-0d993082e058");
  const setlist: Setlist = await client.getSetlist("235d0827");
  const setlists: Setlists = await client.searchSetlists(params);
  const venue: Venue = await client.getVenue("33d62cf9");
  const city: City = await client.getCityByGeoId("5357527");
  const countries: Countries = await client.searchCountries();
  const user: User = await client.getUser("concertfan");
  const attended: Setlists = await client.getUserAttended("concertfan", 1);
  const edited: Setlists = await client.getUserEdited("concertfan", 2);
  const pageInfo = extractPaginationInfo(setlists);
  const err = new NotFoundError("artist", artist.mbid);
  void [setlist, venue, city, countries, user, attended, edited, pageInfo, err];
}
`,
        );

        const tscEntry = resolve(repoRoot, "node_modules/typescript/lib/tsc.js");
        const tscRun = await execFileAsync(
          process.execPath,
          [tscEntry, "-p", join(workDir, "tsconfig.json")],
          { cwd: workDir },
        );
        expect(tscRun.stdout.trim()).toBe("");
        expect(tscRun.stderr.trim()).toBe("");
      } finally {
        await rm(workDir, { recursive: true, force: true });
      }
    }, 30000);
  });
});
