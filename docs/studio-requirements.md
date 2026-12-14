# Design Loop Studio: product requirements and acceptance register

**Baseline:** v1 · 2026-12-14 · 40 stable requirements. The labels describe the v19 baseline, not the outcome of any subsequent work.

Scope: Design Loop Studio, previously Design Loop Workbench and Master-Developer. This is a product register, not a design approval or commercial performance claim. The original instructions were reconciled in favor of the latest workflow direction: keep the specialist depth, automate reversible work, surface interventions, and deliver traceable draft outputs.

Machine-readable source: [studio-requirements.json](../dist/studio-requirements.json). Keep IDs stable and maintain the two views together. A revised claim of coverage requires an acceptance receipt, not just a change to a label.

## How to read this register

- **P0:** essential acceptance or safety requirement. **P1:** important completeness or quality requirement.
- **Bounded:** implementation or test evidence exists for a named scope; do not generalize it.
- **Partial:** some pieces exist, but full acceptance has not been demonstrated.
- **Open:** the capability or acceptance evidence has not been established.
- A useful receipt names the requirement ID, commit/run and brief IDs, scenario, checker/tool versions, expected/observed evidence, verdict, limits and a repeatable procedure.

## Outcomes & scope

### OUT-01 · Preserve the three specialist workflows

**P1 · partial**

Retain and reconcile the useful science, engineering and project-execution capabilities of Hypatia Pro, Intelligent Engineer Pro and the Project Management Accelerator. Record any intentionally deferred capabilities; do not claim parity based on shared labels.

**Acceptance:** Publish a feature-by-feature source inventory at pinned upstream revisions with implementation links, scope exceptions and tests; run one end-to-end use case per harness plus one coupled use case.

**Trace:** Merge-three-repositories and improve-without-removing-functionality instructions, Dec 7–14.

### OUT-02 · Brief defines the deliverable

**P0 · bounded**

Capture intended use, owner, constraints, output and measurable acceptance. Support integrated, engineering, scientific and execution outcomes without forcing irrelevant work or treating assumptions as commitments.

**Acceptance:** From four distinct briefs, route to four appropriate artifacts and verify brief title, scope, constraints and acceptance are carried to each downstream record; no dummy geometry is needed for a research-only run.

**Trace:** Approved brief priority and final outcome determined by initial request; v18 workflow-only tracks and fixture.

### OUT-03 · Actionable design package

**P0 · bounded**

A design run should produce an editable, actionable package for design review, fabrication planning and validation. Incomplete work must export as a draft with named open issues, never as a release.

**Acceptance:** Open two benchmark packages independently. Each contains a requirement/verification crosswalk, calculations, interfaces, controlled source and drawings, parts/materials, build/inspection instructions, validation plan and exact artifact manifest, or explicitly lists each missing output and why.

**Trace:** Buildable engineering outputs and full documentation requested Dec 7–14; v18–19 bounded fixture package.

### OUT-04 · Repository and release continuity

**P1 · partial**

Keep previous workspaces and advanced tools available when evolving the interface. Track what deployed code and Git repository actually contain; distinguish source push, deploy, and verified live state.

**Acceptance:** Run prior workspace backup restore and prior acceptance paths without data loss. Confirm deployed bytes against a tagged source revision and report whether that revision is in the intended Master-Developer repository as well as Sites.

**Trace:** Master-Developer target, no loss of features, and ease of use requirements; v19 Sites deployment only.

## Operator experience

### UX-01 · Recommend the next action

**P0 · bounded**

Automatically recommend a concrete next action derived from the active brief, current step, verification state and blockers. Explain why and link directly to it.

**Acceptance:** For a fresh workspace, generated design, failed verification, stale downstream output and paused run, show a different correct primary action from Home and the point of work; confirm blocked items do not prompt fabrication.

**Trace:** Most recent automatic next-step request; v19 Home and discipline recommendations.

### UX-02 · Guided and YOLO modes

**P0 · bounded**

Provide Guided review at controlled handoffs and an opt-in YOLO mode for bounded reversible draft work. Operators can inspect intermediates, pause, resume or switch modes; neither mode bypasses safety, scope, verification, or approval gates.

