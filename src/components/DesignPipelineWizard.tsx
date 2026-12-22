import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  EditableRequirementDraft,
  KinematicsModel,
  StatementOfWork,
  WorkflowMode,
  WorkspaceState,
} from '../lib/types';
import { triggerDownload } from '../lib/adapters';
import {
  runAiGenerateConceptImage,
  runAiGenerateRequirements,
  runAiGenerateSow,
  runPhysikaKinematics,
  runScultaFromConcept,
} from '../lib/aiStudioClient';
import {
  evaluateSculta,
  fetchScultaExportBytes,
  type ScultaEvalResponse,
} from '../lib/scultaClient';
import { ScultaViewport3D } from './ScultaViewport3D';

interface DesignPipelineWizardProps {
  workspace: WorkspaceState;
  onUpdateWorkspace: (updater: (ws: WorkspaceState) => WorkspaceState) => void;
  onOpenEngineering: () => void;
}

const STARTER_DESIGNS = [
  {
    label: '2-DOF Camera Pan-Tilt Mount',
    prompt:
      'Design a compact desktop 2-DOF pan-tilt gimbal mount for a 120 g optical sensor module. Needs 360-degree base yaw rotation and ±45-degree tilt cradle, 6061 aluminum bracketry, M4 mounting pattern, and clear cable routing.',
  },
  {
    label: '4-Bar Parallel Bench Gripper',
    prompt:
      'Design a parallel-jaw desktop robotic bench gripper with 40 mm opening stroke using twin 4-bar linkage arms driven by a central linear slider carriage. Envelope under 140 x 90 x 45 mm, anodized aluminum links with 4 mm pivot pins.',
  },
  {
    label: 'Hinged Field Telemetry Housing',
    prompt:
      'Design a rugged two-piece hinged desktop telemetry enclosure (110 x 80 x 42 mm) with a 110-degree rear hinge lid, latch lip, 4 corner mounting ears, and side circular cable gland bore.',
  },
  {
    label: 'Slotted Optical Rail Carriage',
    prompt:
      'Design a precision sliding linear carriage block for an optical bench rail with 60 mm linear travel, dovetail/slot guide groove, locking thumbscrew bore, and M6 mounting array.',
  },
];

const STEPS: Array<{ num: 1 | 2 | 3 | 4 | 5; label: string; sub: string }> = [
  { num: 1, label: '1. Design Goal', sub: 'Enter what to design' },
  { num: 2, label: '2. Statement of Work', sub: 'Review & edit SOW' },
  { num: 3, label: '3. Requirements', sub: 'Edit or switch to YOLO' },
  { num: 4, label: '4. Concept Image', sub: 'Native Gemini image' },
  { num: 5, label: '5. CAD & Kinematics', sub: 'Sculta + Physika' },
];

