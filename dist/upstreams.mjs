// Ported data: Hypatia-Pro/config.ts
export const hypatiaSteps = [
    { id: 1, title: 'Research Question & Scope', icon: 'bi-question-circle', description: 'Define the research objective, target population, and object type.' },
    { id: 2, title: 'Evidence Discovery', icon: 'bi-journal-text', description: 'Grounded search of literature, prior art, and candidate mechanisms.' },
    { id: 3, title: 'Hypothesis Set', icon: 'bi-lightbulb', description: 'Convert evidence into falsifiable primary and secondary hypotheses.' },
    { id: 4, title: 'Study Design & Protocol', icon: 'bi-diagram-3', description: 'Specify the design class and replicable experimental procedures.' },
    { id: 5, title: 'Analysis Plan (SAP)', icon: 'bi-calendar-event', description: 'Lock down endpoints, preprocessing rules, and statistical tests.' },
    { id: 6, title: 'Data Acquisition', icon: 'bi-play-btn', description: 'Execute collection via upload, manual entry, or agentic simulation.' },
    { id: 7, title: 'Analysis & Visualization', icon: 'bi-graph-up', description: 'Execute the SAP and generate contract-driven visualizations.' },
    { id: 8, title: 'Interpretation & Robustness', icon: 'bi-award', description: 'Assess claims, external validity, and sensitivity to noise.' },
    { id: 9, title: 'Peer Review Simulation', icon: 'bi-people', description: 'Multi-persona adversarial audit to identify logical blockers.' },
    { id: 10, title: 'Publication Bundle', icon: 'bi-file-earmark-medical', description: 'Synthesize the reproducible manuscript and data package.' }
];

// Ported data: Intelligent-Engineer-Pro/src/constants.ts
export const engineeringDisciplines = [
  'Mechanical Engineering', 'Electrical Engineering', 'Chemical Engineering',
  'Software Engineering', 'Civil Engineering', 'Aerospace Engineering',
  'Biomedical Engineering', 'Environmental Engineering', 'Materials Engineering',
  'Nuclear Engineering', 'Industrial Engineering', 'Systems Engineering',
  'Automotive Engineering', 'Robotics Engineering', 'Petroleum Engineering',
  'Marine Engineering', 'Agricultural Engineering', 'Structural Engineering',
  'Electronics Engineering', 'Manufacturing Engineering'
];

// Ported data: project-management-accelerator--production-version/src/constants/workflow.ts
export const deliveryPhases = [
    { id: 'phase1', title: 'Phase 1: Concept & Proposal', description: 'Define scope, vision, and high-level objectives.' },
    { id: 'phase2', title: 'Phase 2: Resources & Skills', description: 'Inventory of roles, skills, external partners, and tooling.' },
    { id: 'phase3', title: 'Phase 3: Analysis & Support', description: 'Analyze risks, strengths, weaknesses; secure stakeholder buy-in.' },
    { id: 'phase4', title: 'Phase 4: Kickoff', description: 'Align team, confirm objectives, and set expectations.' },
    { id: 'phase5', title: 'Phase 5: SOW', description: 'Detail boundaries, deliverables, and constraints.' },
    { id: 'phase6', title: 'Phase 6: Preliminary Review', description: 'Formal review of the SOW and initial plans.' },
    { id: 'phase7', title: 'Phase 7: Detailed Planning', description: 'Create WBS, task lists, and milestones.' },
    { id: 'phase8', title: 'Phase 8: Sprint Planning', description: 'Define sprint-level requirements and conduct final design review.' },
    { id: 'phase9', title: 'Phase 9: Deployment & Execution', description: 'Final readiness check before starting work.' },
];

// Adapted pure functions from Hypatia-Pro/utils/scienceLib.ts. No code evaluation.
export const engineeringMath = {
calculateForce: (m, a) => m * a,
calculatePressure: (f, a) => f / a,
calculateDensity: (m, v) => m / v
};