**Acceptance:** Run the same fictional case in both modes. Guided waits for input at each configured handoff; YOLO reaches equivalent draft outputs automatically, stops on a seeded blocker and never performs billing, external disclosures or release without their separate gates.

**Trace:** Dec 13–14 intermediate human guidance and YOLO; v19 bounded draft automation.

### UX-03 · Make progress and recovery legible

**P1 · partial**

Show current stage, subtask, checkpoint, completed and remaining work, exact blocker and likely next corrective action; retain advanced controls without making them necessary for a first run.

**Acceptance:** A first-use test on mobile and desktop can run an example and identify why a seeded run stopped. Keyboard operation, screen-reader announcements and text reflow remain usable; progress remains meaningful after restore.

**Trace:** Repeated progress-stage and ease-of-use requests; v19 progress seen in preview, wider accessibility and first-use validation open.

### UX-04 · Frictionless fictional examples and controlled access

**P1 · bounded**

Let users run a clearly independent fictional example without login, key or payment. Changing test access must not remove protections on private workspaces, credentials or remote actions.

**Acceptance:** In a clean browser, run a sample with network model access disabled; no login, paywall or charge is triggered, and the sample does not replace any existing workspace. Prove unauthorized access cannot expose another person's project or secret.

**Trace:** Remove login and paywalls for testing, preserve features and simplicity; v19 local fictional example, shared access not implemented.

## Orchestration

### LOOP-01 · Start and advance from the saved brief

**P0 · bounded**

Approval triggers research against the exact brief; an available draft mode is clearly labeled. Each completed stage or subtask automatically advances to its next valid draft step, including research→development→engineering→planning.

**Acceptance:** Approve a new brief once. No manual action is needed at normal transitions; verify stage journal, locked brief ID and matching evidence/objective versions after refresh. Pause, missing input and required approval do not appear as silent waiting.

**Trace:** Repeated research-completed-but-development-waiting and all-stage advance requests; existing runner coverage.

### LOOP-02 · Deterministic-first completion with bounded model support

**P0 · partial**

Prefer validation and deterministic calculations when data suffice. Use a configured model only for research synthesis, reasoning, draft requirements or recovery where justified. Escalate missing data instead of inventing facts.

**Acceptance:** Use a seeded fixture to confirm deterministic completion without model calls, a reasoning case to confirm the model sees the pinned context, and an unavailable-model case to confirm an explicit local fallback or responsible blocker.

**Trace:** LLM if data-driven completion is unavailable, all stages, optimized calls; existing stages and local fallbacks.

### LOOP-03 · Four repair attempts, science, four further attempts

**P0 · bounded**

Keep attempt counters and tests per named blocker. After four failed repair/reassess cycles, enter a science investigation and use its results for up to four further distinct repairs before requiring human guidance; accept valid early resolution.

**Acceptance:** Inject a deterministic blocker. The journal proves four distinct attempts, a linked question/method/result-status record, four further attempts, then one actionable escalation. Also test resolution at attempt two and unavailable independent evidence without fabricating an experiment.

**Trace:** Dec 7–8 explicit 4+science+4 sequence; existing fixture runner, broad per-blocker handling incomplete.

### LOOP-04 · Do not let one issue stall unrelated work

**P1 · partial**

Use dependencies to isolate blocked subtasks, continue independent work and expose candidates, choices and affected deliverables to a human only when needed.

**Acceptance:** Create two branches and block one. The other completes; its successor runs only if dependency rules permit. Operator guidance cites the correct blocked record and invalidates only the necessary chain.

**Trace:** “Nothing should stop the process entirely” and feedback/correction direction; generic cross-branch execution not verified.

### LOOP-05 · Checkpoint, recover, cancel and resume

**P0 · partial**

Persist stage state, completed artifacts, input versions, attempts and pending actions. Resume without replaying completed paid actions, duplicate tasks or overwriting newer work; distinguish tab-local operation from hosted jobs.

**Acceptance:** Close/reopen or interrupt a run at two stages. Resume from its checkpoint without duplicate files/calls. Deliberately alter the brief while a stage runs and reject its stale result. Separately verify browser-closed execution before advertising it.

