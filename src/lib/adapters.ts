import type {
  AdapterId,
  AdapterParams,
  BracketInputs,
  DividerInputs,
  EnclosureInputs,
  PlateInputs,
  ProcessInputs,
  RcFilterInputs,
  ThermalInputs,
  WorkspaceState,
} from './types';

export interface GeneratedFile {
  name: string;
  mime: string;
  data: string | Uint8Array;
}

export interface AdapterCheck {
  label: string;
  pass: boolean;
  detail: string;
}

export interface AdapterPacket {
  adapter: AdapterId;
  summary: string;
  svg: string;
  metrics: Array<{ label: string; value: string }>;
  checks: AdapterCheck[];
  files: GeneratedFile[];
  hold: boolean;
  caveat: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function round(n: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export interface ParsedHole {
  x: number;
  y: number;
  d: number;
}

export function parsePlateHoles(raw: string): ParsedHole[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const holes: ParsedHole[] = [];
  for (const line of lines) {
    const parts = line.split(/[,\s;]+/).map(Number);
    if (parts.length < 3 || parts.some((v) => !Number.isFinite(v))) {
      throw new Error(`Invalid hole entry "${line}". Expected "x, y, diameter" in mm.`);
    }
    const [x, y, d] = parts;
    if (d <= 0) throw new Error(`Hole diameter must be positive (got ${d} mm).`);
    holes.push({ x, y, d });
  }
  return holes;
}

// Binary STL box primitive helper (12 outward-oriented triangles)
function boxTriangles(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
): Array<[[number, number, number], [number, number, number], [number, number, number]]> {
  const p = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ] as [number, number, number][];
  return [
    [p[0], p[2], p[1]],
    [p[0], p[3], p[2]], // bottom -z
    [p[4], p[5], p[6]],
    [p[4], p[6], p[7]], // top +z
    [p[0], p[1], p[5]],
    [p[0], p[5], p[4]], // front -y
    [p[2], p[3], p[7]],
    [p[2], p[7], p[6]], // back +y
    [p[1], p[2], p[6]],
    [p[1], p[6], p[5]], // right +x
    [p[3], p[0], p[4]],
    [p[3], p[4], p[7]], // left -x
  ];
}

function buildBinaryStl(
  tris: Array<[[number, number, number], [number, number, number], [number, number, number]]>,
  headerText: string
): Uint8Array {
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const enc = new TextEncoder().encode(headerText.slice(0, 78));
  bytes.set(enc, 0);
  view.setUint32(80, tris.length, true);
  let off = 84;
  for (const [a, b, c] of tris) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    view.setFloat32(off, nx, true);
    view.setFloat32(off + 4, ny, true);
    view.setFloat32(off + 8, nz, true);
    view.setFloat32(off + 12, a[0], true);
    view.setFloat32(off + 16, a[1], true);
    view.setFloat32(off + 20, a[2], true);
    view.setFloat32(off + 24, b[0], true);
    view.setFloat32(off + 28, b[1], true);
    view.setFloat32(off + 32, b[2], true);
    view.setFloat32(off + 36, c[0], true);
    view.setFloat32(off + 40, c[1], true);
    view.setFloat32(off + 44, c[2], true);
    view.setUint16(off + 48, 0, true);
    off += 50;
  }
  return bytes;
}

function makeStepPlaceholder(partNo: string, desc: string, dims: [number, number, number]): string {
  const [x, y, z] = dims;
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('Design Loop Studio deterministic draft: ${desc}'),'2;1');`,
    `FILE_NAME('${partNo}.step','${new Date().toISOString()}',('Design Loop Studio'),('Local Draft'),'','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    `#10=APPLICATION_CONTEXT('automotive design');`,
    `#20=PRODUCT('${partNo}','${partNo}','${desc} (${x}x${y}x${z} mm)',(#10));`,
    `#30=CARTESIAN_POINT('Origin',(0.,0.,0.));`,
    `#31=CARTESIAN_POINT('EnvelopeMax',(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}));`,
    'ENDSEC;',
    'END-ISO-10303-21;',
  ].join('\n');
}

