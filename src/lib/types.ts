export type StageId = 'brief' | 'research' | 'develop' | 'engineer' | 'plan' | 'review';

export type WorkflowMode = 'guided' | 'yolo';

export type PrimaryOutcome = 'integrated' | 'engineering' | 'research' | 'delivery';

export type AdapterId =
  | 'plate'
  | 'bracket'
  | 'enclosure'
  | 'divider'
  | 'rc-filter'
  | 'process'
  | 'thermal';

export interface DesignBrief {
  title: string;
  goal: string;
  owner: string;
  outcome: PrimaryOutcome;
  constraints: string;
  acceptance: string;
  adapter: AdapterId;
  mode: WorkflowMode;
  requireBriefApproval: boolean;
  rev: number;
  updatedAt: string;
}

export interface StageRecord {
  id: StageId;
  label: string;
  status: 'pending' | 'draft' | 'approved' | 'stale';
  body: string;
  reviewer?: string;
  note?: string;
  briefRev: number;
  updatedAt: string;
}

export interface ProjectRequirement {
  id: string;
  rev: number;
  supersedes?: string;
  title: string;
  body: string;
  source: string;
  priority: 'must' | 'should';
  authority: 'brief' | 'research';
  createdAt: string;
}

export interface VerificationRecord {
  id: string;
  requirementId: string;
  requirementRev: number;
  method: 'analysis' | 'inspection' | 'bench-test';
  result: 'pass' | 'fail';
  source: string;
  reviewer: string;
  body: string;
  at: string;
}

export interface EvidenceClaim {
  id: string;
  sourceTitle: string;
  sourceUrl?: string;
  kind: 'observed' | 'specification' | 'calculated' | 'analogy';
  parameter: string;
  value: number;
  unit: 'mm' | 'cm' | 'm' | 'C' | 'K' | 's' | 'min' | 'h' | 'V' | 'ohm';
  scope: string;
  locator: string;
  note: string;
}

export interface BlockerRecord {
  id: string;
  stage: StageId;
  title: string;
  evidence: string;
  status: 'open' | 'resolved';
  phase: 'repair-1' | 'science' | 'repair-2' | 'human';
  attempts: string[];
  scienceNote?: string;
  createdAt: string;
}

export interface DeliveryTask {
  id: string;
  key: string;
  title: string;
  owner: string;
  duration: number | '';
  dependsOn: string[];
  status: 'planned' | 'doing' | 'blocked' | 'done';
  source: string;
  baselineDuration?: number | '';
}

export interface BenchStudy {
  id: string;
  title: string;
  hypothesis: string;
  metric: string;
  criterionMin: number;
  criterionMax: number;
  csv: string;
  column: string;
  blockerId?: string;
}

export interface PlateInputs {
  partNo: string;
  material: string;
  w: number;
  h: number;
  t: number;
  tol: number;
  web: number;
  holes: string; // "x, y, d" per line
}

export interface BracketInputs {
  partNo: string;
  material: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  thicknessMm: number;
  slotWidthMm: number;
  slotLengthMm: number;
}

export interface EnclosureInputs {
  partNo: string;
  material: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  wallMm: number;
  clearanceMm: number;
  lidOverlapMm: number;
}

export interface DividerInputs {
  inputV: number;
  r1Ohm: number;
  r2Ohm: number;
  resistorTolerancePct: number;
  loadOhm: number | '';
  targetOutV: number;
  maxErrorV: number;
  maxSourceMa: number;
}

export interface RcFilterInputs {
  inputV: number;
  rOhm: number;
  cNf: number;
  rTolerancePct: number;
  cTolerancePct: number;
  loadOhm: number | '';
}

export interface ProcessInputs {
  flowA: number; // kg/h
  tempA: number; // C
  flowB: number; // kg/h
  tempB: number; // C
  flowUncPct: number;
  tempUncC: number;
  targetMinC: number;
  targetMaxC: number;
}

export interface ThermalInputs {
  ambientC: number;
  heatW: number;
  areaM2: number;
  wallMm: number;
  conductivityWmK: number;
  hInside: number;
  hOutside: number;
  limitC: number;
  massKg: number;
  cpJKgK: number;
  durationMin: number;
}

export interface AdapterParams {
  plate: PlateInputs;
  bracket: BracketInputs;
  enclosure: EnclosureInputs;
  divider: DividerInputs;
  'rc-filter': RcFilterInputs;
  process: ProcessInputs;
  thermal: ThermalInputs;
}

export interface FrozenPackage {
  id: string;
  adapter: AdapterId;
  briefRev: number;
  createdAt: string;
  status: 'DRAFT_NOT_RELEASED';
  files: { name: string; sha256: string; bytes: number }[];
}

export interface StatementOfWork {
  title: string;
  objective: string;
  scopeDeliverables: string[];
  constraints: string;
  acceptanceCriteria: string;
  exclusions: string;
  recommendedAdapter: AdapterId;
  kinematicIntent: string;
  model: string;
  updatedAt: string;
}

export interface EditableRequirementDraft {
  id: string;
  title: string;
  body: string;
  priority: 'must' | 'should';
  category: 'kinematics' | 'geometry' | 'material' | 'interface' | 'safety';
  verificationMethod: 'analysis' | 'inspection' | 'bench-test';
}

export interface KinematicsJoint {
  id: string;
  name: string;
  type: 'revolute' | 'prismatic' | 'fixed';
  axis: 'x' | 'y' | 'z';
  minLimit: number;
  maxLimit: number;
  unit: 'deg' | 'mm';
  nominalSpeed: number;
  estimatedLoad: string;
  notes: string;
}

export interface KinematicsModel {
  model: string;
  mechanismType:
    | 'revolute_hinge'
    | 'prismatic_slider'
    | 'pan_tilt_2dof'
    | 'four_bar_linkage'
    | 'gear_train'
    | 'free_rigid_drop';
  dof: number;
  chainSummary: string;
  motionEnvelope: string;
  cyclePeriodSec: number;
  estimatedPeakTorqueNm: number;
  joints: KinematicsJoint[];
  stabilityNotes: string[];
  caveat: string;
  physikaScript: string;
  generatedAt: string;
}

export interface DesignPipelineState {
  userPrompt: string;
  activeStep: 1 | 2 | 3 | 4 | 5;
  sow: StatementOfWork | null;
  sowApproved: boolean;
  requirementsDraft: EditableRequirementDraft[];
  requirementsApproved: boolean;
  conceptImage: {
    dataUrl: string;
    promptUsed: string;
    model: string;
    generatedAt: string;
  } | null;
  scultaCode?: string;
  scultaRationale?: string;
  kinematics: KinematicsModel | null;
}

export interface WorkspaceState {
  id: string;
  format: 'DesignLoopWorkspace/2';
  brief: DesignBrief;
  stages: StageRecord[];
  requirements: ProjectRequirement[];
  verifications: VerificationRecord[];
  claims: EvidenceClaim[];
  blockers: BlockerRecord[];
  tasks: DeliveryTask[];
  bench: BenchStudy;
  params: AdapterParams;
  frozenPackages: FrozenPackage[];
  changeLog: { id: string; title: string; target: StageId; body: string; at: string }[];
  designPipeline?: DesignPipelineState;
}

export interface ProductRequirementItem {
  id: string;
  category: string;
  title: string;
  priority: 'P0' | 'P1';
  coverage: 'bounded' | 'partial' | 'open';
  summary: string;
}
