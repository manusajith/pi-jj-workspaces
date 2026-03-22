export function sanitizeWorkspaceName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 64);
}

export function parseNameAndRevision(input: string): { name: string; revision?: string } {
  const parts = input.trim().split(/\s+/).filter(Boolean);
  return {
    name: parts[0] ?? "",
    revision: parts[1],
  };
}