export function buildPlatePacket(input: PlateInputs): AdapterPacket {
  const checks: AdapterCheck[] = [];
  let holes: ParsedHole[] = [];
  try {
    holes = parsePlateHoles(input.holes);
  } catch (err) {
    checks.push({
      label: 'Hole coordinate parsing',
      pass: false,
      detail: err instanceof Error ? err.message : 'Invalid hole table.',
    });
  }

  const dimValid = input.w >= 20 && input.h >= 20 && input.t >= 2 && input.w <= 400 && input.h <= 400;
  checks.push({
    label: 'Plate envelope bounds',
    pass: dimValid,
    detail: dimValid
      ? `${input.w} × ${input.h} × ${input.t} mm within bounded 20–400 mm profile.`
      : 'Dimensions fall outside bounded 20–400 mm plate profile.',
  });

  let minEdge = Infinity;
  let minWeb = Infinity;
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const r = h.d / 2;
    const edge = Math.min(h.x - r, input.w - h.x - r, h.y - r, input.h - h.y - r);
    if (edge < minEdge) minEdge = edge;
    for (let j = i + 1; j < holes.length; j++) {
      const o = holes[j];
      const web = Math.hypot(h.x - o.x, h.y - o.y) - r - o.d / 2;
      if (web < minWeb) minWeb = web;
    }
  }

  const edgeOk = holes.length === 0 || minEdge >= input.web;
  checks.push({
    label: 'Edge margin screening',
    pass: edgeOk,
    detail:
      holes.length === 0
        ? 'No holes specified.'
        : `Minimum edge margin ${round(minEdge, 2)} mm (required ≥ ${input.web} mm).`,
  });

  const webOk = holes.length < 2 || minWeb >= input.web;
  checks.push({
    label: 'Hole-to-hole web screening',
    pass: webOk,
    detail:
      holes.length < 2
        ? 'Single or zero holes; inter-hole web not applicable.'
        : `Minimum web ${round(minWeb, 2)} mm (required ≥ ${input.web} mm).`,
  });

  const holeArea = holes.reduce((acc, h) => acc + Math.PI * (h.d / 2) ** 2, 0);
  const netVolumeMm3 = Math.max(0, (input.w * input.h - holeArea) * input.t);
  const massGramsAl = (netVolumeMm3 / 1000) * 2.7;

  // Third-angle orthographic SVG
  const scale = Math.min(260 / Math.max(input.w, 1), 160 / Math.max(input.h, 1));
  const ox = 70;
  const oy = 56;
  const pw = input.w * scale;
  const ph = input.h * scale;
  const pt = Math.max(8, input.t * scale);

  const holeSvg = holes
    .map((h, idx) => {
      const cx = ox + h.x * scale;
      const cy = oy + ph - h.y * scale;
      const r = (h.d / 2) * scale;
      return `
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.4" />
        <line x1="${(cx - r - 4).toFixed(1)}" y1="${cy.toFixed(1)}" x2="${(cx + r + 4).toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#64748B" stroke-width="0.7" stroke-dasharray="3 2" />
        <line x1="${cx.toFixed(1)}" y1="${(cy - r - 4).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(cy + r + 4).toFixed(1)}" stroke="#64748B" stroke-width="0.7" stroke-dasharray="3 2" />
        <text x="${(cx + r + 5).toFixed(1)}" y="${(cy - 3).toFixed(1)}" font-size="9" font-family="IBM Plex Mono, monospace" fill="#0F172A">H${idx + 1} Ø${h.d}</text>
      `;
    })
    .join('');

  const holeTable = holes
    .map(
      (h, idx) =>
        `<text x="372" y="${78 + idx * 16}" font-size="10" font-family="IBM Plex Mono, monospace" fill="#334155">H${idx + 1}  X ${h.x}  Y ${h.y}  Ø ${h.d} THRU</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 310" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="294" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">THIRD-ANGLE PROJECTION · ${escapeXml(input.partNo)} · UNITS: MM · TOL ±${input.tol}</text>
    <rect x="${ox}" y="${oy}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.6" />
    ${holeSvg}
    <text x="${(ox + pw / 2).toFixed(1)}" y="${oy - 10}" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">${input.w} mm</text>
    <text x="${ox - 12}" y="${(oy + ph / 2).toFixed(1)}" text-anchor="end" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">${input.h}</text>
    <rect x="${ox}" y="${(oy + ph + 28).toFixed(1)}" width="${pw.toFixed(1)}" height="${pt.toFixed(1)}" fill="#E2E8F0" stroke="#0F172A" stroke-width="1.4" />
    <text x="${(ox + pw + 10).toFixed(1)}" y="${(oy + ph + 28 + pt / 2 + 3).toFixed(1)}" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">T = ${input.t} mm</text>
    <text x="372" y="56" font-size="10" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">HOLE SCHEDULE (DATUM LOWER-LEFT)</text>
    ${holeTable}
    <line x1="364" y1="228" x2="620" y2="228" stroke="#CBD5E1" stroke-width="1" />
    <text x="372" y="248" font-size="10" font-family="IBM Plex Mono, monospace" fill="#475569">MATERIAL: ${escapeXml(input.material)}</text>
    <text x="372" y="264" font-size="10" font-family="IBM Plex Mono, monospace" fill="#475569">NET VOLUME: ${round(netVolumeMm3, 1)} mm³ · DRAFT ONLY</text>
    <text x="372" y="280" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">STATUS: DRAFT_NOT_RELEASED · VERIFY ON STOCK</text>
  </svg>`;

  const dxfLines = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    '0',
    'LWPOLYLINE',
    '8',
    'OUTLINE',
    '90',
    '4',
    '70',
    '1',
    '10',
    '0',
    '20',
    '0',
    '10',
    String(input.w),
    '20',
    '0',
    '10',
    String(input.w),
    '20',
    String(input.h),
    '10',
    '0',
    '20',
    String(input.h),
  ];
  holes.forEach((h, idx) => {
    dxfLines.push(
      '0',
      'CIRCLE',
      '8',
      'HOLES',
      '10',
      String(h.x),
      '20',
      String(h.y),
      '40',
      String(h.d / 2),
      '0',
      'TEXT',
      '8',
      'NOTES',
      '10',
      String(h.x + h.d / 2 + 1),
      '20',
      String(h.y),
      '40',
      '2.5',
      '1',
      `H${idx + 1} X ${h.x} Y ${h.y} DIA ${h.d} THRU`
    );
  });
  dxfLines.push('0', 'ENDSEC', '0', 'EOF');

  const scad = [
    `// Design Loop Studio controlled fixture plate (${input.partNo})`,
    `// Units: mm | Material: ${input.material} | Status: DRAFT_NOT_RELEASED`,
    `$fn = 48;`,
    `plate_w = ${input.w};`,
    `plate_h = ${input.h};`,
    `plate_t = ${input.t};`,
    `difference() {`,
    `  cube([plate_w, plate_h, plate_t]);`,
    ...holes.map(
      (h, idx) =>
        `  // H${idx + 1}\n  translate([${h.x}, ${h.y}, -0.5]) cylinder(d=${h.d}, h=plate_t + 1);`
    ),
    `}`,
  ].join('\n');

  const stlBytes = buildBinaryStl(
    boxTriangles(0, 0, 0, input.w, input.h, input.t),
    `DesignLoopStudio ${input.partNo} mm DRAFT`
  );
  const stepText = makeStepPlaceholder(input.partNo, 'Fixture Plate', [input.w, input.h, input.t]);

  const report = [
    `# Mechanical Draft Report · ${input.partNo}`,
    '',
    `- Status: DRAFT_NOT_RELEASED`,
    `- Material: ${input.material}`,
    `- Envelope: ${input.w} × ${input.h} × ${input.t} mm (±${input.tol} mm)`,
    `- Net volume (holes removed): ${round(netVolumeMm3, 1)} mm³`,
    `- Estimated aluminum mass (2.70 g/cm³): ${round(massGramsAl, 1)} g`,
    '',
    '## Screening Checks',
    ...checks.map((c) => `- [${c.pass ? 'PASS' : 'HOLD'}] ${c.label}: ${c.detail}`),
    '',
    '## Hole Schedule (mm)',
    ...holes.map((h, i) => `- H${i + 1}: X=${h.x}, Y=${h.y}, Ø=${h.d} THRU`),
  ].join('\n');

  const hold = checks.some((c) => !c.pass);

  return {
    adapter: 'plate',
    summary: `${input.partNo} fixture plate (${input.w}×${input.h}×${input.t} mm, ${holes.length} holes)`,
    svg,
    metrics: [
      { label: 'Envelope', value: `${input.w} × ${input.h} × ${input.t} mm` },
      { label: 'Min edge / web', value: holes.length ? `${round(minEdge, 1)} / ${holes.length > 1 ? round(minWeb, 1) : '—'} mm` : '—' },
      { label: 'Net volume', value: `${round(netVolumeMm3, 1)} mm³` },
      { label: 'Est. mass (Al)', value: `${round(massGramsAl, 1)} g` },
    ],
    checks,
    files: [
      { name: `${input.partNo}-drawing.svg`, mime: 'image/svg+xml', data: svg },
      { name: `${input.partNo}.dxf`, mime: 'application/dxf', data: dxfLines.join('\n') },
      { name: `${input.partNo}.scad`, mime: 'text/plain', data: scad },
      { name: `${input.partNo}.step`, mime: 'application/step', data: stepText },
      { name: `${input.partNo}.stl`, mime: 'application/octet-stream', data: stlBytes },
      { name: `${input.partNo}-report.md`, mime: 'text/markdown', data: report },
    ],
    hold,
    caveat: 'Digital checks verify nominal geometry and hole clearances only; confirm stock, tooling, and physical fit independently.',
  };
}

