import React, { useState } from 'react';
import { Sparkles, AlertTriangle, Plus, Check, ExternalLink, RotateCcw } from 'lucide-react';
import type { EvidenceClaim, StageId, WorkspaceState } from '../lib/types';
import { ADAPTER_META } from '../lib/presets';
import {
  detectClaimConflicts,
  getLatestRequirements,
  getVerificationStatus,
  markDownstreamStale,
  normalizeClaim,
} from '../lib/workflow';
import { runAiResearchDraft, type ResearchDraftResponse } from '../lib/aiStudioClient';

interface EvidenceViewProps {
  workspace: WorkspaceState;
  onUpdateWorkspace: (updater: (ws: WorkspaceState) => WorkspaceState) => void;
}

export const EvidenceView: React.FC<EvidenceViewProps> = ({ workspace, onUpdateWorkspace }) => {
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDraft, setAiDraft] = useState<ResearchDraftResponse | null>(null);

  const [reqTitle, setReqTitle] = useState('');
  const [reqBody, setReqBody] = useState('');
  const [reqPriority, setReqPriority] = useState<'must' | 'should'>('must');

  const [claimParam, setClaimParam] = useState('Width');
  const [claimVal, setClaimVal] = useState('100');
  const [claimUnit, setClaimUnit] = useState<EvidenceClaim['unit']>('mm');
  const [claimScope, setClaimScope] = useState('Nominal room temperature (20 C)');
  const [claimSource, setClaimSource] = useState('Bench caliper log');

  const [changeTitle, setChangeTitle] = useState('');
  const [changeTarget, setChangeTarget] = useState<StageId>('research');
  const [changeBody, setChangeBody] = useState('');

  const latestReqs = getLatestRequirements(workspace.requirements);
  const conflicts = detectClaimConflicts(workspace.claims);

  const handleRunResearchAi = async () => {
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await runAiResearchDraft({
        brief: {
          title: workspace.brief.title,
          goal: workspace.brief.goal,
          constraints: workspace.brief.constraints,
          acceptance: workspace.brief.acceptance,
          adapter: workspace.brief.adapter,
        },
        adapterLabel: ADAPTER_META[workspace.brief.adapter].label,
        useWebSearch,
      });
      setAiDraft(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Google AI Studio research synthesis failed.');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAddRequirement = (
    title: string,
    body: string,
    priority: 'must' | 'should',
    authority: 'brief' | 'research',
    source: string
  ) => {
    if (!title.trim() || !body.trim()) return;
    const id = `REQ-${String(workspace.requirements.length + 1).padStart(2, '0')}`;
    onUpdateWorkspace((ws) => ({
      ...ws,
      requirements: [
        ...ws.requirements,
        {
          id,
          rev: 1,
          title: title.trim(),
          body: body.trim(),
          source,
          priority,
          authority,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleRecordVerification = (reqId: string, reqRev: number, method: 'analysis' | 'bench-test') => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      verifications: [
        ...ws.verifications,
        {
          id: `VER-${String(ws.verifications.length + 1).padStart(2, '0')}`,
          requirementId: reqId,
          requirementRev: reqRev,
          method,
          result: 'pass',
          source: method === 'analysis' ? 'Deterministic local check' : 'Operator bench log',
          reviewer: ws.brief.owner,
          body: `Recorded ${method} pass against ${reqId} rev ${reqRev}.`,
          at: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleAddClaim = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(claimVal);
    if (!claimParam.trim() || !Number.isFinite(num)) return;
    const id = `CLM-${String(workspace.claims.length + 1).padStart(2, '0')}`;
    onUpdateWorkspace((ws) => ({
      ...ws,
      claims: [
        ...ws.claims,
        {
          id,
          sourceTitle: claimSource.trim() || 'Operator note',
          kind: 'observed',
          parameter: claimParam.trim(),
          value: num,
          unit: claimUnit,
          scope: claimScope.trim() || 'Nominal',
          locator: 'Local workspace entry',
          note: 'Added via Evidence & Requirements.',
        },
      ],
    }));
  };

  const handleRecordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeTitle.trim() || !changeBody.trim()) return;
    onUpdateWorkspace((ws) => {
      const updated = markDownstreamStale(ws, changeTarget);
      return {
        ...updated,
        changeLog: [
          {
            id: `CHG-${String(ws.changeLog.length + 1).padStart(2, '0')}`,
            title: changeTitle.trim(),
            target: changeTarget,
            body: changeBody.trim(),
            at: new Date().toISOString(),
          },
          ...ws.changeLog,
        ],
      };
    });
    setChangeTitle('');
    setChangeBody('');
  };

  return (
    <div className="space-y-6">
      {/* Google AI Studio Research Evidence Synthesis */}
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Evidence brief synthesis (Google AI Studio)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthesizes cited engineering leads and candidate requirements against your active brief. Brief constraints always take priority.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={useWebSearch}
                onChange={(e) => setUseWebSearch(e.target.checked)}
                className="rounded border-slate-300"
              />
              Ground with Google Search
            </label>
            <button
              type="button"
              disabled={loadingAi}
              onClick={handleRunResearchAi}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loadingAi ? 'Synthesizing...' : 'Synthesize evidence brief'}
            </button>
          </div>
        </div>

        {aiError && (
          <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {aiError}
          </div>
        )}

        {aiDraft && (
          <div className="space-y-4 bg-slate-50 border border-slate-200 rounded-md p-4">
            <div className="text-xs font-mono text-slate-500">
              {aiDraft.model} · {aiDraft.grounded ? 'Google Search grounded' : 'Structured synthesis'}
            </div>
            <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
              {aiDraft.summary}
            </div>

            {aiDraft.citations.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">Grounded source links</div>
                <ul className="space-y-1">
                  {aiDraft.citations.map((c, idx) => (
                    <li key={idx} className="text-xs">
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        {c.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {aiDraft.candidateRequirements.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Candidate requirements (review before adding)
                </div>
                <div className="space-y-2">
                  {aiDraft.candidateRequirements.map((cr, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded p-3 text-xs"
                    >
                      <div className="max-w-xl">
                        <div className="font-semibold text-slate-900">
                          {cr.title} · <span className="font-mono text-slate-500">{cr.priority}</span>
                        </div>
                        <div className="text-slate-600 mt-0.5">{cr.body}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddRequirement(
                            cr.title,
                            cr.body,
                            cr.priority,
                            'research',
                            `Google AI Studio (${aiDraft.model}) candidate`
                          )
                        }
                        className="px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        Add to register
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Requirements & Verification Matrix */}
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Project requirements & verification matrix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Verification pins the exact requirement revision. Screening analysis is clearly distinguished from bench testing.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">ID</th>
                <th className="py-2 pr-3 font-medium">Requirement</th>
                <th className="py-2 pr-3 font-medium">Authority</th>
                <th className="py-2 pr-3 font-medium">Verification</th>
                <th className="py-2 text-right font-medium">Record pass</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {latestReqs.map((r) => {
                const status = getVerificationStatus(workspace, r);
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {r.id} r{r.rev}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900">{r.title}</div>
                      <div className="text-slate-600 mt-0.5">{r.body}</div>
                      <div className="text-slate-400 mt-0.5">Source: {r.source}</div>
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-600 whitespace-nowrap">
                      {r.authority} · {r.priority}
                    </td>
                    <td className="py-3 pr-3 font-mono whitespace-nowrap">
                      <span className={status.verified ? 'text-emerald-700' : 'text-amber-700'}>
                        {status.label}
                      </span>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRecordVerification(r.id, r.rev, 'analysis')}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Analysis
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRecordVerification(r.id, r.rev, 'bench-test')}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Bench
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddRequirement(reqTitle, reqBody, reqPriority, 'brief', `Brief rev ${workspace.brief.rev}`);
            setReqTitle('');
            setReqBody('');
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-3 border-t border-slate-200"
        >
          <input
            type="text"
            value={reqTitle}
            onChange={(e) => setReqTitle(e.target.value)}
            placeholder="New requirement title"
            className="md:col-span-3 px-3 py-1.5 text-xs border border-slate-200 rounded-md"
          />
          <input
            type="text"
            value={reqBody}
            onChange={(e) => setReqBody(e.target.value)}
            placeholder="Measurable threshold, units, and verification method"
            className="md:col-span-6 px-3 py-1.5 text-xs border border-slate-200 rounded-md"
          />
          <select
            value={reqPriority}
            onChange={(e) => setReqPriority(e.target.value as 'must' | 'should')}
            className="md:col-span-1 px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
          >
            <option value="must">must</option>
            <option value="should">should</option>
          </select>
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* Evidence Claims + Unit Conflict Detection & Change Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 border border-slate-200 bg-white rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Evidence claims & unit-normalized conflicts
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Same-condition numeric claims normalize across mm/cm/m, C/K, and s/min/h. Conflicts flag without silently overwriting the brief.
            </p>
          </div>

          {conflicts.length > 0 && (
            <div className="space-y-2">
              {conflicts.map((c, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">
                      Conflict on {c.parameter} ({c.scope}):
                    </span>{' '}
                    <span className="font-mono">
                      {c.a.value} {c.a.unit}
                    </span>{' '}
                    ({c.a.id}) vs{' '}
                    <span className="font-mono">
                      {c.b.value} {c.b.unit}
                    </span>{' '}
                    ({c.b.id}) — delta{' '}
                    <span className="font-mono font-semibold">
                      {c.diffBase} {c.baseUnit}
                    </span>
                    . Brief authority remains preserved.
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-slate-100 text-xs">
            {workspace.claims.map((c) => {
              const norm = normalizeClaim(c);
              return (
                <div key={c.id} className="py-2.5 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono text-slate-500 mr-2">{c.id}</span>
                    <span className="font-semibold text-slate-900">{c.parameter}</span>
                    <span className="text-slate-500"> · {c.scope} · {c.sourceTitle}</span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-900">
                    {c.value} {c.unit}{' '}
                    <span className="text-slate-400">
                      (= {Math.round(norm.siValue * 100) / 100} {norm.baseUnit})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddClaim} className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-3 border-t border-slate-200">
            <input
              type="text"
              value={claimParam}
              onChange={(e) => setClaimParam(e.target.value)}
              placeholder="Parameter"
              className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
            <input
              type="number"
              step="any"
              value={claimVal}
              onChange={(e) => setClaimVal(e.target.value)}
              placeholder="Value"
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
            <select
              value={claimUnit}
              onChange={(e) => setClaimUnit(e.target.value as EvidenceClaim['unit'])}
              className="px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white"
            >
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
              <option value="C">C</option>
              <option value="K">K</option>
              <option value="s">s</option>
              <option value="min">min</option>
              <option value="h">h</option>
              <option value="V">V</option>
              <option value="ohm">ohm</option>
            </select>
            <input
              type="text"
              value={claimSource}
              onChange={(e) => setClaimSource(e.target.value)}
              placeholder="Source"
              className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
            <input
              type="text"
              value={claimScope}
              onChange={(e) => setClaimScope(e.target.value)}
              placeholder="Operating condition / scope"
              className="col-span-4 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
            <button
              type="submit"
              className="col-span-2 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
            >
              Record claim
            </button>
          </form>
        </section>

        {/* Change Control */}
        <section className="lg:col-span-5 border border-slate-200 bg-white rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Backward change control</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Logging a change flags affected downstream stages as stale while keeping prior frozen packages intact.
            </p>
          </div>

          <form onSubmit={handleRecordChange} className="space-y-3">
            <input
              type="text"
              value={changeTitle}
              onChange={(e) => setChangeTitle(e.target.value)}
              placeholder="Change reason (e.g., Supplier stock thickness changed)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <select
              value={changeTarget}
              onChange={(e) => setChangeTarget(e.target.value as StageId)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="research">Impact from: Research onward</option>
              <option value="develop">Impact from: Develop onward</option>
              <option value="engineer">Impact from: Engineer onward</option>
              <option value="plan">Impact from: Plan onward</option>
            </select>
            <textarea
              rows={2}
              value={changeBody}
              onChange={(e) => setChangeBody(e.target.value)}
              placeholder="Describe what needs rechecking"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Log change & flag stale stages
            </button>
          </form>

          {workspace.changeLog.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-700">Change history</div>
              {workspace.changeLog.map((chg) => (
                <div key={chg.id} className="text-xs border border-slate-200 rounded p-2.5 bg-slate-50">
                  <div className="font-mono text-slate-500">
                    {chg.id} · impacted from {chg.target}
                  </div>
                  <div className="font-semibold text-slate-900">{chg.title}</div>
                  <div className="text-slate-600">{chg.body}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
