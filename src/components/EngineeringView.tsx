import React, { useCallback, useRef, useState } from 'react';
import { Download, Archive, CheckCircle2, AlertCircle, Image as ImageIcon, Sparkles } from 'lucide-react';
import type { AdapterId, AdapterParams, WorkspaceState } from '../lib/types';
import { ADAPTER_META } from '../lib/presets';
import {
  buildProjectCaseZip,
  triggerDownload,
  type AdapterPacket,
  type GeneratedFile,
} from '../lib/adapters';
import { runAiImageInspection, type ImageInspectionResponse } from '../lib/aiStudioClient';
import {
  buildPhysikaBlenderScript,
  fetchScultaExportBytes,
  type ScultaEvalResponse,
} from '../lib/scultaClient';
import { ScultaCadPanel } from './ScultaCadPanel';

interface EngineeringViewProps {
  workspace: WorkspaceState;
  packet: AdapterPacket;
  onUpdateWorkspace: (updater: (ws: WorkspaceState) => WorkspaceState) => void;
}

export const EngineeringView: React.FC<EngineeringViewProps> = ({
  workspace,
  packet,
  onUpdateWorkspace,
}) => {
  const adapter = workspace.brief.adapter;
  const [freezing, setFreezing] = useState(false);
  const [freezeNotice, setFreezeNotice] = useState<string | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [inspectionResult, setInspectionResult] = useState<ImageInspectionResponse | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const scultaRef = useRef<{ result: ScultaEvalResponse | null; code: string }>({
    result: null,
    code: '',
  });
  const [scultaReadyCount, setScultaReadyCount] = useState(0);

  const handleScultaReady = useCallback((result: ScultaEvalResponse | null, code: string) => {
    scultaRef.current = { result, code };
    setScultaReadyCount(result ? Object.keys(result.parts).length : 0);
  }, []);

  const setAdapter = (next: AdapterId) => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      brief: { ...ws.brief, adapter: next },
    }));
  };

  const updateParam = <K extends keyof AdapterParams>(
    key: K,
    patch: Partial<AdapterParams[K]>
  ) => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      params: {
        ...ws.params,
        [key]: { ...ws.params[key], ...patch },
      },
    }));
  };

  const handleFreezeAndDownloadZip = async () => {
    setFreezing(true);
    setFreezeNotice(null);
    try {
      const extraFiles: GeneratedFile[] = [];
      const snap = scultaRef.current;
      if (snap.result && snap.code.trim()) {
        const partSlug =
          adapter === 'plate'
            ? workspace.params.plate.partNo
            : adapter === 'bracket'
              ? workspace.params.bracket.partNo
              : adapter === 'enclosure'
                ? workspace.params.enclosure.partNo
                : 'sculta-part';

        extraFiles.push({
          name: `sculta/${partSlug}-blueprint.svg`,
          mime: 'image/svg+xml',
          data: snap.result.svg,
        });
        extraFiles.push({
          name: `sculta/${partSlug}.sculta`,
          mime: 'text/plain',
          data: snap.code,
        });

        const totalVol = Object.values(snap.result.parts).reduce((s, p) => s + (p.volume || 0), 0);
        const density = adapter === 'enclosure' ? 1.27 : 2.7;
        extraFiles.push({
          name: `physika/${partSlug}-physika-scene.py`,
          mime: 'text/x-python',
          data: buildPhysikaBlenderScript({
            glbFilename: `${partSlug}.glb`,
            partLabel: workspace.brief.title,
            massKg: ((totalVol || 10000) / 1000) * density / 1000,
            dropHeightMm: 150,
            restitution: 0.35,
            friction: 0.45,
          }),
        });

        const [stepBytes, stlBytes, glbBytes] = await Promise.all([
          fetchScultaExportBytes({ code: snap.code, unit: 'mm', format: 'step' }).catch(() => null),
          fetchScultaExportBytes({ code: snap.code, unit: 'mm', format: 'stl' }).catch(() => null),
          fetchScultaExportBytes({ code: snap.code, unit: 'mm', format: 'glb' }).catch(() => null),
        ]);
        if (stepBytes) {
          extraFiles.push({ name: `sculta/${partSlug}.step`, mime: 'application/step', data: stepBytes });
        }
        if (stlBytes) {
          extraFiles.push({ name: `sculta/${partSlug}.stl`, mime: 'model/stl', data: stlBytes });
        }
        if (glbBytes) {
          extraFiles.push({ name: `sculta/${partSlug}.glb`, mime: 'model/gltf-binary', data: glbBytes });
        }
      }

      const { zipBytes, manifestFiles } = await buildProjectCaseZip(workspace, packet, extraFiles);
      const pkgId = `PKG-${String(workspace.frozenPackages.length + 1).padStart(2, '0')}`;
      onUpdateWorkspace((ws) => ({
        ...ws,
        frozenPackages: [
          {
            id: pkgId,
            adapter,
            briefRev: ws.brief.rev,
            createdAt: new Date().toISOString(),
            status: 'DRAFT_NOT_RELEASED',
            files: manifestFiles,
          },
          ...ws.frozenPackages,
        ],
      }));
      triggerDownload(`design-loop-${adapter}-rev${workspace.brief.rev}.zip`, zipBytes, 'application/zip');
      setFreezeNotice(
        `Frozen snapshot ${pkgId} saved with SHA-256 MANIFEST.json (${manifestFiles.length} files${extraFiles.length > 0 ? ', incl. Sculta B-Rep STEP/STL/GLB/SVG & Physika script' : ''}).`
      );
    } finally {
      setFreezing(false);
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInspectError(null);
    setInspectionResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setInspectError('Choose a PNG, JPEG, or WebP concept image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setInspectError('Image must be under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setUploadedPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleInspectConcept = async () => {
    if (!uploadedPreview) return;
    setInspecting(true);
    setInspectError(null);
    try {
      const res = await runAiImageInspection({
        imageDataUrl: uploadedPreview,
        adapterLabel: ADAPTER_META[adapter].label,
        expectedSummary: packet.summary,
      });
      setInspectionResult(res);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Visual inspection failed.');
    } finally {
      setInspecting(false);
    }
  };

  const numInput = (
    label: string,
    value: number,
    onChange: (val: number) => void,
    step = 'any'
  ) => (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
      />
    </label>
  );

  return (
    <div className="space-y-6">
      {/* Adapter selector bar */}
      <section className="border border-slate-200 bg-white rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Deterministic engineering adapters</h2>
            <p className="text-xs text-slate-500 mt-0.5">{ADAPTER_META[adapter].scope}</p>
          </div>
          <span className="text-xs font-mono text-amber-700">DRAFT_NOT_RELEASED</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(ADAPTER_META) as AdapterId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setAdapter(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                adapter === id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-400'
              }`}
            >
              {ADAPTER_META[id].discipline} · {ADAPTER_META[id].label}
            </button>
          ))}
        </div>
      </section>

      {/* Main split: Parametric Controls + Technical Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 border border-slate-200 bg-white rounded-lg p-5 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Controlled parameters</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              All exports regenerate deterministically from this single source.
            </p>
          </div>

          {adapter === 'plate' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Part number</span>
                  <input
                    type="text"
                    value={workspace.params.plate.partNo}
                    onChange={(e) => updateParam('plate', { partNo: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Material</span>
                  <input
                    type="text"
                    value={workspace.params.plate.material}
                    onChange={(e) => updateParam('plate', { material: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {numInput('Width (mm)', workspace.params.plate.w, (w) => updateParam('plate', { w }))}
                {numInput('Height (mm)', workspace.params.plate.h, (h) => updateParam('plate', { h }))}
                {numInput('Thick (mm)', workspace.params.plate.t, (t) => updateParam('plate', { t }))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {numInput('Min web (mm)', workspace.params.plate.web, (web) => updateParam('plate', { web }), '0.5')}
                {numInput('Tolerance ±(mm)', workspace.params.plate.tol, (tol) => updateParam('plate', { tol }), '0.05')}
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Through-holes (x, y, diameter in mm)</span>
                <textarea
                  rows={4}
                  value={workspace.params.plate.holes}
                  onChange={(e) => updateParam('plate', { holes: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
            </div>
          )}

          {adapter === 'bracket' && (
            <div className="grid grid-cols-2 gap-3">
              {numInput('Width (mm)', workspace.params.bracket.widthMm, (widthMm) => updateParam('bracket', { widthMm }))}
              {numInput('Depth (mm)', workspace.params.bracket.depthMm, (depthMm) => updateParam('bracket', { depthMm }))}
              {numInput('Height (mm)', workspace.params.bracket.heightMm, (heightMm) => updateParam('bracket', { heightMm }))}
              {numInput('Wall (mm)', workspace.params.bracket.thicknessMm, (thicknessMm) => updateParam('bracket', { thicknessMm }), '0.5')}
              {numInput('Slot width (mm)', workspace.params.bracket.slotWidthMm, (slotWidthMm) => updateParam('bracket', { slotWidthMm }), '0.5')}
              {numInput('Slot length (mm)', workspace.params.bracket.slotLengthMm, (slotLengthMm) => updateParam('bracket', { slotLengthMm }))}
            </div>
          )}

          {adapter === 'enclosure' && (
            <div className="grid grid-cols-2 gap-3">
              {numInput('Outer width (mm)', workspace.params.enclosure.widthMm, (widthMm) => updateParam('enclosure', { widthMm }))}
              {numInput('Outer depth (mm)', workspace.params.enclosure.depthMm, (depthMm) => updateParam('enclosure', { depthMm }))}
              {numInput('Base height (mm)', workspace.params.enclosure.heightMm, (heightMm) => updateParam('enclosure', { heightMm }))}
              {numInput('Wall (mm)', workspace.params.enclosure.wallMm, (wallMm) => updateParam('enclosure', { wallMm }), '0.2')}
              {numInput('Slip clearance (mm)', workspace.params.enclosure.clearanceMm, (clearanceMm) => updateParam('enclosure', { clearanceMm }), '0.05')}
              {numInput('Lid overlap (mm)', workspace.params.enclosure.lidOverlapMm, (lidOverlapMm) => updateParam('enclosure', { lidOverlapMm }), '0.5')}
            </div>
          )}

          {adapter === 'divider' && (
            <div className="grid grid-cols-2 gap-3">
              {numInput('Source Vin (0–5 V)', workspace.params.divider.inputV, (inputV) => updateParam('divider', { inputV }), '0.1')}
              {numInput('Tolerance ±(%)', workspace.params.divider.resistorTolerancePct, (resistorTolerancePct) => updateParam('divider', { resistorTolerancePct }), '0.1')}
              {numInput('R1 (Ω)', workspace.params.divider.r1Ohm, (r1Ohm) => updateParam('divider', { r1Ohm }), '100')}
              {numInput('R2 (Ω)', workspace.params.divider.r2Ohm, (r2Ohm) => updateParam('divider', { r2Ohm }), '100')}
              {numInput('Target Vout (V)', workspace.params.divider.targetOutV, (targetOutV) => updateParam('divider', { targetOutV }), '0.05')}
              {numInput('Max error ±(V)', workspace.params.divider.maxErrorV, (maxErrorV) => updateParam('divider', { maxErrorV }), '0.01')}
              <label className="block space-y-1 col-span-2">
                <span className="text-xs font-medium text-slate-700">External load RL (Ω, blank = open)</span>
                <input
                  type="text"
                  value={workspace.params.divider.loadOhm}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    updateParam('divider', { loadOhm: v === '' ? '' : Number(v) || '' });
                  }}
                  placeholder="Open circuit"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </label>
            </div>
          )}

          {adapter === 'rc-filter' && (
            <div className="grid grid-cols-2 gap-3">
              {numInput('Source Vin (0–5 V)', workspace.params['rc-filter'].inputV, (inputV) => updateParam('rc-filter', { inputV }), '0.1')}
              {numInput('Series R (Ω)', workspace.params['rc-filter'].rOhm, (rOhm) => updateParam('rc-filter', { rOhm }), '100')}
              {numInput('Shunt C (nF)', workspace.params['rc-filter'].cNf, (cNf) => updateParam('rc-filter', { cNf }), '10')}
              {numInput('R tol ±(%)', workspace.params['rc-filter'].rTolerancePct, (rTolerancePct) => updateParam('rc-filter', { rTolerancePct }), '0.5')}
              {numInput('C tol ±(%)', workspace.params['rc-filter'].cTolerancePct, (cTolerancePct) => updateParam('rc-filter', { cTolerancePct }), '1')}
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Load RL (Ω, blank=open)</span>
                <input
                  type="text"
                  value={workspace.params['rc-filter'].loadOhm}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    updateParam('rc-filter', { loadOhm: v === '' ? '' : Number(v) || '' });
                  }}
                  placeholder="Open"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </label>
            </div>
          )}

          {adapter === 'process' && (
            <div className="grid grid-cols-2 gap-3">
              {numInput('Feed A flow (kg/h)', workspace.params.process.flowA, (flowA) => updateParam('process', { flowA }), '0.5')}
              {numInput('Feed A temp (°C)', workspace.params.process.tempA, (tempA) => updateParam('process', { tempA }), '0.5')}
              {numInput('Feed B flow (kg/h)', workspace.params.process.flowB, (flowB) => updateParam('process', { flowB }), '0.5')}
              {numInput('Feed B temp (°C)', workspace.params.process.tempB, (tempB) => updateParam('process', { tempB }), '0.5')}
              {numInput('Flow uncert ±(%)', workspace.params.process.flowUncPct, (flowUncPct) => updateParam('process', { flowUncPct }), '0.5')}
              {numInput('Temp uncert ±(°C)', workspace.params.process.tempUncC, (tempUncC) => updateParam('process', { tempUncC }), '0.1')}
              {numInput('Target min (°C)', workspace.params.process.targetMinC, (targetMinC) => updateParam('process', { targetMinC }), '0.5')}
              {numInput('Target max (°C)', workspace.params.process.targetMaxC, (targetMaxC) => updateParam('process', { targetMaxC }), '0.5')}
            </div>
          )}

          {adapter === 'thermal' && (
            <div className="grid grid-cols-2 gap-3">
              {numInput('Ambient (°C)', workspace.params.thermal.ambientC, (ambientC) => updateParam('thermal', { ambientC }), '1')}
              {numInput('Heat load (W)', workspace.params.thermal.heatW, (heatW) => updateParam('thermal', { heatW }), '0.5')}
              {numInput('Exposed area (m²)', workspace.params.thermal.areaM2, (areaM2) => updateParam('thermal', { areaM2 }), '0.005')}
              {numInput('Wall thick (mm)', workspace.params.thermal.wallMm, (wallMm) => updateParam('thermal', { wallMm }), '0.5')}
              {numInput('k wall (W/m·K)', workspace.params.thermal.conductivityWmK, (conductivityWmK) => updateParam('thermal', { conductivityWmK }), '0.05')}
              {numInput('Planning limit (°C)', workspace.params.thermal.limitC, (limitC) => updateParam('thermal', { limitC }), '1')}
              {numInput('h inside (W/m²K)', workspace.params.thermal.hInside, (hInside) => updateParam('thermal', { hInside }), '1')}
              {numInput('h outside (W/m²K)', workspace.params.thermal.hOutside, (hOutside) => updateParam('thermal', { hOutside }), '1')}
              {numInput('Thermal mass (kg)', workspace.params.thermal.massKg, (massKg) => updateParam('thermal', { massKg }), '0.05')}
              {numInput('Run duration (min)', workspace.params.thermal.durationMin, (durationMin) => updateParam('thermal', { durationMin }), '5')}
            </div>
          )}

          {/* Checks list */}
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <div className="text-xs font-semibold text-slate-700">Deterministic screening checks</div>
            {packet.checks.map((c, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 text-xs p-2.5 rounded-md border ${
                  c.pass
                    ? 'border-emerald-200 bg-emerald-50/40 text-slate-800'
                    : 'border-red-200 bg-red-50/50 text-red-900'
                }`}
              >
                {c.pass ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">{c.label}</div>
                  <div className="text-slate-600 font-mono">{c.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Drawing / Schematic + Downloads */}
        <section className="lg:col-span-7 space-y-6">
          <div className="border border-slate-200 bg-white rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Coordinated drawing & response preview</h3>
                <p className="text-xs text-slate-500">{packet.summary}</p>
              </div>
              <button
                type="button"
                disabled={freezing}
                onClick={handleFreezeAndDownloadZip}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                {freezing
                  ? 'Packaging CAD & ZIP...'
                  : scultaReadyCount > 0
                    ? 'Freeze & download ZIP (+Sculta/Physika)'
                    : 'Freeze & download ZIP'}
              </button>
            </div>

            {freezeNotice && (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                {freezeNotice}
              </div>
            )}

            {/* Metrics row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-slate-200 py-3">
              {packet.metrics.map((m) => (
                <div key={m.label}>
                  <div className="text-xs text-slate-500">{m.label}</div>
                  <div className="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            {/* SVG Output */}
            <div
              className="border border-slate-200 rounded-md bg-slate-50 p-2 overflow-hidden"
              dangerouslySetInnerHTML={{ __html: packet.svg }}
            />

            <p className="text-xs text-slate-500">{packet.caveat}</p>

            {/* Individual file downloads */}
            <div className="pt-2 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-700 mb-2">Individual draft artifacts</div>
              <div className="flex flex-wrap gap-2">
                {packet.files.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => triggerDownload(f.name, f.data, f.mime)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-slate-200 bg-slate-50 text-slate-800 rounded-md hover:bg-white hover:border-slate-400 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Multimodal Google AI Studio Concept Image Screening */}
          <div className="border border-slate-200 bg-white rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Visual concept screening (Google AI Studio)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Replaces private OpenRouter vision checks. Qualitative feature screening only—images never override brief dimensions.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-slate-50 text-slate-800 rounded-md hover:bg-white cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5" />
                Choose PNG / JPEG / WebP
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                disabled={!uploadedPreview || inspecting}
                onClick={handleInspectConcept}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {inspecting ? 'Inspecting...' : 'Inspect concept image'}
              </button>
            </div>

            {inspectError && (
              <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {inspectError}
              </div>
            )}

            {uploadedPreview && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <img
                  src={uploadedPreview}
                  alt="Uploaded concept reference"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-48 object-contain border border-slate-200 rounded-md bg-slate-50"
                />
                {inspectionResult ? (
                  <div className="space-y-2 text-xs">
                    <div className="font-mono text-blue-800">
                      Model: {inspectionResult.model} · Unobstructed:{' '}
                      {inspectionResult.unobstructed ? 'Yes' : 'Needs review'}
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-y border-slate-200 py-2">
                      <div>
                        <span className="text-slate-500">Observed class</span>
                        <div className="font-semibold text-slate-900">{inspectionResult.shape}</div>
                      </div>
                      <div>
                        <span className="text-slate-500">Visible features</span>
                        <div className="font-mono font-semibold text-slate-900">
                          {inspectionResult.visibleFeatureCount} ({inspectionResult.featureStyle})
                        </div>
                      </div>
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {inspectionResult.observations.map((obs, idx) => (
                        <li key={idx}>{obs}</li>
                      ))}
                    </ul>
                    <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                      {inspectionResult.caveat}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Click &ldquo;Inspect concept image&rdquo; to run multimodal screening against your active adapter.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Full-width Sculta Rust WASM CAD Blueprints & Physika Rigid-Body Verification */}
      <ScultaCadPanel workspace={workspace} onScultaReady={handleScultaReady} />
    </div>
  );
};