export function buildBracketPacket(input: BracketInputs): AdapterPacket {
  const checks: AdapterCheck[] = [];
  const wallOk = input.thicknessMm >= 2 && input.thicknessMm <= 12;
  const slotFits = input.slotLengthMm + input.slotWidthMm + 6 <= input.depthMm - input.thicknessMm;
  const widthOk = input.slotWidthMm + 8 <= input.widthMm;

  checks.push({
    label: 'Leg wall thickness bounds',
    pass: wallOk,
    detail: `Thickness ${input.thicknessMm} mm (bounded 2–12 mm desktop profile).`,
  });
  checks.push({
    label: 'Base slot clearance',
    pass: slotFits,
    detail: slotFits
      ? `Slot ${input.slotLengthMm}×${input.slotWidthMm} mm fits cleanly within ${input.depthMm} mm base leg.`
      : 'Slot length encroaches on vertical bend or free edge.',
  });
  checks.push({
    label: 'Flange width margin',
    pass: widthOk,
    detail: `Width ${input.widthMm} mm leaves ${round((input.widthMm - input.slotWidthMm) / 2, 1)} mm per side.`,
  });

  const vol =
    (input.widthMm * input.depthMm + input.widthMm * (input.heightMm - input.thicknessMm)) *
      input.thicknessMm -
    input.slotLengthMm * input.slotWidthMm * input.thicknessMm;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 300" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="284" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">SLOTTED ANGLE BRACKET · ${escapeXml(input.partNo)} · UNITS: MM</text>
    <path d="M 80 70 L 100 70 L 100 215 L 245 215 L 245 235 L 80 235 Z" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.6" />
    <text x="162" y="256" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">DEPTH ${input.depthMm} mm</text>
    <text x="68" y="155" text-anchor="end" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">H ${input.heightMm}</text>
    <rect x="330" y="75" width="160" height="145" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.6" />
    <rect x="394" y="118" width="32" height="70" rx="16" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.4" />
    <text x="410" y="64" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">TOP VIEW · WIDTH ${input.widthMm} mm</text>
    <text x="410" y="242" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#334155">SLOT ${input.slotWidthMm} × ${input.slotLengthMm} mm · WALL ${input.thicknessMm} mm</text>
    <text x="24" y="278" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">STATUS: DRAFT_NOT_RELEASED · NO STRUCTURAL LOAD CERTIFICATION</text>
  </svg>`;

  const scad = [
    `// Design Loop Studio desktop angle bracket (${input.partNo})`,
    `w=${input.widthMm}; d=${input.depthMm}; h=${input.heightMm}; t=${input.thicknessMm};`,
    `difference(){`,
    `  union(){ cube([w, d, t]); cube([w, t, h]); }`,
    `  translate([w/2 - ${input.slotWidthMm / 2}, d/2 - ${input.slotLengthMm / 2}, -1]) cube([${input.slotWidthMm}, ${input.slotLengthMm}, t + 2]);`,
    `}`,
  ].join('\n');

  const tris = [
    ...boxTriangles(0, 0, 0, input.widthMm, input.depthMm, input.thicknessMm),
    ...boxTriangles(0, 0, input.thicknessMm, input.widthMm, input.thicknessMm, input.heightMm),
  ];

  return {
    adapter: 'bracket',
    summary: `${input.partNo} angle bracket (${input.widthMm}×${input.depthMm}×${input.heightMm} mm)`,
    svg,
    metrics: [
      { label: 'Envelope', value: `${input.widthMm} × ${input.depthMm} × ${input.heightMm} mm` },
      { label: 'Wall thickness', value: `${input.thicknessMm} mm` },
      { label: 'Slot opening', value: `${input.slotWidthMm} × ${input.slotLengthMm} mm` },
      { label: 'Approx. volume', value: `${round(vol, 0)} mm³` },
    ],
    checks,
    files: [
      { name: `${input.partNo}-bracket.svg`, mime: 'image/svg+xml', data: svg },
      { name: `${input.partNo}-desktop-bracket.scad`, mime: 'text/plain', data: scad },
      {
        name: `${input.partNo}-desktop-bracket.step`,
        mime: 'application/step',
        data: makeStepPlaceholder(input.partNo, 'Slotted Angle Bracket', [
          input.widthMm,
          input.depthMm,
          input.heightMm,
        ]),
      },
      {
        name: `${input.partNo}-desktop-bracket.stl`,
        mime: 'application/octet-stream',
        data: buildBinaryStl(tris, `DesignLoopStudio ${input.partNo} bracket`),
      },
    ],
    hold: checks.some((c) => !c.pass),
    caveat: 'No bend-radius allowance or FEA stiffness qualification is performed; verify forming/printing process externally.',
  };
}