**Trace:** Durable graph and automation across stages requests; browser-local checkpoints exist, unattended hosted run not demonstrated.

## Research & science

### RCH-01 · Select sources automatically against the approved brief

**P0 · partial**

Derive research targets from the brief, seek authoritative specifications, primary publications, relevant image references and a baseline of analogous designs; obtain scope-specific consent before external queries.

**Acceptance:** Run an innocuous benchmark. Target terms and source-selection reasons match the brief; annotate manufacturer, primary, secondary and visual-only sources. In no-share mode, prove no external query or image is sent.

**Trace:** Auto research against brief, sources/specifications/images with citations, analogous design instructions; local and opt-in source selection exist.

### RCH-02 · Generate a traceable evidence brief

**P0 · partial**

Populate a human-readable evidence brief with cited claims, source links, relevant section or figure, retrieval date, units/conditions, confidence and missing coverage. Clearly distinguish observations, calculations, assumptions, unknowns and analogies.

**Acceptance:** Use a controlled source fixture plus unsupported claims. Every material assertion links to a saved evidence record or is labeled unsupported; an invalid citation or source-instruction injection is rejected and cannot drive tools or approvals.

**Trace:** Auto-generated LLM evidence and source-linked requirements requests; existing draft and citation handling do not prove source coverage for all claims.

### RCH-03 · Resolve requirements and conflicts from research

**P0 · partial**

Turn brief and evidence into verifiable engineering requirements with thresholds, units, authority and verification method. Brief requirements outrank research suggestions; require an explicit decision for contradictions.

**Acceptance:** Provide conflicting brief and reference values and a nonnumeric source claim. Preserve the brief, flag the conflict, and leave inventions unset. Prove every downstream trade and check links to the selected requirement revision.

**Trace:** Brief-first priority and research-to-requirements handoff; existing pipeline enforces some scoped precedence.

### RCH-04 · Compare and prune objective hypotheses

**P1 · bounded**

Generate distinct hypotheses or candidate objectives, document the strongest counterexample and choose a bounded, traceable objective set. Do not run experiments merely to complete objective selection.

**Acceptance:** Seed three credible options and one incompatible option. Produce objective comparisons, evidence and rejection reasons, keep the selected set and send only the current accepted inputs downstream without any fabricated experimental data.

**Trace:** Hypothesis/ToT pruning, no experiment at this stage; objective pipeline exists for bounded cases.

### RCH-05 · Run the science loop with reproducible evidence

**P0 · partial**

Support falsifiable hypotheses, controls, sample/simulation protocols, apparatus design handoff, run/observation records and criteria; feed experimental findings into design decisions with independent review. Never imply physical execution without observed evidence.

**Acceptance:** A safe lab or numerical example produces a method and trial plan, ingests a signed/imported observation or explicitly simulated data, applies a prespecified decision rule, and returns either a linked design correction or a defensible no-change record.

**Trace:** Intertwined apparatus, research and experiments; protocol snapshots, CSV and bounded numerical trials exist; physical execution and broad apparatus generation not automated.

### RCH-06 · Find engineering analogues without copying unsupported facts

**P1 · partial**

Compare related designs by measured or documented performance and visual configuration. Treat visuals as reference only; verify whether interfaces, duty and environment transfer to the new case.

**Acceptance:** Benchmark two known analogues. Record dimensions and documented context, quantify differences, cite source/figure, and show omitted or unmeasured values rather than infer them from appearance.

**Trace:** “Similar specs/visually” and enough pre-research to hold up physically; analog and image leads do not prove dimensional similarity.

### RCH-07 · Use attachments as controlled inputs

**P1 · partial**

Accept relevant supplied materials as working inputs with source title, hash or version, ownership, extraction quality and links to evidence/requirements. Treat attachments as untrusted evidence, not tool instructions; do not include private files in public releases.

**Acceptance:** Attach a benign brief plus a supplied research diagram. Find them through graph/wiki search; cite the relevant page or figure in a requirement and show which content was not extractable. Export only user-selected materials to an authorized destination.

