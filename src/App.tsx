import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Wrench,
  FileCheck2,
  ListChecks,
  ClipboardList,
  HardDrive,
  Archive,
} from 'lucide-react';
import type { AdapterId, WorkspaceState } from './lib/types';
import { ADAPTER_META, createSampleWorkspace } from './lib/presets';
import { buildProjectCaseZip, runAdapter, triggerDownload } from './lib/adapters';
import { StudioHome } from './components/StudioHome';
import { EngineeringView } from './components/EngineeringView';
import { EvidenceView } from './components/EvidenceView';
import { DeliveryView } from './components/DeliveryView';
import { RegisterAndBackupsView } from './components/RegisterAndBackupsView';

type TabId = 'home' | 'engineering' | 'evidence' | 'delivery' | 'register' | 'backups';

const STORAGE_KEY = 'design-loop-studio-workspace-v2';

function loadInitialWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.format === 'DesignLoopWorkspace/2' && parsed?.brief) {
        return parsed as WorkspaceState;
      }
    }
  } catch {
    // fall back to fresh sample
  }
  return createSampleWorkspace('plate');
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Studio Home', icon: Compass },
  { id: 'engineering', label: 'Engineering', icon: Wrench },
  { id: 'evidence', label: 'Evidence & Checks', icon: FileCheck2 },
  { id: 'delivery', label: 'Delivery & Bench', icon: ListChecks },
  { id: 'register', label: 'Requirements (40)', icon: ClipboardList },
  { id: 'backups', label: 'Backups', icon: HardDrive },
];

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(loadInitialWorkspace);
  const [tab, setTab] = useState<TabId>('home');
  const [exportingCase, setExportingCase] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // ignore quota errors
    }
  }, [workspace]);

  const packet = useMemo(
    () => runAdapter(workspace.brief.adapter, workspace.params),
    [workspace.brief.adapter, workspace.params]
  );

  const handleUpdateWorkspace = (updater: (ws: WorkspaceState) => WorkspaceState) => {
    setWorkspace((prev) => updater(prev));
  };

  const handleLoadPreset = (adapter: AdapterId) => {
    setWorkspace(createSampleWorkspace(adapter));
  };

  const handleExportCase = async () => {
    setExportingCase(true);
    try {
      const { zipBytes, manifestFiles } = await buildProjectCaseZip(workspace, packet);
      const pkgId = `PKG-${String(workspace.frozenPackages.length + 1).padStart(2, '0')}`;
      setWorkspace((ws) => ({
        ...ws,
        frozenPackages: [
          {
            id: pkgId,
            adapter: ws.brief.adapter,
            briefRev: ws.brief.rev,
            createdAt: new Date().toISOString(),
            status: 'DRAFT_NOT_RELEASED',
            files: manifestFiles,
          },
          ...ws.frozenPackages,
        ],
      }));
      triggerDownload(
        `studio-project-case-${workspace.brief.adapter}-rev${workspace.brief.rev}.zip`,
        zipBytes,
        'application/zip'
      );
    } finally {
      setExportingCase(false);
    }
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === tab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-60 shrink-0 border-r border-slate-200 bg-white">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Design Loop Studio
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700 truncate">{workspace.brief.title}</div>
          <div className="font-mono">
            {ADAPTER_META[workspace.brief.adapter].discipline} · rev {workspace.brief.rev}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb left, single primary action right */}
        <header className="h-14 px-6 border-b border-slate-200 bg-white flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <span className="md:hidden font-bold text-slate-900 whitespace-nowrap">
              Design Loop Studio
            </span>
            <span className="hidden md:inline whitespace-nowrap">Workspace</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-slate-900 truncate">{activeNav.label}</span>
          </div>

          <button
            type="button"
            disabled={exportingCase}
            onClick={handleExportCase}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            {exportingCase ? 'Packaging...' : 'Export project case'}
          </button>
        </header>

        {/* Mobile navigation strip */}
        <nav className="md:hidden flex overflow-x-auto gap-1 px-4 py-2 border-b border-slate-200 bg-white">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {tab === 'home' && (
            <StudioHome
              workspace={workspace}
              adapterHold={packet.hold}
              onUpdateWorkspace={handleUpdateWorkspace}
              onLoadPreset={handleLoadPreset}
              onNavigate={(next) => setTab(next)}
            />
          )}
          {tab === 'engineering' && (
            <EngineeringView
              workspace={workspace}
              packet={packet}
              onUpdateWorkspace={handleUpdateWorkspace}
            />
          )}
          {tab === 'evidence' && (
            <EvidenceView workspace={workspace} onUpdateWorkspace={handleUpdateWorkspace} />
          )}
          {tab === 'delivery' && (
            <DeliveryView workspace={workspace} onUpdateWorkspace={handleUpdateWorkspace} />
          )}
          {(tab === 'register' || tab === 'backups') && (
            <RegisterAndBackupsView
              mode={tab}
              workspace={workspace}
              onRestoreWorkspace={(next) => {
                setWorkspace(next);
                setTab('home');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