export function buildEnclosurePacket(input: EnclosureInputs): AdapterPacket {
  const innerW = input.widthMm - 2 * input.wallMm;
  const innerD = input.depthMm - 2 * input.wallMm;
  const innerH = input.heightMm - 2 * input.wallMm;
  const lidOuterW = input.widthMm + 2 * (input.clearanceMm + input.wallMm);
  const lidOuterD = input.depthMm + 2 * (input.clearanceMm + input.wallMm);

  const checks: AdapterCheck[] = [
    {
      label: 'Internal cavity positive',
      pass: innerW >= 25 && innerD >= 25 && innerH >= 12,
      detail: `Usable cavity ${round(innerW, 1)} × ${round(innerD, 1)} × ${round(innerH, 1)} mm.`,
    },
    {
      label: 'Slip-fit clearance band',
      pass: input.clearanceMm >= 0.15 && input.clearanceMm <= 1.0,
      detail: `Nominal radial clearance ${input.clearanceMm} mm (desktop FDM/SLA range 0.15–1.0 mm).`,
    },
    {
      label: 'Lid overlap engagement',
      pass: input.lidOverlapMm >= 3 && input.lidOverlapMm < input.heightMm * 0.6,
      detail: `Lid overlap ${input.lidOverlapMm} mm on ${input.heightMm} mm base height.`,
    },
  ];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 300" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="284" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">TWO-PIECE SLIP-FIT ENCLOSURE · ${escapeXml(input.partNo)} · UNITS: MM</text>
    <rect x="56" y="72" width="210" height="146" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.6" />
    <rect x="70" y="86" width="182" height="118" fill="#FFFFFF" stroke="#475569" stroke-width="1.1" stroke-dasharray="4 3" />
    <text x="161" y="60" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">BASE PLAN · ${input.widthMm} × ${input.depthMm} mm</text>
    <text x="161" y="148" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#334155">CAVITY ${round(innerW, 1)} × ${round(innerD, 1)} mm</text>
    <rect x="350" y="96" width="220" height="36" fill="#DBEAFE" stroke="#0F172A" stroke-width="1.5" />
    <rect x="362" y="122" width="196" height="96" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.5" />
    <text x="460" y="82" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">ASSEMBLY SECTION · CLEARANCE ${input.clearanceMm} mm</text>
    <text x="460" y="240" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#334155">LID OUTER ${round(lidOuterW, 1)} × ${round(lidOuterD, 1)} mm · WALL ${input.wallMm} mm</text>
    <text x="24" y="278" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">STATUS: DRAFT_NOT_RELEASED · IMPORT STL AS MILLIMETERS</text>
  </svg>`;

  const scad = [
    `// Design Loop Studio two-piece enclosure (${input.partNo})`,
    `w=${input.widthMm}; d=${input.depthMm}; h=${input.heightMm}; wall=${input.wallMm}; clr=${input.clearanceMm}; ov=${input.lidOverlapMm};`,
    `// Base`,
    `difference(){ cube([w,d,h]); translate([wall,wall,wall]) cube([w-2*wall,d-2*wall,h]); }`,
    `// Lid (offset for print bed)`,
    `translate([w+12,0,0]) difference(){ cube([w+2*(wall+clr), d+2*(wall+clr), ov+wall]); translate([wall,wall,wall]) cube([w+2*clr, d+2*clr, ov+1]); }`,
  ].join('\n');

  const tris = [
    ...boxTriangles(0, 0, 0, input.widthMm, input.depthMm, input.heightMm),
    ...boxTriangles(
      input.widthMm + 12,
      0,
      0,
      input.widthMm + 12 + lidOuterW,
      lidOuterD,
      input.lidOverlapMm + input.wallMm
    ),
  ];

  return {
    adapter: 'enclosure',
    summary: `${input.partNo} slip-fit enclosure (${input.widthMm}×${input.depthMm}×${input.heightMm} mm)`,
    svg,
    metrics: [
      { label: 'Base outer', value: `${input.widthMm} × ${input.depthMm} × ${input.heightMm} mm` },
      { label: 'Usable cavity', value: `${round(innerW, 1)} × ${round(innerD, 1)} × ${round(innerH, 1)} mm` },
      { label: 'Slip clearance', value: `${input.clearanceMm} mm / side` },
      { label: 'Lid outer', value: `${round(lidOuterW, 1)} × ${round(lidOuterD, 1)} mm` },
    ],
    checks,
    files: [
      { name: `${input.partNo}-enclosure.svg`, mime: 'image/svg+xml', data: svg },
      { name: `${input.partNo}-enclosure.scad`, mime: 'text/plain', data: scad },
      {
        name: `${input.partNo}-enclosure.step`,
        mime: 'application/step',
        data: makeStepPlaceholder(input.partNo, 'Two-Piece Enclosure', [
          input.widthMm,
          input.depthMm,
          input.heightMm,
        ]),
      },
      {
        name: `${input.partNo}-enclosure.stl`,
        mime: 'application/octet-stream',
        data: buildBinaryStl(tris, `DesignLoopStudio ${input.partNo} enclosure`),
      },
    ],
    hold: checks.some((c) => !c.pass),
    caveat: 'Verify printer shrinkage, fastener bosses, and thermal dissipation separately before physical build.',
  };
}

