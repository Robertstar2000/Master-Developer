import React, { useState } from 'react';
import { Plus, AlertTriangle, Sparkles, CheckCircle2 } from 'lucide-react';
import type { DeliveryTask, WorkspaceState } from '../lib/types';
import { analyzeSchedule, gradeBenchCsv } from '../lib/workflow';
import { runAiDeliveryReview, type DeliveryReviewResponse } from '../lib/aiStudioClient';

interface DeliveryViewProps {
  workspace: WorkspaceState;
  onUpdateWorkspace: (updater: (ws: WorkspaceState) => WorkspaceState) => void;
}

export const DeliveryView: React.FC<DeliveryViewProps> = ({ workspace, onUpdateWorkspace }) => {
  const [newKey, setNewKey] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newOwner, setNewOwner] = useState(workspace.brief.owner);
  const [newDuration, setNewDuration] = useState('2');
  const [newDeps, setNewDeps] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);

  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [aiReview, setAiReview] = useState<DeliveryReviewResponse | null>(null);

  const schedule = analyzeSchedule(workspace.tasks);
  const benchGrade = gradeBenchCsv(
    workspace.bench.csv,
    workspace.bench.column,
    workspace.bench.criterionMin,
    workspace.bench.criterionMax
  );

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    setTaskError(null);
    const key = (newKey.trim() || `T${workspace.tasks.length + 1}`).toUpperCase();
    if (!newTitle.trim()) {
      setTaskError('Enter a task title.');
      return;
    }
    if (workspace.tasks.some((t) => t.key === key)) {
      setTaskError(`Task key ${key} already exists.`);
      return;
    }
    const deps = newDeps
      .split(/[,;\s]+/)
      .map((d) => d.trim().toUpperCase())
      .filter(Boolean);
    const dur = newDuration.trim() === '' ? '' : Number(newDuration);
    const candidate: DeliveryTask = {
      id: `task-${Date.now()}`,
      key,
      title: newTitle.trim(),
      owner: newOwner.trim() || 'Operator',
      duration: dur !== '' && Number.isFinite(dur) ? dur : '',
      baselineDuration: dur !== '' && Number.isFinite(dur) ? dur : '',
      dependsOn: deps,
      status: 'planned',
      source: 'Local plan entry',
    };

    const check = analyzeSchedule([...workspace.tasks, candidate]);
    if (!check.valid) {
      setTaskError(check.error || 'Dependency cycle rejected before mutating plan.');
      return;
    }

    onUpdateWorkspace((ws) => ({
      ...ws,
      tasks: [...ws.tasks, candidate],
    }));
    setNewKey('');
    setNewTitle('');
    setNewDeps('');
  };

  const handleStatusChange = (id: string, status: DeliveryTask['status']) => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      tasks: ws.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
  };

  const handleDurationChange = (id: string, value: string) => {
    const parsed = value.trim() === '' ? '' : Number(value);
    if (parsed !== '' && (!Number.isFinite(parsed) || parsed < 0)) return;
    onUpdateWorkspace((ws) => ({
      ...ws,
      tasks: ws.tasks.map((t) => (t.id === id ? { ...t, duration: parsed } : t)),
    }));
  };

  const handleRunAiDeliveryAudit = async () => {
    setReviewing(true);
    setReviewError(null);
    try {
      const res = await runAiDeliveryReview({
        briefTitle: workspace.brief.title,
        criticalPathDays: schedule.valid ? schedule.criticalDays : null,
        tasks: workspace.tasks.map((t) => ({
          key: t.key,
          title: t.title,
          owner: t.owner,
          duration: t.duration,
          status: t.status,
          dependsOn: t.dependsOn,
        })),
        blockers: workspace.blockers.map((b) => ({
          title: b.title,
          stage: b.stage,
          status: b.status,
        })),
      });
      setAiReview(res);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Google AI Studio delivery audit failed.');
    } finally {
      setReviewing(false);
    }
  };

  const handleAcceptSuggestedTask = (s: { title: string; owner: string; dependsOnKey: string }) => {
    const key = `T${workspace.tasks.length + 1}`;
    const dep = s.dependsOnKey.trim().toUpperCase();
    const deps = workspace.tasks.some((t) => t.key === dep) ? [dep] : [];
    onUpdateWorkspace((ws) => ({
      ...ws,
      tasks: [
        ...ws.tasks,
        {
          id: `task-${Date.now()}-${Math.random()}`,
          key,
          title: s.title,
          owner: s.owner || ws.brief.owner,
          duration: '',
          baselineDuration: '',
          dependsOn: deps,
          status: 'planned',
          source: 'Google AI Studio review suggestion (duration pending operator estimate)',
        },
      ],
    }));
  };

  return (
    <div className="space-y-6">
      {/* Local Delivery Schedule & Critical Path */}
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Delivery plan & critical-path analysis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dependency cycles are rejected before mutation. Actual edits preserve the frozen baseline duration.
            </p>
          </div>
          <button
            type="button"
            disabled={reviewing}
            onClick={handleRunAiDeliveryAudit}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {reviewing ? 'Auditing...' : 'Audit plan with AI Studio'}
          </button>
        </div>

        {/* Summary KPI strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs text-slate-500">Critical path</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900">
              {schedule.valid ? `${schedule.criticalDays} days` : 'Invalid cycle'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Critical chain</div>
            <div className="text-sm font-mono text-slate-800 mt-1">
              {schedule.criticalKeys.join(' → ') || '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Completed tasks</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900">
              {workspace.tasks.filter((t) => t.status === 'done').length} / {workspace.tasks.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Missing durations</div>
            <div className="text-sm font-mono text-amber-700 mt-1">
              {schedule.missingDurations.length ? schedule.missingDurations.join(', ') : 'None'}
            </div>
          </div>
        </div>

        {reviewError && (
          <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {reviewError}
          </div>
        )}

        {aiReview && (
          <div className="border border-blue-200 bg-blue-50/40 rounded-md p-4 space-y-3 text-xs">
            <div className="font-mono text-blue-900">
              Google AI Studio schedule review · {aiReview.model}
            </div>
            <p className="text-sm text-slate-800">{aiReview.assessment}</p>
            {aiReview.risks.length > 0 && (
              <div>
                <div className="font-semibold text-slate-700 mb-1">Identified execution risks</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {aiReview.risks.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {aiReview.suggestedTasks.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-blue-200/70">
                <div className="font-semibold text-slate-700">Suggested verification / mitigation tasks</div>
                {aiReview.suggestedTasks.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded p-2.5"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{s.title}</span>{' '}
                      <span className="text-slate-500">
                        · Owner: {s.owner} · After: {s.dependsOnKey || 'none'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAcceptSuggestedTask(s)}
                      className="px-2.5 py-1 bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      Add task
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Key</th>
                <th className="py-2 pr-3 font-medium">Task</th>
                <th className="py-2 pr-3 font-medium">Owner</th>
                <th className="py-2 pr-3 font-medium">Depends on</th>
                <th className="py-2 pr-3 font-medium text-right">Baseline / Est (d)</th>
                <th className="py-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workspace.tasks.map((t) => {
                const onCritical = schedule.criticalKeys.includes(t.key);
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {t.key}
                      {onCritical && <span className="text-amber-700 ml-1">*</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{t.title}</div>
                      <div className="text-slate-400">{t.source}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{t.owner}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">
                      {t.dependsOn.join(', ') || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-right whitespace-nowrap font-mono tabular-nums">
                      <span className="text-slate-400 mr-2">
                        {t.baselineDuration === '' || t.baselineDuration === undefined ? '—' : t.baselineDuration} /
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        value={t.duration}
                        onChange={(e) => handleDurationChange(t.id, e.target.value)}
                        className="w-16 px-2 py-1 text-right border border-slate-200 rounded bg-white"
                      />
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <select
                        value={t.status}
                        onChange={(e) => handleStatusChange(t.id, e.target.value as DeliveryTask['status'])}
                        className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                      >
                        <option value="planned">planned</option>
                        <option value="doing">doing</option>
                        <option value="blocked">blocked</option>
                        <option value="done">done</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {taskError && (
          <div className="flex items-center gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {taskError}
          </div>
        )}

        <form onSubmit={handleAddTask} className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-3 border-t border-slate-200">
          <input
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder={`T${workspace.tasks.length + 1}`}
            className="md:col-span-1 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Task title"
            className="md:col-span-4 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
          />
          <input
            type="text"
            value={newOwner}
            onChange={(e) => setNewOwner(e.target.value)}
            placeholder="Owner"
            className="md:col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
          />
          <input
            type="text"
            value={newDeps}
            onChange={(e) => setNewDeps(e.target.value)}
            placeholder="Deps (e.g. T2, T3)"
            className="md:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
          />
          <input
            type="number"
            step="0.5"
            value={newDuration}
            onChange={(e) => setNewDuration(e.target.value)}
            placeholder="Days"
            className="md:col-span-1 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
          />
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add task
          </button>
        </form>
      </section>

      {/* Bench Experiment Notebook & CSV Grader */}
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Bench experiment protocol & observation grader
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Missing cells are counted as excluded; incomplete data never auto-closes a blocker or claims physical release.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Protocol title</span>
              <input
                type="text"
                value={workspace.bench.title}
                onChange={(e) =>
                  onUpdateWorkspace((ws) => ({ ...ws, bench: { ...ws.bench, title: e.target.value } }))
                }
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">CSV column</span>
                <input
                  type="text"
                  value={workspace.bench.column}
                  onChange={(e) =>
                    onUpdateWorkspace((ws) => ({ ...ws, bench: { ...ws.bench, column: e.target.value } }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Criterion min</span>
                <input
                  type="number"
                  step="any"
                  value={workspace.bench.criterionMin}
                  onChange={(e) =>
                    onUpdateWorkspace((ws) => ({
                      ...ws,
                      bench: { ...ws.bench, criterionMin: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Criterion max</span>
                <input
                  type="number"
                  step="any"
                  value={workspace.bench.criterionMax}
                  onChange={(e) =>
                    onUpdateWorkspace((ws) => ({
                      ...ws,
                      bench: { ...ws.bench, criterionMax: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Operator-supplied observation CSV</span>
              <textarea
                rows={6}
                value={workspace.bench.csv}
                onChange={(e) =>
                  onUpdateWorkspace((ws) => ({ ...ws, bench: { ...ws.bench, csv: e.target.value } }))
                }
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </label>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div
              className={`border rounded-md p-4 space-y-2 ${
                benchGrade.verdict === 'pass'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : benchGrade.verdict === 'fail'
                    ? 'border-red-200 bg-red-50/40'
                    : 'border-amber-200 bg-amber-50/40'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {benchGrade.verdict === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
                Grading verdict: <span className="font-mono uppercase">{benchGrade.verdict}</span>
              </div>
              <p className="text-xs text-slate-700">{benchGrade.summary}</p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs border border-slate-200 rounded-md p-4 bg-slate-50">
              <div>
                <div className="text-slate-500">Valid n / Excluded</div>
                <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {benchGrade.n} / {benchGrade.excluded}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Mean / SD</div>
                <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {benchGrade.mean ?? '—'} / {benchGrade.sd ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Min / Med / Max</div>
                <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {benchGrade.min ?? '—'} / {benchGrade.median ?? '—'} / {benchGrade.max ?? '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
