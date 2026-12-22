import type { BracketInputs, EnclosureInputs, PlateInputs } from './types';
import { parsePlateHoles } from './adapters';

export interface ScultaPartInvariants {
  verts: number;
  edges: number;
  faces: number;
  tris: number;
  watertight: boolean;
  non_manifold_edges: number;
  boundary_edges: number;
  euler: number;
  genus: number;
  consistent_winding: boolean;
  degenerate_faces: number;
  nan_verts: number;
  components: number;
  signed_volume: number;
  volume: number;
  surface_area: number;
  bbox_min: [number, number, number];
  bbox_max: [number, number, number];
  size: [number, number, number];
}

export interface ScultaEvalResponse {
  ok: boolean;
  elapsedMs: number;
  booleanApproximate: boolean;
  warnings: string[];
  parts: Record<string, ScultaPartInvariants>;
  lint: {
    clean: boolean;
    findings: Array<{ severity: string; code: string; part: string; message: string }>;
    contacts: Array<{ a: string; b: string; kind: string; min_distance: number }>;
  };
  features: {
    part: string;
    planesCount: number;
    cylindersCount: number;
    cylinders: Array<{ kind: string; diameter: number; height: number; axis_label: string }>;
    wallThickness: { min: number; median: number; samples: number } | null;
  } | null;
  svg: string;
  pngDataUrl: string;
  glbBase64: string;
  error?: string;
}

export interface ScultaGenerateResponse extends ScultaEvalResponse {
  model: string;
  code: string;
  rationale: string;
  repaired: boolean;
}

export function compilePlateToSculta(input: PlateInputs): string {
  let holes: Array<{ x: number; y: number; d: number }> = [];
  try {
    holes = parsePlateHoles(input.holes);
  } catch {
    holes = [];
  }

  const lines: string[] = [
    `# Design Loop Studio · Fixture Plate (${input.partNo})`,
    `# Material: ${input.material} · Units: mm · Status: DRAFT_NOT_RELEASED`,
    `units("mm")`,
    `plate = box(${input.w}, ${input.h}, ${input.t})`,
    `  | mat("aluminum_6061", color=(0.74, 0.78, 0.83), metallic=0.85, roughness=0.28)`,
  ];

  // Group holes by diameter for clean batched Sculta-Pipe cuts
  const byDiameter = new Map<number, Array<[number, number, number]>>();
  for (const h of holes) {
    // Plate box is centered at origin in Sculta: convert datum lower-left [0..w, 0..h] to [-w/2..w/2, -h/2..h/2]
    const cx = Math.round((h.x - input.w / 2) * 1000) / 1000;
    const cy = Math.round((h.y - input.h / 2) * 1000) / 1000;
    const list = byDiameter.get(h.d) ?? [];
    list.push([cx, cy, 0]);
    byDiameter.set(h.d, list);
  }

  const cutHeight = Math.round((input.t + 4) * 100) / 100;
  for (const [d, coords] of byDiameter.entries()) {
    const r = Math.round((d / 2) * 1000) / 1000;
    const atList = coords.map(([x, y, z]) => `(${x}, ${y}, ${z})`).join(', ');
    lines.push(`  | cut(cyl(${r}, ${cutHeight}, segs=32), at=[${atList}])`);
  }

  if (input.t >= 4) {
    const bev = Math.min(0.8, Math.round(input.t * 0.1 * 100) / 100);
    lines.push(`  | bevel(outer_rim, ${bev})`);
  }

  return lines.join('\n');
}

export function compileBracketToSculta(input: BracketInputs): string {
  const w = input.widthMm;
  const d = input.depthMm;
  const h = input.heightMm;
  const t = input.thicknessMm;
  const sw = input.slotWidthMm;
  const sl = input.slotLengthMm;
  const slotCenterY = Math.round((t / 2 + 2) * 100) / 100;
  const endOffset = Math.max(0, Math.round(((sl - sw) / 2) * 100) / 100);
  const vertY = Math.round((-d / 2 + t / 2) * 100) / 100;
  const vertZ = Math.round((h / 2) * 100) / 100;

  return [
    `# Design Loop Studio · Slotted Angle Bracket (${input.partNo})`,
    `# Material: ${input.material} · Units: mm · Status: DRAFT_NOT_RELEASED`,
    `units("mm")`,
    `_base = box(${w}, ${d}, ${t}, at=(0, 0, ${t / 2}))`,
    `_upright = box(${w}, ${t}, ${h}, at=(0, ${vertY}, ${vertZ}))`,
    `_slot_mid = box(${sw}, ${Math.max(1, sl - sw)}, ${t + 4}, at=(0, ${slotCenterY}, ${t / 2}))`,
    `_slot_a = cyl(${sw / 2}, ${t + 4}, segs=24, at=(0, ${Math.round((slotCenterY - endOffset) * 100) / 100}, ${t / 2}))`,
    `_slot_b = cyl(${sw / 2}, ${t + 4}, segs=24, at=(0, ${Math.round((slotCenterY + endOffset) * 100) / 100}, ${t / 2}))`,
    `bracket = _base`,
    `  | add(_upright)`,
    `  | cut(_slot_mid)`,
    `  | cut(_slot_a)`,
    `  | cut(_slot_b)`,
    `  | cut(cyl(3.2, ${t + 4}, segs=24, axis=y), at=[(${Math.round((-w * 0.25) * 100) / 100}, ${vertY}, ${Math.round(h * 0.65 * 100) / 100}), (${Math.round((w * 0.25) * 100) / 100}, ${vertY}, ${Math.round(h * 0.65 * 100) / 100})])`,
    `  | mat("aluminum_5052", color=(0.68, 0.74, 0.80), metallic=0.82, roughness=0.32)`,
  ].join('\n');
}

