export function normalizeTagName(name: string): string {
  return name.trim().normalize('NFKC').toLowerCase();
}

export function dedupeTagNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const name of names) {
    const normalized = normalizeTagName(name);

    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(name.trim());
    }
  }

  return result;
}
