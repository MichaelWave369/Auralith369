# ΦTrust Universal R8 — Council and API declaration verification

R7 merged at `745bdfb5e36964d67b80d3c70d2cec5cb6124216`. R8 adds a portable, offline review module without changing the existing R5 contract/policy checker or the R6/R7 reviewers.

## Pinned public sources

The code below was retrieved from the existing public repositories, checked against the Git blob identities, and SHA-256 hashed. It was inspected rather than deployed.

| Source | Revision | Git blob SHA-1 | SHA-256 |
|---|---|---|---|
| [Vessie composer](https://github.com/MichaelWave369/SuperPhiVessel/blob/74368e67fe59faecf42d1b9b6d752e9623981e10/apps/vessie-web/src/local-council-contract.mjs) | 74368e67fe59faecf42d1b9b6d752e9623981e10 | 37ee7cc49ec858cb3ecd6cd90f7dc1a66c286824 | 4f35bd46a8d3939ceac98b44bbe81b199492a535c05485be4f6cdc25ee956c9a |
| [ThinkTank runner contract](https://github.com/MichaelWave369/think-tank/blob/b0180823ba0c7ffe0842cb0c1999497226ba1d9d/src/localCouncil.ts) | b0180823ba0c7ffe0842cb0c1999497226ba1d9d | 7a2d6c2ac8b2a03d799646c7b2a64f3399c6ec31 | 8cd1df983e5c32caca6f28e5868250179e9d408b709832c944ac8e9640c39bf9 |
| [ThinkTank mode matrix](https://github.com/MichaelWave369/think-tank/blob/b0180823ba0c7ffe0842cb0c1999497226ba1d9d/src/domain/modes.ts) | b0180823ba0c7ffe0842cb0c1999497226ba1d9d | b0edbb09090a964047a02524cc6bb01970ac80ba | ce0e390b4e2ee6505c0c6c813586812d7881bac40e7c4600fafbcd07ec62e871 |
| [ThinkTank provider bridge](https://github.com/MichaelWave369/think-tank/blob/b0180823ba0c7ffe0842cb0c1999497226ba1d9d/scripts/provider-bridge.mjs) | b0180823ba0c7ffe0842cb0c1999497226ba1d9d | 0bcf1af0d631af6d2973f57a65ec8f98a6cb964a | 0b0a06eb574ab7116df267435d085479024ce02e53ad7d83271ff88b3cfbcf8f |
| [Public sample](https://github.com/MichaelWave369/think-tank/blob/b0180823ba0c7ffe0842cb0c1999497226ba1d9d/tests/fixtures/local-council.sample.json) | b0180823ba0c7ffe0842cb0c1999497226ba1d9d | 611e2969c3925ffbe1f9ed5c29eb20220d4c197a | 3664caa06fdf3f0c588f90823f0abbd0a5c6e12be2aea09ca96d8c699e748893 |

Vessie produces inert `phi-thinktank-local-council.v0.1` bytes; ThinkTank's own terminal approval and provider scope remain separate. R8 reviews their declared intersection, not the runner, local broker or actual agent identities. Council schedules five roles, Trio three, Audit two. Source matrix role labels are not verified persons, identities or permission grants. Actual producer-generated plans for all three modes passed offline review using the pinned Vessie composer only, which does not call providers. The checked-in sample is copied unchanged from the public ThinkTank fixture; no private directives, sessions or receipts are redistributed.

## Review commands

```sh
node --test test/phitrustCouncilApi.test.js
node scripts/phitrust/check-council-api.mjs plan test/fixtures/phitrust-thinktank-public-sample.json sha256:3664caa06fdf3f0c588f90823f0abbd0a5c6e12be2aea09ca96d8c699e748893
node scripts/phitrust/check-council-api.mjs role /path/to/inert-plan.json /path/to/hypothetical-context.json
node scripts/phitrust/check-council-api.mjs routes docs/evidence/phitrust-r8/thinktank-api-routes.json /path/to/r5-api-contract.json
node scripts/phitrust/check-council-api.mjs drift /path/to/before-r5.json /path/to/after-r5.json
node scripts/phitrust/check-council-api.mjs openapi /path/to/local-openapi.json /path/to/r5-api-contract.json
```

Plan requires exact UTF-8 text SHA-256, local-only provider, source role budget, 30–600 second time budget, known inert fields and all authority flags false. CLI rejects invalid UTF-8 rather than normalizing malformed bytes. Receipt does not include directive or model. Digest is not a signature or actual consent. The secret pattern check is not a complete secret scanner.

Role review context contains exactly profile (`phitrust.council-api-review.v1`), contractSha256, role, seatId, model, action, notBefore, expiresAt, at, revoked, delegated. All timestamps use UTC milliseconds, inclusive start and exclusive end. It checks scheduled role, exact model, local seat and the review-only label `deliberate`; refuses delegated or revoked contexts. It does not authenticate identity, time, issuer, revocation status, consent, role order, prior turns, budget consumption, replay, or delegation chains. It does not replace the R5 policy engine or issue authorization. DECLARED_MATCH is a hypothetical match to supplied data only; changing flags or timestamps in a fabricated context cannot prove actual authorization or revoke an actual grant.

API route baseline is a static extraction of **26 literal GET/POST route conditionals** from the pinned public bridge source. Only lines matching the shape `if(req.method==="GET"&&req.url==="/literal"){ ... }` (or POST) were recorded with line numbers; the generic OPTIONS branch and dynamic route semantics are not part of this inventory. This is source evidence, not an exhaustive live API description. The reviewer compares selected R5 method/path pairs against these declarations, upholds exact source label/revision matching, and reports unclaimed as well as unmatched routes. Matching routes do not prove request/response schemas or runtime behavior. No need to generate an R5 normalized manifest from source when input/output/effect evidence is absent.

API drift compares two valid R5 manifests for the same source ID, using exact operation identity (method/path), entire capability metadata and separate full-manifest hashes. Added/removed/changed operations are DRIFT, not an automatic compatibility classification. Revision changes are reported even if normalized operation content is unchanged; capability array order affects full digest but not operation comparison. Optional OpenAPI 3.0/3.1 JSON review checks explicit lower-case supported method/path membership only. Direct path/operation references are refused; deeper schemas/references, servers, authentication, request/response compatibility and TRACE are not interpreted. It retains the full specification digest without resolving references or making a network call. No actual published OpenAPI document was observed in this pilot; tests use synthetic specs.

All outputs identify runtimeVerified=false and authorization=NONE. JSON parsing uses ordinary JSON.parse semantics (duplicate keys collapse), bounded size/depth; not a signed-document or adversarial protocol parser. Sources, hashes, timestamps and context claims can be forged by a caller; no trusted time, issuer authentication, persistent revocation list or replay protection exists yet.

## Next gate

R9 should qualify candidate enforcement interfaces independently of current WaveLab recovery. Require authenticated broker and subject identity, trustworthy policy provenance and time, revocation/replay tests, explicit owner approval, dry-run/isolated qualification, and rollback. Do not activate, revoke, replace or bypass the current broker, room services, locks or legacy authorizations. No actual enforcement has been built or deployed here.
