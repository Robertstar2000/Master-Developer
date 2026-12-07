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

No model, key, or automatic remote execution is enabled on the public site.
For optional local drafts, choose **Project tools → Model handoff** and export
a request. If you have a local Ollama process and have installed the models
you choose:

```sh
WORKBENCH_SMALL_MODEL=your-installed-small-model \
  node scripts/local-draft.mjs extract model-request.json
```

Use `compare` for alternative comparison or `critique` for reviewer observations.
Configure `WORKBENCH_REVIEW_MODEL` and explicitly opt in with
`WORKBENCH_ALLOW_ESCALATION=1` for a larger fallback on rejected output.
The router checks JSON structure and citation identifiers, not factual
accuracy. The local runner records returned token counts per call. A job uses
at most two model calls; deterministic operations make none. No model outputs
are applied automatically.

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

### Evidence brief drafting

Research now fills the **Evidence brief** field after source selection.
On a device where the model has not been enabled, choose **Approve and
draft with LLM**, or enable the model in **Evidence brief automation**.
The first use downloads roughly 105 MB of open model/runtime files
(SmolLM2-135M Instruct, Q3 GGUF and wllama); the prompt and generation
stay on your device, without an API key. Future approved runs
automatically use that preference on the same browser. A completed run
can also be drafted again without repeating the engineering work.

The model sees a capped set of selected source records and their IDs,
not the whole project. The app rejects unknown citations and unsupported
numeric output and preserves the original cited findings. If a device
cannot load the model or the model fails validation, a clearly labeled
source-only draft is retained. If a manual Evidence brief is already
saved, it is never replaced; the generated draft remains separately
viewable and accompanies the design ZIP.

The Design loop also shows the active stage and subtask while the run is in
progress. The Evidence brief model receives a bounded set of matching wiki
records and graph links, alongside cited research. Its proposed verification
check is passed to Engineering and Planning as a draft suggestion; it never
satisfies a requirement, changes geometry, or certifies a result. Model files
are cached when the browser allows it; a memory-only load avoids requiring
free persistent cache space.
