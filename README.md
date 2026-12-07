# Design Loop Workbench

Separate workspace, built from portable pieces of three Robertstar2000 apps:
- Hypatia-Pro `dcbb3eef3f47f86d084089eb6476fecc5fad4ef2`: scientific workflow and calculation functions.
- Intelligent-Engineer-Pro `cdbba61aac337e973ed4bbfcba5d47eae08ba415`: engineering discipline catalogue and phase guidance.
- project-management-accelerator--production-version `e36aa1f07ee358aa90bdd953b4faa2a4a3a72e0a`: original nine-phase workflow map, source-traced tasks and draft briefs. Risk scoring adapted from the supplied PM reference.

This is a first integration, not a rehost of production databases, account services, billing or API keys. The source repositories are unchanged. The workbench has no in-app authentication or billing. The hosting audience is independent. Workspace records are local to the browser; export before replacing a workspace. Search sends only an explicitly submitted query to the public Crossref API. The browser does not crawl websites, run model-written code, contact team members or deploy changes. AI handoffs are manual export/copy, with no provider enabled.

Approved handoffs point at the precise prior revision. The draft author and reviewer are recorded as declarations. Science trial promotion requires evidence, units, an improvement threshold above the noise floor, scope and regression checks, and an independent/held-out result. A person accepts the candidate. A correction leaves old revisions in history, and marks affected stages stale. Browser storage is not a cryptographic ledger or independent review system.

Run `node --test tests/workflow.test.mjs`. No build step is required for the static dist. Code and definitions taken from the linked user-supplied repositories remain attributable to their owners; no extra redistribution license is asserted.
