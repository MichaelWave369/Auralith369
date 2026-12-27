# ΦTrust Universal R7 — provider metadata and room planning verification

R6 is merged at `d78cd5ad545b5d037a9687c90221972e4dc28b32`. R7 adds a pure offline review layer; it changes neither application runtime nor the existing R5/R6 profiles.

## Provider source evidence

Public PhiServe revision `9c341cdb9dc24a590e78ca0e51a44a958b2844f7`. The retrieved files matched their Git blobs and were hashed without executing them.

| Source | Git blob SHA-1 | SHA-256 |
|---|---|---|
| [registry.py](https://github.com/MichaelWave369/PhiServe/blob/9c341cdb9dc24a590e78ca0e51a44a958b2844f7/src/phiserve/registry.py) | cbd60bc21fd81a8e62fbb49d57cc999b5511b390 | 04ef72045c3efbaebc1a4d707e8dc20f811acfec238934ead0a8cd14c294616d |
| [server.py](https://github.com/MichaelWave369/PhiServe/blob/9c341cdb9dc24a590e78ca0e51a44a958b2844f7/src/phiserve/server.py) | 4f47bd42953788ac6d48c7fdb9613151f0295333 | 6360bf3ec067a3ccb36e83ad425b8b628540af56a91fb00da633247f983fd7ea |
| [ollama_compat.py](https://github.com/MichaelWave369/PhiServe/blob/9c341cdb9dc24a590e78ca0e51a44a958b2844f7/src/phiserve/ollama_compat.py) | b4e5a3a8a7aa4328402492bae861e5dcd2778919 | 7e5c53e26ed6a78957ab76c5f7c7077b959d316842344d577cab393a70b3ae46 |

Registry source declares a version-1 alias → local path dictionary. Listing aliases does not recheck GGUF bytes (get/add do). Server source distinguishes the manager catalog from reported active model state in tags/ps; standalone mode reports its configured alias. The text adapter declares chat/generate translation and explicitly rejects unsupported semantics (e.g., tool-call responses); no automatic inference, model loading, media capabilities or permissive operation classifications are inferred.

## Offline review interface

```sh
node --test test/phitrustProviderRoom.test.js
node scripts/phitrust/check-provider-room.mjs provider /path/to/local-capture.json /path/to/r5-contract.json
node scripts/phitrust/check-provider-room.mjs room /path/to/room-atlas.json
node scripts/phitrust/check-provider-room.mjs room /path/to/room-atlas.json /path/to/r5-contract.json
```

All capture inputs are owner-supplied local JSON (never fetched by this module). Provider envelope has exactly profile (`phitrust.provider-room-review.v1`), source (id, kind=local-provider, revision), format and inventory. Supported formats:

- `phiserve.models.v1`: source id phiserve, native models.json shape, schema_version=1 and models map. Path strings deliberately not resolved or retained in evidence.
- `phiserve.tags` / `phiserve.ps`: source id phiserve, models array. Declared name/model identity and optional digest only.
- `ollama.tags` / `ollama.ps`: source id ollama, same reduced shape. Generic supplied metadata compatibility only; no Ollama wire or version conformance or live instance claim.

R5 manifest must pass its own metadata checks; each bound provider, model, source ID and revision must match the supplied inventory. Membership means that a declared alias is present in the given snapshot, not that weights, operations, process identity, API shape, or runtime capability are verified. An optional digest is a supplied declaration, not a recomputed model-file hash. The reduced inventory digest covers source labels, format and model identity/digest rows (sorted by name), not raw path or extra metadata; changing a path alone does not change the reduced digest. Source labels and data are untrusted declarations. R5's current restricted ID grammar does not accommodate every possible Ollama model identifier (e.g. slash-containing names); no silent identity rewriting. Empty inventories are valid metadata but cannot match nonempty model contracts.

Room review recognizes the existing HomeWeave planning envelope and checks declared count, unique IDs, names and filenames, explicit approval flags and binding arrays. It returns counts and a digest of the parsed atlas without publishing its names, paths, contents or individual records. A valid R5 room-service contract can match room identities; empty capabilityBindings remain UNBOUND, nonempty arrays require independent review of the existing binding format (no inferred schema, no synthetic permissions). No changes are made to the atlas. Approval flags are merely declared fields, never authority. In a private local check against the actual saved planning registry, all 36 room identities passed its structural census; all 36 were NOT_QUALIFIED, with zero declared capability and model bindings and zero approved flags. The private registry and its digest are intentionally not redistributed.

A provider CLI zero exit is only a metadata/inventory membership result; an atlas census zero exit is only a structural result. Room candidate CLI remains nonzero pending actual binding qualification. All receipts retain runtimeVerified=false and authorization=NONE. No runtime check, authentication, dependency import, provider process call, network discovery, credential use, file migration or authorization change. JSON parser has bounded size/depth and ordinary JSON.parse duplicate-key semantics, not a signed-document parser.

## Qualification handoff
R7 tests use synthetic provider exports; no active model inventory was collected and no weights or hardware measured. Obtain a fresh owner-approved metadata export from the existing supported lane only when Relay's normal WaveLab work permits. Preserve locks, provider state, loaded models, room services, memory and sessions. Separately review declared provider operation contracts and service bindings; R8 can independently verify Council policy and API sources. No R7 result authorizes a service startup or Council execution.