export const DesignPipelineWizard: React.FC<DesignPipelineWizardProps> = ({
  workspace,
  onUpdateWorkspace,
  onOpenEngineering,
}) => {
  const saved = workspace.designPipeline;
  const workflowMode: WorkflowMode = workspace.brief.mode;

  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4 | 5>(saved?.activeStep ?? 1);
  const [promptText, setPromptText] = useState<string>(saved?.userPrompt ?? '');
  const [sow, setSow] = useState<StatementOfWork | null>(saved?.sow ?? null);
  const [reqDrafts, setReqDrafts] = useState<EditableRequirementDraft[]>(
    saved?.requirementsDraft ?? []
  );
  const [conceptImage, setConceptImage] = useState(saved?.conceptImage ?? null);
  const [imageRefinement, setImageRefinement] = useState('');
  const [scultaCode, setScultaCode] = useState<string>(saved?.scultaCode ?? '');
  const [scultaRationale, setScultaRationale] = useState<string>(saved?.scultaRationale ?? '');
  const [scultaEval, setScultaEval] = useState<ScultaEvalResponse | null>(null);
  const [kinematics, setKinematics] = useState<KinematicsModel | null>(saved?.kinematics ?? null);

  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outputTab, setOutputTab] = useState<'blueprint' | 'kinematics' | 'render' | 'concept'>(
    'blueprint'
  );
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);

  // Sync if user loads a different workspace preset
  useEffect(() => {
    const p = workspace.designPipeline;
    setActiveStep(p?.activeStep ?? 1);
    setPromptText(p?.userPrompt ?? '');
    setSow(p?.sow ?? null);
    setReqDrafts(p?.requirementsDraft ?? []);
    setConceptImage(p?.conceptImage ?? null);
    setScultaCode(p?.scultaCode ?? '');
    setScultaRationale(p?.scultaRationale ?? '');
    setKinematics(p?.kinematics ?? null);
    setScultaEval(null);
  }, [workspace.id]);

  // Re-evaluate saved Sculta code automatically if returning to Step 5 after reload
  useEffect(() => {
    if (activeStep === 5 && scultaCode && !scultaEval && !busyLabel) {
      let cancelled = false;
      void evaluateSculta({ code: scultaCode, unit: 'mm', strict: false, view: 'quad', pngSize: 640 })
        .then((res) => {
          if (!cancelled) setScultaEval(res);
        })
        .catch(() => {
          // ignore silent restore failures
        });
      return () => {
        cancelled = true;
      };
    }
  }, [activeStep, scultaCode, scultaEval, busyLabel]);

  const persistPipeline = (
    patch: Partial<NonNullable<WorkspaceState['designPipeline']>>,
    extraUpdater?: (ws: WorkspaceState) => Partial<WorkspaceState>
  ) => {
    onUpdateWorkspace((ws) => {
      const current = ws.designPipeline ?? {
        userPrompt: promptText,
        activeStep,
        sow,
        sowApproved: false,
        requirementsDraft: reqDrafts,
        requirementsApproved: false,
        conceptImage,
        scultaCode,
        scultaRationale,
        kinematics,
      };
      const nextPipeline = { ...current, ...patch };
      const extra = extraUpdater ? extraUpdater(ws) : {};
      return {
        ...ws,
        ...extra,
        designPipeline: nextPipeline,
      };
    });
  };

  const setMode = (nextMode: WorkflowMode) => {
    onUpdateWorkspace((ws) => ({
      ...ws,
      brief: { ...ws.brief, mode: nextMode },
    }));
  };

  // Commit reviewed SOW into the active workspace Brief
  const commitSowToBrief = (currentSow: StatementOfWork, nextStep: 2 | 3 | 4 | 5) => {
    const now = new Date().toISOString();
    persistPipeline(
      { sow: currentSow, sowApproved: true, activeStep: nextStep },
      (ws) => ({
        brief: {
          ...ws.brief,
          title: currentSow.title,
          goal: currentSow.objective,
          constraints: currentSow.constraints,
          acceptance: currentSow.acceptanceCriteria,
          adapter: currentSow.recommendedAdapter,
          rev: ws.brief.rev + 1,
          updatedAt: now,
        },
        stages: ws.stages.map((s) =>
          s.id === 'brief'
            ? {
                ...s,
                status: 'approved',
                body: `${currentSow.objective} · Deliverables: ${currentSow.scopeDeliverables.join(', ')}`,
                briefRev: ws.brief.rev + 1,
                updatedAt: now,
              }
            : s
        ),
      })
    );
  };

  // Commit reviewed/edited Requirements into workspace.requirements
  const commitRequirementsToWorkspace = (
    reqs: EditableRequirementDraft[],
    nextStep: 3 | 4 | 5
  ) => {
    const now = new Date().toISOString();
    persistPipeline(
      { requirementsDraft: reqs, requirementsApproved: true, activeStep: nextStep },
      (ws) => ({
        requirements: reqs.map((r, idx) => ({
          id: r.id || `REQ-${String(idx + 1).padStart(2, '0')}`,
          rev: 1,
          title: r.title,
          body: r.body,
          source: `Reviewed SOW rev ${ws.brief.rev} (${r.category} / ${r.verificationMethod})`,
          priority: r.priority,
          authority: 'brief' as const,
          createdAt: now,
        })),
        stages: ws.stages.map((s) =>
          s.id === 'research'
            ? {
                ...s,
                status: 'approved',
                body: `${reqs.length} engineering requirements locked from Statement of Work.`,
                briefRev: ws.brief.rev,
                updatedAt: now,
              }
            : s
        ),
      })
    );
  };

  // Helper: Run Step 4 (Native Image) -> Step 5 (Sculta Fast Drawings + Physika Complex Kinematics)
  const runImageAndDualModels = async (
    targetSow: StatementOfWork,
    targetReqs: EditableRequirementDraft[],
    existingImgDataUrl?: string
  ) => {
    let imgObj = conceptImage;
    let imgDataUrl = existingImgDataUrl;

    if (!imgDataUrl) {
      setBusyLabel('Generating native studio concept image (gemini-3.1-flash-lite-image)...');
      const imgRes = await runAiGenerateConceptImage({
        sow: targetSow,
        requirements: targetReqs,
        refinement: imageRefinement.trim() || undefined,
      });
      imgObj = {
        dataUrl: imgRes.dataUrl,
        promptUsed: imgRes.promptUsed,
        model: imgRes.model,
        generatedAt: new Date().toISOString(),
      };
      imgDataUrl = imgRes.dataUrl;
      setConceptImage(imgObj);
      persistPipeline({ conceptImage: imgObj, activeStep: 4 });
    }

    // Step 5A: Fast simpler model (gemini-4-hydrogen + Sculta WASM) converts image -> CAD drawings
    setBusyLabel(
      'Converting concept image into watertight Sculta CAD blueprints (gemini-4-hydrogen + Sculta WASM)...'
    );
    const scultaRes = await runScultaFromConcept({
      sow: targetSow,
      requirements: targetReqs,
      conceptImageDataUrl: imgDataUrl,
    });
    setScultaCode(scultaRes.code);
    setScultaRationale(scultaRes.rationale);
    setScultaEval(scultaRes);

    const firstPart = Object.values(scultaRes.parts ?? {})[0];
    const totalVol = Object.values(scultaRes.parts ?? {}).reduce(
      (acc, p) => acc + (p.volume || 0),
      0
    );

    // Step 5B: More complex physics model (gemini-4-neon + Physika) develops kinematics
    setBusyLabel(
      'Synthesizing articulated kinematics & Physika rigid-body model (gemini-4-neon)...'
    );
    const kinRes = await runPhysikaKinematics({
      sow: targetSow,
      requirements: targetReqs,
      conceptImageDataUrl: imgDataUrl,
      scultaCode: scultaRes.code,
      partDimsMm: firstPart?.size,
      volumeMm3: totalVol,
    });
    setKinematics(kinRes);
    setActiveStep(5);
    setOutputTab('blueprint');

    const now = new Date().toISOString();
    persistPipeline(
      {
        conceptImage: imgObj,
        scultaCode: scultaRes.code,
        scultaRationale: scultaRes.rationale,
        kinematics: kinRes,
        activeStep: 5,
      },
      (ws) => ({
        stages: ws.stages.map((s) => {
          if (s.id === 'develop') {
            return {
              ...s,
              status: 'draft',
              body: `Native concept render converted to Sculta CAD (${Object.keys(scultaRes.parts).length} part(s)) and ${kinRes.dof}-DOF ${kinRes.mechanismType} kinematics.`,
              briefRev: ws.brief.rev,
              updatedAt: now,
            };
          }
          if (s.id === 'engineer') {
            return {
              ...s,
              status: 'draft',
              body: `Sculta WASM blueprint & STEP/STL/GLB + Physika kinematics (${kinRes.joints.length} joints) synthesized.`,
              briefRev: ws.brief.rev,
              updatedAt: now,
            };
          }
          return s;
        }),
      })
    );
  };

  // Step 1 action: Generate SOW (or run full YOLO pipeline end-to-end!)
  const handleStartFromPrompt = async (runYoloNow: boolean) => {
    if (!promptText.trim()) {
      setErrorMsg('Enter a description of what you need to design first.');
      return;
    }
    setErrorMsg(null);
    if (runYoloNow) setMode('yolo');

    try {
      setBusyLabel('Drafting clear Statement of Work (gemini-4-hydrogen)...');
      const generatedSow = await runAiGenerateSow({ prompt: promptText.trim() });
      setSow(generatedSow);
      persistPipeline({
        userPrompt: promptText.trim(),
        sow: generatedSow,
        sowApproved: false,
        activeStep: 2,
      });

      if (!runYoloNow) {
        setActiveStep(2);
        return;
      }

      // YOLO path: commit SOW -> generate requirements -> commit -> image -> Sculta CAD -> Physika kinematics
      commitSowToBrief(generatedSow, 3);
      setActiveStep(3);

      setBusyLabel('Generating testable engineering requirements (YOLO mode)...');
      const reqRes = await runAiGenerateRequirements({ sow: generatedSow });
      setReqDrafts(reqRes.requirements);
      commitRequirementsToWorkspace(reqRes.requirements, 4);
      setActiveStep(4);

      await runImageAndDualModels(generatedSow, reqRes.requirements);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Design pipeline step failed.');
    } finally {
      setBusyLabel(null);
    }
  };

  // Step 2 action: Approve SOW -> Generate Requirements (optionally continuing in YOLO)
  const handleApproveSow = async (switchToYolo: boolean) => {
    if (!sow) return;
    setErrorMsg(null);
    if (switchToYolo) setMode('yolo');
    try {
      commitSowToBrief(sow, 3);
      setBusyLabel('Generating engineering requirements from your reviewed SOW...');
      const reqRes = await runAiGenerateRequirements({ sow });
      setReqDrafts(reqRes.requirements);
      persistPipeline({
        sow,
        sowApproved: true,
        requirementsDraft: reqRes.requirements,
        requirementsApproved: switchToYolo,
        activeStep: 3,
      });
      setActiveStep(3);

      if (switchToYolo) {
        commitRequirementsToWorkspace(reqRes.requirements, 4);
        setActiveStep(4);
        await runImageAndDualModels(sow, reqRes.requirements);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate requirements.');
    } finally {
      setBusyLabel(null);
    }
  };

  // Step 3 action: Approve Requirements -> Generate Concept Image (Guided) OR Switch to YOLO for Steps 4+5
  const handleApproveRequirements = async (switchToYolo: boolean) => {
    if (!sow) return;
    setErrorMsg(null);
    if (switchToYolo) setMode('yolo');
    try {
      commitRequirementsToWorkspace(reqDrafts, 4);
      setActiveStep(4);

      if (switchToYolo) {
        await runImageAndDualModels(sow, reqDrafts);
      } else {
        setBusyLabel('Generating native studio concept image (gemini-3.1-flash-lite-image)...');
        const imgRes = await runAiGenerateConceptImage({
          sow,
          requirements: reqDrafts,
          refinement: imageRefinement.trim() || undefined,
        });
        const imgObj = {
          dataUrl: imgRes.dataUrl,
          promptUsed: imgRes.promptUsed,
          model: imgRes.model,
          generatedAt: new Date().toISOString(),
        };
        setConceptImage(imgObj);
        persistPipeline({ conceptImage: imgObj, activeStep: 4 });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Concept image generation failed.');
    } finally {
      setBusyLabel(null);
    }
  };

  // Step 4 actions: Regenerate concept image OR Convert concept image -> Sculta + Physika
  const handleRegenerateConceptImage = async () => {
    if (!sow) return;
    setErrorMsg(null);
    try {
      setBusyLabel('Regenerating native concept image (gemini-3.1-flash-lite-image)...');
      const imgRes = await runAiGenerateConceptImage({
        sow,
        requirements: reqDrafts,
        refinement: imageRefinement.trim() || undefined,
      });
      const imgObj = {
        dataUrl: imgRes.dataUrl,
        promptUsed: imgRes.promptUsed,
        model: imgRes.model,
        generatedAt: new Date().toISOString(),
      };
      setConceptImage(imgObj);
      persistPipeline({ conceptImage: imgObj, activeStep: 4 });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Concept image regeneration failed.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleConvertConceptToCadAndKinematics = async () => {
    if (!sow || !conceptImage) return;
    setErrorMsg(null);
    try {
      await runImageAndDualModels(sow, reqDrafts, conceptImage.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Conversion to CAD & Kinematics failed.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleDownloadCad = async (fmt: 'svg' | 'png' | 'step' | 'stl' | 'glb' | '3mf' | 'sculta' | 'physika') => {
    const slug = (sow?.title || 'design-concept')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'design-part';

    if (fmt === 'sculta') {
      triggerDownload(`${slug}.sculta`, scultaCode, 'text/plain');
      return;
    }
    if (fmt === 'physika' && kinematics) {
      triggerDownload(`${slug}-physika-kinematics.py`, kinematics.physikaScript, 'text/x-python');
      return;
    }
    if (!scultaCode) return;

    setExportingFmt(fmt);
    try {
      const bytes = await fetchScultaExportBytes({
        code: scultaCode,
        unit: 'mm',
        format: fmt as 'svg' | 'png' | 'step' | 'stl' | 'glb' | '3mf',
        view: 'quad',
        pngSize: 1024,
      });
      const mimeMap: Record<string, string> = {
        svg: 'image/svg+xml',
        png: 'image/png',
        step: 'application/step',
        stl: 'model/stl',
        glb: 'model/gltf-binary',
        '3mf': 'model/3mf',
      };
      triggerDownload(
        `${slug}${fmt === 'svg' ? '-blueprint.svg' : `.${fmt}`}`,
        bytes,
        mimeMap[fmt] || 'application/octet-stream'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Export .${fmt} failed.`);
    } finally {
      setExportingFmt(null);
    }
  };

  const partEntries = Object.entries(scultaEval?.parts ?? {});
  const totalVolumeMm3 = partEntries.reduce((sum, [, inv]) => sum + (inv.volume || 0), 0);
  const primarySize: [number, number, number] =
    partEntries.length > 0 ? partEntries[0][1].size : [100, 60, 40];

  return (
    <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
      {/* Top Header + Mode Switcher */}
      <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            Start a new engineering design
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Describe what you need → review/edit the Statement of Work &amp; Requirements → generate a native concept image → convert to fast Sculta CAD drawings and deep Physika kinematics.
          </p>
        </div>

        {/* Always-accessible Human Review vs YOLO switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-md shrink-0">
          <button
            type="button"
            onClick={() => setMode('guided')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
              workflowMode === 'guided'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Human Review &amp; Edit
          </button>
          <button
            type="button"
            onClick={() => setMode('yolo')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
              workflowMode === 'yolo'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            YOLO Auto-Run
          </button>
        </div>
      </div>

      {/* 5-Step Progress Rail */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border-b border-slate-200 bg-white">
        {STEPS.map((st) => {
          const isCurrent = activeStep === st.num;
          const canJump =
            st.num === 1 ||
            (st.num === 2 && Boolean(sow)) ||
            (st.num === 3 && reqDrafts.length > 0) ||
            (st.num === 4 && Boolean(conceptImage)) ||
            (st.num === 5 && Boolean(scultaCode || kinematics));
          const isCompleted =
            (st.num === 1 && Boolean(sow)) ||
            (st.num === 2 && Boolean(saved?.sowApproved)) ||
            (st.num === 3 && Boolean(saved?.requirementsApproved)) ||
            (st.num === 4 && Boolean(conceptImage)) ||
            (st.num === 5 && Boolean(scultaCode && kinematics));

          return (
            <button
              key={st.num}
              type="button"
              disabled={!canJump && !isCurrent}
              onClick={() => canJump && setActiveStep(st.num)}
              className={`px-4 py-3 text-left border-b-2 transition-colors ${
                isCurrent
                  ? 'border-slate-900 bg-slate-50/80'
                  : canJump
                    ? 'border-transparent hover:bg-slate-50 cursor-pointer'
                    : 'border-transparent opacity-50 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-slate-900 truncate">{st.label}</span>
                {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">{st.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Busy / Error Feedback */}
      {busyLabel && (
        <div className="px-6 py-3 bg-blue-50 border-b border-blue-200 flex items-center gap-2.5 text-xs text-blue-900 font-medium">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-blue-700" />
          <span>{busyLabel}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-6 py-3 bg-red-50 border-b border-red-200 flex items-start gap-2 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="p-6">
        {/* STEP 1: ENTER WHAT NEEDS TO BE DESIGNED */}
        {activeStep === 1 && (
          <div className="space-y-4">
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-900">
                What do you need to design?
              </span>
              <textarea
                rows={4}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="Describe the part, mechanism, or assembly you want to build (include intended motion/kinematics, approximate size in mm, material, mounting pattern, or load conditions)..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-700 bg-white"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Try an example:</span>
              {STARTER_DESIGNS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => setPromptText(ex.prompt)}
                  className="px-2.5 py-1 text-xs font-medium border border-slate-200 bg-slate-50 text-slate-700 rounded-md hover:bg-white hover:border-slate-400 cursor-pointer whitespace-nowrap"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <p className="text-xs text-slate-500">
                {workflowMode === 'guided'
                  ? 'Human Review mode: stops after SOW and Requirements so you can inspect and edit before generating images & CAD.'
                  : 'YOLO Auto-Run mode: chains SOW → Requirements → Native Image → Sculta CAD Drawings → Physika Kinematics automatically.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyLabel) || !promptText.trim()}
                  onClick={() => void handleStartFromPrompt(false)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    workflowMode === 'guided'
                      ? 'bg-slate-900 text-white hover:bg-slate-800'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Draft Statement of Work (Review)
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyLabel) || !promptText.trim()}
                  onClick={() => void handleStartFromPrompt(true)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    workflowMode === 'yolo'
                      ? 'bg-blue-700 text-white hover:bg-blue-800'
                      : 'border border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Run Full YOLO Pipeline
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: AI STATEMENT OF WORK — HUMAN REVIEW & EDIT */}
        {activeStep === 2 && sow && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Statement of Work (SOW) — Human Review &amp; Edit
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Edit any field directly before locking the SOW into your workspace brief and generating requirements.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">Drafted by {sow.model}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Project title</span>
                <input
                  type="text"
                  value={sow.title}
                  onChange={(e) => setSow({ ...sow, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Kinematic &amp; motion intent (feeds Physika model)
                </span>
                <input
                  type="text"
                  value={sow.kinematicIntent}
                  onChange={(e) => setSow({ ...sow, kinematicIntent: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Objective &amp; intended use</span>
              <textarea
                rows={2}
                value={sow.objective}
                onChange={(e) => setSow({ ...sow, objective: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Scope &amp; deliverables (one per line)
                </span>
                <textarea
                  rows={4}
                  value={sow.scopeDeliverables.join('\n')}
                  onChange={(e) =>
                    setSow({
                      ...sow,
                      scopeDeliverables: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Controlling constraints</span>
                <textarea
                  rows={4}
                  value={sow.constraints}
                  onChange={(e) => setSow({ ...sow, constraints: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Observable acceptance criteria</span>
                <textarea
                  rows={2}
                  value={sow.acceptanceCriteria}
                  onChange={(e) => setSow({ ...sow, acceptanceCriteria: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Explicit exclusions / out-of-scope</span>
                <textarea
                  rows={2}
                  value={sow.exclusions}
                  onChange={(e) => setSow({ ...sow, exclusions: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setActiveStep(1)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← Edit original prompt
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => void handleApproveSow(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approve SOW &amp; Generate Requirements
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => void handleApproveSow(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Approve SOW &amp; Switch to YOLO
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: AI REQUIREMENTS — HUMAN REVIEW & EDIT OR SWITCH TO YOLO */}
        {activeStep === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Engineering Requirements — Review, Edit, or Switch to YOLO
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Refine requirements below before generating the concept image, or hand off to YOLO to automatically generate the concept render, Sculta blueprints, and Physika kinematics.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setReqDrafts([
                    ...reqDrafts,
                    {
                      id: `REQ-${String(reqDrafts.length + 1).padStart(2, '0')}`,
                      title: 'Custom engineering requirement',
                      body: 'Specify measurable target dimension, clearance, or load limit.',
                      priority: 'must',
                      category: 'geometry',
                      verificationMethod: 'inspection',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add requirement
              </button>
            </div>

            <div className="space-y-2.5">
              {reqDrafts.map((req, idx) => (
                <div
                  key={`${req.id}-${idx}`}
                  className="border border-slate-200 rounded-md p-3.5 bg-slate-50/40 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-600 w-16">
                      {req.id}
                    </span>
                    <input
                      type="text"
                      value={req.title}
                      onChange={(e) => {
                        const next = [...reqDrafts];
                        next[idx] = { ...req, title: e.target.value };
                        setReqDrafts(next);
                      }}
                      className="flex-1 min-w-[200px] px-2.5 py-1 text-xs font-semibold border border-slate-200 bg-white rounded"
                    />
                    <select
                      value={req.priority}
                      onChange={(e) => {
                        const next = [...reqDrafts];
                        next[idx] = { ...req, priority: e.target.value as 'must' | 'should' };
                        setReqDrafts(next);
                      }}
                      className="px-2 py-1 text-xs font-mono border border-slate-200 bg-white rounded"
                    >
                      <option value="must">must</option>
                      <option value="should">should</option>
                    </select>
                    <select
                      value={req.category}
                      onChange={(e) => {
                        const next = [...reqDrafts];
                        next[idx] = {
                          ...req,
                          category: e.target.value as EditableRequirementDraft['category'],
                        };
                        setReqDrafts(next);
                      }}
                      className="px-2 py-1 text-xs font-mono border border-slate-200 bg-white rounded"
                    >
                      <option value="kinematics">kinematics</option>
                      <option value="geometry">geometry</option>
                      <option value="material">material</option>
                      <option value="interface">interface</option>
                      <option value="safety">safety</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setReqDrafts(reqDrafts.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      title="Remove requirement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={req.body}
                    onChange={(e) => {
                      const next = [...reqDrafts];
                      next[idx] = { ...req, body: e.target.value };
                      setReqDrafts(next);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded focus:outline-none focus:border-slate-500"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setActiveStep(2)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← Back to SOW
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyLabel) || reqDrafts.length === 0}
                  onClick={() => void handleApproveRequirements(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Approve &amp; Generate Native Concept Image
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyLabel) || reqDrafts.length === 0}
                  onClick={() => void handleApproveRequirements(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Switch to YOLO (Image → Sculta CAD → Physika)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: NATIVE CONCEPT IMAGE GENERATION -> CONVERT TO SCULTA + PHYSIKA */}
        {activeStep === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Native Concept Image ({conceptImage?.model || 'gemini-3.1-flash-lite-image'})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review or refine the generated visual concept before converting it into Sculta CAD blueprints and Physika kinematics.
                </p>
              </div>
              {conceptImage && (
                <button
                  type="button"
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = conceptImage.dataUrl;
                    a.download = 'concept-render.png';
                    a.click();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  concept-render.png
                </button>
              )}
            </div>

            {conceptImage ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 border border-slate-200 rounded-md overflow-hidden bg-slate-100">
                  <img
                    src={conceptImage.dataUrl}
                    alt={sow?.title || 'Generated engineering concept render'}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[4/3] object-cover"
                  />
                </div>
                <div className="lg:col-span-5 space-y-4">
                  <div className="border border-slate-200 rounded-md p-4 bg-slate-50 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900">Next dual-engine conversion</div>
                    <p className="text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">1. Faster Drawing Model</span> (<span className="font-mono">gemini-4-hydrogen</span> + <span className="font-mono">sculta-3d</span> WASM) converts this concept into watertight CAD solids, 1200×900 dimensioned SVG blueprints, SSAO renders, and STEP/STL/GLB files.
                    </p>
                    <p className="text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">2. Complex Physics Model</span> (<span className="font-mono">gemini-4-neon</span> + <span className="font-mono">voyager-so/physika</span>) formulates articulated joints, DOF travel limits, torque estimates, live 3D kinematics, and Blender 4.5+ bake scripts.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">
                        Optional visual refinement before converting
                      </span>
                      <input
                        type="text"
                        value={imageRefinement}
                        onChange={(e) => setImageRefinement(e.target.value)}
                        placeholder="e.g., show anodized blue yoke arms and heavier mounting flange..."
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleRegenerateConceptImage()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Regenerate concept image
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => void handleConvertConceptToCadAndKinematics()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    Convert to Sculta Drawings &amp; Physika Kinematics
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-56 border border-dashed border-slate-300 rounded-md flex items-center justify-center text-xs text-slate-500">
                Generating native concept image...
              </div>
            )}
          </div>
        )}

        {/* STEP 5: DUAL-MODEL OUTPUT — SCULTA DRAWINGS (FAST) + PHYSIKA KINEMATICS (COMPLEX) */}
        {activeStep === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {sow?.title || workspace.brief.title} — Dual-Model CAD &amp; Kinematics
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Fast drawings via <span className="font-mono">gemini-4-hydrogen</span> + <span className="font-mono">sculta-3d</span> WASM · Articulated kinematics via <span className="font-mono">gemini-4-neon</span> + <span className="font-mono">voyager-so/physika</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenEngineering}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Open Full Engineering Workbench
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Output Sub-Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
              <button
                type="button"
                onClick={() => setOutputTab('blueprint')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  outputTab === 'blueprint' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Sculta Blueprint (SVG)
              </button>
              <button
                type="button"
                onClick={() => setOutputTab('kinematics')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  outputTab === 'kinematics' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                Physika Kinematics &amp; 3D
              </button>
              <button
                type="button"
                onClick={() => setOutputTab('render')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  outputTab === 'render' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Sculta Studio Render (PNG)
              </button>
              {conceptImage && (
                <button
                  type="button"
                  onClick={() => setOutputTab('concept')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    outputTab === 'concept' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Source Concept Image
                </button>
              )}
            </div>

            {outputTab === 'blueprint' && (
              <div className="space-y-3">
                {scultaRationale && (
                  <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5">
                    <span className="font-semibold text-slate-900">Sculta CAD Conversion: </span>
                    {scultaRationale}
                  </div>
                )}
                <div className="border border-slate-200 rounded-md bg-white overflow-hidden">
                  {scultaEval?.svg ? (
                    <div
                      className="w-full overflow-x-auto [&>svg]:w-full [&>svg]:h-auto"
                      dangerouslySetInnerHTML={{ __html: scultaEval.svg }}
                    />
                  ) : (
                    <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                      Evaluating Sculta dimensioned blueprint...
                    </div>
                  )}
                </div>
              </div>
            )}

            {outputTab === 'kinematics' && (
              <div className="space-y-4">
                {scultaEval?.glbBase64 && (
                  <ScultaViewport3D
                    glbBase64={scultaEval.glbBase64}
                    sizeMm={primarySize}
                    volumeMm3={totalVolumeMm3 || 25000}
                    materialDensityGcm3={2.7}
                    dropHeightMm={150}
                    tiltDeg={10}
                    restitution={0.35}
                    kinematics={kinematics}
                  />
                )}

                {kinematics && (
                  <div className="space-y-4 border border-slate-200 rounded-md p-4 bg-slate-50/50">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-slate-200 pb-3">
                      <div>
                        <div className="text-slate-500">Physics Model</div>
                        <div className="font-mono font-semibold text-blue-800 mt-0.5">
                          {kinematics.model}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Mechanism / DOF</div>
                        <div className="font-mono font-semibold text-slate-900 mt-0.5">
                          {kinematics.mechanismType} · {kinematics.dof} DOF
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Peak Joint Torque</div>
                        <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                          {kinematics.estimatedPeakTorqueNm} N·m
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Cycle Period</div>
                        <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                          {kinematics.cyclePeriodSec} s
                        </div>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <div className="font-semibold text-slate-900">Kinematic Chain &amp; Motion Envelope</div>
                      <p className="text-slate-700">{kinematics.chainSummary}</p>
                      <p className="text-slate-600 font-mono">{kinematics.motionEnvelope}</p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-1.5 pr-3 font-medium">Joint</th>
                            <th className="py-1.5 pr-3 font-medium">Type / Axis</th>
                            <th className="py-1.5 pr-3 font-medium">Travel Limits</th>
                            <th className="py-1.5 pr-3 font-medium">Nominal Speed</th>
                            <th className="py-1.5 pr-3 font-medium">Load Est.</th>
                            <th className="py-1.5 font-medium">Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {kinematics.joints.map((j) => (
                            <tr key={j.id} className="border-b border-slate-100">
                              <td className="py-2 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                {j.id} · {j.name}
                              </td>
                              <td className="py-2 pr-3 font-mono text-slate-700 whitespace-nowrap">
                                {j.type} ({j.axis.toUpperCase()})
                              </td>
                              <td className="py-2 pr-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {j.minLimit}..{j.maxLimit} {j.unit}
                              </td>
                              <td className="py-2 pr-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {j.nominalSpeed} {j.unit}/s
                              </td>
                              <td className="py-2 pr-3 font-mono text-slate-700 whitespace-nowrap">
                                {j.estimatedLoad}
                              </td>
                              <td className="py-2 text-slate-600">{j.notes}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                      {kinematics.caveat}
                    </div>
                  </div>
                )}
              </div>
            )}

            {outputTab === 'render' && (
              <div className="border border-slate-200 rounded-md bg-slate-50 p-3 flex justify-center">
                {scultaEval?.pngDataUrl ? (
                  <img
                    src={scultaEval.pngDataUrl}
                    alt="Sculta SSAO multi-view studio render"
                    referrerPolicy="no-referrer"
                    className="max-h-[420px] w-auto object-contain rounded border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                    Rendering Sculta quad studio preview...
                  </div>
                )}
              </div>
            )}

            {outputTab === 'concept' && conceptImage && (
              <div className="border border-slate-200 rounded-md bg-slate-50 p-3 flex justify-center">
                <img
                  src={conceptImage.dataUrl}
                  alt="Source native Gemini concept image"
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-auto object-contain rounded border border-slate-200 bg-white"
                />
              </div>
            )}

            {/* Quick CAD & Physika downloads */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
              {(
                [
                  ['svg', 'Blueprint .SVG'],
                  ['png', 'Quad Render .PNG'],
                  ['step', 'B-Rep .STEP'],
                  ['stl', 'Watertight .STL'],
                  ['glb', '3D Mesh .GLB'],
                  ['3mf', 'Slicer .3MF'],
                  ['sculta', 'Source .SCULTA'],
                  ['physika', 'Physika Kinematics .PY'],
                ] as const
              ).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={exportingFmt === fmt}
                  onClick={() => void handleDownloadCad(fmt)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-slate-200 bg-slate-50 text-slate-800 rounded-md hover:bg-white hover:border-slate-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  {exportingFmt === fmt ? 'Exporting...' : label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