export function compileEnclosureToSculta(input: EnclosureInputs): string {
  const w = input.widthMm;
  const d = input.depthMm;
  const h = input.heightMm;
  const wall = input.wallMm;
  const clr = input.clearanceMm;
  const ov = input.lidOverlapMm;

  const lidW = Math.round((w + 2 * (wall + clr)) * 100) / 100;
  const lidD = Math.round((d + 2 * (wall + clr)) * 100) / 100;
  const lidH = Math.round((ov + wall) * 100) / 100;
  const lidOffsetX = Math.round((w + wall * 2 + 16) * 100) / 100;

  return [
    `# Design Loop Studio · Two-Piece Slip-Fit Enclosure (${input.partNo})`,
    `# Material: ${input.material} · Clearance: ${clr} mm/side · Units: mm`,
    `units("mm")`,
    `base = box(${w}, ${d}, ${h}, at=(0, 0, ${h / 2}))`,
    `  | shell(${wall}, open_top=true)`,
    `  | mat("petg_slate", color=(0.24, 0.31, 0.40), metallic=0.05, roughness=0.55)`,
    `lid = box(${lidW}, ${lidD}, ${lidH}, at=(${lidOffsetX}, 0, ${lidH / 2}))`,
    `  | shell(${wall}, open_top=true)`,
    `  | mat("petg_light", color=(0.78, 0.82, 0.86), metallic=0.05, roughness=0.48)`,
  ].join('\n');
}

export const CUSTOM_SCULTA_TEMPLATES: Array<{ id: string; label: string; summary: string; code: string }> = [
  {
    id: 'optical-flange',
    label: 'Bolted Optical Flange',
    summary: 'Beveled mounting flange with central optical bore and 4-bolt pattern',
    code: [
      `# Bolted Optical Mounting Flange (mm)`,
      `units("mm")`,
      `flange = box(90, 60, 10)`,
      `  | bevel(vertical, 6, segs=3)`,
      `  | cut(cyl(16, 16, segs=48))`,
      `  | cut(cyl(3.3, 16, segs=24), at=[(-34, -20, 0), (-34, 20, 0), (34, -20, 0), (34, 20, 0)])`,
      `  | mat("anodized_alu", color=(0.56, 0.68, 0.82), metallic=0.88, roughness=0.26)`,
    ].join('\n'),
  },
  {
    id: 'sensor-housing',
    label: 'Stepped Sensor Housing',
    summary: 'Shelled instrument block with mounting ears and cable gland bore',
    code: [
      `# Stepped Sensor Housing (mm)`,
      `units("mm")`,
      `_ear = box(104, 24, 6, at=(0, 0, 3)) | cut(cyl(3.2, 12, segs=24), at=[(-44, 0, 3), (44, 0, 3)])`,
      `_body = box(72, 48, 28, at=(0, 0, 14)) | shell(3, open_top=true)`,
      `housing = _body | add(_ear)`,
      `  | cut(cyl(6, 20, segs=28, axis=x), at=(36, 0, 15))`,
      `  | mat("machined_steel", color=(0.62, 0.66, 0.71), metallic=0.82, roughness=0.34)`,
    ].join('\n'),
  },
  {
    id: 'spur-gear-hub',
    label: 'Spur Gear + Boss Hub',
    summary: 'Involute spur gear (z=20, m=2) with raised keyed hub and bore',
    code: [
      `# Involute Spur Gear Assembly (mm)`,
      `units("mm")`,
      `gear_part = gear(20, m=2.0, h=10, bore=10)`,
      `  | add(cyl(11, 18, segs=36, at=(0, 0, 4)))`,
      `  | cut(cyl(5, 28, segs=32, at=(0, 0, 4)))`,
      `  | mat("brass_c360", color=(0.82, 0.68, 0.34), metallic=0.90, roughness=0.24)`,
    ].join('\n'),
  },
];

