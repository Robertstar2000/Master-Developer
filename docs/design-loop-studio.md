# Design Loop Studio: operating guide

Start at Studio Home. Set a **primary outcome** in the brief: integrated design and research, engineering, research, or delivery. Save it to start a **draft** locally. Review outputs as they appear and approve each formal handoff separately. Approval doesn't certify safety or readiness; the app records reviewer declarations, not authenticated identity. Automatic public lookup is optional; a brief can use local references or opt into the shown short queries. OpenRouter remains optional and requires the operator's key and workspace consent.

## Work safely and traceably

| Decision | Input | Output | Evidence boundary |
|---|---|---|---|
| Frame / research | Saved brief, constraints, acceptance criteria, source records | Research candidates, cited requirements, uncertainty and priorities | Method references and metadata are leads; no requirements silently overwrite the brief |
| Develop / engineer | Selected objectives, configuration, interfaces, materials, assumptions | Trades, draft engineering, design files | Bounded fixture, bracket and enclosure profiles use deterministic geometry screening; unsupported shapes use external CAD or a documented blocker |
| Resolve a blocker | Failing criterion, baseline, controls and comparable results | Linked protocol and data, decision, backward correction | Four repair passes, science screening and four more remain bounded; numerical trials don't stand in for bench or field tests |
| Plan / deliver | Design and requirements, decision owners and risks | Draft task breakdown and dependencies | Copy the draft into the local task board, then enter real duration estimates and observed progress. No external assignments or fabricated dates |
| Review / release | Current artifacts and independent evidence | Human decision record | Release is never inferred from simulation, a file export or a language-model response |

Implementation uses the wiki, graph and revisioned records already in Workbench. Protocol snapshots link to their current brief and optional engineering blocker, and old snapshots retain their baseline. A planned experiment is not an observed result. Attach approved methods/results and independently review any recommendation to change the design. Use the existing change-control form when earlier design or research needs revision.

## Fabrication package

**Try an exportable fixture** creates a separate fictional workspace, runs a local draft, and creates a three-view PDF/SVG, DXF, STEP, STL, parameter record, editable design report, bill of material, inspection checklist, plan and run evidence. The ZIP SHA-256 manifest binds filenames and bytes to the brief/run IDs. Import STL coordinates as millimetres and verify scale in the actual slicer. Use the same source geometry for modifications and regenerate every dependent export. Verify the actual stock, drawing and fit; no physical tests were performed by the Studio.

For a different shape, use **Project tools → Engineering → Bring your own CAD**. Provide a STEP, binary STL and PDF from a named external design revision. The Studio stores bytes and their hashes locally and checks the STL bounds against the entered X/Y/Z size, with a 0.02 mm envelope comparison tolerance. Edge pairing and orientation, degenerate facets and connected components are reported; this does not detect every mesh pathology and is not proof of printability. STEP and PDF get conservative format checks, not a cross-geometry comparison. Inspect STEP, drawing, STL scale and intended process independently. The optional FreeCAD kit remains available for desktop drawings. File and project caps are displayed; retain a private backup before clearing browser storage.

## What is not automated

Arbitrary geometry generation, general assembly CAD, FEA or multiphysics qualification, physical experiments and manufacturing release require suitable external tools and human authority. Browser runs checkpoint locally; the browser does not keep running when closed. The separate local command-line runner can run and resume bounded drafts without a browser. It is not a hosted job service. The tool does not post, purchase, schedule externally, or run untrusted CAD or model-authored code. Release status is not a safety certification. Existing workspaces, expert editors, manual approval stages, graphs and the other sample stay available.