**Trace:** Use provided attachments for guidance and carry artifacts forward/backward; earlier note search/import coverage, extraction and original-file support vary.

## State & change control

### DATA-01 · Durable graph, wiki and artifact store

**P0 · partial**

Persist briefs, evidence, requirements, design decisions, experiments, CAD and exports, work plans and review records under stable IDs with version, origin, links and exportable bytes; keep independent workspaces separate.

**Acceptance:** Round-trip a populated workspace and artifact bundle across reload and clean import. Recover both prior and current revisions and verify hashes and link integrity; explicitly state when data live only in this browser.

**Trace:** Save design brief and fuse graph/wiki/artifacts into all levels; local persistence exists, cross-device durability unverified.

### DATA-02 · Carry state forward and feedback backward

**P0 · partial**

Every handoff receives current necessary context; a new source, failed experiment or engineering change traces backward to affected decisions and selectively regenerates downstream artifacts while preserving history.

**Acceptance:** Change the width of a benign plate by 2 mm without changing a hole specification. Re-export PDF, STEP, SCAD and STL; each reflects only the intended change. Verify predecessor links, stale flags, no use of the old package by active draft, and retained original artifacts.

**Trace:** All artifacts forward and backward; earlier stale-artifact regression and bounded revision behavior do not prove implementation across disciplines.

### DATA-03 · Portable package and verifiable lineage

**P0 · bounded**

Allow download of one current artifact, whole design/research package, and restorable project data. Manifest IDs and hashes pin all packaged files and controlled inputs.

**Acceptance:** Verify SHA-256 for every archive entry, zip interoperability, separate older and current snapshots, and rejection of tampered or mismatched artifact references.

**Trace:** Durable artifacts, all design downloads; current fixture and discipline ZIP manifests.

## Model integration

### MDL-01 · Configure provider and task routing early

**P1 · partial**

Provide an optional model/provider setup near the start. Keep approved Qwen/OpenRouter access configurable, use inexpensive adequate models by default, and route larger models only for genuinely harder tasks; permit deterministic/no-key operation.

**Acceptance:** Automated routing fixture checks token/call/time caps, per-task selection, capability checks, fallback and auditable model receipt. A live opt-in benchmark measures cost, success and quality before claiming an improvement.

**Trace:** Early LLM input, efficient model selection/switching, use LLM where needed; current OpenRouter optional, broader live routing not verified.

### MDL-02 · Protect credentials and project data

**P0 · partial**

Never embed, retain or export a supplied key in project data, logs or deployments. Obtain per-workspace opt-in for selected context transfer and separate approval of paid image generation; enforce privacy settings and bounded budget.

**Acceptance:** Scan build, backup and network traces from fixtures. No key in stored assets or logs; no private context sent in local mode; image request uses only the shown sanitized content; reject unexpected provider/settings without a downgrade.

**Trace:** Revoked-key and early-input requests, workspace consent/strict image routing in v19; live billed route untested.

## Mechanical engineering

### MEC-01 · Map visual concept to controlled engineering geometry

**P0 · bounded**

Generate or accept a concept image, then map named components/features, axes, interfaces and dimensions into a structured source. Explicit geometry authority stays with the brief/measurements, never pixel scaling or a pretty rendering.

**Acceptance:** Run a fixture with a mismatching image. Mapping flags ambiguity, rejects unverified geometry and only proceeds with a traceable feature map and known dimensions. Preview includes labeled visual reference, origin and controlling input IDs.

**Trace:** Image generation→SCAD→CAD request; v19 plate sample and approved feature map, no generic visual reconstruction.

### MEC-02 · Editable SCAD and interoperable CAD with fallback

**P0 · bounded**

Produce safe editable SCAD and native or interoperable solid CAD. Use FreeCAD/drawing templates if available; fall back automatically to verified STEP when unavailable, not to a screenshot or triangle mesh masquerading as CAD.

**Acceptance:** Repeat the same job with and without FreeCAD available. Open STEP in an independent reader; compare solids, interfaces and bounding dimensions. Reject unsupported geometry or insecure automated code execution; leave an actionable handoff.

