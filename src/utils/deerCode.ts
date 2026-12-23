import { DeerRecord } from '../types/deer';

export function normalizeDeerCode(code?: string): string {
  return (code || '').trim().toUpperCase();
}

export function generateNextDeerCode(
  existingDeers: Pick<DeerRecord, 'deerCode'>[],
  offset = 0,
  extraCodes?: Iterable<string>
): string {
  const used = new Set<string>();
  let maxSeq = 0;

  const inspect = (raw?: string) => {
    const code = normalizeDeerCode(raw);
    if (!code) return;
    used.add(code);
    const match = code.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  };

  existingDeers.forEach((d) => inspect(d.deerCode));
  if (extraCodes) {
    for (const c of extraCodes) inspect(c);
  }

  let seq = maxSeq + 1 + Math.max(0, offset);
  let candidate = `LC-2026-${String(seq).padStart(4, '0')}`;
  while (used.has(candidate)) {
    seq += 1;
    candidate = `LC-2026-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}
