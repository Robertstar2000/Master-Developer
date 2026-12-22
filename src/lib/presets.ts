import type {
  AdapterId,
  AdapterParams,
  ProductRequirementItem,
  StageRecord,
  WorkspaceState,
} from './types';

export const DEFAULT_PARAMS: AdapterParams = {
  plate: {
    partNo: 'FP-100',
    material: '6061-T6 Aluminum',
    w: 100,
    h: 56,
    t: 6,
    tol: 0.2,
    web: 3,
    holes: '10, 12, 6\n81, 41, 8\n10, 44, 6\n90, 12, 6',
  },
  bracket: {
    partNo: 'BR-042',
    material: '5052 Aluminum',
    widthMm: 42,
    depthMm: 53,
    heightMm: 46,
    thicknessMm: 4,
    slotWidthMm: 6.5,
    slotLengthMm: 18,
  },
  enclosure: {
    partNo: 'EN-210',
    material: 'PETG (FDM 0.2 mm layer)',
    widthMm: 96,
    depthMm: 68,
    heightMm: 38,
    wallMm: 2.4,
    clearanceMm: 0.3,
    lidOverlapMm: 6,
  },
  divider: {
    inputV: 5.0,
    r1Ohm: 10000,
    r2Ohm: 10000,
    resistorTolerancePct: 1.0,
    loadOhm: '',
    targetOutV: 2.5,
    maxErrorV: 0.05,
    maxSourceMa: 1.0,
  },
  'rc-filter': {
    inputV: 5.0,
    rOhm: 10000,
    cNf: 100,
    rTolerancePct: 1.0,
    cTolerancePct: 10.0,
    loadOhm: '',
  },
  process: {
    flowA: 12.0,
    tempA: 65.0,
    flowB: 18.0,
    tempB: 20.0,
    flowUncPct: 2.0,
    tempUncC: 0.5,
    targetMinC: 35.0,
    targetMaxC: 42.0,
  },
  thermal: {
    ambientC: 25.0,
    heatW: 6.5,
    areaM2: 0.045,
    wallMm: 2.5,
    conductivityWmK: 0.22,
    hInside: 8.0,
    hOutside: 10.0,
    limitC: 60.0,
    massKg: 0.24,
    cpJKgK: 1100,
    durationMin: 45,
  },
};

export const ADAPTER_META: Record<
  AdapterId,
  { label: string; discipline: string; scope: string }
> = {
  plate: {
    label: 'Fixture plate',
    discipline: 'Mechanical',
    scope: 'Controlled 2D/3D plate with through-holes, edge/web screening, SVG, DXF, SCAD, STEP, and binary STL.',
  },
  bracket: {
    label: 'Desktop angle bracket',
    discipline: 'Mechanical',
    scope: 'Slotted right-angle desktop bracket with leg clearance checks, orthographic views, SCAD, STEP, and STL.',
  },
  enclosure: {
    label: 'Two-piece enclosure',
    discipline: 'Mechanical',
    scope: 'Slip-fit base and lid desktop enclosure with clearance checks, nested exports, SCAD, STEP, and STL.',
  },
  divider: {
    label: 'Passive voltage divider',
    discipline: 'Electrical',
    scope: 'Bounded 0–5 V DC passive divider, tolerance extremes, E24 recommendations, schematic, BOM, and SPICE.',
  },
  'rc-filter': {
    label: 'Passive RC low-pass filter',
    discipline: 'Electrical',
    scope: 'Bounded 0–5 V single-pole RC filter, loaded -3 dB corner, Bode/step curves, BOM, and SPICE.',
  },
  process: {
    label: 'Water blending mixer',
    discipline: 'Process',
    scope: 'Nonreactive open water mass/energy balance, corner-extrema uncertainty bounds, PFD, and stream register.',
  },
  thermal: {
    label: 'Lumped enclosure thermal',
    discipline: 'Thermal',
    scope: 'Passive steady-state resistance network and first-order transient rise with validity screening.',
  },
};

