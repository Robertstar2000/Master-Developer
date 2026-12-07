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