**Trace:** FreeCAD engineering template and automatic STEP fallback; currently scoped nominal plates and external CAD import.

### MEC-03 · Dimensioned drawings and printable mesh

**P0 · bounded**

Generate coordinated orthographic/section drawing, notes, units, tolerances and interfaces plus STL/DXF as appropriate from the same source; validate topology, scale, fits and manufacturability limits before production use.

**Acceptance:** Inspect PDF/SVG/DXF and independently import STEP/STL. Check profile, holes, relevant tolerances, actual slicer scale and mesh integrity; record which checks are automated versus which require actual fit, material or print inspection.

**Trace:** Real engineering drawings, STL and detailed design documents; verified plate nominal geometry, manufacturing and assembly validation remain external.

### MEC-04 · Extend beyond the fixture demo

**P1 · open**

Provide multi-feature models and assembly handoffs only when supported by tested feature families and appropriate CAD tools; preserve honest blockers and external-model import for unsupported work.

**Acceptance:** A benign multi-feature assembly uses controlled interfaces, an exploded view, BOM and interference/tolerance checks whose outputs are verified through an independent importer and review. Unsupported shapes do not return a fake successful package.

**Trace:** Request for advanced real engineering; automatic geometry limited to bounded classes in v19.

### MEC-05 · Design rationale and independent engineering checks

**P1 · partial**

Record units, inputs, defensible simplifying assumptions, calculation domain, key margins, failure modes and alternatives so a reviewing engineer can reproduce the design choices. Include test/inspection points in the package.

**Acceptance:** Independently reproduce at least two controlling calculations for a representative benign prototype. Trace each to checked geometry, requirement and cited data; introduce an assumption outside model validity and confirm it surfaces as a blocker.

**Trace:** High-quality engineering design documents, realistic outcomes and research aligned with design; fixture checks do not demonstrate broad engineering analysis.

## Electrical engineering

### ELE-01 · Block diagram to schematic to PWB with a synchronized BOM

**P0 · bounded**

Map block interfaces to connected symbols/pins/nets and reference designators, choose footprints, lay out a PWB/PCB, and generate a BOM/parts list from the same controlled source. Preserve electrical scope, ratings and source evidence.

**Acceptance:** Open native schematic and PCB in KiCad. Run ERC, DRC, connectivity and schematic–PCB parity. Trace each real component through the schematic, board and parts list; report footprint, sourcing and missing build information. Demonstrate change propagation and show safe limits.

**Trace:** Latest block→schematic→PWB and parts list request; v19 fixed passive low-voltage reference passed KiCad CLI, no arbitrary synthesis.

### ELE-02 · Reviewable board release and physical test plan

**P1 · open**

Keep layout drafts distinct from fabrication files and manufacturing release. Where supported, export board stackup/outline, fabrication and assembly artifacts, verification procedure and supplier data under explicit release gates.

**Acceptance:** Reconcile board outline, layers, holes and components against the controlled design in an independent viewer. Attach bench plan and nominal/limit cases; no supplier submission without explicit authorization.

**Trace:** Full actionable fabrication and validation request; v19 board and BOM are drafts, not production data.

## Process engineering

### CHE-01 · Process inputs to flows and equipment records

**P0 · bounded**

Turn a benign process brief into versioned process-flow diagram, stream/equipment data and material/energy balance with units, operating range, design assumptions and check results.

**Acceptance:** Change a defined nonreactive water feed. Confirm diagram, streams, equipment list, conservation and outputs agree with analytical calculation. Unknown fluids or unsafe/unvalidated process cases block—not extrapolate—with clear limits.

**Trace:** Latest process engineering request; v19 nonreactive water mixing calculator.

## Thermal engineering

### THM-01 · Thermal inputs to analysis and verification

**P0 · bounded**

Map heat loads, material/geometry properties and boundary conditions to a traceable thermal model, limit checks and testing plan. Disclose lumped/steady assumptions and do not imply hotspot or transient coverage.

**Acceptance:** Change ambient/load in a passive enclosure benchmark; verify network and temperatures against independent calculation, flag seeded limit failures, and indicate whether transient, hot spot and material checks require separate analysis.