export function createInitialStages(briefRev = 1): StageRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'brief',
      label: 'Brief',
      status: 'draft',
      body: 'Design brief captured with owner, constraints, and observable acceptance test.',
      briefRev,
      updatedAt: now,
    },
    {
      id: 'research',
      label: 'Research',
      status: 'pending',
      body: '',
      briefRev,
      updatedAt: now,
    },
    {
      id: 'develop',
      label: 'Develop',
      status: 'pending',
      body: '',
      briefRev,
      updatedAt: now,
    },
    {
      id: 'engineer',
      label: 'Engineer',
      status: 'pending',
      body: '',
      briefRev,
      updatedAt: now,
    },
    {
      id: 'plan',
      label: 'Plan',
      status: 'pending',
      body: '',
      briefRev,
      updatedAt: now,
    },
    {
      id: 'review',
      label: 'Review',
      status: 'pending',
      body: '',
      briefRev,
      updatedAt: now,
    },
  ];
}

export interface SamplePreset {
  id: string;
  label: string;
  adapter: AdapterId;
  summary: string;
  build: () => WorkspaceState;
}

export function createSampleWorkspace(adapter: AdapterId): WorkspaceState {
  const now = new Date().toISOString();
  const baseParams: AdapterParams = structuredClone(DEFAULT_PARAMS);

  const briefMap: Record<AdapterId, { title: string; goal: string; constraints: string; acceptance: string }> = {
    plate: {
      title: 'Optical bench fixture plate (FP-100)',
      goal: 'Produce a deterministic mounting fixture plate for desktop optical rail alignment with verified hole webs and exportable CAD/STL.',
      constraints: 'Nominal 100 x 56 x 6 mm aluminum plate; minimum 3 mm hole-to-hole web and edge margin; fictional digital draft only.',
      acceptance: 'Manifold positive-volume STL with holes removed, millimeter DXF matching SVG, and mandatory requirements verified before review.',
    },
    bracket: {
      title: 'Slotted desktop angle bracket (BR-042)',
      goal: 'Create a 90-degree slotted mounting bracket for bench sensor positioning with documented clearances and fabrication notes.',
      constraints: '42 x 53 x 46 mm envelope, 4 mm wall, M6 clearance slot; no structural release implied.',
      acceptance: 'Orthographic views, STEP solid, and manifold STL verified within dimensional bounds.',
    },
    enclosure: {
      title: 'Two-piece slip-fit instrument enclosure (EN-210)',
      goal: 'Design a removable-lid desktop enclosure for a low-voltage passive circuit board with explicit slip clearance.',
      constraints: '96 x 68 x 38 mm nominal, 2.4 mm wall, 0.30 mm nominal slip clearance for FDM prototyping.',
      acceptance: 'Base/lid clearance confirmed analytically and nested STL/STEP exported with manifest hashes.',
    },
    divider: {
      title: '0–5 V passive bench voltage divider',
      goal: 'Scale a 5.0 V bench signal to 2.50 V ± 0.05 V with low source loading and synchronized KiCad/SPICE/BOM documentation.',
      constraints: 'Source 0–5 V DC, resistors 1 kΩ–1 MΩ (±1%), source current <= 1.0 mA, teaching low-voltage scope only.',
      acceptance: 'Worst-case tolerance extremes stay within ±0.05 V and peak individual resistor power stays well under 1/8 W rating.',
    },
    'rc-filter': {
      title: '159 Hz passive RC low-pass filter',
      goal: 'Attenuate high-frequency bench noise above ~160 Hz on a 0–5 V analog input using a fixed 0805 passive filter template.',
      constraints: '0–5 V input, 10 kΩ ±1% series resistor, 100 nF ±10% shunt capacitor, explicit DC-bias caveat.',
      acceptance: 'Loaded -3 dB corner and step response bounds verified analytically and matched to canonical netlist and SPICE deck.',
    },
    process: {
      title: 'Nonreactive open water blending stream (MX-01)',
      goal: 'Blend warm and ambient clean water streams to hold outlet temperature within 35–42 °C across sensor uncertainty corners.',
      constraints: 'Nonreactive liquid water only, open steady-state mass and enthalpy balance, no pressure drop or hazardous chemistry.',
      acceptance: 'All corner-extrema outlet temperatures stay inside 35–42 °C with explicit margin and mass/energy closure.',
    },
    thermal: {
      title: 'Passive desktop enclosure thermal screen',
      goal: 'Screen steady-state and 45-minute transient bulk-air temperature rise for a 6.5 W passive sealed desktop housing.',
      constraints: '25 °C ambient, 60 °C bulk-air planning limit, lumped single-node model only (no local hot-spot or CFD claims).',
      acceptance: 'Steady-state and 45-min peak bulk air stay below 60 °C with explicit validity checks (<40 K rise, <85 °C).',
    },
  };

  const b = briefMap[adapter];
  const stages = createInitialStages(1);
  stages[0].status = 'approved';
  stages[0].reviewer = 'Sample operator';
  stages[0].note = 'Fictional benchmark brief approved for local draft.';
  stages[1].status = 'draft';
  stages[1].body =
    'Local source screening complete. Brief constraints outrank secondary reference ranges; open unknowns remain flagged for bench verification.';

  return {
    id: `ws-${adapter}-demo`,
    format: 'DesignLoopWorkspace/2',
    brief: {
      title: b.title,
      goal: b.goal,
      owner: 'Example operator',
      outcome: 'integrated',
      constraints: b.constraints,
      acceptance: b.acceptance,
      adapter,
      mode: 'guided',
      requireBriefApproval: false,
      rev: 1,
      updatedAt: now,
    },
    stages,
    requirements: [
      {
        id: 'REQ-01',
        rev: 1,
        title: 'Primary envelope and operating bounds',
        body: b.constraints,
        source: 'Approved design brief rev 1',
        priority: 'must',
        authority: 'brief',
        createdAt: now,
      },
      {
        id: 'REQ-02',
        rev: 1,
        title: 'Observable acceptance and artifact lineage',
        body: b.acceptance,
        source: 'Approved design brief rev 1',
        priority: 'must',
        authority: 'brief',
        createdAt: now,
      },
      {
        id: 'REQ-03',
        rev: 1,
        title: 'Independent physical verification boundary',
        body: 'Digital checks and exports remain DRAFT_NOT_RELEASED until physical measurements are logged and reviewed.',
        source: 'Studio verification policy (VAL-01)',
        priority: 'should',
        authority: 'research',
        createdAt: now,
      },
    ],
    verifications: [
      {
        id: 'VER-01',
        requirementId: 'REQ-01',
        requirementRev: 1,
        method: 'analysis',
        result: 'pass',
        source: 'Deterministic local adapter screen',
        reviewer: 'Example operator',
        body: 'Nominal parameter bounds checked against brief limits.',
        at: now,
      },
    ],
    claims: [
      {
        id: 'CLM-01',
        sourceTitle: 'Brief dimensional datum',
        kind: 'specification',
        parameter: 'Width',
        value: 100,
        unit: 'mm',
        scope: 'Nominal room temperature (20 C)',
        locator: 'Brief rev 1',
        note: 'Controlling dimension from operator brief.',
      },
      {
        id: 'CLM-02',
        sourceTitle: 'Analogous bench reference note',
        sourceUrl: 'https://example.invalid/reference-note',
        kind: 'analogy',
        parameter: 'Width',
        value: 8.8,
        unit: 'cm',
        scope: 'Nominal room temperature (20 C)',
        locator: 'Table 2, visual reference only',
        note: 'Secondary analogy; differs from brief and cannot silently overwrite controlling width.',
      },
    ],
    blockers: [],
    tasks: [
      {
        id: 'task-1',
        key: 'T1',
        title: 'Confirm brief constraints and source claims',
        owner: 'Example operator',
        duration: 1,
        baselineDuration: 1,
        dependsOn: [],
        status: 'done',
        source: 'Brief rev 1',
      },
      {
        id: 'task-2',
        key: 'T2',
        title: 'Generate deterministic adapter draft and inspect exports',
        owner: 'Example operator',
        duration: 2,
        baselineDuration: 2,
        dependsOn: ['T1'],
        status: 'doing',
        source: 'Engineering handoff',
      },
      {
        id: 'task-3',
        key: 'T3',
        title: 'Run independent native checker (OpenSCAD / KiCad / Bench)',
        owner: 'Independent reviewer',
        duration: 3,
        baselineDuration: 3,
        dependsOn: ['T2'],
        status: 'planned',
        source: 'Verification plan',
      },
      {
        id: 'task-4',
        key: 'T4',
        title: 'Record physical measurements and close review gate',
        owner: 'Release authority',
        duration: 2,
        baselineDuration: 2,
        dependsOn: ['T3'],
        status: 'planned',
        source: 'Release checklist',
      },
    ],
    bench: {
      id: 'BENCH-01',
      title: 'Paired dimensional / functional check protocol',
      hypothesis: 'Observed prototype measurements fall within the prespecified nominal acceptance band.',
      metric: 'Measured reading',
      criterionMin: 99.8,
      criterionMax: 100.2,
      column: 'reading',
      csv: 'sample,group,reading\nS1,A,100.02\nS2,B,99.96\nS3,A,100.08\nS4,B,\nS5,A,99.91',
    },
    params: baseParams,
    frozenPackages: [],
    changeLog: [],
  };
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'plate',
    label: 'Fixture plate',
    adapter: 'plate',
    summary: '100 × 56 × 6 mm aluminum plate with 4 through-holes, SVG/DXF/STEP/STL',
    build: () => createSampleWorkspace('plate'),
  },
  {
    id: 'bracket',
    label: 'Angle bracket',
    adapter: 'bracket',
    summary: '42 × 53 mm slotted right-angle desktop bracket with SCAD/STEP/STL',
    build: () => createSampleWorkspace('bracket'),
  },
  {
    id: 'enclosure',
    label: 'Two-piece enclosure',
    adapter: 'enclosure',
    summary: '96 × 68 × 38 mm slip-fit base and lid with 0.3 mm clearance',
    build: () => createSampleWorkspace('enclosure'),
  },
  {
    id: 'divider',
    label: 'Passive divider',
    adapter: 'divider',
    summary: '5 V to 2.5 V DC divider with E24 screening, schematic, BOM & SPICE',
    build: () => createSampleWorkspace('divider'),
  },
  {
    id: 'rc-filter',
    label: 'RC low-pass filter',
    adapter: 'rc-filter',
    summary: '10 kΩ / 100 nF 159.2 Hz filter with Bode/step curves & SPICE',
    build: () => createSampleWorkspace('rc-filter'),
  },
  {
    id: 'process',
    label: 'Water mixer',
    adapter: 'process',
    summary: 'Nonreactive open water blend with corner-extrema uncertainty bounds',
    build: () => createSampleWorkspace('process'),
  },
  {
    id: 'thermal',
    label: 'Thermal enclosure',
    adapter: 'thermal',
    summary: 'Lumped steady-state and 45 min transient passive thermal screen',
    build: () => createSampleWorkspace('thermal'),
  },
];