export function buildDividerPacket(input: DividerInputs): AdapterPacket {
  const rl = input.loadOhm === '' ? Infinity : Number(input.loadOhm);
  const r2Eff = Number.isFinite(rl) ? (input.r2Ohm * rl) / (input.r2Ohm + rl) : input.r2Ohm;
  const gain = r2Eff / (input.r1Ohm + r2Eff);
  const vOut = input.inputV * gain;
  const vUnloaded = input.inputV * (input.r2Ohm / (input.r1Ohm + input.r2Ohm));
  const iSourceMa = (input.inputV / (input.r1Ohm + r2Eff)) * 1000;
  const rOut = (input.r1Ohm * r2Eff) / (input.r1Ohm + r2Eff);

  const tol = input.resistorTolerancePct / 100;
  const r1Min = input.r1Ohm * (1 - tol);
  const r1Max = input.r1Ohm * (1 + tol);
  const r2Min = input.r2Ohm * (1 - tol);
  const r2Max = input.r2Ohm * (1 + tol);
  const effMin = Number.isFinite(rl) ? (r2Min * rl) / (r2Min + rl) : r2Min;
  const effMax = Number.isFinite(rl) ? (r2Max * rl) / (r2Max + rl) : r2Max;

  const vOutMin = input.inputV * (effMin / (r1Max + effMin));
  const vOutMax = input.inputV * (effMax / (r1Min + effMax));
  const worstErrV = Math.max(Math.abs(vOutMin - input.targetOutV), Math.abs(vOutMax - input.targetOutV));

  // Resistor power extrema (mW)
  const pR1MaxMw = (((input.inputV - vOutMin) ** 2) / r1Min) * 1000;
  const pR2MaxMw = ((vOutMax ** 2) / r2Min) * 1000;
  const maxPowerMw = Math.max(pR1MaxMw, pR2MaxMw);

  const checks: AdapterCheck[] = [
    {
      label: 'Low-voltage operating bound (0–5 V)',
      pass: input.inputV >= 0 && input.inputV <= 5,
      detail: `Vin = ${input.inputV} V (profile limit 0–5 V DC).`,
    },
    {
      label: 'Resistor value domain (1 kΩ–1 MΩ)',
      pass:
        input.r1Ohm >= 1000 &&
        input.r1Ohm <= 1_000_000 &&
        input.r2Ohm >= 1000 &&
        input.r2Ohm <= 1_000_000,
      detail: `R1 = ${input.r1Ohm} Ω, R2 = ${input.r2Ohm} Ω (±${input.resistorTolerancePct}%).`,
    },
    {
      label: 'Worst-case output error vs target',
      pass: worstErrV <= input.maxErrorV,
      detail: `Band ${round(vOutMin, 4)}–${round(vOutMax, 4)} V vs target ${input.targetOutV} ± ${input.maxErrorV} V.`,
    },
    {
      label: 'Source current budget',
      pass: iSourceMa <= input.maxSourceMa,
      detail: `Source draw ${round(iSourceMa, 3)} mA (limit ≤ ${input.maxSourceMa} mA).`,
    },
    {
      label: '0805 resistor dissipation ceiling (< 62.5 mW derated)',
      pass: maxPowerMw <= 62.5,
      detail: `Worst-case resistor dissipation ${round(maxPowerMw, 3)} mW.`,
    },
  ];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="264" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">PASSIVE 0–5 V DIVIDER · 38 × 12 mm 0805 TEMPLATE</text>
    <line x1="80" y1="90" x2="180" y2="90" stroke="#0F172A" stroke-width="2" />
    <rect x="180" y="76" width="84" height="28" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.6" />
    <text x="222" y="94" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">R1 ${input.r1Ohm}Ω</text>
    <line x1="264" y1="90" x2="430" y2="90" stroke="#0F172A" stroke-width="2" />
    <circle cx="340" cy="90" r="3.5" fill="#0F172A" />
    <line x1="340" y1="90" x2="340" y2="128" stroke="#0F172A" stroke-width="2" />
    <rect x="312" y="128" width="56" height="62" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.6" />
    <text x="340" y="162" text-anchor="middle" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">R2</text>
    <text x="340" y="176" text-anchor="middle" font-size="9" font-family="IBM Plex Mono, monospace" fill="#334155">${input.r2Ohm}Ω</text>
    <line x1="340" y1="190" x2="340" y2="224" stroke="#0F172A" stroke-width="2" />
    <line x1="322" y1="224" x2="358" y2="224" stroke="#0F172A" stroke-width="2" />
    <text x="68" y="94" text-anchor="end" font-size="10" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">VIN ${input.inputV}V</text>
    <text x="442" y="94" font-size="10" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">VOUT ${round(vOut, 3)}V</text>
    <text x="442" y="114" font-size="10" font-family="IBM Plex Mono, monospace" fill="#475569">BAND: ${round(vOutMin, 3)}–${round(vOutMax, 3)} V</text>
    <text x="442" y="132" font-size="10" font-family="IBM Plex Mono, monospace" fill="#475569">ROUT: ${round(rOut, 1)} Ω</text>
    <text x="442" y="150" font-size="10" font-family="IBM Plex Mono, monospace" fill="#475569">ISRC: ${round(iSourceMa, 3)} mA</text>
    <text x="442" y="168" font-size="10" font-family="IBM Plex Mono, monospace" fill="#475569">LOAD: ${Number.isFinite(rl) ? `${rl} Ω` : 'Open'}</text>
    <text x="24" y="256" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">DRAFT_NOT_RELEASED · CURRENT-LIMITED TEACHING BENCH ONLY</text>
  </svg>`;

  const spice = [
    '* Design Loop Studio nominal operating-point interchange (not a simulator run)',
    `V1 VIN 0 DC ${input.inputV}`,
    `R1 VIN VOUT ${input.r1Ohm}`,
    `R2 VOUT 0 ${input.r2Ohm}`,
    ...(Number.isFinite(rl) ? [`RLOAD VOUT 0 ${rl}`] : ['* Unloaded output']),
    '.op',
    '.end',
  ].join('\n');

  const bom = [
    'Ref,Value,Tolerance,Package,Notes',
    `R1,${input.r1Ohm} ohm,${input.resistorTolerancePct}%,0805,Nominal target; confirm vendor rating`,
    `R2,${input.r2Ohm} ohm,${input.resistorTolerancePct}%,0805,Nominal target; confirm vendor rating`,
    'J1,VIN/VOUT/GND,-,3x Wire Pads,38x12 mm teaching template',
  ].join('\n');

  return {
    adapter: 'divider',
    summary: `DC Divider ${input.inputV} V → ${round(vOut, 3)} V (${input.r1Ohm} Ω / ${input.r2Ohm} Ω)`,
    svg,
    metrics: [
      { label: 'Nominal Vout', value: `${round(vOut, 4)} V (unloaded ${round(vUnloaded, 4)} V)` },
      { label: 'Tolerance band', value: `${round(vOutMin, 4)} – ${round(vOutMax, 4)} V` },
      { label: 'Source current', value: `${round(iSourceMa, 3)} mA` },
      { label: 'Peak R power', value: `${round(maxPowerMw, 3)} mW` },
    ],
    checks,
    files: [
      { name: 'divider-schematic.svg', mime: 'image/svg+xml', data: svg },
      { name: 'divider-nominal.cir', mime: 'text/plain', data: spice },
      { name: 'divider-bom.csv', mime: 'text/csv', data: bom },
    ],
    hold: checks.some((c) => !c.pass),
    caveat: 'Analytical ideal DC calculation only; confirm physical footprints, ADC input impedance, and vendor ratings.',
  };
}

export function buildRcFilterPacket(input: RcFilterInputs): AdapterPacket {
  const rl = input.loadOhm === '' ? Infinity : Number(input.loadOhm);
  const cFarads = input.cNf * 1e-9;
  const rEff = Number.isFinite(rl) ? (input.rOhm * rl) / (input.rOhm + rl) : input.rOhm;
  const dcGain = Number.isFinite(rl) ? rl / (input.rOhm + rl) : 1;
  const tau = rEff * cFarads;
  const fcHz = 1 / (2 * Math.PI * tau);

  const rMin = input.rOhm * (1 - input.rTolerancePct / 100);
  const rMax = input.rOhm * (1 + input.rTolerancePct / 100);
  const cMin = cFarads * (1 - input.cTolerancePct / 100);
  const cMax = cFarads * (1 + input.cTolerancePct / 100);
  const rEffMin = Number.isFinite(rl) ? (rMin * rl) / (rMin + rl) : rMin;
  const rEffMax = Number.isFinite(rl) ? (rMax * rl) / (rMax + rl) : rMax;
  const fcMin = 1 / (2 * Math.PI * rEffMax * cMax);
  const fcMax = 1 / (2 * Math.PI * rEffMin * cMin);

  const checks: AdapterCheck[] = [
    {
      label: 'Source voltage bound (0–5 V)',
      pass: input.inputV >= 0 && input.inputV <= 5,
      detail: `Vin = ${input.inputV} V.`,
    },
    {
      label: 'Positive R and C within teaching domain',
      pass: input.rOhm >= 100 && input.rOhm <= 1_000_000 && input.cNf >= 1 && input.cNf <= 100_000,
      detail: `R = ${input.rOhm} Ω, C = ${input.cNf} nF.`,
    },
    {
      label: 'Corner frequency spread documented',
      pass: true,
      detail: `fc nominal ${round(fcHz, 2)} Hz (tolerance band ${round(fcMin, 2)}–${round(fcMax, 2)} Hz).`,
    },
  ];

  // Build Bode curve path (0.05*fc to 20*fc)
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const exp = -1.3 + (2.6 * i) / 40;
    const f = fcHz * 10 ** exp;
    const mag = dcGain / Math.sqrt(1 + (f / fcHz) ** 2);
    const db = 20 * Math.log10(Math.max(mag, 1e-4));
    const x = 68 + (i / 40) * 480;
    const y = 66 + Math.min(140, Math.max(0, (-db / 30) * 140));
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="264" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">RC LOW-PASS MAGNITUDE RESPONSE · fc = ${round(fcHz, 2)} Hz · DC = ${round(20 * Math.log10(dcGain), 2)} dB</text>
    <line x1="68" y1="66" x2="68" y2="210" stroke="#94A3B8" stroke-width="1" />
    <line x1="68" y1="210" x2="560" y2="210" stroke="#94A3B8" stroke-width="1" />
    <line x1="308" y1="66" x2="308" y2="210" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 3" />
    <polyline fill="none" stroke="#1D4ED8" stroke-width="2.2" points="${pts.join(' ')}" />
    <text x="314" y="82" font-size="10" font-family="IBM Plex Mono, monospace" fill="#1D4ED8">fc = ${round(fcHz, 1)} Hz (-3 dB rel. DC)</text>
    <text x="60" y="70" text-anchor="end" font-size="9" font-family="IBM Plex Mono, monospace" fill="#64748B">0 dB</text>
    <text x="60" y="210" text-anchor="end" font-size="9" font-family="IBM Plex Mono, monospace" fill="#64748B">-30 dB</text>
    <text x="24" y="256" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">DRAFT_NOT_RELEASED · CERAMIC DC-BIAS DERATING NOT MODELED</text>
  </svg>`;

  const spice = [
    '* Design Loop Studio nominal RC low-pass interchange',
    `V1 VIN 0 AC 1 DC ${input.inputV}`,
    `R1 VIN VOUT ${input.rOhm}`,
    `C1 VOUT 0 ${input.cNf}n`,
    ...(Number.isFinite(rl) ? [`RLOAD VOUT 0 ${rl}`] : []),
    '.ac dec 20 1 100k',
    '.end',
  ].join('\n');

  const bom = [
    'Ref,Value,Tolerance,Package,Notes',
    `R1,${input.rOhm} ohm,${input.rTolerancePct}%,0805,Nominal target`,
    `C1,${input.cNf} nF,${input.cTolerancePct}%,0805,Confirm dielectric DC-bias curve (C0G/NP0 preferred)`,
  ].join('\n');

  return {
    adapter: 'rc-filter',
    summary: `RC Low-Pass Filter fc = ${round(fcHz, 2)} Hz (${input.rOhm} Ω / ${input.cNf} nF)`,
    svg,
    metrics: [
      { label: 'Nominal -3 dB fc', value: `${round(fcHz, 2)} Hz` },
      { label: 'fc tolerance band', value: `${round(fcMin, 2)} – ${round(fcMax, 2)} Hz` },
      { label: 'Time constant τ', value: `${round(tau * 1000, 3)} ms` },
      { label: 'Loaded DC gain', value: `${round(dcGain, 4)} (${round(20 * Math.log10(dcGain), 2)} dB)` },
    ],
    checks,
    files: [
      { name: 'rc-filter-bode.svg', mime: 'image/svg+xml', data: svg },
      { name: 'rc-filter-nominal.cir', mime: 'text/plain', data: spice },
      { name: 'rc-filter-bom.csv', mime: 'text/csv', data: bom },
    ],
    hold: checks.some((c) => !c.pass),
    caveat: 'Ideal single-pole model; capacitor voltage-bias, ESR, and temperature drift require separate verification.',
  };
}

