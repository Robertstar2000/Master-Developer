import type {
  DeliveryTask,
  EvidenceClaim,
  ProjectRequirement,
  StageId,
  WorkspaceState,
} from './types';

export interface NextActionRecommendation {
  title: string;
  reason: string;
  targetTab: 'home' | 'engineering' | 'evidence' | 'delivery';
  severity: 'info' | 'warn' | 'block';
}

export function getLatestRequirements(reqs: ProjectRequirement[]): ProjectRequirement[] {
  const superseded = new Set(reqs.map((r) => r.supersedes).filter(Boolean));
  return reqs.filter((r) => !superseded.has(r.id));
}

export function getVerificationStatus(
  ws: WorkspaceState,
  req: ProjectRequirement
): { verified: boolean; label: string } {
  const matching = ws.verifications.filter(
    (v) => v.requirementId === req.id && v.requirementRev === req.rev
  );
  if (matching.length === 0) {
    return { verified: false, label: 'Open' };
  }
  const latest = matching[matching.length - 1];
  if (latest.result === 'fail') {
    return { verified: false, label: `${latest.method} fail recorded` };
  }
  return { verified: true, label: `${latest.method} pass recorded` };
}

export function getUnverifiedMustRequirements(ws: WorkspaceState): ProjectRequirement[] {
  return getLatestRequirements(ws.requirements).filter(
    (r) => r.priority === 'must' && !getVerificationStatus(ws, r).verified
  );
}

export function recommendNextAction(
  ws: WorkspaceState,
  adapterHold: boolean
): NextActionRecommendation {
  const openBlocker = ws.blockers.find((b) => b.status === 'open');
  if (openBlocker) {
    return {
      title: `Resolve open blocker: ${openBlocker.title}`,
      reason: `Active blocker in ${openBlocker.stage} (${openBlocker.phase}). Do not advance release until resolved.`,
      targetTab: 'home',
      severity: 'block',
    };
  }

  const staleStage = ws.stages.find((s) => s.status === 'stale');
  if (staleStage) {
    return {
      title: `Recheck stale ${staleStage.label} stage`,
      reason: 'An upstream brief or requirement change flagged downstream records as stale.',
      targetTab: 'evidence',
      severity: 'warn',
    };
  }

  if (adapterHold) {
    return {
      title: 'Clear engineering screening hold',
      reason: 'One or more deterministic engineering checks failed bounds. Adjust inputs or log a blocker.',
      targetTab: 'engineering',
      severity: 'block',
    };
  }

  const unverifiedMust = getUnverifiedMustRequirements(ws);
  if (unverifiedMust.length > 0 && ws.stages.find((s) => s.id === 'engineer')?.status !== 'pending') {
    return {
      title: `Verify ${unverifiedMust.length} mandatory requirement(s)`,
      reason: `Review gate blocks release until all "must" requirements have a passing verification record (${unverifiedMust[0].id}).`,
      targetTab: 'evidence',
      severity: 'warn',
    };
  }

  const nextStage = ws.stages.find((s) => s.status !== 'approved');
  if (nextStage) {
    return {
      title:
        nextStage.status === 'pending'
          ? `Draft ${nextStage.label} stage`
          : `Review and approve ${nextStage.label} stage`,
      reason:
        ws.brief.mode === 'yolo'
          ? 'YOLO mode can advance reversible draft stages automatically, pausing before formal release.'
          : 'Guided mode waits for operator confirmation at each controlled handoff.',
      targetTab: nextStage.id === 'engineer' ? 'engineering' : nextStage.id === 'plan' ? 'delivery' : 'home',
      severity: 'info',
    };
  }

  return {
    title: 'Download complete project case ZIP',
    reason: 'All draft stages are approved locally. Export the SHA-256 manifest package for independent review.',
    targetTab: 'engineering',
    severity: 'info',
  };
}

// Unit normalization & numeric conflict detection (matches RCH-03 / tests/studio-modern-integration.test.mjs)
export function normalizeClaim(claim: EvidenceClaim): { family: string; siValue: number; baseUnit: string } {
  switch (claim.unit) {
    case 'mm':
      return { family: 'length', siValue: claim.value, baseUnit: 'mm' };
    case 'cm':
      return { family: 'length', siValue: claim.value * 10, baseUnit: 'mm' };
    case 'm':
      return { family: 'length', siValue: claim.value * 1000, baseUnit: 'mm' };
    case 'C':
      return { family: 'temperature', siValue: claim.value, baseUnit: 'C' };
    case 'K':
      return { family: 'temperature', siValue: claim.value - 273.15, baseUnit: 'C' };
    case 's':
      return { family: 'duration', siValue: claim.value, baseUnit: 's' };
    case 'min':
      return { family: 'duration', siValue: claim.value * 60, baseUnit: 's' };
    case 'h':
      return { family: 'duration', siValue: claim.value * 3600, baseUnit: 's' };
    case 'V':
      return { family: 'voltage', siValue: claim.value, baseUnit: 'V' };
    case 'ohm':
      return { family: 'resistance', siValue: claim.value, baseUnit: 'ohm' };
  }
}

export interface ClaimConflict {
  parameter: string;
  scope: string;
  a: EvidenceClaim;
  b: EvidenceClaim;
  diffBase: number;
  baseUnit: string;
}

