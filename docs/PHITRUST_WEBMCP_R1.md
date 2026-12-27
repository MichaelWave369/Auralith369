# ΦTrust R1 — Auralith WebMCP contract review

Baseline: Influzer WebMCP listing observed 2026-12-26, Good 76/100, safety 100, specification hygiene 66, origin/permissions 46. UI parity was not observed. Source: https://www.influzer.ai/webmcp/sites/michaelwave369.github.io

This change is a local tool-contract correction, not a certification or a prediction of the directory's next score. The 17 named tools, stable SDK routes, receipt creation, transfer verification and Canvas 2D authority remain intact.

## Contract decisions

- Every root schema explicitly declares required fields (including an empty array where no fields are required). Every top-level parameter has an explicit JSON Schema type and description. Layer IDs retain both string and number support; adjustments require at least one property.
- Only capability discovery, command search, layer listing and style listing are strictly read-only. Bridge inspection refreshes the pending transfer reference. PNG capture creates an observation receipt and writes local evidence; it may return user artwork to the requesting agent.
- Local edits which may replace state, remove a mask, modify pixels, overwrite evidence or run a batch are conservatively marked destructive. Adding a layer is additive. Import can replace the existing project; capture returns project pixels and receipt export initiates a download. Consequential hints are conservative for these operations.
- No mutation is advertised as idempotent without a repeat-call proof. The tool surface is restricted to the local workstation/verified same-origin storage bridge, not arbitrary network resources.
- Native WebMCP annotation definitions and MCP compatibility hints are distinct. The three additional MCP fields are metadata for consumers that understand them; native implementations may ignore them. Hints never grant authority, enforce consent or substitute for runtime policy.

References:
- https://webmachinelearning.github.io/webmcp/
- https://modelcontextprotocol.org/specification/draft/schema

## Verification boundaries

Existing unit tests exercise SDK delegation, capture bounds, transfer payload omission, command allowlisting and registration lifecycle. Added tests gate all 17 schemas and exact effect classifications, including source evidence for capture and bridge inspection. Existing CI runs unit tests, Vite build and three-browser smoke tests.

The external directory had no captured script origins or rendered UI controls. This PR does not assert cross-origin isolation, a live browser registration result, external ownership verification or UI parity. After merge and successful Pages deployment, request/check a fresh external assessment and compare actual findings. Never change behavior solely to increase a score.
