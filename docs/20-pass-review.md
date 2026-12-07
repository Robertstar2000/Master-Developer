# Design Loop Workbench: 20-pass review

**Scope:** Build on the live v4 Workbench without replacing saved user work.
Each pass has a focused improvement or regression check; the full module
syntax and functional suite was run again at each numbered validation pass.
These are not twenty independent user studies or a broad 50× result.

| Pass | Focus and evidence | Research or implementation reference |
|---|---|---|
| 1 | Verified brief save, immediate handoff and resume. Added a next-action view. | [PM orchestration notes](https://github.com/Robertstar2000/project-management-accelerator--production-version/blob/e36aa1f07ee358aa90bdd953b4faa2a4a3a72e0a/readme-logic.md) |
| 2 | Added revisioned requirements with sources and measurable acceptance. | [NASA Systems Engineering Handbook](https://www.nasa.gov/reference/systems-engineering-handbook/) |
| 3 | Tied verification to the exact requirement revision; analysis and tests are distinct. | [NASA Systems Engineering Handbook](https://www.nasa.gov/reference/systems-engineering-handbook/) |
| 4 | Prevented approval with unverified must requirements, and reopened approved reviews on changed verification. | [Intelligent Engineer workflow](https://github.com/Robertstar2000/Intelligent-Engineer-Pro/blob/cdbba61aac337e973ed4bbfcba5d47eae08ba415/readme-logic.md) |
| 5 | Compared weighted alternatives with stated uncertainty and separate decision authority. | [NASA trade studies guidance](https://www.nasa.gov/reference/systems-engineering-handbook/) |
| 6 | Added revisioned decisions and explicit risk likelihood, impact, owner, and mitigation. | [OpenProject](https://github.com/opf/openproject) |
| 7 | Added hypothesis, controls and decision thresholds as versioned protocol snapshots; retained original CSV. | [Open Science Framework source](https://github.com/CenterForOpenScience/osf.io) |
| 8 | Exported a draft research notebook with methods, descriptive results and sources. | [Hypatia publication workflow](https://github.com/Robertstar2000/Hypatia-Pro/blob/dcbb3eef3f47f86d084089eb6476fecc5fad4ef2/readme-logic.md) |
| 9 | Validated task CSVs atomically; multi-predecessor critical path, waiting counts, task board. | [OpenProject](https://github.com/opf/openproject) |
| 10 | Added source-backed milestones and comments against an exact revision. | [PM source workflow](https://github.com/Robertstar2000/project-management-accelerator--production-version/blob/e36aa1f07ee358aa90bdd953b4faa2a4a3a72e0a/readme-logic.md) |
| 11 | Made change impact and feedback references explicit; retained every stale stage record. | [W3C PROV-O](https://www.w3.org/TR/prov-o/) |
| 12 | Searched attachment text separately from its file description; preserved original bytes for review. | [Docling](https://github.com/docling-project/docling), a reference for future document parsing, not a dependency |
| 13 | Bounded evidence excerpts without extra model summarization calls. | [Retrieval-Augmented Generation](https://arxiv.org/abs/2005.11401) |
| 14 | Implemented deterministic-first dispatch, optional small-to-review model fallback and token caps. | [FrugalGPT](https://arxiv.org/abs/2305.05176), [RouteLLM paper](https://arxiv.org/abs/2406.18665), [RouteLLM code](https://github.com/lm-sys/RouteLLM) |
| 15 | Validated nominal plate dimensions and minimum edge and web clearances using entered tolerance. | [CadQuery](https://github.com/CadQuery/cadquery) |
| 16 | Generated readable three-view SVG and editable millimetre DXF from the same parameters. | [LibreCAD](https://github.com/LibreCAD/LibreCAD), [WCAG 2.2](https://www.w3.org/TR/WCAG22/) |
| 17 | Validated mesh winding, edge manifoldness, expected volume, and native STEP round-trip. | [Earcut](https://github.com/mapbox/earcut) (ISC, pinned at `934e54d8bed85387330b7acaa5d2f5ba30a460a3`), [CadQuery](https://github.com/CadQuery/cadquery) |
| 18 | Generated an editable Word design document and traceable Markdown and HTML. | [Intelligent Engineer documentation and export flow](https://github.com/Robertstar2000/Intelligent-Engineer-Pro/blob/cdbba61aac337e973ed4bbfcba5d47eae08ba415/readme-logic.md) |
| 19 | Verified ZIP checksums and restores, and packaged nominal geometry and review evidence. | [W3C PROV-O](https://www.w3.org/TR/prov-o/) |
| 20 | Hardened restore validation, prevented cross-workspace scratch leakage, improved keyboard navigation and reran the full suite. | [WCAG 2.2](https://www.w3.org/TR/WCAG22/) |

## Coverage against the upstream applications

| Source | Working in this release | Not at parity |
|---|---|---|
| PM Accelerator | Nine PM phases as reference; sequential reviewed handoffs; task CSV, status board, critical path, source-linked work, capacity risk, milestones, drafts and change tracking. | AWS execution stack, external messaging, original advanced scheduling/recurrence UI, shared team accounts and notifications; no automatic plan execution. |
| Hypatia Pro | Ten science steps as reference; literature query; protocol snapshots; numerical and evidence comparison; CSV descriptive statistics; bibliography and manuscript export; optional local model drafts. | Original Firebase/cloud AI workflow, general automatic experimentation, code generation/execution, automated parameter searches and full publication/chart stack. |
| Intelligent Engineer Pro | Discipline catalogue, requirements/verification, trades, decisions, comments, prototype geometry/drawings, design docs, milestones, revisioned history and review archives. | Original full phase/sprint automation, collaboration and integrations; complex parts, CAD assemblies, FEA, and engineering certification. |
| Workbench additions | Artifact graph, backward corrections, evidence excerpts, test-versus-analysis provenance, one-source plate geometry, exact document input pins and local-first no-login test mode. | No server-side user data, model provider credentials or cross-device sync. A managed authenticated backend would be a separate integration decision. |

## Checks and numbers

- 20 focused checks plus the nine original regression tests. The cycle runner
  runs all tests and all JavaScript module syntax checks for each numbered pass.
- Browser confirmed brief save and immediate Research handoff, drawing preview,
  SVG/DXF/STL downloads, Word export, browser reload restoring the artifacts,
  and the complete project ZIP download.
- Independently opened a generated DXF with ezdxf and checked the nominal drawing
  dimensions (the 100 × 56 × 6 mm plate and two circular through holes have a
  common source). The test fixture checks DXF units and exact circle centers
  and radii, SVG page size and hole annotations, STL topology/volume, ZIP
  integrity and DOCX XML. CadQuery validates a single STEP solid and its
  volume after re-import.
- On a **synthetic** workspace of 80 notes, compact context used about **11.5 KB**
  versus about **248 KB** for the original full JSON handoff (about **22×
  fewer input bytes**). This is not measured model tokens, cost or equal
  answer quality. Routing tests use mock model returns; no live model
  quality or hardware throughput benchmark is claimed.
- Still not independently measured: live multi-device sync (not implemented),
  VoiceOver/Safari/iOS, arbitrary assembly CAD, model draft factual quality,
  and end-user productivity.

The attached PM risk guide and experiment-loop sketch informed the release.
Their original images and any private source data are not part of the site
or repo. The upstream repositories were read at pinned commits, not changed.