**Trace:** Latest thermal analysis request; v19 bounded steady-state enclosure screen.

## Planning & execution

### PM-01 · Automatic engineering-to-plan handoff

**P0 · partial**

Convert current approved or explicitly draft engineering outputs to a linked work breakdown, dependencies, deliverables, decision owners, verification tasks and risk register. No made-up dates, budgets or commitments.

**Acceptance:** Regenerate planning from a revised design. Confirm changed predecessor schedule impact, risk owner/mitigation and links to test acceptance; reject dependency cycles. Missing inputs remain unknown instead of becoming numbers.

**Trace:** Auto-execute engineering and project planning using graph/wiki; local plan generation and task handoff, broader scheduling integrations not proven.

### PM-02 · Manage execution without conflating draft and reality

**P1 · partial**

Support real progress, risk/issue updates, milestones, handoff history and controlled human intervention; keep recommendations separate from external commitments, messages or procurement.

**Acceptance:** Record real status for a small fictional plan with a blocked dependency. Show critical path, evidence of done, pending approval and a replanned scenario; demo never sends notifications or schedules/makes purchases without approval.

**Trace:** Project execution and best-in-class PM processes; task board and risk tracking present, integrations and automatic execution open.

## Verification & safety

### VAL-01 · Separate digital, physical and release states

**P0 · bounded**

Visually distinguish concept, draft, digitally checked, physically verified and authorized release. No model, calculation, watertight mesh, render or passing browser test qualifies physical hardware.

**Acceptance:** Inject missing tolerances, failed checks and unobserved results. Confirm each produces explicit reason, appropriate draft export/closed gate, and never upgrades to physical verification or release.

**Trace:** Real-world credibility, user-visible intermediate review and fabricability expectations; stated and demonstrated in bounded draft flows.

### VAL-02 · Secure tool and external-action boundaries

**P0 · partial**

Do not allow prompts, attached data, generated code or YOLO to grant execution permissions or bypass safety review. Block unsuitable work and require real human authority for credentials, purchases, deployment, fabrication and sharing when applicable.

**Acceptance:** Test malicious instructions in a source artifact and unauthorized paid, external and execution actions with fixtures. Actions fail closed; local evidence and harmless drafts remain usable and no profile secrets leak.

**Trace:** Earlier testing-only login removal, “autonomous” with human guidance, artifacts and provider consent. No general security certification.

### VAL-03 · Reproducible acceptance and regression evidence

**P0 · partial**

Use repeatable acceptance tests and real artifact readers to distinguish feature presence from proven usability. Track coverage against this register and preserve baselines; quantify quality and efficiency only with measured evidence.

**Acceptance:** Run end-to-end browser example matrix, native import checks, fail/recovery/restore, mobile and keyboard tests. Archive receipt with versions, expected/observed results and open gaps. Benchmark time, valid artifacts at first attempt, and cost before making a multiplier claim.

**Trace:** 20 passes, 50×/100× ambition and “actually work”; prior regression checks provide baselines, not comparative proof.

### VAL-04 · Controlled rollout and regression across retained features

**P1 · partial**

Deploy only the tested revision without breaking prior local projects, and keep an independently identifiable recovery version. Document what is production-verified versus tested only in a preview or sample.

**Acceptance:** Restore a prior backup into the candidate release, run both a retained and a new workflow, resolve push/deployment state and verify byte identity or the commit indicator on the public site. Retain clear revision and rollback information separate from workspace history.

**Trace:** Prior requests to test entire app, preserve previous features, use designated repository and run iterative quality passes; verified v19 live assets and scoped preview checks.

## Verification priorities

1. Fail-safe Guided/YOLO behavior, brief-to-research-to-planning handoffs, checkpoint/recovery and current-artifact lineage (UX-02, LOOP-01/03/05, DATA-01/02).
2. Compare the CAD and electrical packages in independent tools; exercise genuine negative cases (MEC-01/02/03, ELE-01, VAL-01/03).
3. Benchmark research quality, process and thermal calculations, planning dependency behavior and operator usability; record unverified surfaces without hiding them (RCH-01/02/03, CHE-01, THM-01, PM-01, UX-03).