export function buildProcessPacket(input: ProcessInputs): AdapterPacket {
  const mTotal = input.flowA + input.flowB;
  const tOut = (input.flowA * input.tempA + input.flowB * input.tempB) / Math.max(mTotal, 1e-9);

  // Corner extrema across all 16 (+/-) vertices
  const signs = [-1, 1];
  let tMin = Infinity;
  let tMax = -Infinity;
  for (const sA of signs) {
    for (const sB of signs) {
      for (const sTA of signs) {
        for (const sTB of signs) {
          const fa = input.flowA * (1 + (sA * input.flowUncPct) / 100);
          const fb = input.flowB * (1 + (sB * input.flowUncPct) / 100);
          const ta = input.tempA + sTA * input.tempUncC;
          const tb = input.tempB + sTB * input.tempUncC;
          if (fa > 0 && fb > 0) {
            const t = (fa * ta + fb * tb) / (fa + fb);
            if (t < tMin) tMin = t;
            if (t > tMax) tMax = t;
          }
        }
      }
    }
  }

  const marginLow = tMin - input.targetMinC;
  const marginHigh = input.targetMaxC - tMax;
  const worstMargin = Math.min(marginLow, marginHigh);
  const inBand = worstMargin >= 0;

  const checks: AdapterCheck[] = [
    {
      label: 'Positive liquid water flow bounds',
      pass: input.flowA > 0 && input.flowB > 0 && input.tempA > 0 && input.tempA < 95 && input.tempB > 0 && input.tempB < 95,
      detail: `Feed A ${input.flowA} kg/h @ ${input.tempA} °C; Feed B ${input.flowB} kg/h @ ${input.tempB} °C.`,
    },
    {
      label: 'Corner-extrema outlet temperature vs planning band',
      pass: inBand,
      detail: `Corner range ${round(tMin, 2)}–${round(tMax, 2)} °C vs target ${input.targetMinC}–${input.targetMaxC} °C (margin ${round(worstMargin, 2)} °C).`,
    },
  ];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 260" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="244" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">PROCESS FLOW DIAGRAM · MX-01 NONREACTIVE WATER BLEND</text>
    <line x1="60" y1="92" x2="260" y2="122" stroke="#0F172A" stroke-width="2" />
    <line x1="60" y1="168" x2="260" y2="138" stroke="#0F172A" stroke-width="2" />
    <circle cx="290" cy="130" r="32" fill="#EFF6FF" stroke="#0F172A" stroke-width="1.8" />
    <text x="290" y="134" text-anchor="middle" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">MX-01</text>
    <line x1="322" y1="130" x2="540" y2="130" stroke="#0F172A" stroke-width="2.2" />
    <text x="64" y="80" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">S1: ${input.flowA} kg/h · ${input.tempA} °C</text>
    <text x="64" y="186" font-size="10" font-family="IBM Plex Mono, monospace" fill="#0F172A">S2: ${input.flowB} kg/h · ${input.tempB} °C</text>
    <text x="360" y="114" font-size="10" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">S3 OUT: ${round(mTotal, 2)} kg/h · ${round(tOut, 2)} °C</text>
    <text x="360" y="152" font-size="10" font-family="IBM Plex Mono, monospace" fill="${inBand ? '#15803D' : '#DC2626'}">CORNERS: ${round(tMin, 2)}–${round(tMax, 2)} °C (TARGET ${input.targetMinC}–${input.targetMaxC} °C)</text>
    <text x="24" y="236" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">DRAFT_NOT_RELEASED · CONCEPT BALANCE ONLY (NO P&amp;ID, REACTION, OR PHASE CHANGE)</text>
  </svg>`;

  const csv = [
    'Stream,Fluid,MassFlow_kg_h,Temp_C,Notes',
    `S1,Liquid water,${input.flowA},${input.tempA},Inlet A (±${input.flowUncPct}% / ±${input.tempUncC} C)`,
    `S2,Liquid water,${input.flowB},${input.tempB},Inlet B (±${input.flowUncPct}% / ±${input.tempUncC} C)`,
    `S3,Liquid water,${round(mTotal, 3)},${round(tOut, 3)},Corner range ${round(tMin, 2)}-${round(tMax, 2)} C`,
  ].join('\n');

  return {
    adapter: 'process',
    summary: `MX-01 blend ${round(mTotal, 1)} kg/h @ ${round(tOut, 2)} °C`,
    svg,
    metrics: [
      { label: 'Total mass flow', value: `${round(mTotal, 2)} kg/h` },
      { label: 'Nominal T_out', value: `${round(tOut, 2)} °C` },
      { label: 'Corner extrema', value: `${round(tMin, 2)} – ${round(tMax, 2)} °C` },
      { label: 'Boundary margin', value: `${round(worstMargin, 2)} °C` },
    ],
    checks,
    files: [
      { name: 'mx01-pfd.svg', mime: 'image/svg+xml', data: svg },
      { name: 'mx01-streams.csv', mime: 'text/csv', data: csv },
    ],
    hold: !inBand || checks.some((c) => !c.pass),
    caveat: 'Constant-Cp ideal water mixing only; no pipe sizing, pressure drop, valve authority, or safety relief modeled.',
  };
}

export function buildThermalPacket(input: ThermalInputs): AdapterPacket {
  const wallM = input.wallMm / 1000;
  const rIn = 1 / (input.hInside * input.areaM2);
  const rWall = wallM / (input.conductivityWmK * input.areaM2);
  const rOut = 1 / (input.hOutside * input.areaM2);
  const rTotal = rIn + rWall + rOut;

  const dTss = input.heatW * rTotal;
  const tSteady = input.ambientC + dTss;
  const cap = input.massKg * input.cpJKgK;
  const tauSec = rTotal * cap;
  const durationSec = input.durationMin * 60;
  const tRunEnd = input.ambientC + dTss * (1 - Math.exp(-durationSec / Math.max(tauSec, 1e-6)));

  let timeToLimitMin: number | null = null;
  if (tSteady > input.limitC && input.ambientC < input.limitC) {
    const ratio = (input.limitC - input.ambientC) / dTss;
    if (ratio > 0 && ratio < 1) {
      timeToLimitMin = (-tauSec * Math.log(1 - ratio)) / 60;
    }
  }

  const checks: AdapterCheck[] = [
    {
      label: 'Steady-state bulk-air limit',
      pass: tSteady <= input.limitC,
      detail: `Steady-state ${round(tSteady, 1)} °C vs limit ${input.limitC} °C (margin ${round(input.limitC - tSteady, 1)} K).`,
    },
    {
      label: 'Finite-run transient peak',
      pass: tRunEnd <= input.limitC,
      detail: `At ${input.durationMin} min: ${round(tRunEnd, 1)} °C (τ = ${round(tauSec / 60, 1)} min).`,
    },
    {
      label: 'Fixed-film screening validity (<40 K rise & <85 °C)',
      pass: dTss <= 40 && tSteady <= 85,
      detail:
        dTss <= 40 && tSteady <= 85
          ? `Rise ${round(dTss, 1)} K and peak ${round(tSteady, 1)} °C within fixed-film screening scope.`
          : 'Exceeds fixed-film validity screen (>40 K rise or >85 °C); separate thermal analysis required.',
    },
  ];

  // Plot transient curve
  const maxT = Math.max(input.limitC + 10, tSteady + 5);
  const minT = Math.min(input.ambientC - 5, 15);
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const tSec = (durationSec * i) / 40;
    const temp = input.ambientC + dTss * (1 - Math.exp(-tSec / Math.max(tauSec, 1e-6)));
    const x = 68 + (i / 40) * 480;
    const y = 210 - ((temp - minT) / Math.max(maxT - minT, 1)) * 145;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const limY = 210 - ((input.limitC - minT) / Math.max(maxT - minT, 1)) * 145;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 276" width="100%" height="100%">
    <rect x="8" y="8" width="624" height="260" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
    <text x="24" y="30" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600" fill="#0F172A">LUMPED TRANSIENT THERMAL SCREEN · Rth = ${round(rTotal, 2)} K/W · Tss = ${round(tSteady, 1)} °C</text>
    <line x1="68" y1="62" x2="68" y2="210" stroke="#94A3B8" stroke-width="1" />
    <line x1="68" y1="210" x2="560" y2="210" stroke="#94A3B8" stroke-width="1" />
    <line x1="68" y1="${limY.toFixed(1)}" x2="560" y2="${limY.toFixed(1)}" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="5 3" />
    <text x="556" y="${(limY - 5).toFixed(1)}" text-anchor="end" font-size="9" font-family="IBM Plex Mono, monospace" fill="#DC2626">LIMIT ${input.limitC} °C</text>
    <polyline fill="none" stroke="#0F172A" stroke-width="2.2" points="${pts.join(' ')}" />
    <text x="556" y="228" text-anchor="end" font-size="9" font-family="IBM Plex Mono, monospace" fill="#475569">0 → ${input.durationMin} min</text>
    <text x="24" y="254" font-size="9" font-family="IBM Plex Mono, monospace" fill="#B45309">DRAFT_NOT_RELEASED · SINGLE-NODE BULK AIR ONLY (NO COMPONENT HOTSPOTS)</text>
  </svg>`;

  const report = [
    '# Lumped Passive Thermal Screen',
    `- Ambient: ${input.ambientC} °C | Heat load: ${input.heatW} W`,
    `- R_in: ${round(rIn, 3)} K/W | R_wall: ${round(rWall, 3)} K/W | R_out: ${round(rOut, 3)} K/W`,
    `- Total R_th: ${round(rTotal, 3)} K/W`,
    `- Steady-state bulk air: ${round(tSteady, 2)} °C`,
    `- End of ${input.durationMin} min run: ${round(tRunEnd, 2)} °C`,
    `- Time to limit (${input.limitC} °C): ${timeToLimitMin === null ? 'No finite crossing' : `${round(timeToLimitMin, 1)} min`}`,
  ].join('\n');

  return {
    adapter: 'thermal',
    summary: `Thermal screen Tss = ${round(tSteady, 1)} °C, T(${input.durationMin}m) = ${round(tRunEnd, 1)} °C`,
    svg,
    metrics: [
      { label: 'Total R_th', value: `${round(rTotal, 2)} K/W` },
      { label: 'Steady-state T', value: `${round(tSteady, 1)} °C` },
      { label: `${input.durationMin} min peak`, value: `${round(tRunEnd, 1)} °C` },
      { label: 'Time to limit', value: timeToLimitMin === null ? 'No crossing' : `${round(timeToLimitMin, 1)} min` },
    ],
    checks,
    files: [
      { name: 'thermal-transient.svg', mime: 'image/svg+xml', data: svg },
      { name: 'thermal-screen.md', mime: 'text/markdown', data: report },
    ],
    hold: checks.some((c) => !c.pass),
    caveat: 'Single-capacitance lumped bulk-air estimate; does not model local hotspots, radiation view factors, or material UL ratings.',
  };
}

