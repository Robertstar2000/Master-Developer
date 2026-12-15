# Design Loop Studio

A local-first workbench for taking a design brief through evidence, engineering, a testable draft, and an execution plan. It brings the research methods from **Hypatia Pro**, engineering workflow from **Intelligent Engineer Pro**, and delivery practices from **Project Management Accelerator** into one workspace. See the [40 product requirements](docs/studio-requirements.md), the [verification matrix](docs/studio-verification-matrix.md), and the [original 20-pass baseline and retained upstream coverage](docs/20-pass-review.md).

## Start here

1. Save a brief with the intended use, owner, constraints and an observable acceptance test. Select a bounded engineering output if available. Local research and project stages show the current run and identify the next action.
2. Choose **Guided** to inspect discipline handoffs or **YOLO** for reversible draft work. Start a selected deliverable when objectives are ready or require brief approval first. YOLO does not authorize paid requests, contact with others, physical tests, purchases, or fabrication.
3. In **Engineering workflows**, inspect the source and the actual exported STL, and download individual files or a ZIP. For arbitrary geometry, bring controlled CAD into **Project tools** rather than substituting a generic part.
4. Compare findings, proposed experiments and delivery dependencies. When an input changes, **Change control** previews which pinned artifacts need rechecking. A proposal is not an automatic overwrite.
5. Download the **complete project case** from Home for the current brief, evidence, exact frozen files, verification, delivery, graph, checksums and restorable workspace. **Backups** can protect transfer files with a passphrase and restore them as separate copies.

## Supported draft adapters

| Area | Outputs and verified scope |
|---|---|
| Mechanical | Parameterized fixture plate, slotted desktop angle bracket and two-piece slip-fit desktop enclosure. Controlled OpenSCAD, STEP solids, millimeter DXF, engineering PDF and STL. The image handoff offers local calibration of a known plane or an optional visual-only provider review. Images never establish manufacturing dimensions or tolerances by themselves. |
| Electrical | Bounded 0–5 V passive divider and RC filter topologies. Block diagram, editable native KiCad schematic and PWB, parts list, response/corner analysis, draft SPICE interchange and bench checks. Not a generic circuit synthesizer or router. |
| Process | Nonreactive open water blending. Stream/equipment records, conservation, parameter bounds and sensitivities. No reaction, phase change, hazardous chemistry, or plant design. |
| Thermal | Passive lumped enclosure model. Steady-state resistance, first-order transient, input bounds, sensitivity and specified limit. Not local hot-spot analysis, CFD or electrical qualification. |
| Integrated instrument | Passive divider PWB and two-piece case integrated with a dimensioned interface, clearance and thermal screening; diagnostic holds are explicit. Mounting and wiring require separate design and physical verification. |
| Experiments | Preregister a benign fit, water-blending or enclosure comparison. Balanced randomized paired run sheet, observation CSV and conditional statistical grading. Physical methods and results are supplied and reviewed by the operator. |
| Delivery | Local task board, critical-path review, capacity warnings, actuals versus frozen baseline and deterministic three-case sensitivity. No made-up dates, resource capacity, or outside commitments. |

The app does not certify structural performance or manufacture hardware. A passing mesh or ERC/DRC is not a physical or regulatory release.

## Optional models and data

The worked examples need no login, API key or billing. Project records are local to the browser. OpenRouter is optional and requires a current key and consent for the selected workspace. The user can set explicit text models and approved providers. By default Qwen4 is used when connected. Deterministic CAD, checks, arithmetic and planning stay local. Concept generation and visual inspection are separate opt-in billed requests. Mocked transport tests do not imply a live provider result. The app never stores the API key in workspace state.

Protected backups use a user-chosen passphrase, PBKDF2 and authenticated encryption. Keep the passphrase; there is no recovery service. Ordinary project and case exports are **not encrypted**. No background cloud agent, shared account system, or automatic cross-device synchronization is configured.

## Reproduce

The public Studio is static from the **dist** directory; no bundler is required.

    node --test tests/*.test.mjs
    node scripts/studio-local-run.mjs --sample enclosure --out ./studio-demo --one-step
    node scripts/studio-local-run.mjs --sample enclosure --out ./studio-demo --resume

The offline local runner uses the same fixed adapters as the website. It checkpoints after each step, does not use the network, and can run in a terminal while the browser is closed. Use **--input WORKSPACE.json** instead of **--sample** for a Studio JSON backup with an explicit profile. It does not execute arbitrary generated shell, CAD, or lab code.

Where installed, reproduce independent native checks using **scripts/verify-studio-workflows.py**, **scripts/check-bracket-native.sh**, and **scripts/check-enclosure-native.sh**. Primary references: [NASA Systems Engineering Handbook](https://www.nasa.gov/reference/systems-engineering-handbook/), [NIST Engineering Statistics Handbook](https://www.itl.nist.gov/div898/handbook/), [GAO Schedule Assessment Guide](https://www.gao.gov/products/gao-16-89g), [KiCad CLI](https://docs.kicad.org/10.0/en/cli/cli.html), and [OpenRouter provider routing](https://openrouter.ai/docs/guides/get-started/sovereign-ai).

## Source continuity

Original upstream reference commits: [Hypatia Pro](https://github.com/Robertstar2000/Hypatia-Pro/tree/dcbb3eef3f47f86d084089eb6476fecc5fad4ef2), [Intelligent Engineer Pro](https://github.com/Robertstar2000/Intelligent-Engineer-Pro/tree/cdbba61aac337e973ed4bbfcba5d47eae08ba415), and [Project Management Accelerator](https://github.com/Robertstar2000/project-management-accelerator--production-version/tree/e36aa1f07ee358aa90bdd953b4faa2a4a3a72e0a). Their production services, credentials, and private records are not included. Full upstream feature parity is not claimed; separate expert tools remain available. See the [original Workbench user guide](docs/legacy-workbench-guide.md) for earlier capabilities and formats.

For a keyless OpenAI model test driven by your current Dot or Codex session, see [Studio agent testing](docs/studio-agent-testing.md). Normal browser model setup still uses OpenRouter.

Use the [Python + OpenSCAD drawing runner](docs/studio-python-drawings.md) to produce and independently mesh-check Studio’s fixture plate, desktop bracket, and two-piece enclosure without an LLM.

Run [local Studio with Sign in with ChatGPT](docs/studio-chatgpt-oauth.md) to use GPT‑6.2 Sol for supported text steps with an eligible ChatGPT plan. This option is separate from the public site’s OpenRouter setup.
