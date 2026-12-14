# Design Loop Workbench

Separate workspace, built from portable pieces of three Robertstar2000 apps:
- Hypatia-Pro `dcbb3eef3f47f86d084089eb6476fecc5fad4ef2`: scientific workflow and calculation functions.
- Intelligent-Engineer-Pro `cdbba61aac337e973ed4bbfcba5d47eae08ba415`: engineering discipline catalogue and phase guidance.
- project-management-accelerator--production-version `e36aa1f07ee358aa90bdd953b4faa2a4a3a72e0a`: original nine-phase workflow map, source-traced tasks and draft briefs. Risk scoring adapted from the supplied PM reference.

This is a first integration, not a rehost of production databases, account services, billing or API keys. The source repositories are unchanged. The workbench has no in-app authentication or billing. The hosting audience is independent. Workspace records are local to the browser; export before replacing a workspace. Search sends only an explicitly submitted query to the public Crossref API. The browser does not crawl websites, run model-written code, contact team members or deploy changes. AI handoffs are manual export/copy, with no provider enabled.

Approved handoffs point at the precise prior revision. The draft author and reviewer are recorded as declarations. Science trial promotion requires evidence, units, an improvement threshold above the noise floor, scope and regression checks, and an independent/held-out result. A person accepts the candidate. A correction leaves old revisions in history, and marks affected stages stale. Browser storage is not a cryptographic ledger or independent review system.

Run `node --test tests/workflow.test.mjs`. No build step is required for the static dist. Code and definitions taken from the linked user-supplied repositories remain attributable to their owners; no extra redistribution license is asserted.

## Project knowledge
Save a design brief to open Research immediately. Drafting can begin on a saved predecessor; formal approval remains a separate gate. Every draft pins the brief and preceding revision it used. A changed upstream revision stales downstream work without deleting its history.

Project context travels with Research, Development, Engineering, trials, and Delivery. The wiki stores versioned notes and small file artifacts, and links documents to stages, revisions, sources, blockers, trial outcomes, and tasks. The graph and Markdown wiki are exportable. Use workspace backup and restore to transfer the whole project between browsers or devices. No project records are written to the server, and anyone who has your unencrypted backup can read it.

Projects are stored in IndexedDB, with a localStorage mirror of the most recent workspace. Old-format projects in the current browser are carried forward. This cannot recover text that was never saved or data cleared from a different browser or app.

Every stage can read all project artifacts, including later outputs during an
upstream correction. Drafts pin the artifacts and statuses available at save
time. The live graph keeps older and stale outputs visible as such. The stage
context export includes the full wiki, file bytes, draft/approved handoffs,
trials, task state and graph. An operator can record a new source or decision as
a correction and reopen only the affected stage and downstream stages.

The supplied PM reference informed source-tagged tasks and draft-only reports.
The supplied experimental iteration diagram informed baseline retention, matched
comparisons, explicit review gates and recorded loopbacks. The workbench does
not implement that diagram's background execution or automatic code changes.

## Workbench Studio

Open **Project tools**. The engineering panel includes revisioned requirements,
verification, trade studies, decision records, three-view plate drawings, and
engineering documents. Save any number of design document revisions up to the
workspace register limit. Each one pins its exact requirement, verification,
drawing, trade, decision and risk inputs. "Pass recorded" means entered by a
reviewer, not certified by the Workbench.

- **Engineering drawings:** rectangular plates with up to 16 circular through
  holes. The same validated parameters generate a dimensioned third-angle SVG
  sheet, editable millimetre DXF line/circle geometry, and a watertight STL.
  The DXF uses annotated rather than associative dimensions. STL is a faceted
  mesh with a millimetre convention, not a licensed material or tolerance claim.
  The SVG is a sheet suitable for printing to PDF. Slot features, threads,
  formed parts, stress analysis, and assemblies are not generated.
- **Design documents:** editable Word and Markdown, print-ready HTML, and a
  consolidated review ZIP in **Project tools → Overview**.
- **Planning:** source-backed task CSV import, multiple dependencies, critical
  path, a status board, milestones, risks, review comments, and change impact.
- **Science:** versioned protocol snapshots, CSV descriptive statistics,
  traceable draft manuscript, and the existing evidence-gated science loop.
  The app does not execute submitted experiment scripts or infer causality.
- **Attachment handoff:** ordinary exports retain original files. The in-app
  search and small-context handoff can pull excerpts from saved text formats;
  for PDF, image, or binary contents, include the original artifact via export
  or add a sourced text excerpt. No external search occurs until a user
  explicitly submits a Crossref query.

### Optional local exports and models

Download **Drawing parameters JSON** from a saved plate drawing. On a machine
with CadQuery installed in an isolated environment, run:

```sh
python scripts/engineering-export.py drawing.json fixture.step
```

The script checks shape validity, analytic volume, and a STEP re-import. It
does not verify engineering adequacy or make the part release-ready.

