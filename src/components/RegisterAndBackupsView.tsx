import React, { useState } from 'react';
import { Download, Lock, Upload, Search } from 'lucide-react';
import type { WorkspaceState } from '../lib/types';
import { PRODUCT_REQUIREMENTS } from '../lib/presets';
import { decryptBackup, encryptBackup, triggerDownload } from '../lib/adapters';

interface RegisterViewProps {
  mode: 'register' | 'backups';
  workspace: WorkspaceState;
  onRestoreWorkspace: (next: WorkspaceState) => void;
}

export const RegisterAndBackupsView: React.FC<RegisterViewProps> = ({
  mode,
  workspace,
  onRestoreWorkspace,
}) => {
  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'P0' | 'P1'>('all');
  const [passphrase, setPassphrase] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (mode === 'register') {
    const filtered = PRODUCT_REQUIREMENTS.filter((item) => {
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });

    return (
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Product requirements register (40 baseline IDs)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Controlled Design Loop Studio requirements from docs/studio-requirements.md. Separate from project design requirements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter ID or keyword"
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md w-48 focus:outline-none focus:border-slate-400"
              />
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              {(['all', 'P0', 'P1'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriorityFilter(p)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                    priorityFilter === p
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p === 'all' ? 'All' : p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">ID</th>
                <th className="py-2 pr-3 font-medium">Area</th>
                <th className="py-2 pr-3 font-medium">Requirement</th>
                <th className="py-2 pr-3 font-medium">Priority</th>
                <th className="py-2 font-medium text-right">Baseline coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {item.id}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{item.category}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <div className="text-slate-600 mt-0.5">{item.summary}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                    {item.priority}
                  </td>
                  <td className="py-2.5 font-mono text-right whitespace-nowrap">
                    <span
                      className={
                        item.coverage === 'bounded'
                          ? 'text-emerald-700'
                          : item.coverage === 'partial'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }
                    >
                      {item.coverage}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const handleExportJson = () => {
    setError(null);
    triggerDownload(
      `design-loop-workspace-${workspace.brief.adapter}.json`,
      JSON.stringify({ format: 'DesignLoopWorkspace/2', state: workspace }, null, 2),
      'application/json'
    );
    setMessage('Unencrypted workspace JSON downloaded (never contains any API keys).');
  };

  const handleExportEncrypted = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const encrypted = await encryptBackup(workspace, passphrase);
      triggerDownload(
        `design-loop-protected-${workspace.brief.adapter}.json`,
        encrypted,
        'application/json'
      );
      setPassphrase('');
      setMessage('PBKDF2 + AES-GCM encrypted backup downloaded. Keep your passphrase; there is no recovery service.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Encryption failed.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.format === 'DesignLoopProtectedBackup/1') {
        if (!restorePassphrase) {
          setError('Enter the backup passphrase above before selecting a protected backup file.');
          return;
        }
        const restored = await decryptBackup(text, restorePassphrase);
        onRestoreWorkspace(restored);
        setRestorePassphrase('');
        setMessage(`Restored encrypted workspace "${restored.brief.title}".`);
      } else if (parsed?.format === 'DesignLoopWorkspace/2' && parsed?.state?.brief) {
        onRestoreWorkspace(parsed.state as WorkspaceState);
        setMessage(`Restored workspace "${parsed.state.brief.title}".`);
      } else {
        setError('Unsupported backup format. Provide a DesignLoopWorkspace/2 or DesignLoopProtectedBackup/1 file.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore backup (check file or passphrase).');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {(message || error) && (
        <div
          className={`border rounded-md px-4 py-3 text-xs ${
            error
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {error || message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Export & protected backups</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ordinary JSON exports are unencrypted. Protected transfers use PBKDF2-SHA256 + AES-256-GCM.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download workspace JSON
          </button>

          <form onSubmit={handleExportEncrypted} className="space-y-3 pt-4 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-700">Passphrase-protected backup</div>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Passphrase (minimum 8 characters)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Encrypt & download backup
            </button>
          </form>
        </section>

        <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Restore workspace copy</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Restore an unencrypted DesignLoopWorkspace/2 JSON or a passphrase-protected backup.
            </p>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Passphrase (only needed for encrypted backups)
            </span>
            <input
              type="password"
              value={restorePassphrase}
              onChange={(e) => setRestorePassphrase(e.target.value)}
              placeholder="Leave blank for plain JSON"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Choose backup JSON file
            <input type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
          </label>

          <div className="pt-4 border-t border-slate-200 space-y-2">
            <div className="text-xs font-semibold text-slate-700">Google AI Studio runtime note</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Private OpenRouter keys and local ChatGPT OAuth launchers have been replaced by server-side Google AI Studio functions (
              <span className="font-mono">/api/studio/*</span>) powered by Gemini. Your API key is managed automatically in{' '}
              <span className="font-medium text-slate-800">Settings &gt; Secrets</span> and is never stored in browser state or exported backups.
            </p>
          </div>
        </section>
      </div>

      {/* Frozen packages ledger */}
      <section className="border border-slate-200 bg-white rounded-lg p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Frozen draft packages in workspace</h2>
        {workspace.frozenPackages.length === 0 ? (
          <p className="text-xs text-slate-500">
            No frozen snapshots yet. Use &ldquo;Freeze &amp; download ZIP&rdquo; in Engineering Workflows or &ldquo;Export project case&rdquo; in the top bar.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {workspace.frozenPackages.map((pkg) => (
              <div key={pkg.id} className="py-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{pkg.id}</span>
                  <span className="text-slate-500">
                    {' '}
                    · {pkg.adapter} · brief rev {pkg.briefRev} · {pkg.status}
                  </span>
                </div>
                <div className="font-mono text-slate-500">
                  {pkg.files.length} files · {new Date(pkg.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
