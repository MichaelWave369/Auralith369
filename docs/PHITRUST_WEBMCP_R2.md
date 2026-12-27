# PhiTrust R2 — Portable WebMCP contract verifier

This is a small, dependency-free Node ESM metadata validator. It evaluates actual tool descriptors without registering or executing tools. The Auralith adapter uses an inert SDK object and rejects unexpected runtime access.

## Run

```sh
npm run trust:check --silent
npm test
```

The CLI emits JSON with the profile, PASS/FAIL, tool count, stable findings and SHA-256 digest of the reviewed tool metadata. It returns a non-zero exit code for failed checks. The digest identifies the inventory of declared metadata only (not implementation, external score, runtime permission, or digital signature).

## Reuse

Copy the standalone `scripts/phitrust/validate-webmcp.mjs` into a candidate project (or import from a reviewed distribution); bind its `validateWebMcpContracts` function to the project's actual descriptor factory. Do not copy the Auralith-specific expectations or claim a project is compliant before checking its own behavior. This profile wants explicit native WebMCP and MCP compatibility hints, closed root schemas, named/documented typed parameters, declared required arrays and consistent read-only/destructive classifications. It is intentionally stricter than minimum WebMCP registration.

## Limits

This is not a full JSON Schema implementation; it checks the profile's explicit metadata subset, not general schema validity, runtime validation, UI parity, authorization, security certification, or native browser support. It assumes ordinary trusted JavaScript descriptors from the local codebase, not hostile objects. It does not call or register tools, probe origins, allocate resources, or publish data. Native WebMCP may ignore MCP-specific hints. Preserve the project-specific R1 behavior classification tests as they catch claims a generic metadata check cannot prove.

## External assessment

PR #38 merged and the CI and Pages workflows succeeded. Influzer still shows the seed-import baseline and original findings at the time of this review. Its documentation describes retaining the last known snapshot. An independent rescan/review remains necessary; no numeric score is claimed here.

- https://www.influzer.ai/webmcp/sites/michaelwave369.github.io
- https://www.influzer.ai/webmcp/about