For optional CLI drafts, choose **Project tools → Model handoff** and export
a request. Supply a limited-spend replacement key as
`OPENROUTER_API_KEY` through your shell or secret manager, not a config file
or command argument. Running this sends the request to OpenRouter.

```sh
node scripts/openrouter-draft.mjs extract model-request.json
```

Use `compare` for alternatives or `critique` for reviewer observations.
Every model draft uses `qwen/qwen4-35b-a3b` with no model failover. The
router checks JSON structure and citation IDs, not factual accuracy.
Deterministic calculations and CAD make no model calls.

### Verification and coverage

Run `node --test tests/*.test.mjs` or `node scripts/run-cycle.mjs` from the
repository root. See the [20-pass review and source coverage](docs/20-pass-review.md).
This is the combined no-login test application, not a drop-in replacement for
AWS/Firebase/Stripe, real-time multi-user sharing, original paid integrations,
or the upstream full AI orchestration stacks. Vendor attribution and license
for polygon triangulation are in `dist/EARCUT-LICENSE`.

### Process guide

The **Process guide** tab combines two playbooks: evidence-first software
development and project-management reporting. Each stage provides a short
checklist, and stage context exports and both AI handoff paths carry
stage-specific guidance. The guide treats bracketed example settings as examples
rather than project configuration. It does not turn on schedulers, integrations,
external messages, repository writes, merges, or production changes.

## Automatic design loop

Approve a saved design brief to start the browser-local design loop. The
loop pins that brief revision and automatically moves through evidence
research, candidate design and assessment. On a blocker it makes up to
four research/repair/reassessment passes, attempts a bounded numerical
science trial where input evidence permits, and makes up to four more
passes with the result. Successful rechecks leave the loop early. A
remaining blocker becomes one explicit owner question with its run log.
An inapplicable experiment is labelled **not run**, not passed.

The no-account site runs while open, checkpoints each step locally and
resumes active runs when reopened. It is not a cloud scheduler, does not
run an LLM, and does not infer arbitrary dimensions from prose. Local
evidence and curated method references are always available. Only an
explicit public literature query entered and approved in the brief can
be sent to Crossref, whose results remain unreviewed leads.

Automatic geometry is limited to flat, non-load-critical fixture plates
with owner-entered stock, dimensions, tolerances and optional hole pattern.
The loop does not change those dimensions or hole diameters. Hole centers
may move only within the owner-entered allowance. The optional reference
uses supplied measurements, source URL, and optional matching tolerance. With separate approval, it can fill otherwise blank dimensions and hole positions from that reference.
The loop compares envelope dimensions and shows a same-scale top view;
it does not extract drawings or claim an independent visual match.

A successful fixture run exports a draft build-and-test ZIP with SVG/DXF/STL,
parametric inputs, an editable Word design document, material list, build
instructions, and an unrun inspection record. Manual verification and
approval still apply. Unsupported requests stop with the evidence gaps
instead of a substitute geometry or manufactured test results.

### Research target and visual references

Research opens against the current saved brief automatically, including its
revision, objective, constraints, and acceptance criteria. It separates
specification and comparable-design leads from images and drawing references,
ranks related saved evidence, and carries the exact target into the approved
loop. Saved research leads are linked to that brief revision, so changing the
brief cannot silently retarget old results.

Public query suggestions are editable. Search publications via Crossref or
open a web datasheet search. Find images via Wikimedia Commons with a
thumbnail, source page, and license label where available. No third-party
request is made on ordinary entry to Research. To enable automatic public
lookup on approval, explicitly approve the relevant public query in the
brief. Do not put private details in a public query. Search results are
leads, not verified specifications; inspect the original source and never
derive dimensions from unscaled images.

### Cited research, objectives, and delivery plan

After approval, the Design loop compiles cited requirements and related
visual references. Approved brief requirements control. Conflicting or
unverified research items remain advisory, and publication metadata alone
cannot create a specification. Public lookups still require an explicitly
approved public query.

