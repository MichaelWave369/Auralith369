# ContrastForge369 v0.1.0

Original offline manual palette comparison workbench, no website inspection. Open index.html directly. No installation, server, account, network, telemetry, auto-persistence or CSS/DOM scanning.

## Model and primary reference

[WCAG 2.2, W3C Recommendation 12 December 2024](https://www.w3.org/TR/2024/REC-WCAG22-20241212/). The application applies the numeric thresholds of [1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) (text AA, 4.5 normal or 3 large), [1.4.6](https://www.w3.org/TR/WCAG22/#contrast-enhanced) (text AAA, 7 normal or 4.5 large), and [1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast) (3 for applicable non-text components/graphics against adjacent color). It does not determine applicability or exceptions. The large text classification uses the declared point size >=18, or >=14 with declared bold weight. Actual font size/weight, unusual fonts and equivalent CJK sizing require separate review.

Opaque 8-bit sRGB #RRGGBB only. Each channel c = byte/255, linearized as c/12.92 when c<=0.04045 else ((c+0.055)/1.055)^2.4. Relative luminance L=0.2126R+0.7152G+0.0722B. Ratio=(max(L1,L2)+0.05)/(min(L1,L2)+0.05). IEEE 754 double precision; classification uses the unrounded computed ratio, not rounded labels. [Relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance), [contrast ratio](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio), [large scale](https://www.w3.org/TR/WCAG22/#dfn-large-scale). No transparency, gradients, compositing, actual render sampling or images.

Manual cue review inspired by [1.4.1 use of color](https://www.w3.org/TR/WCAG22/#use-of-color): record reported presence/absence/not reviewed/reported non-applicability of another visual cue. Never inferred automatically or treated as certification. Pair input edits reset UI cue to not reviewed; editing a linked palette color resets existing cue records for affected pairs. Owner-entered statuses are not verified.

## Workflow

32 named colors, 64 named comparison pairs. Use unique uppercase aliases (letter first, max 32 digits/_/- allowed). Color IDs cannot be removed while referenced. Text size in tenths of points, integer 10..1440, declared bold boolean; non-text has neither. Same-color comparisons permitted. Numeric result is labeled PASS_RATIO_ONLY or FAIL_RATIO_ONLY, not compliance. Compare multiple pairs; no aggregate certification. Color swatches are decorative, values always text. Invalid edits leave committed palette intact. Drafts block export; explicit replacement confirmation.

Canonical JSON contains only palette, pair inputs and manual cue statuses. SHA-256 consistency not authenticity; valid re-sealed inputs can be accepted. Strict 64 KiB selected file, fatal UTF-8 with BOM retention for canonical refusal. Bad or stale import does not change current state. No localStorage. CSV preserves colors, ratios and cue labels without formula-leading fields.

Invented example: INK #000000 / PAPER #FFFFFF 21:1 passes text AAA; GREY #777777 against PAPER about 4.478 fails text AA at 12 pt and passes at 14 pt declared bold. MID #959595 against PAPER narrowly fails non-text 3:1. Four pairs, two passes, two fails; no certification.

Node 22+: node --test test.cjs. Browser: sample, edit GREY to #767676, verify unrounded threshold passes text AA; linked cues reset; reject invalid color, referenced removal, dirty export, selected BOM/malformed bytes and stale import; valid canonical restore. No website audit or real-world accessibility testing. Distinct from image-editing workstation and CAD accessibility controls. Original MIT.
