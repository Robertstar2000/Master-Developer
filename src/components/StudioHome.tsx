import React, { useState } from 'react';
import { ArrowRight, Check, AlertTriangle, Play, Sparkles, Plus, ShieldAlert } from 'lucide-react';
import type { AdapterId, PrimaryOutcome, StageId, WorkflowMode, WorkspaceState } from '../lib/types';
import { ADAPTER_META, SAMPLE_PRESETS } from '../lib/presets';
import {
  getLatestRequirements,
  getUnverifiedMustRequirements,
  recommendNextAction,
} from '../lib/workflow';
import { runAiStageDraft, type StageDraftResponse } from '../lib/aiStudioClient';
import { DesignPipelineWizard } from './DesignPipelineWizard';

interface StudioHomeProps {
  workspace: WorkspaceState;
  adapterHold: boolean;
  onUpdateWorkspace: (updater: (ws: WorkspaceState) => WorkspaceState) => void;
  onLoadPreset: (adapter: AdapterId) => void;
  onNavigate: (tab: 'home' | 'engineering' | 'evidence' | 'delivery') => void;
}

export const StudioHome: React.FC<StudioHomeProps> = ({
  workspace,
  adapterHold,
  onUpdateWorkspace,
  onLoadPreset,
  onNavigate,
}) => {
  const [title, setTitle] = useState(workspace.brief.title);
  const [owner, setOwner] = useState(workspace.brief.owner);
  const [goal, setGoal] = useState(workspace.brief.goal);
  const [constraints, setConstraints] = useState(workspace.brief.constraints);
  const [acceptance, setAcceptance] = useState(workspace.brief.acceptance);
  const [outcome, setOutcome] = useState<PrimaryOutcome>(workspace.brief.outcome);
  const [adapter, setAdapter] = useState<AdapterId>(workspace.brief.adapter);
  const [mode, setMode] = useState<WorkflowMode>(workspace.brief.mode);
  const [reviewerName, setReviewerName] = useState(workspace.brief.owner || 'Operator');
  const [blockerTitle, setBlockerTitle] = useState('');
  const [blockerEvidence, setBlockerEvidence] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<StageDraftResponse | null>(null);

  // Sync local form if preset changes
  React.useEffect(() => {
    setTitle(workspace.brief.title);
    setOwner(workspace.brief.owner);
    setGoal(workspace.brief.goal);
    setConstraints(workspace.brief.constraints);
    setAcceptance(workspace.brief.acceptance);
    setOutcome(workspace.brief.outcome);
    setAdapter(workspace.brief.adapter);
    setMode(workspace.brief.mode);
    setAiResult(null);
  }, [workspace.id, workspace.brief.rev]);

  const recommendation = recommendNextAction(workspace, adapterHold);
  const activeStage = workspace.stages.find((s) => s.status !== 'approved') ?? workspace.stages[5];
  const unverifiedMust = getUnverifiedMustRequirements(workspace);

  const handleSaveBrief = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!title.trim() || !goal.trim() || !acceptance.trim()) {
      setErrorMessage('Brief requires a title, intended use, and observable acceptance test.');
      return;
    }
    const now = new Date().toISOString();
    onUpdateWorkspace((ws) => {
      const changedCore =
        ws.brief.title !== title.trim() ||
        ws.brief.goal !== goal.trim() ||
        ws.brief.constraints !== constraints.trim() ||
        ws.brief.acceptance !== acceptance.trim() ||
        ws.brief.adapter !== adapter;
      const nextRev = changedCore ? ws.brief.rev + 1 : ws.brief.rev;
      return {
        ...ws,
        brief: {
          ...ws.brief,
          title: title.trim(),
          owner: owner.trim() || 'Operator',
          goal: goal.trim(),
          constraints: constraints.trim(),
          acceptance: acceptance.trim(),
          outcome,
          adapter,
          mode,
          rev: nextRev,
          updatedAt: now,
        },
        stages: ws.stages.map((s) => {
          if (s.id === 'brief') {
            return {
              ...s,
              status: changedCore ? 'draft' : s.status,
              briefRev: nextRev,
              body: `${goal.trim()} · Acceptance: ${acceptance.trim()}`,
              updatedAt: now,
            };
          }
          if (changedCore && (s.status === 'draft' || s.status === 'approved')) {
            return { ...s, status: 'stale' };
          }
          return s;
        }),
      };
    });
    setStatusMessage('Design brief saved locally.');
  };

  const handleAdvanceOrApprove = (stageId: StageId, action: 'draft' | 'approve') => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (stageId === 'review' && action === 'approve') {
      if (unverifiedMust.length > 0) {
        setErrorMessage(
          `Release gate blocked: ${unverifiedMust.length} mandatory ("must") requirement(s) still lack verification (${unverifiedMust[0].id}).`
        );
        return;
      }
      if (workspace.blockers.some((b) => b.status === 'open')) {
        setErrorMessage('Release gate blocked: resolve all open blockers before approving review.');
        return;
      }
    }

    const now = new Date().toISOString();
    const defaultDraftBody: Record<StageId, string> = {
      brief: workspace.brief.goal,
      research: 'Bounded source screening linked to approved brief constraints; unknowns flagged for bench check.',
      develop: `Selected ${ADAPTER_META[workspace.brief.adapter].label} bounded profile; rejected unverified geometry assumptions.`,
      engineer: `Deterministic ${ADAPTER_META[workspace.brief.adapter].label} package computed; inspect drawings and exports before review.`,
      plan: `Delivery sequence aligned with ${workspace.tasks.length} local tasks; no fabricated dates or external commitments.`,
      review: 'Human review record completed for local draft package (DRAFT_NOT_RELEASED).',
    };

    onUpdateWorkspace((ws) => ({
      ...ws,
      stages: ws.stages.map((s) => {
        if (s.id !== stageId) return s;
        return {
          ...s,
          status: action === 'approve' ? 'approved' : 'draft',
          body: s.body || defaultDraftBody[stageId],
          reviewer: action === 'approve' ? reviewerName.trim() || ws.brief.owner : s.reviewer,
          note:
            action === 'approve'
              ? `Approved against brief rev ${ws.brief.rev} (draft workflow checkpoint, not hardware certification).`
              : s.note,
          briefRev: ws.brief.rev,
          updatedAt: now,
        };
      }),
    }));
    setStatusMessage(
      action === 'approve'
        ? `${stageId.charAt(0).toUpperCase() + stageId.slice(1)} stage approved.`
        : `${stageId.charAt(0).toUpperCase() + stageId.slice(1)} draft recorded.`
    );
  };

  const handleRunYoloDraft = () => {
    setErrorMessage(null);
    if (workspace.blockers.some((b) => b.status === 'open') || adapterHold) {
      setErrorMessage('YOLO stops automatically when a blocker or engineering hold is active.');
      return;
    }
    const now = new Date().toISOString();
    const reversible: StageId[] = ['brief', 'research', 'develop', 'engineer', 'plan'];
    onUpdateWorkspace((ws) => ({
      ...ws,
      brief: { ...ws.brief, mode: 'yolo' },
      stages: ws.stages.map((s) => {
        if (!reversible.includes(s.id)) return s;
        return {
          ...s,
          status: s.status === 'approved' ? 'approved' : 'draft',
          body: s.body || `YOLO reversible draft checkpoint completed against brief rev ${ws.brief.rev}.`,
          briefRev: ws.brief.rev,
          updatedAt: now,
        };
      }),
    }));
    setMode('yolo');
    setStatusMessage(
      'YOLO completed reversible draft stages (Brief → Plan). Formal Review approval remains human-gated.'
    );
  };

  const handleAiStageDraft = async (blockerForCritique?: { title: string; evidence: string }) => {
    setAiLoading(true);
    setErrorMessage(null);
    try {
      const reqs = getLatestRequirements(workspace.requirements);
      const recordIds = [
        ...reqs.map((r) => r.id),
        ...workspace.claims.map((c) => c.id),
        ...workspace.blockers.map((b) => b.id),
      ];
      const contextSummary = [
        `Adapter: ${ADAPTER_META[workspace.brief.adapter].label}`,
        `Requirements: ${reqs.map((r) => `${r.id} (${r.priority}): ${r.title}`).join('; ')}`,
        `Claims: ${workspace.claims.map((c) => `${c.id} ${c.parameter}=${c.value}${c.unit}`).join('; ')}`,
      ].join('\n');

      const reply = await runAiStageDraft({
        kind: blockerForCritique ? 'blocker-critique' : 'stage-draft',
        stage: activeStage.id,
        brief: {
          title: workspace.brief.title,
          goal: workspace.brief.goal,
          constraints: workspace.brief.constraints,
          acceptance: workspace.brief.acceptance,
          rev: workspace.brief.rev,
        },
        contextSummary,
        recordIds,
        blocker: blockerForCritique,
      });
      setAiResult(reply);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google AI Studio draft failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiToStage = () => {
    if (!aiResult) return;
    const now = new Date().toISOString();
    const text = [
      aiResult.summary,
      aiResult.citations.length ? `Cited records: ${aiResult.citations.join(', ')}` : '',
      aiResult.unknowns.length ? `Open unknowns: ${aiResult.unknowns.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    onUpdateWorkspace((ws) => ({
      ...ws,
      stages: ws.stages.map((s) =>
        s.id === activeStage.id
          ? { ...s, status: s.status === 'approved' ? 'approved' : 'draft', body: text, updatedAt: now }
          : s
      ),
    }));
    setStatusMessage(`Applied Google AI Studio draft to ${activeStage.label} stage.`);
  };

  const handleAddBlocker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockerTitle.trim() || !blockerEvidence.trim()) return;
    const id = `BLK-${String(workspace.blockers.length + 1).padStart(2, '0')}`;
    onUpdateWorkspace((ws) => ({
      ...ws,
      blockers: [
        ...ws.blockers,
        {
          id,
          stage: activeStage.id,
          title: blockerTitle.trim(),
          evidence: blockerEvidence.trim(),
          status: 'open',
          phase: 'repair-1',
          attempts: [],
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setBlockerTitle('');
    setBlockerEvidence('');
  };

  const handleLogBlockerAttempt = (id: string) => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      blockers: ws.blockers.map((b) => {
        if (b.id !== id) return b;
        const count = b.attempts.length + 1;
        let nextPhase = b.phase;
        if (b.phase === 'repair-1' && count >= 4) nextPhase = 'science';
        else if (b.phase === 'science') nextPhase = 'repair-2';
        else if (b.phase === 'repair-2' && count >= 9) nextPhase = 'human';
        return {
          ...b,
          phase: nextPhase,
          attempts: [...b.attempts, `Attempt ${count} (${b.phase}) logged at ${new Date().toLocaleTimeString()}`],
        };
      }),
    }));
  };

  const handleResolveBlocker = (id: string) => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      blockers: ws.blockers.map((b) => (b.id === id ? { ...b, status: 'resolved' } : b)),
    }));
  };

  return (
    <div className="space-y-8">
      {/* Guided Start-to-Finish Design Pipeline (Intake -> SOW -> Requirements -> Native Image -> Sculta CAD & Physika Kinematics) */}
      <DesignPipelineWizard
        workspace={workspace}
        onUpdateWorkspace={onUpdateWorkspace}
        onOpenEngineering={() => onNavigate('engineering')}
      />

      {/* Sample launcher bar */}
      <section className="border border-slate-200 bg-white rounded-lg p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Fictional worked examples</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero login or external account required. Deterministic local adapters run immediately.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Active brief rev {workspace.brief.rev} · {ADAPTER_META[workspace.brief.adapter].discipline}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_PRESETS.map((preset) => {
            const active = workspace.brief.adapter === preset.adapter;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onLoadPreset(preset.adapter)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400 hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Next-action recommendation */}
      <section
        className={`border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4 ${
          recommendation.severity === 'block'
            ? 'border-red-200 bg-red-50/50'
            : recommendation.severity === 'warn'
              ? 'border-amber-200 bg-amber-50/50'
              : 'border-slate-200 bg-white'
        }`}
      >
        <div className="space-y-1 max-w-2xl">
          <div className="text-xs font-medium text-slate-500">
            Recommended next action · {workspace.brief.mode === 'yolo' ? 'YOLO draft mode' : 'Guided handoffs'}
          </div>
          <div className="text-base font-semibold text-slate-900">{recommendation.title}</div>
          <p className="text-sm text-slate-600">{recommendation.reason}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {recommendation.targetTab !== 'home' && (
            <button
              type="button"
              onClick={() => onNavigate(recommendation.targetTab)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open {recommendation.targetTab}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleRunYoloDraft}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run YOLO drafts
          </button>
        </div>
      </section>

      {(statusMessage || errorMessage) && (
        <div
          className={`border rounded-md px-4 py-3 text-sm ${
            errorMessage
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {errorMessage || statusMessage}
        </div>
      )}

      {/* Stage pipeline & Google AI Studio stage drafter */}
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Design loop stages</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Each handoff tracks the active brief revision. Formal review rejects unverified mandatory requirements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder="Reviewer name"
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md w-36 bg-slate-50 focus:bg-white focus:outline-none focus:border-slate-400"
            />
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => handleAiStageDraft()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {aiLoading ? 'Drafting...' : `Draft ${activeStage.label} with AI Studio`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {workspace.stages.map((s) => (
            <div
              key={s.id}
              className={`border rounded-md p-3.5 flex flex-col justify-between gap-3 ${
                s.status === 'approved'
                  ? 'border-emerald-200 bg-emerald-50/30'
                  : s.status === 'stale'
                    ? 'border-amber-300 bg-amber-50/40'
                    : s.id === activeStage.id
                      ? 'border-slate-900 bg-slate-50/60'
                      : 'border-slate-200 bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{s.label}</span>
                  <span
                    className={`text-xs font-mono ${
                      s.status === 'approved'
                        ? 'text-emerald-700'
                        : s.status === 'stale'
                          ? 'text-amber-700'
                          : s.status === 'draft'
                            ? 'text-blue-700'
                            : 'text-slate-400'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-3">
                  {s.body || 'Pending handoff.'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleAdvanceOrApprove(s.id, 'draft')}
                  className="px-2 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  Save draft
                </button>
                <button
                  type="button"
                  onClick={() => handleAdvanceOrApprove(s.id, 'approve')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3 h-3" />
                  Approve
                </button>
              </div>
            </div>
          ))}
        </div>

        {aiResult && (
          <div className="border border-blue-200 bg-blue-50/40 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-blue-900">
                Google AI Studio draft · {aiResult.model} · Pinned to brief rev {workspace.brief.rev}
              </div>
              <button
                type="button"
                onClick={handleApplyAiToStage}
                className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 cursor-pointer whitespace-nowrap"
              >
                Apply to {activeStage.label} stage
              </button>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">{aiResult.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2 border-t border-blue-200/70">
              <div>
                <div className="font-semibold text-slate-700 mb-1">Verified record citations</div>
                <div className="font-mono text-slate-600">
                  {aiResult.citations.length ? aiResult.citations.join(', ') : 'None referenced'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-700 mb-1">Explicit unknowns</div>
                <ul className="space-y-1 text-slate-600 list-disc pl-4">
                  {aiResult.unknowns.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-slate-700 mb-1">Reversible next actions</div>
                <ul className="space-y-1 text-slate-600 list-disc pl-4">
                  {aiResult.nextSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Two-column grid: Design Brief Editor + Bounded Blocker Loop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveBrief}
          className="lg:col-span-7 border border-slate-200 bg-white rounded-lg p-6 space-y-4"
        >
          <div className="flex items-baseline justify-between gap-4 border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Design brief</h2>
            <span className="text-xs font-mono text-slate-500">
              Revision {workspace.brief.rev} · Local storage
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Project title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Owner / operator</span>
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Primary outcome</span>
              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as PrimaryOutcome)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-500"
              >
                <option value="integrated">Integrated design & research</option>
                <option value="engineering">Engineering package</option>
                <option value="research">Research & evidence</option>
                <option value="delivery">Delivery plan</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Bounded adapter</span>
              <select
                value={adapter}
                onChange={(e) => setAdapter(e.target.value as AdapterId)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-500"
              >
                {Object.entries(ADAPTER_META).map(([id, meta]) => (
                  <option key={id} value={id}>
                    {meta.discipline}: {meta.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Handoff mode</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as WorkflowMode)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-500"
              >
                <option value="guided">Guided (review each handoff)</option>
                <option value="yolo">YOLO (reversible drafts only)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Intended use & goal</span>
            <textarea
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Controlling constraints</span>
            <textarea
              rows={2}
              value={constraints}
              onChange={(e) => setConstraints(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Observable acceptance test</span>
            <textarea
              rows={2}
              value={acceptance}
              onChange={(e) => setAcceptance(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
            />
          </label>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Saving a changed brief marks downstream drafts stale without deleting history.
            </span>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Save brief
            </button>
          </div>
        </form>

        {/* Bounded Blocker Loop (4 repair + science + 4 repair) */}
        <section className="lg:col-span-5 border border-slate-200 bg-white rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Blocker recovery loop</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bounded 4 repair attempts → science check → 4 further attempts → human escalation (LOOP-03).
            </p>
          </div>

          {workspace.blockers.length === 0 ? (
            <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-md">
              No active blockers logged. Register a failing criterion below to exercise bounded recovery.
            </div>
          ) : (
            <div className="space-y-3">
              {workspace.blockers.map((b) => (
                <div
                  key={b.id}
                  className={`border rounded-md p-3.5 space-y-2 ${
                    b.status === 'open' ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-slate-500">
                        {b.id} · {b.stage} · {b.phase} · {b.status}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{b.title}</div>
                    </div>
                    {b.status === 'open' && <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-600">{b.evidence}</p>
                  <div className="text-xs font-mono tabular-nums text-slate-500">
                    Logged attempts: {b.attempts.length} / 8
                  </div>
                  {b.status === 'open' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleLogBlockerAttempt(b.id)}
                        className="px-2.5 py-1 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded hover:bg-slate-50 cursor-pointer"
                      >
                        Log attempt
                      </button>
                      <button
                        type="button"
                        disabled={aiLoading}
                        onClick={() => handleAiStageDraft({ title: b.title, evidence: b.evidence })}
                        className="px-2.5 py-1 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 cursor-pointer"
                      >
                        Critique with AI Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveBlocker(b.id)}
                        className="px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer"
                      >
                        Mark resolved
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddBlocker} className="space-y-2.5 pt-3 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-700">Register engineering blocker</div>
            <input
              type="text"
              value={blockerTitle}
              onChange={(e) => setBlockerTitle(e.target.value)}
              placeholder="Blocker title (e.g., Slot clearance interferes with nut)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
            />
            <input
              type="text"
              value={blockerEvidence}
              onChange={(e) => setBlockerEvidence(e.target.value)}
              placeholder="Observed failing criterion or evidence"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Log blocker
            </button>
          </form>

          {unverifiedMust.length > 0 && (
            <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {unverifiedMust.length} mandatory requirement(s) remain unverified. Complete verification in Evidence & Requirements before closing Review.
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
