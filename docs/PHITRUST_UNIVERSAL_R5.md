# ΦTrust Universal — R5 / offline foundation

The WebMCP v1 profile remains unchanged. Universal v1 is an additive, versioned metadata envelope. Auralith369 is the initial development home because the merged R2 implementation already lives here; no new repository, service, dependencies or application runtime wiring is required.

## Run
```sh
node --test test/phitrustUniversal.test.js
node scripts/phitrust/check-universal.mjs test/fixtures/phitrust-universal-room.json
npm run trust:check --silent
```
The CLI accepts one local JSON manifest, returns a deterministic metadata digest and PASS/FAIL findings, and exits nonzero on failures. It does not discover, register, or execute tools; connect to a server; use credentials; grant permissions; or start providers. The test suite uses the actual 17 Auralith descriptors and synthetic examples for all other sources.

## Envelope and bindings
A source supplies a stable id, kind and revision, plus nonempty capabilities with unique ids and bindings. Each capability declares its description, inputSchema, outputSchema (explicit null if not supplied), six R2 effect hints and a binding specific to its kind.

| Kind | Binding | Next evidence |
|---|---|---|
| webmcp | tool | Existing R2 audit + actual factory |
| native-tool | tool | Reviewed export from installed native registry |
| mcp-server | server, tool | Complete, pinned tools/list snapshot, without invocation |
| local-provider | provider, model, operation | Reviewed local model/provider feature manifest |
| room-service | room, service, operation | Existing Infinite Home room/service registry; no service activation |
| api-contract | method, path | Reviewed operation manifest projected from pinned API spec |

`projectToolRegistry` projects trusted, already materialized WebMCP/native/MCP descriptor arrays to JSON with no callback invocation. It expects the R2 effect vocabulary; missing annotations fail instead of being guessed. Standard MCP annotations may lack the two local hints and may include fields not accepted by this stricter profile: a reviewed explicit normalization is needed. The other source types accept normalized exports; direct provider, OpenAPI and room registry ingestion is not implemented yet. No claim of standards conformance is made.

All root input contracts must be closed objects with explicit properties and required arrays. The checker inspects declared types, nested properties/items and descriptions; it does **not** validate all JSON Schema keywords, references, arguments, responses or API behavior. Nested open objects are permitted; additional schema keywords are retained in the digest but not validated. The binding is metadata, not a resolved endpoint. Source revision is a declaration, not independently authenticated. JSON input is bounded to 1 MB and 40 levels and uses Node JSON.parse semantics (duplicate object keys collapse to the last value); it is not an adversarial signed-document parser. Canonicalization sorts object keys, preserves array order, and hashes the parsed snapshot, not executable code or runtime state. Avoid putting credentials or personal data in manifests.

## Council permission review
`reviewCouncil(manifestJson, policyJson, requestJson)` accepts an explicit hypothetical review time, agent, source, capability and exact metadata digest. A policy is a JSON object with a rules array. Each rule must specify agent, source, capability, metadataSha256, effect (allow/deny), notBefore and expiresAt (UTC ISO timestamps with milliseconds). No wildcard, delegation, implicit grant, unknown rule fields, or default allow. Current exact deny takes precedence; a matching allow emits DECLARED_MATCH, **never** an authorization. The supplied policy, identity and time are not authenticated. The review cannot issue or revoke any real authorization or change existing permissions.

## Qualification roadmap
1. R6 — select existing native registry and MCP server, export complete read-only inventories using owner-approved access; validate original and normalized metadata, bind server identity/protocol/revision and pagination evidence.
2. R7 — bind local providers and Infinite Home room atlas from the actual installed registries on WaveLab, preserve all existing lock, broker, room, session and memory authority. Offline snapshots only.
3. R8 — verify actual Council permission sources and API specification contracts; add negative drift fixtures and authenticated provenance, trusted time and policy issuer checks. Contract matching must remain separate from runtime enforcement.
4. R9 — only after explicit approval, integrate an independently tested enforcement point at the existing supported broker boundary, including revocation, replay protection, isolation, audit and rollback. No activation or changes to legacy authorization in this PR.

No external score is changed, no live service or model is contacted, and no pass is a security certification.
