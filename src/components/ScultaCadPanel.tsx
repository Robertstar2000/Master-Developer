import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Code2,
  Download,
  FileText,
  Layers,
  RefreshCw,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { WorkspaceState } from '../lib/types';
import { triggerDownload } from '../lib/adapters';
import {
  buildPhysikaBlenderScript,
  compileBracketToSculta,
  compileEnclosureToSculta,
  compilePlateToSculta,
  CUSTOM_SCULTA_TEMPLATES,
  evaluateSculta,
  fetchScultaExportBytes,
  generateScultaWithAi,
  type ScultaEvalResponse,
} from '../lib/scultaClient';
import { ScultaViewport3D } from './ScultaViewport3D';

interface ScultaCadPanelProps {
  workspace: WorkspaceState;
  onScultaReady?: (result: ScultaEvalResponse | null, code: string) => void;
}

type PreviewTab = 'blueprint' | 'render' | 'viewport3d' | 'source';

export const ScultaCadPanel: React.FC<ScultaCadPanelProps> = ({ workspace, onScultaReady }) => {
  const adapter = workspace.brief.adapter;
  const isMechanical = adapter === 'plate' || adapter === 'bracket' || adapter === 'enclosure';

  const compiledParametricCode = useMemo(() => {
    if (adapter === 'plate') return compilePlateToSculta(workspace.params.plate);
    if (adapter === 'bracket') return compileBracketToSculta(workspace.params.bracket);
    if (adapter === 'enclosure') return compileEnclosureToSculta(workspace.params.enclosure);
    return CUSTOM_SCULTA_TEMPLATES[0].code;
  }, [adapter, workspace.params.plate, workspace.params.bracket, workspace.params.enclosure]);

  const pipelineCode = workspace.designPipeline?.scultaCode?.trim() || '';
  const pipelineKinematics = workspace.designPipeline?.kinematics ?? null;

  const [mode, setMode] = useState<'parametric' | 'custom'>(
    pipelineCode ? 'custom' : isMechanical ? 'parametric' : 'custom'
  );
  const [customCode, setCustomCode] = useState<string>(pipelineCode || compiledParametricCode);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('blueprint');
  const [renderView, setRenderView] = useState<'quad' | 'iso' | 'top' | 'front' | 'right'>('quad');

  useEffect(() => {
    if (pipelineCode) {
      setCustomCode(pipelineCode);
      setMode('custom');
    }
  }, [pipelineCode]);

  const [evalResult, setEvalResult] = useState<ScultaEvalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);

  // Physika / rigid-body screening parameters
  const [densityGcm3, setDensityGcm3] = useState(adapter === 'enclosure' ? 1.27 : 2.7);
  const [dropHeightMm, setDropHeightMm] = useState(150);
  const [tiltDeg, setTiltDeg] = useState(12);
  const [restitution, setRestitution] = useState(0.35);

  useEffect(() => {
    if (adapter === 'enclosure') setDensityGcm3(1.27);
    else setDensityGcm3(2.7);
  }, [adapter]);

  const activeCode = mode === 'parametric' && isMechanical ? compiledParametricCode : customCode;

  const runEval = useCallback(
    async (codeToRun: string, viewToUse: 'quad' | 'iso' | 'top' | 'front' | 'right') => {
      setLoading(true);
      setEvalError(null);
      try {
        const res = await evaluateSculta({
          code: codeToRun,
          unit: 'mm',
          strict: true,
          view: viewToUse,
          pngSize: 700,
        });
        setEvalResult(res);
        onScultaReady?.(res, codeToRun);
      } catch (err) {
        setEvalError(err instanceof Error ? err.message : 'Sculta WASM evaluation failed.');
        onScultaReady?.(null, codeToRun);
      } finally {
        setLoading(false);
      }
    },
    [onScultaReady]
  );

  // Auto-evaluate whenever parametric code or studio render view changes (debounced 180ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runEval(activeCode, renderView);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeCode, renderView, runEval]);

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    setEvalError(null);
    setAiNote(null);
    try {
      const res = await generateScultaWithAi({
        prompt: aiPrompt.trim(),
        briefTitle: workspace.brief.title,
        constraints: workspace.brief.constraints,
        currentCode: activeCode,
        unit: 'mm',
      });
      setMode('custom');
      setCustomCode(res.code);
      setEvalResult(res);
      onScultaReady?.(res, res.code);
      setAiNote(
        `${res.rationale}${res.repaired ? ' (Auto-repaired once to satisfy strict Sculta manifold checks.)' : ''}`
      );
      setAiPrompt('');
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Google AI Studio Sculta synthesis failed.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleDownloadFormat = async (
    format: 'svg' | 'png' | 'glb' | 'step' | 'stl' | '3mf' | 'sculta' | 'physika'
  ) => {
    const partSlug =
      adapter === 'plate'
        ? workspace.params.plate.partNo
        : adapter === 'bracket'
          ? workspace.params.bracket.partNo
          : adapter === 'enclosure'
            ? workspace.params.enclosure.partNo
            : 'sculta-part';

    if (format === 'sculta') {
      triggerDownload(`${partSlug}.sculta`, activeCode, 'text/plain');
      return;
    }

    if (format === 'physika') {
      const script =
        pipelineKinematics?.physikaScript ||
        buildPhysikaBlenderScript({
          glbFilename: `${partSlug}.glb`,
          partLabel: workspace.brief.title,
          massKg: ((totalVolumeMm3 / 1000) * densityGcm3) / 1000,
          dropHeightMm,
          restitution,
          friction: 0.45,
        });
      triggerDownload(`${partSlug}-physika-scene.py`, script, 'text/x-python');
      return;
    }

    setExportingFmt(format);
    setEvalError(null);
    try {
      const bytes = await fetchScultaExportBytes({
        code: activeCode,
        unit: 'mm',
        format,
        view: renderView,
        pngSize: 1024,
      });
      const mimeMap: Record<string, string> = {
        svg: 'image/svg+xml',
        png: 'image/png',
        glb: 'model/gltf-binary',
        step: 'application/step',
        stl: 'model/stl',
        '3mf': 'model/3mf',
      };
      const ext = format === 'svg' ? '-blueprint.svg' : format === 'png' ? `-${renderView}.png` : `.${format}`;
      triggerDownload(`${partSlug}${ext}`, bytes, mimeMap[format] || 'application/octet-stream');
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : `Export .${format} failed.`);
    } finally {
      setExportingFmt(null);
    }
  };

  // Aggregate invariants across all named scene parts
  const partEntries = Object.entries(evalResult?.parts ?? {});
  const totalVolumeMm3 = partEntries.reduce((sum, [, inv]) => sum + (inv.volume || 0), 0);
  const totalSurfaceMm2 = partEntries.reduce((sum, [, inv]) => sum + (inv.surface_area || 0), 0);
  const totalTris = partEntries.reduce((sum, [, inv]) => sum + (inv.tris || 0), 0);
  const allWatertight = partEntries.length > 0 && partEntries.every(([, inv]) => inv.watertight && inv.non_manifold_edges === 0);
  const primarySize: [number, number, number] =
    partEntries.length > 0 ? partEntries[0][1].size : [100, 56, 6];

  const physikaScriptPreview = useMemo(
    () =>
      pipelineKinematics?.physikaScript ||
      buildPhysikaBlenderScript({
        glbFilename: `${adapter === 'plate' ? workspace.params.plate.partNo : adapter === 'bracket' ? workspace.params.bracket.partNo : 'sculta-part'}.glb`,
        partLabel: workspace.brief.title,
        massKg: (((totalVolumeMm3 || 10000) / 1000) * densityGcm3) / 1000,
        dropHeightMm,
        restitution,
        friction: 0.45,
      }),
    [
      pipelineKinematics,
      adapter,
      workspace.params.plate.partNo,
      workspace.params.bracket.partNo,
      workspace.brief.title,
      totalVolumeMm3,
      densityGcm3,
      dropHeightMm,
      restitution,
    ]
  );

  return (
    <div className="border border-slate-200 bg-white rounded-lg p-5 space-y-5">
      {/* Header & Engine Mode Selector */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Sculta WASM CAD Blueprints &amp; Physika Rigid-Body Screening
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pure-Rust watertight CSG kernel (<span className="font-mono">sculta-3d</span>) generating 1200×900 dimensioned vector blueprints, SSAO renders, analytic B-Rep STEP AP214, GLB/STL/3MF, plus rigid-body stability &amp; <span className="font-mono">voyager-so/physika</span> export.
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
          {isMechanical && (
            <button
              type="button"
              onClick={() => setMode('parametric')}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                mode === 'parametric' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sync with adapter
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (mode === 'parametric') setCustomCode(compiledParametricCode);
              setMode('custom');
            }}
            className={`px-3 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              mode === 'custom' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Custom Sculta-Pipe / AI CAD
          </button>
        </div>
      </div>

      {/* Google AI Studio + Sculta-Pipe prompt bar */}
      <form onSubmit={handleAiGenerate} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
          placeholder="Ask Google AI Studio to design or modify the part in Sculta-Pipe (e.g., add 4 counterbored M5 mounting bosses and a central 22 mm optical bore)..."
          className="flex-1 min-w-[260px] px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
        />
        <button
          type="submit"
          disabled={aiGenerating || !aiPrompt.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {aiGenerating ? 'Synthesizing & verifying...' : 'Generate CAD with AI Studio'}
        </button>
      </form>

      {mode === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Starter templates:</span>
          {CUSTOM_SCULTA_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setCustomCode(tpl.code)}
              className="px-2.5 py-1 border border-slate-200 bg-slate-50 text-slate-700 rounded hover:bg-white hover:border-slate-400 cursor-pointer whitespace-nowrap"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      )}

      {aiNote && (
        <div className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-md px-3 py-2">
          {aiNote}
        </div>
      )}

      {evalError && (
        <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{evalError}</span>
        </div>
      )}

      {/* Kernel invariant telemetry strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-y border-slate-200 py-3 text-xs">
        <div>
          <div className="text-slate-500">Manifold status</div>
          <div
            className={`font-mono font-semibold mt-0.5 ${
              allWatertight ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {loading ? 'Evaluating...' : allWatertight ? 'Watertight · NM=0' : 'Check warnings'}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Exact volume</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {totalVolumeMm3 > 0 ? `${Math.round(totalVolumeMm3).toLocaleString()} mm³` : '—'}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Surface area</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {totalSurfaceMm2 > 0 ? `${Math.round(totalSurfaceMm2).toLocaleString()} mm²` : '—'}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Mesh / Features</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {totalTris} tris · {evalResult?.features?.cylindersCount ?? 0} bores
          </div>
        </div>
        <div>
          <div className="text-slate-500">Sculta eval time</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {evalResult ? `${evalResult.elapsedMs} ms` : '—'}
          </div>
        </div>
      </div>

      {/* View Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setPreviewTab('blueprint')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              previewTab === 'blueprint' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Dimensioned Blueprint (SVG)
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('render')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              previewTab === 'render' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Studio Render (PNG)
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('viewport3d')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              previewTab === 'viewport3d' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            3D CAD &amp; Rigid-Body
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('source')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              previewTab === 'source' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Sculta-Pipe &amp; Physika
          </button>
        </div>

        {previewTab === 'render' && (
          <div className="flex items-center gap-1 text-xs">
            {(['quad', 'iso', 'top', 'front', 'right'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setRenderView(v)}
                className={`px-2 py-1 rounded border capitalize cursor-pointer ${
                  renderView === v
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Preview Canvas */}
      {previewTab === 'blueprint' && (
        <div className="border border-slate-200 rounded-md bg-white overflow-hidden">
          {evalResult?.svg ? (
            <div
              className="w-full overflow-x-auto [&>svg]:w-full [&>svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: evalResult.svg }}
            />
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-slate-500">
              {loading ? 'Rendering 1200×900 dimensioned Sculta blueprint...' : 'No blueprint available.'}
            </div>
          )}
        </div>
      )}

      {previewTab === 'render' && (
        <div className="border border-slate-200 rounded-md bg-slate-50 p-3 flex justify-center">
          {evalResult?.pngDataUrl ? (
            <img
              src={evalResult.pngDataUrl}
              alt="Sculta pure-Rust SSAO studio render"
              referrerPolicy="no-referrer"
              className="max-h-[420px] w-auto object-contain rounded border border-slate-200 bg-white"
            />
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-slate-500">
              {loading ? 'Rendering SSAO studio preview...' : 'No render available.'}
            </div>
          )}
        </div>
      )}

      {previewTab === 'viewport3d' && (
        <div className="space-y-4">
          {evalResult?.glbBase64 ? (
            <ScultaViewport3D
              glbBase64={evalResult.glbBase64}
              sizeMm={primarySize}
              volumeMm3={totalVolumeMm3}
              materialDensityGcm3={densityGcm3}
              dropHeightMm={dropHeightMm}
              tiltDeg={tiltDeg}
              restitution={restitution}
              kinematics={pipelineKinematics}
            />
          ) : (
            <div className="h-72 border border-slate-200 rounded-md flex items-center justify-center text-xs text-slate-500">
              Evaluating watertight GLB geometry...
            </div>
          )}

          {/* Rigid-body / Physika test controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2">
            <label className="block space-y-1">
              <span className="text-slate-600 font-medium">Material density (g/cm³)</span>
              <input
                type="number"
                step="0.05"
                value={densityGcm3}
                onChange={(e) => setDensityGcm3(Math.max(0.2, Number(e.target.value) || 2.7))}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-md"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 font-medium">Drop height (mm)</span>
              <input
                type="number"
                step="25"
                value={dropHeightMm}
                onChange={(e) => setDropHeightMm(Math.max(20, Math.min(1000, Number(e.target.value) || 150)))}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-md"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 font-medium">Release tilt (°)</span>
              <input
                type="number"
                step="2"
                value={tiltDeg}
                onChange={(e) => setTiltDeg(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-md"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 font-medium">Restitution (0–0.85)</span>
              <input
                type="number"
                step="0.05"
                value={restitution}
                onChange={(e) => setRestitution(Math.max(0.05, Math.min(0.85, Number(e.target.value) || 0.35)))}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-md"
              />
            </label>
          </div>
          <p className="text-xs text-slate-500">
            In-browser screening uses Sculta&apos;s exact solid volume and a lumped impulse solver. For full multi-body fracture/destruction bakes, download the bundled <span className="font-mono">physika-scene.py</span> + <span className="font-mono">.glb</span> and run <span className="font-mono">uvx physika bake</span> with Blender 4.5+.
          </p>
        </div>
      )}

      {previewTab === 'source' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Sculta-Pipe modeling source</span>
              <button
                type="button"
                disabled={loading}
                onClick={() => void runEval(activeCode, renderView)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                Evaluate
              </button>
            </div>
            <textarea
              rows={12}
              value={activeCode}
              onChange={(e) => {
                setMode('custom');
                setCustomCode(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:border-slate-500"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Physika / Blender 4.5+ bake handoff script
              </span>
              <button
                type="button"
                onClick={() => void handleDownloadFormat('physika')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Download .py
              </button>
            </div>
            <pre className="h-[252px] overflow-auto px-3 py-2 text-[11px] font-mono border border-slate-200 rounded-md bg-slate-50 text-slate-700">
              {physikaScriptPreview}
            </pre>
          </div>
        </div>
      )}

      {/* Compiled geometric features & craftsmanship lint */}
      {evalResult && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
          <div className="space-y-1">
            <div className="font-semibold text-slate-700">Sculta Layer-A Craftsmanship Lint</div>
            {evalResult.lint.clean ? (
              <div className="inline-flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Clean geometry · {evalResult.lint.contacts.length} contact pair(s) analyzed
              </div>
            ) : (
              <ul className="space-y-1 text-amber-800">
                {evalResult.lint.findings.map((f, i) => (
                  <li key={i}>
                    <span className="font-mono">{f.code}</span> ({f.part}): {f.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-700">Extracted B-Rep / Mesh Features</div>
            {evalResult.features ? (
              <div className="text-slate-600 font-mono">
                {evalResult.features.planesCount} planar faces · {evalResult.features.cylindersCount}{' '}
                cylindrical bores/bosses
                {evalResult.features.wallThickness
                  ? ` · wall min ${evalResult.features.wallThickness.min} mm (med ${evalResult.features.wallThickness.median} mm)`
                  : ''}
              </div>
            ) : (
              <div className="text-slate-500">Multi-part scene evaluated.</div>
            )}
          </div>
        </div>
      )}

      {/* Real Sculta + Physika export buttons */}
      <div className="pt-3 border-t border-slate-200 space-y-2">
        <div className="text-xs font-semibold text-slate-700">
          High-precision Sculta CAD &amp; Physika downloads
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['svg', 'Blueprint .SVG'],
              ['png', `Render (${renderView}) .PNG`],
              ['step', 'B-Rep .STEP (AP214)'],
              ['stl', 'Watertight .STL'],
              ['glb', '3D Mesh .GLB'],
              ['3mf', 'Slicer .3MF'],
              ['sculta', 'Source .SCULTA'],
              ['physika', 'Physika Blender .PY'],
            ] as const
          ).map(([fmt, label]) => (
            <button
              key={fmt}
              type="button"
              disabled={exportingFmt === fmt}
              onClick={() => void handleDownloadFormat(fmt)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-slate-200 bg-slate-50 text-slate-800 rounded-md hover:bg-white hover:border-slate-400 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              {exportingFmt === fmt ? 'Exporting...' : label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