export function buildPhysikaBlenderScript(opts: {
  glbFilename: string;
  partLabel: string;
  massKg: number;
  dropHeightMm: number;
  restitution: number;
  friction: number;
}): string {
  return [
    `# Design Loop Studio · Physika / Blender 4.5+ Rigid-Body Verification Script`,
    `# Engine reference: https://github.com/voyager-so/physika`,
    `# Run headless after exporting this directory:`,
    `#   blender --background --python physika-scene.py -- --out scene.blend`,
    `#   uvx physika bake scene.blend --json`,
    `# Status: DRAFT_NOT_RELEASED · Screening script only; not structural certification.`,
    ``,
    `import bpy`,
    `import os`,
    `import sys`,
    ``,
    `bpy.ops.wm.read_factory_settings(use_empty=True)`,
    `scene = bpy.context.scene`,
    `scene.frame_start = 1`,
    `scene.frame_end = 180`,
    `scene.gravity = (0.0, 0.0, -9.81)`,
    ``,
    `# Import watertight Sculta GLB (${opts.partLabel})`,
    `glb_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "${opts.glbFilename}")`,
    `bpy.ops.import_scene.gltf(filepath=glb_path)`,
    `imported = [obj for obj in scene.objects if obj.type == 'MESH']`,
    ``,
    `# Rigid-body test bench plane`,
    `bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0.0, 0.0, 0.0))`,
    `bench = bpy.context.active_object`,
    `bench.name = "TestBenchFloor"`,
    `bpy.ops.rigidbody.object_add()`,
    `bench.rigid_body.type = 'PASSIVE'`,
    `bench.rigid_body.friction = ${opts.friction.toFixed(2)}`,
    `bench.rigid_body.restitution = ${opts.restitution.toFixed(2)}`,
    ``,
    `# Configure active rigid body from Sculta exact volume * density`,
    `drop_m = ${(opts.dropHeightMm / 1000).toFixed(4)}`,
    `for obj in imported:`,
    `    obj.location.z += drop_m`,
    `    bpy.context.view_layer.objects.active = obj`,
    `    bpy.ops.rigidbody.object_add()`,
    `    obj.rigid_body.type = 'ACTIVE'`,
    `    obj.rigid_body.mass = ${Math.max(0.001, opts.massKg).toFixed(4)}`,
    `    obj.rigid_body.collision_shape = 'CONVEX_HULL'`,
    `    obj.rigid_body.friction = ${opts.friction.toFixed(2)}`,
    `    obj.rigid_body.restitution = ${opts.restitution.toFixed(2)}`,
    ``,
    `out_blend = os.path.join(os.path.dirname(os.path.abspath(__file__)), "physika-drop-test.blend")`,
    `bpy.ops.wm.save_as_mainfile(filepath=out_blend)`,
    `print(f"Saved {out_blend}. Run: uvx physika bake {out_blend} --json")`,
  ].join('\n');
}

export async function evaluateSculta(payload: {
  code: string;
  unit?: 'mm' | 'cm' | 'm' | 'in';
  strict?: boolean;
  view?: 'quad' | 'iso' | 'top' | 'front' | 'right';
  pngSize?: number;
}): Promise<ScultaEvalResponse> {
  const res = await fetch('/api/sculta/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as ScultaEvalResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Sculta evaluation failed (${res.status})`);
  }
  return data;
}

export async function generateScultaWithAi(payload: {
  prompt: string;
  briefTitle: string;
  constraints: string;
  currentCode: string;
  unit?: 'mm' | 'cm' | 'm' | 'in';
}): Promise<ScultaGenerateResponse> {
  const res = await fetch('/api/sculta/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as ScultaGenerateResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Google AI Studio CAD generation failed (${res.status})`);
  }
  return data;
}

export async function fetchScultaExportBytes(payload: {
  code: string;
  unit?: 'mm' | 'cm' | 'm' | 'in';
  format: 'glb' | 'step' | 'stl' | '3mf' | 'obj' | 'svg' | 'png';
  view?: 'quad' | 'iso' | 'top' | 'front' | 'right';
  pngSize?: number;
}): Promise<Uint8Array> {
  const res = await fetch('/api/sculta/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Export failed' }));
    throw new Error(err.error || `Sculta export failed (${res.status})`);
  }
  return new Uint8Array(await res.arrayBuffer());
}