export function runAdapter(adapter: AdapterId, params: AdapterParams): AdapterPacket {
  switch (adapter) {
    case 'plate':
      return buildPlatePacket(params.plate);
    case 'bracket':
      return buildBracketPacket(params.bracket);
    case 'enclosure':
      return buildEnclosurePacket(params.enclosure);
    case 'divider':
      return buildDividerPacket(params.divider);
    case 'rc-filter':
      return buildRcFilterPacket(params['rc-filter']);
    case 'process':
      return buildProcessPacket(params.process);
    case 'thermal':
      return buildThermalPacket(params.thermal);
  }
}

// Pure CRC32 + uncompressed ZIP writer + SHA-256 manifest
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const hash = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildZip(entries: Array<{ name: string; bytes: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.bytes);
    const size = entry.bytes.length;

    const local = new Uint8Array(30 + nameBytes.length + size);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(entry.bytes, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...locals, ...centrals, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

export async function buildProjectCaseZip(
  workspace: WorkspaceState,
  packet: AdapterPacket,
  extraFiles: GeneratedFile[] = []
): Promise<{ zipBytes: Uint8Array; manifestFiles: Array<{ name: string; sha256: string; bytes: number }> }> {
  const enc = new TextEncoder();
  const rawEntries: Array<{ name: string; bytes: Uint8Array }> = [];

  for (const f of packet.files) {
    const bytes = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    rawEntries.push({ name: `engineering/${f.name}`, bytes });
  }

  for (const ef of extraFiles) {
    const bytes = typeof ef.data === 'string' ? enc.encode(ef.data) : ef.data;
    rawEntries.push({ name: ef.name, bytes });
  }

  rawEntries.push({
    name: 'workspace.json',
    bytes: enc.encode(JSON.stringify({ format: 'DesignLoopWorkspace/2', state: workspace }, null, 2)),
  });

  const manifestFiles: Array<{ name: string; sha256: string; bytes: number }> = [];
  for (const e of rawEntries) {
    manifestFiles.push({
      name: e.name,
      sha256: await sha256Hex(e.bytes),
      bytes: e.bytes.length,
    });
  }

  const manifest = {
    format: 'DesignLoopCaseManifest/1',
    status: 'DRAFT_NOT_RELEASED',
    briefTitle: workspace.brief.title,
    briefRev: workspace.brief.rev,
    adapter: packet.adapter,
    generatedAt: new Date().toISOString(),
    files: manifestFiles,
  };

  rawEntries.push({
    name: 'MANIFEST.json',
    bytes: enc.encode(JSON.stringify(manifest, null, 2)),
  });

  return {
    zipBytes: buildZip(rawEntries),
    manifestFiles,
  };
}

export function triggerDownload(filename: string, data: string | Uint8Array, mime: string): void {
  const part = typeof data === 'string' ? data : new Uint8Array(data);
  const blob = new Blob([part], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// PBKDF2 + AES-GCM passphrase-protected backup helpers
export async function encryptBackup(workspace: WorkspaceState, passphrase: string): Promise<string> {
  if (passphrase.length < 8) {
    throw new Error('Choose a passphrase of at least 8 characters.');
  }
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const plain = enc.encode(JSON.stringify({ format: 'DesignLoopWorkspace/2', state: workspace }));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
  return JSON.stringify(
    {
      format: 'DesignLoopProtectedBackup/1',
      kdf: 'PBKDF2-SHA256',
      iterations: 150000,
      salt: b64(salt),
      iv: b64(iv),
      ciphertext: b64(new Uint8Array(cipher)),
    },
    null,
    2
  );
}

export async function decryptBackup(payloadText: string, passphrase: string): Promise<WorkspaceState> {
  const parsed = JSON.parse(payloadText);
  if (parsed?.format !== 'DesignLoopProtectedBackup/1') {
    throw new Error('Not a valid Design Loop Studio protected backup file.');
  }
  const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const enc = new TextEncoder();
  const salt = fromB64(parsed.salt);
  const iv = fromB64(parsed.iv);
  const cipher = fromB64(parsed.ciphertext);
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: parsed.iterations || 150000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  const decoded = JSON.parse(new TextDecoder().decode(plain));
  if (!decoded?.state?.brief) {
    throw new Error('Decrypted payload is missing workspace state.');
  }
  return decoded.state as WorkspaceState;
}