export function detectClaimConflicts(claims: EvidenceClaim[]): ClaimConflict[] {
  const conflicts: ClaimConflict[] = [];
  for (let i = 0; i < claims.length; i++) {
    for (let j = i + 1; j < claims.length; j++) {
      const a = claims[i];
      const b = claims[j];
      if (
        a.parameter.trim().toLowerCase() === b.parameter.trim().toLowerCase() &&
        a.scope.trim().toLowerCase() === b.scope.trim().toLowerCase()
      ) {
        const na = normalizeClaim(a);
        const nb = normalizeClaim(b);
        if (na.family === nb.family && Math.abs(na.siValue - nb.siValue) > 1e-6) {
          conflicts.push({
            parameter: a.parameter,
            scope: a.scope,
            a,
            b,
            diffBase: Math.round(Math.abs(na.siValue - nb.siValue) * 1000) / 1000,
            baseUnit: na.baseUnit,
          });
        }
      }
    }
  }
  return conflicts;
}

// Dependency cycle check & critical path solver
export function analyzeSchedule(tasks: DeliveryTask[]): {
  valid: boolean;
  error?: string;
  criticalDays: number;
  criticalKeys: string[];
  missingDurations: string[];
} {
  const byKey = new Map(tasks.map((t) => [t.key, t]));
  const missingDurations = tasks
    .filter((t) => t.duration === '' || !Number.isFinite(Number(t.duration)) || Number(t.duration) <= 0)
    .map((t) => t.key);

  // Cycle check via DFS
  const state = new Map<string, 0 | 1 | 2>();
  const visit = (key: string): boolean => {
    const s = state.get(key) ?? 0;
    if (s === 1) return false;
    if (s === 2) return true;
    state.set(key, 1);
    const task = byKey.get(key);
    if (task) {
      for (const dep of task.dependsOn) {
        if (!byKey.has(dep)) continue;
        if (!visit(dep)) return false;
      }
    }
    state.set(key, 2);
    return true;
  };

  for (const t of tasks) {
    if (!visit(t.key)) {
      return {
        valid: false,
        error: `Dependency cycle detected involving task ${t.key}.`,
        criticalDays: 0,
        criticalKeys: [],
        missingDurations,
      };
    }
  }

  const memo = new Map<string, { days: number; path: string[] }>();
  const solve = (key: string): { days: number; path: string[] } => {
    const cached = memo.get(key);
    if (cached) return cached;
    const task = byKey.get(key);
    if (!task) return { days: 0, path: [] };
    const own = typeof task.duration === 'number' && Number.isFinite(task.duration) ? task.duration : 0;
    let best = { days: 0, path: [] as string[] };
    for (const dep of task.dependsOn) {
      if (!byKey.has(dep)) continue;
      const cand = solve(dep);
      if (cand.days > best.days) best = cand;
    }
    const res = { days: best.days + own, path: [...best.path, key] };
    memo.set(key, res);
    return res;
  };

  let overall = { days: 0, path: [] as string[] };
  for (const t of tasks) {
    const res = solve(t.key);
    if (res.days > overall.days) overall = res;
  }

  return {
    valid: true,
    criticalDays: Math.round(overall.days * 100) / 100,
    criticalKeys: overall.path,
    missingDurations,
  };
}

// Bench CSV parser & descriptive grader (matches tests/studio.test.mjs pass 07)
export interface BenchGrade {
  valid: boolean;
  error?: string;
  n: number;
  excluded: number;
  min?: number;
  median?: number;
  max?: number;
  mean?: number;
  sd?: number;
  verdict: 'pass' | 'fail' | 'invalid';
  summary: string;
}

export function gradeBenchCsv(
  csvText: string,
  column: string,
  criterionMin: number,
  criterionMax: number
): BenchGrade {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return {
      valid: false,
      n: 0,
      excluded: 0,
      verdict: 'invalid',
      summary: 'Provide header and at least one observation row.',
    };
  }
  const headers = lines[0].split(',').map((h) => h.trim());
  const colIdx = headers.indexOf(column.trim());
  if (colIdx === -1) {
    return {
      valid: false,
      n: 0,
      excluded: 0,
      verdict: 'invalid',
      summary: `Column "${column}" not found in CSV headers (${headers.join(', ')}).`,
    };
  }

  const values: number[] = [];
  let excluded = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const raw = cols[colIdx] ?? '';
    if (!raw) {
      excluded++;
      continue;
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      excluded++;
      continue;
    }
    values.push(num);
  }

  if (values.length === 0) {
    return {
      valid: false,
      n: 0,
      excluded,
      verdict: 'invalid',
      summary: 'No numeric observations found; no grade assigned.',
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const mid = Math.floor(n / 2);
  const median = n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const variance =
    n > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const allWithin = min >= criterionMin && max <= criterionMax;

  return {
    valid: true,
    n,
    excluded,
    min: Math.round(min * 10000) / 10000,
    median: Math.round(median * 10000) / 10000,
    max: Math.round(max * 10000) / 10000,
    mean: Math.round(mean * 10000) / 10000,
    sd: Math.round(sd * 10000) / 10000,
    verdict: allWithin ? 'pass' : 'fail',
    summary: allWithin
      ? `All ${n} valid observations lie inside [${criterionMin}, ${criterionMax}] (${excluded} missing/excluded).`
      : `Observation range [${min}, ${max}] exceeds prespecified criterion [${criterionMin}, ${criterionMax}].`,
  };
}

export function markDownstreamStale(ws: WorkspaceState, fromStage: StageId): WorkspaceState {
  const order: StageId[] = ['brief', 'research', 'develop', 'engineer', 'plan', 'review'];
  const idx = order.indexOf(fromStage);
  return {
    ...ws,
    stages: ws.stages.map((s) => {
      const sIdx = order.indexOf(s.id);
      if (sIdx >= idx && (s.status === 'draft' || s.status === 'approved')) {
        return { ...s, status: 'stale' };
      }
      return s;
    }),
  };
}
