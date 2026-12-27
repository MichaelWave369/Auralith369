# ΦTrust Universal R6 — actual source registries, offline capture review

R5 is merged at Auralith369 commit `559b933156417e8e32e67f58929d83cc79c4a69f`. R6 establishes real source baselines without starting a service, importing its application, reading private runtime data, accessing a credential, or invoking a tool.

## Pinned public source evidence
| Registry | Revision | Source declaration count | Evidence |
|---|---|---:|---|
| Agentora native ToolRegistry | `90cc2dc02af881ac9af9936cbca0ef1a3846e3bf` | 6 | [registry.py](https://github.com/MichaelWave369/Agentora/blob/90cc2dc02af881ac9af9936cbca0ef1a3846e3bf/server/app/services/tools/registry.py) |
| PhiOS MCP FastMCP | `883a97a1797ab05ccfda866a2872a9a548a5eca6` | 33 | [server.py](https://github.com/MichaelWave369/PhiOS/blob/883a97a1797ab05ccfda866a2872a9a548a5eca6/phios/mcp/server.py) |

Both repositories were confirmed public before including their declaration metadata. The retrieved bytes matched the Git blob IDs in the connector. Python AST extraction (no import or evaluation of target code, only literal AST reads) records declaration lines, native schema labels and permission strings, or MCP parameter annotations/default-presence and return annotations. The files in `docs/evidence/phitrust-r6/` are source-only evidence, not live lists, generated JSON Schemas or a claim of exhaustive dynamic registration. The Python collector specifically recognizes these two pinned registry shapes, not arbitrary Python frameworks. Reproduction requires Python 3.10+ and the exact pinned source bytes; it is optional, not a new app dependency.

Agentora `ToolRegistry.list()` returns name, schema and permission only. Its schema is a native type-label map; requiredness, descriptions, output contracts and six effect hints are not declared by that list. PhiOS decorators declare tool names and Python signatures but no explicit decorator effect annotations; the FastMCP SDK's generated wire schema and discovery output remain unobserved. Neither source is considered Universal-qualified. No missing claims were inferred from names, permissions or type annotations.

## R6 capture review
```sh
node --test test/phitrustRegistryCapture.test.js
node scripts/phitrust/check-registry-capture.mjs docs/evidence/phitrust-r6/phios-source.json /path/to/local-capture.json
```

Capture profile: `phitrust.registry-capture.v1`. The source object contains exactly id, kind and revision matching the baseline. For native capture, tools is the raw array returned by the existing list interface (name, schema, permission). For MCP capture, provide declared serverInfo (name and version), protocolVersion and pages, each with cursor (null for initial request), tools (exact materialized descriptors), nextCursor (null for terminal page; normalize absent terminal cursor to null). Record the negotiated identity/version from the same approved observation. Example shapes are exercised in tests, explicitly synthetic.

The reviewer checks source label matching, exact tool name coverage, duplicate entries, native schema/permission drift, PhiOS declared server name and contiguous, terminal MCP cursor chains. A matching MCP inventory is projected through the existing Universal profile. Native contracts remain NOT_NORMALIZED until explicit reviewed semantics exist. CLI exits nonzero if either inventory or contract qualification is incomplete. The snapshot digest binds the supplied content; it does not authenticate it. Protocol version and server version are recorded, not validated against a compatibility allowlist; cursor chains check supplied completeness, not server behavior, session consistency or proof that every page was observed. No runtime authorization or policy change comes from any receipt.

Do not publish raw local captures (opaque cursors, tool annotations or schemas may contain confidential data). The R6 fixtures use synthetic exports derived from the source baselines; no live JSON-RPC exchange or Agentora runtime list was captured. The fixtures demonstrate drift detection and that missing metadata stays FAIL/NOT_NORMALIZED. Runtime qualification is **BLOCKED / NOT OBSERVED** pending owner-approved, read-only inventory export from the existing supported interface. Do not start a new broker or bypass an existing policy to obtain it.

## Next handoff
R7 may independently inventory provider and room service source declarations; actual WaveLab export stays gated until the existing normal Windows runtime and owner-approved access are available. Preserve existing sessions, room services, locks, authorization and memory. Continue to separate source evidence, live discovery, contract qualification and actual runtime authorization.
