# ΦTrust Universal R9 — isolated signed enforcement qualification

R8 merged at `4b50e9a0682229a7c3c609d2a1ec558dccbbbdf0`. R9 adds a zero-dispatch experimental harness alongside the existing portable R2–R8 metadata and review layers. It is not installed in Vessie, ThinkTank, Infinite Home, PhiOS, Agentora or WaveLab. No live broker, permission, lock, memory, session, or runtime data changes are part of this rung.

## Qualification model

Run `node --test test/phitrustQualification.test.js` from the repository root. Node's built-in crypto module verifies Ed25519 signatures with ephemeral keys generated exclusively inside test cases. No bundled private keys, real trust anchors, credentials, production signing flows, tokens, remote APIs, filesystem writes, provider instances, or execution callbacks.

The new module exposes a synthetic harness with `installPolicy`, `evaluate`, and read-only `snapshot`. It accepts configured issuer and subject **public KeyObjects only**, distinct fingerprints, a fixed broker audience label, a minimum acceptable epoch and an injected clock from the fixture host. Input documents cannot configure those trust anchors. The broker audience is a label, not authenticated broker identity or installation attestation; receipt fields explicitly preserve that distinction.

Policy:
- Canonical JSON, domain-separated Ed25519 signature from the pinned issuer, exact audience and issuer match; strictly increasing epochs and minimum epoch.
- Current interval, at most 1 hour; all rules contain exact subject, source, capability, R5 metadata SHA-256 and payload SHA-256, unique rule ID and allow/deny effect.
- No wildcard, delegation fields, unknown subject or implicit allow. An exact deny takes precedence over matching allows. Revoked subject and grant IDs are cumulative for an instance and cannot be removed by a newer snapshot.
- Install only after complete validation; a malformed/invalid replacement cannot partially commit. Previous valid policy remains effective **only until its expiry**. A failed update does not independently establish revocation; no remote freshness check exists.

Request:
- Distinct request signature domain, exact pinned subject public key, audience, policy epoch/digest, rule ID, contract digest, payload digest and nonce; request window at most 60 seconds wholly within policy window.
- Valid R5 declared metadata and matching exact scope + supplied payload UTF-8 text digest. This is a binding test, not actual JSON Schema argument validation or tool behavior verification.
- Current policy and request intervals, no revoked scope, exact allow, explicit deny precedence. Successful matches consume a per-subject nonce before returning **SIMULATED_ALLOW**, which always contains runtimeAuthorized=false, executionPerformed=false, brokerAttested=false and authorization=NONE. No outward action follows.
- Replay tracking survives policy updates within the in-memory instance. On 1,024 consumed nonces it refuses new matches rather than evicting old entries. Denied requests do not consume a nonce. Clock reversal/invalid clock latches refusal for the current instance.

Signature encoding is canonical unpadded base64url of 64 Ed25519 bytes. Signature inputs are UTF-8 of the fixed document domain, NUL separator and exact canonical JSON text. Canonicalization is a bounded local JavaScript profile, *not* cross-language JCS interoperability. The canonical round trip rejects duplicate JSON fields and alternative byte representations. R5 continues to validate its limited metadata profile, not full general JSON Schema. Nonce/key provisioning, trust-anchor configuration and epoch floor are trusted fixture inputs only; do not derive them from a caller's unsigned request.

## Results and boundaries

59 focused tests (15 new, 44 prior) pass locally. Tests cover valid cryptographic match, wrong issuer/subject, tampered/noncanonical JSON, distinct signature domains, audience/policy mismatch, stale epoch, changed contract/payload, unsupported delegation/wildcards, deny precedence, expiry, clock rollback, revocation and attempted revocation rollback, repeated nonce across epochs, replay store exhaustion, and invalid policy update atomicity. All signatures and policy decisions are synthetic. No actual grants have been issued or revoked. No installed process or agent identity, trusted epoch store, secure clock, OS access control, remote key custody or real broker has been qualified.

State is in-process only: **restart discards replay and revocation history** unless supplied by future independently qualified durable state. This is why the harness must not be used as a production authorization service. A synthetic minimum epoch is not a persistence mechanism; it is a host-supplied floor. No trusted revocation publication, crash-consistent store, trusted time source, signed broker receipt, service identity attestation, code integrity proof, or live dispatch/TOCTOU gate is implemented. In-memory serial checks are not a demonstration of multiprocess or distributed enforcement.

## R10 handoff

Keep the R9 module unbundled from browser/production execution paths. A future independently reviewed qualification rung should identify a supported existing broker boundary (do not replace a live or locked broker), use a separate test-only audience and keys, prove authenticated broker identity, persistent monotonic epochs/revocation and replay custody across crashes/restarts, qualify trusted time and key rotation, and bind execution to the reviewed implementation and validated arguments. Test refusal, concurrent replay and rollback in an isolated synthetic environment. Define the operator's restore/rollback plan and approvals before any live integration. No actual service activation, policy retirement or user authorization is implied by merging R9.