export const PRODUCT_REQUIREMENTS: ProductRequirementItem[] = [
  { id: 'OUT-01', category: 'Outcomes & scope', title: 'Preserve the three specialist workflows', priority: 'P1', coverage: 'partial', summary: 'Retain science, engineering and project-execution capabilities with explicit scope exceptions.' },
  { id: 'OUT-02', category: 'Outcomes & scope', title: 'Brief defines the deliverable', priority: 'P0', coverage: 'bounded', summary: 'Capture intended use, owner, constraints, output and measurable acceptance.' },
  { id: 'OUT-03', category: 'Outcomes & scope', title: 'Actionable design package', priority: 'P0', coverage: 'bounded', summary: 'Export editable, reviewable draft packages with named open issues, never silent releases.' },
  { id: 'OUT-04', category: 'Outcomes & scope', title: 'Repository and release continuity', priority: 'P1', coverage: 'partial', summary: 'Keep prior workspace restore and expert tools intact across interface updates.' },
  { id: 'UX-01', category: 'Operator experience', title: 'Recommend the next action', priority: 'P0', coverage: 'bounded', summary: 'Derive a concrete next action from active brief, verification state, stale flags and blockers.' },
  { id: 'UX-02', category: 'Operator experience', title: 'Guided and YOLO modes', priority: 'P0', coverage: 'bounded', summary: 'Guided waits at handoffs; YOLO automates reversible drafts while keeping all safety/release gates.' },
  { id: 'UX-03', category: 'Operator experience', title: 'Make progress and recovery legible', priority: 'P1', coverage: 'partial', summary: 'Show current stage, completed work, exact blocker, and next corrective action.' },
  { id: 'UX-04', category: 'Operator experience', title: 'Frictionless fictional examples', priority: 'P1', coverage: 'bounded', summary: 'Run independent fictional samples locally with no login, API key, or billing.' },
  { id: 'LOOP-01', category: 'Orchestration', title: 'Start and advance from the saved brief', priority: 'P0', coverage: 'bounded', summary: 'Advance research → develop → engineer → plan against the exact saved brief revision.' },
  { id: 'LOOP-02', category: 'Orchestration', title: 'Deterministic-first completion', priority: 'P0', coverage: 'partial', summary: 'Prefer deterministic geometry, arithmetic, and checks; escalate missing data instead of guessing.' },
  { id: 'LOOP-03', category: 'Orchestration', title: 'Four repair attempts, science, four further attempts', priority: 'P0', coverage: 'bounded', summary: 'Track per-blocker attempts: 4 repairs, linked science check, 4 further repairs, then human guidance.' },
  { id: 'LOOP-04', category: 'Orchestration', title: 'Do not let one issue stall unrelated work', priority: 'P1', coverage: 'partial', summary: 'Use dependency tracking to isolate blocked subtasks while independent branches proceed.' },
  { id: 'LOOP-05', category: 'Orchestration', title: 'Checkpoint, recover, cancel and resume', priority: 'P0', coverage: 'partial', summary: 'Persist stage state, frozen packages, and attempts locally without duplicating tasks.' },
  { id: 'RCH-01', category: 'Research & science', title: 'Select sources against the approved brief', priority: 'P0', coverage: 'partial', summary: 'Match sources to brief targets and keep local no-share mode strictly offline.' },
  { id: 'RCH-02', category: 'Research & science', title: 'Generate a traceable evidence brief', priority: 'P0', coverage: 'partial', summary: 'Distinguish observations, specifications, calculations, assumptions, and analogies.' },
  { id: 'RCH-03', category: 'Research & science', title: 'Resolve requirements and conflicts from research', priority: 'P0', coverage: 'partial', summary: 'Brief requirements outrank research suggestions; surface unit-normalized numeric conflicts.' },
  { id: 'RCH-04', category: 'Research & science', title: 'Compare and prune objective hypotheses', priority: 'P1', coverage: 'bounded', summary: 'Evaluate candidate objectives with documented counterexamples without fabricating experiments.' },
  { id: 'RCH-05', category: 'Research & science', title: 'Run the science loop with reproducible evidence', priority: 'P0', coverage: 'partial', summary: 'Preregister falsifiable protocols, ingest observation CSVs, and grade against prespecified bounds.' },
  { id: 'RCH-06', category: 'Research & science', title: 'Find engineering analogues carefully', priority: 'P1', coverage: 'partial', summary: 'Treat visuals and analogies as leads only; never copy unverified dimensions.' },
  { id: 'RCH-07', category: 'Research & science', title: 'Use attachments as controlled inputs', priority: 'P1', coverage: 'partial', summary: 'Treat attached records as untrusted evidence with provenance, not executable tool commands.' },
  { id: 'DATA-01', category: 'State & change control', title: 'Durable graph, wiki and artifact store', priority: 'P0', coverage: 'partial', summary: 'Persist briefs, requirements, verification, exports, and tasks locally with clean JSON import.' },
  { id: 'DATA-02', category: 'State & change control', title: 'Carry state forward and feedback backward', priority: 'P0', coverage: 'partial', summary: 'Flag stale downstream stages when upstream inputs change while preserving historical packages.' },
  { id: 'DATA-03', category: 'State & change control', title: 'Portable package and verifiable lineage', priority: 'P0', coverage: 'bounded', summary: 'Package individual files and full project cases in ZIP archives with SHA-256 MANIFEST.json.' },
  { id: 'MDL-01', category: 'Model integration', title: 'Configure provider and task routing early', priority: 'P1', coverage: 'partial', summary: 'Keep external model calls optional and permit full deterministic/no-key operation.' },
  { id: 'MDL-02', category: 'Model integration', title: 'Protect credentials and project data', priority: 'P0', coverage: 'partial', summary: 'Never embed or export API keys in workspace JSON or case archives.' },
  { id: 'MEC-01', category: 'Mechanical engineering', title: 'Map visual concept to controlled geometry', priority: 'P0', coverage: 'bounded', summary: 'Keep dimensional authority with the brief and calibrated datums, never pixel guesses.' },
  { id: 'MEC-02', category: 'Mechanical engineering', title: 'Editable SCAD and interoperable CAD', priority: 'P0', coverage: 'bounded', summary: 'Produce controlled OpenSCAD and STEP solids rather than triangle meshes masquerading as CAD.' },
  { id: 'MEC-03', category: 'Mechanical engineering', title: 'Dimensioned drawings and printable mesh', priority: 'P0', coverage: 'bounded', summary: 'Generate coordinated third-angle SVG, millimeter DXF, and watertight binary STL from one source.' },
  { id: 'MEC-04', category: 'Mechanical engineering', title: 'Extend beyond the fixture demo', priority: 'P1', coverage: 'open', summary: 'Support bounded bracket and enclosure profiles while keeping honest blockers for arbitrary CAD.' },
  { id: 'MEC-05', category: 'Mechanical engineering', title: 'Design rationale and independent checks', priority: 'P1', coverage: 'partial', summary: 'Record units, margins, and verification points so an engineer can independently reproduce results.' },
  { id: 'ELE-01', category: 'Electrical engineering', title: 'Block diagram to schematic to PWB & BOM', priority: 'P0', coverage: 'bounded', summary: 'Synchronize divider and RC filter parameters across schematic, netlist, SPICE, and parts list.' },
  { id: 'ELE-02', category: 'Electrical engineering', title: 'Reviewable board release and bench test plan', priority: 'P1', coverage: 'open', summary: 'Keep layout drafts separate from fabrication release and require independent bench validation.' },
  { id: 'CHE-01', category: 'Process engineering', title: 'Process inputs to flows and equipment records', priority: 'P0', coverage: 'bounded', summary: 'Turn water blending inputs into PFD, stream/equipment tables, and corner-extrema balance checks.' },
  { id: 'THM-01', category: 'Thermal engineering', title: 'Thermal inputs to analysis and verification', priority: 'P0', coverage: 'bounded', summary: 'Compute lumped resistance and transient rise with explicit validity limits and hotspot caveats.' },
  { id: 'PM-01', category: 'Planning & execution', title: 'Automatic engineering-to-plan handoff', priority: 'P0', coverage: 'partial', summary: 'Maintain linked tasks, dependencies, critical path, and cycle rejection with no fabricated dates.' },
  { id: 'PM-02', category: 'Planning & execution', title: 'Manage execution without conflating draft and reality', priority: 'P1', coverage: 'partial', summary: 'Track actual status against frozen baseline durations without external side effects.' },
  { id: 'VAL-01', category: 'Verification & safety', title: 'Separate digital, physical and release states', priority: 'P0', coverage: 'bounded', summary: 'Label all generated exports DRAFT_NOT_RELEASED; digital checks never certify hardware.' },
  { id: 'VAL-02', category: 'Verification & safety', title: 'Secure tool and external-action boundaries', priority: 'P0', coverage: 'partial', summary: 'Never execute untrusted CAD/shell code or perform external actions without human authority.' },
  { id: 'VAL-03', category: 'Verification & safety', title: 'Reproducible acceptance and regression evidence', priority: 'P0', coverage: 'partial', summary: 'Pair deterministic browser adapters with native CLI verification procedures.' },
  { id: 'VAL-04', category: 'Verification & safety', title: 'Controlled rollout and regression continuity', priority: 'P1', coverage: 'partial', summary: 'Preserve workspace compatibility and explicit revision metadata across releases.' },
];
