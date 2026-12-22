import type {
  EditableRequirementDraft,
  KinematicsModel,
  StatementOfWork,
} from './types';
import type { ScultaGenerateResponse } from './scultaClient';

export interface ResearchDraftResponse {
  model: string;
  grounded: boolean;
  summary: string;
  candidateRequirements: Array<{ title: string; body: string; priority: 'must' | 'should' }>;
  unknowns: string[];
  citations: Array<{ url: string; title: string }>;
}

export interface StageDraftResponse {
  model: string;
  summary: string;
  citations: string[];
  unknowns: string[];
  nextSteps: string[];
}

export interface ImageInspectionResponse {
  model: string;
  shape: string;
  featureStyle: string;
  visibleFeatureCount: number;
  unobstructed: boolean;
  observations: string[];
  caveat: string;
}

export interface DeliveryReviewResponse {
  model: string;
  assessment: string;
  risks: string[];
  suggestedTasks: Array<{ title: string; owner: string; dependsOnKey: string }>;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function runAiResearchDraft(payload: {
  brief: { title: string; goal: string; constraints: string; acceptance: string; adapter: string };
  adapterLabel: string;
  useWebSearch: boolean;
}): Promise<ResearchDraftResponse> {
  return postJson<ResearchDraftResponse>('/api/studio/research-draft', payload);
}

export function runAiStageDraft(payload: {
  kind: 'stage-draft' | 'blocker-critique' | 'trade-compare';
  stage: string;
  brief: { title: string; goal: string; constraints: string; acceptance: string; rev: number };
  contextSummary: string;
  recordIds: string[];
  blocker?: { title: string; evidence: string };
}): Promise<StageDraftResponse> {
  return postJson<StageDraftResponse>('/api/studio/stage-draft', payload);
}

export function runAiImageInspection(payload: {
  imageDataUrl: string;
  adapterLabel: string;
  expectedSummary: string;
}): Promise<ImageInspectionResponse> {
  return postJson<ImageInspectionResponse>('/api/studio/inspect-image', payload);
}

export function runAiDeliveryReview(payload: {
  briefTitle: string;
  criticalPathDays: number | null;
  tasks: Array<{ key: string; title: string; owner: string; duration: number | ''; status: string; dependsOn: string[] }>;
  blockers: Array<{ title: string; stage: string; status: string }>;
}): Promise<DeliveryReviewResponse> {
  return postJson<DeliveryReviewResponse>('/api/studio/delivery-review', payload);
}

export function runAiGenerateSow(payload: {
  prompt: string;
}): Promise<StatementOfWork> {
  return postJson<StatementOfWork>('/api/studio/generate-sow', payload);
}

export function runAiGenerateRequirements(payload: {
  sow: StatementOfWork;
}): Promise<{ model: string; requirements: EditableRequirementDraft[] }> {
  return postJson<{ model: string; requirements: EditableRequirementDraft[] }>(
    '/api/studio/generate-requirements',
    payload
  );
}

export function runAiGenerateConceptImage(payload: {
  sow: StatementOfWork;
  requirements: EditableRequirementDraft[];
  refinement?: string;
}): Promise<{ model: string; dataUrl: string; promptUsed: string }> {
  return postJson<{ model: string; dataUrl: string; promptUsed: string }>(
    '/api/studio/generate-concept-image',
    payload
  );
}

export function runScultaFromConcept(payload: {
  sow: StatementOfWork;
  requirements: EditableRequirementDraft[];
  conceptImageDataUrl?: string;
}): Promise<ScultaGenerateResponse> {
  return postJson<ScultaGenerateResponse>('/api/sculta/from-concept', payload);
}

export function runPhysikaKinematics(payload: {
  sow: StatementOfWork;
  requirements: EditableRequirementDraft[];
  conceptImageDataUrl?: string;
  scultaCode?: string;
  partDimsMm?: [number, number, number];
  volumeMm3?: number;
}): Promise<KinematicsModel> {
  return postJson<KinematicsModel>('/api/physika/kinematics', payload);
}
