# Security Policy

## Supported Versions

Security fixes are provided on the latest minor release line of `setlistfm-ts`.

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via GitHub Security Advisories for [`tkozzer/setlistfm-ts`](https://github.com/tkozzer/setlistfm-ts/security/advisories/new) (or email the package maintainer listed in `package.json`). Include steps to reproduce, affected versions, and any suggested remediation.

## API Key & Credential Hygiene

- Never embed `SETLISTFM_API_KEY` in client-side/browser bundles or commit `.env` files to source control.
- `HttpClient` uses `redirect: "manual"` and blocks cross-origin redirects so `x-api-key` headers are never forwarded to third-party origins.
- npm releases use GitHub Actions OIDC Trusted Publishing with Sigstore provenance rather than long-lived npm tokens.
