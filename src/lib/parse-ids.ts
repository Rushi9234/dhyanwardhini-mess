export interface ParseIdsResult {
  ids: number[];
  bad: string[];
}

export function parseIds(input: string): ParseIdsResult {
  const seen = new Set<number>();
  const ids: number[] = [];
  const bad: string[] = [];

  const normalized = input.replace(/\s*[-–]\s*/g, '-');
  const tokens = normalized.split(/[\s,]+/).filter(Boolean);

  for (const token of tokens) {
    const match = token.match(/^(\d{1,5})(?:-(\d{1,5}))?$/);
    if (!match) {
      bad.push(token);
      continue;
    }

    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;

    if (start <= 0 || end < start || end - start >= 1000) {
      bad.push(token);
      continue;
    }

    for (let id = start; id <= end; id++) {
      if (!seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
  }

  return { ids, bad };
}