Methods: [NASA requirements verification](https://www.nasa.gov/reference/system-engineering-handbook-appendix/), [NIST experiment design](https://www.itl.nist.gov/div898/handbook/pri/section3/pri3.htm), [GAO schedule assessment](https://www.gao.gov/products/gao-16-89g).

## Discipline workflows and YOLO

Studio Home recommends the next engineering action from the workspace discipline and active handoffs. Open **Engineering workflows**. Guided waits between handoffs; YOLO runs remaining reversible draft stages in the open tab, records each handoff against the exact saved brief, and can be paused or switched back. YOLO stops on errors and at unreviewed external concept images. No sign-off, procurement, physical test, or fabrication is triggered.

- **Mechanical:** The flat plate, slotted right-angle bracket and two-piece slip-fit enclosure export controlled SCAD, STEP, STL and drawings. The sample plate includes a bundled AI concept image; a calibrated plate photo can propose planar feature coordinates after the operator sets a known datum. Images and model suggestions do not set thickness, tolerances, materials or release limits. The enclosure includes an assembly view, base/lid placement, clearances and nested part exports. Use millimeters in the slicer and verify fit and material separately.
- **Electrical:** The low-voltage divider and RC filter profiles package a block diagram, native KiCad schematic and PCB, netlist, BOM and local libraries. Supported electrical values and loads can be edited within the profile limits. These are fixed topologies, not a general circuit synthesizer or auto-router. Open each project alongside its local libraries; see the [electrical guide](electrical-workflow.md).
- **Process:** A steady, nonreactive water blend generates process flow, stream and equipment records, checks conservation, and can compare feed uncertainty and sensitivities. No reactive, hazardous or biological processes are modeled.
- **Thermal:** A lumped, passive enclosure screen checks a thermal-resistance network and optionally simulates a single-capacitance transient. It does not resolve local hot spots, radiative geometry or material qualification. See [process and thermal methods](process-thermal.md).

For AI concept generation, a user can authorize one separately billed request after connecting their existing OpenRouter key for that workspace tab. Image generation sends a generic selected-family prompt and permitted feature count, not the saved brief or dimensions. Optional vision inspection sends a selected image only after separate confirmation; its feature labels are suggestions and cannot override the brief. It requests no fallback, no data collection, and zero data retention. If the selected provider cannot accept those constraints, use the included concept, local sketch or an imported PNG/JPEG/WebP. [OpenRouter image documentation](https://openrouter.ai/docs/features/multimodal/image-generation). The live billed route was not exercised with a real key during this release.

## Controlled rebuild

The [product requirements](studio-requirements.md) and [verification matrix](studio-verification-matrix.md) are the baseline. The product Requirements view has the same stable IDs, test criteria and scoped release evidence.

The preset path saves the design brief and controlled parameters, runs research/objective selection, automatically starts the requested adapter according to the saved mode, and hands the local plan to delivery in YOLO. Reviews cannot certify a file. Exact workflow contents are frozen as a hashed draft. New upstream evidence, corrections and design revisions surface an impact warning; a read-only checkpoint diff identifies affected work and preserves unrelated artifacts and historical exports. Download the case to get native deliverables plus the research, test, schedule, and backup needed for an independent review.

Planar image picks use a four-corner projective transform limited to known width and depth on one face. Four traced points around each circular opening yield a proposed center/diameter and an explicit pick-spread screen. No project requirement changes until the operator reviews and saves the proposed values in a new brief. Generated renderings, measured geometry and physically verified evidence stay separate.

For the offline CLI use Node 22 or later. It performs no provider calls and does not run arbitrary code generated by a model. Use **--one-step** and then **--resume** to test the checkpoint. A browser “save” is not remote backup or multi-device sync; protected case transfer makes an explicit local encrypted copy without the provider key.

## Evidence, decisions and local runs

- **Requirements** shows the controlled product register, acceptance criteria and latest bounded release evidence. The product register is separate from project design requirements.
- **Brief and evidence** keep controlling inputs and candidate source claims distinct. Same-condition numeric claims can be normalized and compared; conflicts do not silently override the brief.
- **Planning and results** record actual progress and forecast against a local schedule baseline. Insufficient durations and cyclic dependencies remain explicit. The bench notebook preregisters randomized paired comparisons and can evaluate complete operator-supplied results against a fixed criterion. No software result is a bench observation or authorization.
- **Change review** identifies affected records from pinned links without rewriting unchanged artifacts. A re-run produces and freezes another exact package; keep frozen historical drafts in the workspace, not as the active case.
- **Project case ZIP** includes the current brief, evidence/objectives, engineering files, verification, execution, graph and backup, with per-entry hashes and any missing sections identified. The backup is a private portability artifact and can include historical workspace records. Review it before sharing.

Run a bounded profile without the browser:

```sh
node scripts/studio-local-run.mjs --sample enclosure --out studio-enclosure --one-step
node scripts/studio-local-run.mjs --sample enclosure --out studio-enclosure --resume
```

The runner checkpoints to the named directory and completes a local draft case ZIP. Use `--input WORKSPACE.json` instead of `--sample` to run an exported workspace. No external research, paid model calls, remote jobs, fabrication or scheduling runs from this CLI. See the [independent acceptance checklist](studio-verification-matrix.md) for exact commands and remaining limitations.
