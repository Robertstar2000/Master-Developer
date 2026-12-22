import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import type { KinematicsModel } from '../lib/types';

interface ScultaViewport3DProps {
  glbBase64: string;
  sizeMm: [number, number, number];
  volumeMm3: number;
  materialDensityGcm3: number;
  dropHeightMm: number;
  tiltDeg: number;
  restitution: number;
  kinematics?: KinematicsModel | null;
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export const ScultaViewport3D: React.FC<ScultaViewport3DProps> = ({
  glbBase64,
  sizeMm,
  volumeMm3,
  materialDensityGcm3,
  dropHeightMm,
  tiltDeg,
  restitution,
  kinematics = null,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [simState, setSimState] = useState<'idle' | 'running' | 'settled' | 'kinematics'>('idle');
  const [kinPlaying, setKinPlaying] = useState(false);
  const [kinPhase, setKinPhase] = useState(0.5); // 0..1 across primary joint travel
  const [loadError, setLoadError] = useState<string | null>(null);

  const primaryJoint =
    kinematics?.joints.find((j) => j.type !== 'fixed') ?? kinematics?.joints[0] ?? null;

  const apiRef = useRef<{
    setCameraView: (preset: 'iso' | 'top' | 'front' | 'right') => void;
    triggerDrop: () => void;
    toggleKinematics: () => void;
    setKinematicsPhase: (t: number) => void;
    resetPose: () => void;
    loadGlb: (b64: string) => void;
  } | null>(null);

  const physicsParamsRef = useRef({ dropHeightMm, tiltDeg, restitution });
  physicsParamsRef.current = { dropHeightMm, tiltDeg, restitution };

  const kinematicsRef = useRef<KinematicsModel | null>(kinematics);
  kinematicsRef.current = kinematics;

  // Derived deterministic rigid-body screening metrics
  const massGrams = (volumeMm3 / 1000) * materialDensityGcm3;
  const massKg = massGrams / 1000;
  const dropM = Math.max(0.01, dropHeightMm / 1000);
  const impactVelocityMs = Math.sqrt(2 * 9.81 * dropM);
  const impactEnergyJ = massKg * 9.81 * dropM;
  const minFootprintMm = Math.max(1, Math.min(sizeMm[0], sizeMm[1]));
  const cgHeightMm = Math.max(1, sizeMm[2] / 2);
  const staticTipAngleDeg =
    Math.round(((Math.atan2(minFootprintMm / 2, cgHeightMm) * 180) / Math.PI) * 10) / 10;

  const liveJointValue = primaryJoint
    ? Math.round(
        (primaryJoint.minLimit + (primaryJoint.maxLimit - primaryJoint.minLimit) * kinPhase) * 10
      ) / 10
    : 0;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);
    scene.fog = new THREE.Fog(0xf1f5f9, 1.5, 6);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.002, 40);
    camera.position.set(0.24, 0.18, 0.24);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-point warm/cool CAD lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.8);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 1.4);
    key.position.set(0.6, 0.9, 0.5);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.05;
    key.shadow.camera.far = 4;
    key.shadow.camera.left = -0.35;
    key.shadow.camera.right = 0.35;
    key.shadow.camera.top = 0.35;
    key.shadow.camera.bottom = -0.35;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.015;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rim.position.set(-0.5, 0.4, -0.6);
    scene.add(rim);

    // Ground test bench + grid
    const floorGeo = new THREE.PlaneGeometry(3, 3);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(1.2, 24, 0x94a3b8, 0xcbd5e1);
    grid.position.y = 0.0005;
    scene.add(grid);

    // Kinematic joint axis reference indicator (visible when kinematics model active)
    const axisGeo = new THREE.CylinderGeometry(0.0012, 0.0012, 0.16, 12);
    const axisMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
    const axisIndicator = new THREE.Mesh(axisGeo, axisMat);
    axisIndicator.visible = false;
    scene.add(axisIndicator);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.04;
    controls.maxDistance = 3.0;
    controls.target.set(0, 0.03, 0);

    const modelPivot = new THREE.Group();
    scene.add(modelPivot);

    const loader = new GLTFLoader();
    let currentSceneRoot: THREE.Object3D | null = null;
    let movingSubMeshes: Array<{ mesh: THREE.Object3D; basePos: THREE.Vector3; baseRot: THREE.Euler }> = [];
    let modelHalfHeight = 0.02;
    let modelRadius = 0.08;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const phys = {
      active: false,
      y: 0,
      vy: 0,
      rx: 0,
      vrx: 0,
      rz: 0,
      vrz: 0,
      lastTime: 0,
    };

    const kin = {
      playing: false,
      phase: 0.5,
      elapsed: 0,
      lastTime: 0,
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function applyKinematicPose(t01: number) {
      const km = kinematicsRef.current;
      const joint = km?.joints.find((j) => j.type !== 'fixed') ?? km?.joints[0] ?? null;
      const secondaryJoint = km?.joints.filter((j) => j.type !== 'fixed')[1] ?? null;

      // Reset pivot & sub-meshes to nominal pose first
      modelPivot.position.set(0, 0, 0);
      modelPivot.rotation.set(0, 0, 0);
      for (const item of movingSubMeshes) {
        item.mesh.position.copy(item.basePos);
        item.mesh.rotation.copy(item.baseRot);
      }

      if (!km || !joint) {
        axisIndicator.visible = false;
        return;
      }

      const val = joint.minLimit + (joint.maxLimit - joint.minLimit) * t01;
      const normSigned = (t01 - 0.5) * 2; // -1..1

      // Show axis indicator aligned with active joint axis
      axisIndicator.visible = true;
      axisIndicator.position.set(0, modelHalfHeight, 0);
      if (joint.axis === 'x') axisIndicator.rotation.set(0, 0, Math.PI / 2);
      else if (joint.axis === 'z') axisIndicator.rotation.set(Math.PI / 2, 0, 0);
      else axisIndicator.rotation.set(0, 0, 0);

      // Articulate moving sub-links if multi-part assembly exists; otherwise articulate the whole assembly cleanly
      const targets =
        movingSubMeshes.length >= 2 ? movingSubMeshes.slice(1) : null;

      const applyJointToObj = (
        obj: THREE.Object3D,
        basePos: THREE.Vector3 | null,
        baseRot: THREE.Euler | null,
        j: typeof joint,
        v: number
      ) => {
        if (j.type === 'prismatic') {
          const offsetM = Math.max(-0.18, Math.min(0.18, v / 1000));
          const px = (basePos?.x ?? 0) + (j.axis === 'x' ? offsetM : 0);
          const py = (basePos?.y ?? 0) + (j.axis === 'y' ? Math.max(0, offsetM) : 0);
          const pz = (basePos?.z ?? 0) + (j.axis === 'z' ? offsetM : 0);
          obj.position.set(px, py, pz);
        } else {
          const rad = THREE.MathUtils.degToRad(v);
          const rx = (baseRot?.x ?? 0) + (j.axis === 'x' ? rad : 0);
          const ry = (baseRot?.y ?? 0) + (j.axis === 'y' || j.axis === 'z' ? rad : 0);
          const rz = (baseRot?.z ?? 0) + (j.axis === 'z' ? rad * 0.35 : 0);
          obj.rotation.set(rx, ry, rz);
        }
      };

      if (targets) {
        targets.forEach((entry, idx) => {
          const activeJ = idx > 0 && secondaryJoint ? secondaryJoint : joint;
          const activeVal =
            idx > 0 && secondaryJoint
              ? secondaryJoint.minLimit +
                (secondaryJoint.maxLimit - secondaryJoint.minLimit) *
                  (0.5 + 0.5 * Math.sin(normSigned * Math.PI))
              : val;
          applyJointToObj(entry.mesh, entry.basePos, entry.baseRot, activeJ, activeVal);
        });
      } else {
        applyJointToObj(modelPivot, null, null, joint, val);
        if (secondaryJoint && secondaryJoint.type === 'revolute') {
          const sVal =
            secondaryJoint.minLimit +
            (secondaryJoint.maxLimit - secondaryJoint.minLimit) *
              (0.5 + 0.5 * Math.sin(normSigned * Math.PI * 0.5));
          modelPivot.rotation.x += THREE.MathUtils.degToRad(sVal) * 0.45;
        }
      }
    }

    function stepPhysics(nowMs: number) {
      if (kin.playing) {
        const dt = Math.min(0.05, Math.max(0.004, (nowMs - kin.lastTime) / 1000));
        kin.lastTime = nowMs;
        const period = Math.max(1.2, kinematicsRef.current?.cyclePeriodSec || 3.5);
        kin.elapsed += dt;
        const phase = 0.5 + 0.5 * Math.sin((kin.elapsed / period) * Math.PI * 2);
        kin.phase = phase;
        applyKinematicPose(phase);
        setKinPhase(Math.round(phase * 100) / 100);
        return;
      }

      if (!phys.active) return;
      const dt = Math.min(0.04, Math.max(0.004, (nowMs - phys.lastTime) / 1000));
      phys.lastTime = nowMs;

      phys.vy -= 9.81 * dt;
      phys.y += phys.vy * dt;
      phys.rx += phys.vrx * dt;
      phys.rz += phys.vrz * dt;

      const minY =
        Math.abs(Math.sin(phys.rx)) * modelRadius * 0.35 +
        Math.abs(Math.sin(phys.rz)) * modelRadius * 0.35;
      if (phys.y <= minY) {
        phys.y = minY;
        const e = Math.min(0.85, Math.max(0.05, physicsParamsRef.current.restitution));
        if (Math.abs(phys.vy) > 0.14) {
          phys.vy = -phys.vy * e;
          phys.vrx = (phys.vrx - phys.rx * 8) * 0.55;
          phys.vrz = (phys.vrz - phys.rz * 8) * 0.55;
        } else {
          phys.vy = 0;
          phys.rx *= Math.exp(-8 * dt);
          phys.rz *= Math.exp(-8 * dt);
          phys.vrx *= Math.exp(-10 * dt);
          phys.vrz *= Math.exp(-10 * dt);
          if (Math.abs(phys.rx) < 0.004 && Math.abs(phys.rz) < 0.004) {
            phys.rx = 0;
            phys.rz = 0;
            phys.y = 0;
            phys.active = false;
            setSimState('settled');
          }
        }
      }

      modelPivot.position.y = phys.y;
      modelPivot.rotation.set(phys.rx, 0, phys.rz);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((nowMs) => {
        if (disposed) return;
        renderDirty = false;
        stepPhysics(nowMs);
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || phys.active || kin.playing)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    function setCameraView(preset: 'iso' | 'top' | 'front' | 'right') {
      const dist = Math.max(0.14, modelRadius * 3.1);
      const targetY = Math.max(0.015, modelHalfHeight);
      controls.target.set(0, targetY, 0);
      if (preset === 'iso') {
        camera.position.set(dist * 0.72, targetY + dist * 0.55, dist * 0.72);
      } else if (preset === 'top') {
        camera.position.set(0, targetY + dist * 1.15, 0.001);
      } else if (preset === 'front') {
        camera.position.set(0, targetY + dist * 0.08, dist * 1.15);
      } else {
        camera.position.set(dist * 1.15, targetY + dist * 0.08, 0);
      }
      controls.update();
      requestRender();
    }

    function disposeCurrentModel() {
      if (!currentSceneRoot) return;
      modelPivot.remove(currentSceneRoot);
      currentSceneRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      currentSceneRoot = null;
      movingSubMeshes = [];
    }

    function loadGlb(b64: string) {
      if (!b64) return;
      setLoadError(null);
      try {
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        loader.parse(
          bytes.buffer,
          '',
          (gltf) => {
            if (disposed) return;
            disposeCurrentModel();
            const root = gltf.scene;
            const foundMeshes: Array<{
              mesh: THREE.Object3D;
              basePos: THREE.Vector3;
              baseRot: THREE.Euler;
            }> = [];
            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                m.castShadow = !isSoftwareGl;
                m.receiveShadow = true;
                foundMeshes.push({
                  mesh: m,
                  basePos: m.position.clone(),
                  baseRot: m.rotation.clone(),
                });
              }
            });
            _box.setFromObject(root);
            _box.getSize(_size);
            _box.getCenter(_center);

            root.position.set(-_center.x, -_box.min.y, -_center.z);
            modelHalfHeight = Math.max(0.01, _size.y / 2);
            modelRadius = Math.max(0.03, Math.hypot(_size.x, _size.y, _size.z) * 0.55);

            modelPivot.position.set(0, 0, 0);
            modelPivot.rotation.set(0, 0, 0);
            modelPivot.add(root);
            currentSceneRoot = root;
            movingSubMeshes = foundMeshes;
            phys.active = false;
            kin.playing = false;
            setKinPlaying(false);
            axisIndicator.visible = Boolean(kinematicsRef.current);
            setSimState('idle');
            setCameraView('iso');
          },
          (err) => {
            setLoadError(err instanceof Error ? err.message : 'Failed to parse GLB geometry.');
          }
        );
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Invalid GLB payload.');
      }
    }

    function triggerDrop() {
      kin.playing = false;
      setKinPlaying(false);
      axisIndicator.visible = false;
      for (const item of movingSubMeshes) {
        item.mesh.position.copy(item.basePos);
        item.mesh.rotation.copy(item.baseRot);
      }
      const dropMeters = Math.min(0.45, Math.max(0.03, physicsParamsRef.current.dropHeightMm / 1000));
      const tiltRad = THREE.MathUtils.degToRad(physicsParamsRef.current.tiltDeg);
      phys.y = dropMeters;
      phys.vy = 0;
      phys.rx = tiltRad;
      phys.rz = tiltRad * 0.45;
      phys.vrx = 0.6;
      phys.vrz = -0.35;
      phys.lastTime = performance.now();
      phys.active = true;
      setSimState('running');
      requestRender();
    }

    function toggleKinematics() {
      phys.active = false;
      kin.playing = !kin.playing;
      setKinPlaying(kin.playing);
      if (kin.playing) {
        kin.lastTime = performance.now();
        setSimState('kinematics');
        requestRender();
      } else {
        setSimState('idle');
      }
    }

    function setKinematicsPhase(t: number) {
      phys.active = false;
      kin.playing = false;
      setKinPlaying(false);
      kin.phase = t;
      setKinPhase(t);
      applyKinematicPose(t);
      setSimState('kinematics');
      requestRender();
    }

    function resetPose() {
      phys.active = false;
      kin.playing = false;
      setKinPlaying(false);
      setKinPhase(0.5);
      phys.y = 0;
      phys.vy = 0;
      phys.rx = 0;
      phys.rz = 0;
      modelPivot.position.set(0, 0, 0);
      modelPivot.rotation.set(0, 0, 0);
      for (const item of movingSubMeshes) {
        item.mesh.position.copy(item.basePos);
        item.mesh.rotation.copy(item.baseRot);
      }
      axisIndicator.visible = false;
      setSimState('idle');
      setCameraView('iso');
    }

    apiRef.current = {
      setCameraView,
      triggerDrop,
      toggleKinematics,
      setKinematicsPhase,
      resetPose,
      loadGlb,
    };
    if (glbBase64) loadGlb(glbBase64);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeCurrentModel();
      floorGeo.dispose();
      floorMat.dispose();
      axisGeo.dispose();
      axisMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (glbBase64) {
      apiRef.current?.loadGlb(glbBase64);
    }
  }, [glbBase64]);

  return (
    <div className="space-y-3">
      <div className="relative w-full h-[380px] border border-slate-200 rounded-md overflow-hidden bg-slate-100">
        <div ref={mountRef} className="w-full h-full" />

        {loadError && (
          <div className="absolute top-3 left-3 right-3 bg-red-50 border border-red-200 text-red-800 text-xs px-3 py-2 rounded">
            {loadError}
          </div>
        )}

        {/* Collapsible bottom dock (solid surface, zero backdrop-filter over WebGL) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 z-10 max-w-[94%]">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium bg-white border border-slate-300 text-slate-700 rounded shadow-xs hover:bg-slate-50 cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            {dockOpen ? 'Hide controls' : 'Show controls'}
          </button>

          {dockOpen && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-md shadow-xs">
              {(['iso', 'top', 'front', 'right'] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => apiRef.current?.setCameraView(view)}
                  className="px-2 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer capitalize whitespace-nowrap"
                >
                  {view}
                </button>
              ))}
              <span className="w-px h-4 bg-slate-200 mx-0.5" aria-hidden="true" />
              {primaryJoint && (
                <button
                  type="button"
                  onClick={() => apiRef.current?.toggleKinematics()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                >
                  {kinPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {kinPlaying ? 'Pause kinematics' : `Play ${primaryJoint.id} kinematics`}
                </button>
              )}
              <button
                type="button"
                onClick={() => apiRef.current?.triggerDrop()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3" />
                Drop test ({dropHeightMm} mm)
              </button>
              <button
                type="button"
                onClick={() => apiRef.current?.resetPose()}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive joint travel scrubber when Kinematics model is loaded */}
      {primaryJoint && (
        <div className="border border-blue-200 bg-blue-50/40 rounded-md px-3.5 py-2.5 flex flex-wrap items-center gap-4 text-xs">
          <div className="font-medium text-slate-900 whitespace-nowrap">
            {primaryJoint.id}: {primaryJoint.name} ({primaryJoint.type}, {primaryJoint.axis.toUpperCase()}-axis)
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={kinPhase}
            onChange={(e) => apiRef.current?.setKinematicsPhase(Number(e.target.value))}
            className="flex-1 min-w-[140px] accent-blue-700 cursor-pointer"
          />
          <div className="font-mono tabular-nums text-blue-900 font-semibold whitespace-nowrap">
            {liveJointValue} {primaryJoint.unit} ({primaryJoint.minLimit}..{primaryJoint.maxLimit} {primaryJoint.unit})
          </div>
        </div>
      )}

      {/* Rigid-body & Physika stability screening readout */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-slate-200 rounded-md p-3 bg-slate-50 text-xs">
        <div>
          <div className="text-slate-500">Solid mass ({materialDensityGcm3} g/cm³)</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {massGrams.toFixed(1)} g
          </div>
        </div>
        <div>
          <div className="text-slate-500">Drop impact velocity</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {impactVelocityMs.toFixed(2)} m/s
          </div>
        </div>
        <div>
          <div className="text-slate-500">Impact kinetic energy</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {(impactEnergyJ * 1000).toFixed(1)} mJ
          </div>
        </div>
        <div>
          <div className="text-slate-500">Static tip-over / State</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
            {staticTipAngleDeg}° ({simState})
          </div>
        </div>
      </div>
    </div>
  );
};