Before engineering, a deterministic search inspired by [Tree of
Thoughts](https://arxiv.org/abs/2305.10601) branches into alternative
objective hypotheses, rejects branches that drop or override a brief
requirement, and scores the remaining options for traceability,
feasibility, and assumptions. The selection is a draft planning decision,
not an experiment. The separate engineering science pass may still run
for unresolved engineering blockers after the first four repair attempts.

Selected objectives, controlling requirements, research candidates,
and visual citations are forwarded automatically to the preliminary
and detailed engineering stages. Once checked, Engineering passes the
draft to Planning. The application generates and checks the work
breakdown, dependencies, risks, decisions and readiness. It does not buy
parts, contact people, build or test hardware, set invented dates, or
approve release. Unsupported CAD still stops with a question and a
closure plan. Download the plan by itself or with the build-and-test
ZIP when supported.

### Automatic source selection

For a new approval, Workbench proposes two short public queries derived from
the brief's subject. The exact queries and destinations are visible beside
**Approve handoff**. That one approval starts both lookups; no manual
source search or selection is required. There is a local-only option for
private work, and custom public queries are optional. Older approvals are
not silently reused to send new queries.

The loop ranks Crossref records and Commons images by relevance, rejects
weak or malformed matches, removes duplicates, and brings selected
records into requirements synthesis. With an available relevant abstract,
it records explicitly named measurements as cited, advisory findings.
A publication record with no usable measurement remains a lead. Image
records retain creator and license metadata when supplied; images are
not used to infer dimensions. The run shows how many results each source
returned or whether a provider was unavailable, and continues to the
engineering and planning stages using the evidence it actually has.
These checks do not establish approval, applicability or physical results.

### Qwen across the design loop

Enter a limited-spend OpenRouter key under **Model setup**, before the design
brief, and allow bounded context sharing for that workspace. The key never
enters project state or exports. It lives only in the active tab; disconnect
or reload to clear it. Approved runs use the configured Qwen4 model for:

- Cited evidence synthesis.
- Comparing viable objectives and describing what evidence would change the choice.
- Drafting engineering interface and inspection checks from the candidate or missing inputs.
- Proposing a next check for design blockers and forming a falsifiable hypothesis if the loop reaches Science.
- Drafting delivery risk mitigations and evidence needed for the next handoff.

There are at most 18 automatic model requests per run, including retries and blocker recovery. Each uses approved
brief excerpts, relevant citations and wiki/graph excerpts, and selected
upstream drafts or screening results. Stage suggestions are visible while
reviewing runs and in the ZIP. Previous suggestions are passed forward
as drafts, not as independent evidence; engineering handoff and planning
retain the applicable suggested checks. No text can approve, fabricate, or
modify geometry, requirements, scores, or recorded test results. CAD and
numeric checks remain deterministic. Without a key or when a request fails,
the deterministic workflow continues without switching models.


### Automatic handoffs and manual review

After an approved brief receives a cited Research draft, Development starts
without waiting for a Research approval. The stage bar reports progress for
the automatic run. The resulting Research, Development, Engineering and
Planning drafts are saved to their stages and linked to the run and the
preceding record. An eligible saved run can populate missing stage drafts on
reopen without a new search or model call. Saving a manual Research revision
under the approved brief starts a fresh draft run with that evidence and
saved sources. Existing human drafts and approvals are preserved by the
auto-draft writer. Drafts are not approvals or test results.


Saving the initial brief starts the draft pipeline directly. Until the operator
approves it, it stays a draft baseline; no approvals or tests are inferred.
Public lookup on first save follows the brief's explicit sharing settings.
A deterministic step checks its own output first. For blocked work, permitted
Qwen requests use the graph, selected evidence, and prior attempts to propose
the next local evidence check. A proposal never supplies missing geometry or
counts as verification. Recovery retains the four attempts, science pass, and
four follow-up attempts, while saving independent drafts and a plan for open
items. A subtask error is retried once and recorded if it persists. The browser
shows current progress, recovery attempts, and blockers that remain after the
draft run. Closing the tab pauses execution; on reopening the browser resumes
the last saved checkpoint. Reconnect the key if remote drafts are needed.


### FreeCAD / TechDraw drawing kit

Download from **Design loop** or **Project tools → Engineering**. The ZIP
includes a native blank FCStd sheet, editable A4 SVG template, example
parametric FCStd drawing, and a local FreeCAD macro. From a supported run
or saved drawing, the ZIP can include the exact plate parameters; otherwise
use a local STEP model or the blank sheet. The macro projects top/front/right
and isometric views. For the fixture template, it checks the reconstructed
volume and creates basic associative dimensions. Nothing is released or
uploaded by the macro.

Verified using installed FreeCAD 1.0's Python engine:
```sh
env PYTHONPATH=/usr/lib/freecad/lib LD_LIBRARY_PATH=/usr/lib/freecad/lib /usr/bin/python3 scripts/verify-freecad.py
```
The environment paths are for Debian with FreeCAD installed. On desktop use
the bundled macro and see `dist/freecad/START-HERE.md`.


### Automatic STEP fallback

Supported rectangular fixtures with round through holes get an exact-solid
AP214 STEP in every build-and-test ZIP, project review ZIP, and part-specific
FreeCAD kit, plus a direct download in the Design loop and Project tools.
The browser does not try to detect a desktop install; it always includes the
portable STEP. The same vetted geometry feeds SVG, DXF, STL, and STEP.
A new unsupported shape still needs a source solid or a supported generator.
FreeCAD remains optional for editing and TechDraw, and no independent review
is implied by export. Background operation or a desktop connector is not required.

## Design Loop Studio

The updated Studio home and capability boundaries are documented in
[the Studio operating guide](docs/design-loop-studio.md). The existing
Workbench URL, storage namespace, and advanced tools remain in use.
