// 参考答案：StarMall 首屏渲染流水线 + 事件循环
export const FRAME_BUDGET_MS = 16.7;
export const RENDER_PHASES = ['js', 'style', 'layout', 'paint', 'composite'];

const round2 = (n) => Math.round(n * 100) / 100;

const isValidJob = (job) =>
  job !== null &&
  typeof job === 'object' &&
  typeof job.id === 'string' &&
  job.id.trim().length > 0 &&
  RENDER_PHASES.includes(job.phase) &&
  Number.isFinite(job.costMs) &&
  job.costMs > 0;

export function normalizeRenderJobs(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const result = [];

  for (const job of raw) {
    if (!isValidJob(job)) continue;
    const id = job.id.trim();
    if (seen.has(id)) continue;
    const costMs = round2(job.costMs);
    if (costMs <= 0) continue;
    seen.add(id);
    result.push({ id, phase: job.phase, costMs });
  }

  return result;
}

export function planFrames(jobs, options = {}) {
  if (!Array.isArray(jobs)) throw new TypeError('jobs must be an array');

  const { budgetMs = FRAME_BUDGET_MS, maxFrames = Infinity } = options ?? {};
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) {
    throw new RangeError(`budgetMs must be a positive finite number: ${budgetMs}`);
  }
  if (maxFrames !== Infinity && (!Number.isInteger(maxFrames) || maxFrames < 0)) {
    throw new RangeError(`maxFrames must be a non-negative integer: ${maxFrames}`);
  }

  const frames = [];
  const deferred = [];
  let current = null;

  const close = () => {
    if (!current) return;
    const loadMs = round2(current.loadMs);
    frames.push({
      index: frames.length,
      jobIds: current.jobIds,
      loadMs,
      overspent: loadMs > budgetMs,
    });
    current = null;
  };

  for (const job of jobs) {
    if (!isValidJob(job)) continue;
    const costMs = round2(job.costMs);
    if (costMs <= 0) continue;

    if (!current) {
      if (frames.length >= maxFrames) {
        deferred.push(job.id);
        continue;
      }
      current = { jobIds: [job.id], loadMs: costMs };
      continue;
    }

    const nextLoad = round2(current.loadMs + costMs);
    if (nextLoad <= budgetMs) {
      current.jobIds.push(job.id);
      current.loadMs = nextLoad;
      continue;
    }

    close();
    if (frames.length >= maxFrames) {
      deferred.push(job.id);
      continue;
    }
    current = { jobIds: [job.id], loadMs: costMs };
  }

  close();
  return { frames, deferred };
}

export function detectForcedLayout(ops) {
  if (!Array.isArray(ops)) throw new TypeError('ops must be an array');

  const forced = [];
  let dirty = false;
  let lastWrite = null;

  ops.forEach((op, index) => {
    if (!op || typeof op !== 'object') return;
    const target = typeof op.target === 'string' ? op.target : '';

    if (op.type === 'write') {
      dirty = true;
      lastWrite = target;
      return;
    }

    if (op.type === 'read') {
      if (dirty) {
        forced.push({ index, target, causedBy: lastWrite });
        dirty = false;
      }
      return;
    }

    if (op.type === 'frame') {
      dirty = false;
      lastWrite = null;
    }
  });

  return forced;
}

const COMPOSITE_ONLY = new Set(['transform', 'opacity', 'filter']);
const PAINT_ONLY = new Set([
  'color',
  'background',
  'background-color',
  'background-image',
  'border-color',
  'border-radius',
  'box-shadow',
  'text-shadow',
  'outline',
  'visibility',
  'fill',
  'stroke',
  'text-decoration',
]);

export function stagesForStyleChange(property) {
  if (typeof property !== 'string' || property.trim() === '') {
    throw new TypeError('property must be a non-empty string');
  }
  const name = property.trim().toLowerCase();

  if (COMPOSITE_ONLY.has(name)) return ['composite'];
  if (PAINT_ONLY.has(name)) return ['paint', 'composite'];
  // width/height/margin/top 等布局属性，以及未列出的属性：保守按 layout 处理。
  return ['layout', 'paint', 'composite'];
}

export function simulateEventLoop(steps) {
  if (!Array.isArray(steps)) throw new TypeError('steps must be an array');

  const groups = { sync: [], microtask: [], raf: [], timeout: [] };
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    if (!Object.prototype.hasOwnProperty.call(groups, step.kind)) continue;
    if (typeof step.label !== 'string' || step.label.trim() === '') continue;
    groups[step.kind].push(step.label);
  }

  return [...groups.sync, ...groups.microtask, ...groups.raf, ...groups.timeout];
}
