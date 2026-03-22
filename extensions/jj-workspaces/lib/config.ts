import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface WorkspacesConfig {
  workspaceRoot?: string;
  defaultRevision?: string;
}

function expandHome(input: string): string {
  if (input === "~") return os.homedir();
  if (input.startsWith("~/")) return path.join(os.homedir(), input.slice(2));
  return input;
}

function readJsonIfExists(filePath: string | null): WorkspacesConfig {
  if (!filePath || !fs.existsSync(filePath)) return {};

  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as WorkspacesConfig;
  } catch {
    return {};
  }
}

function findNearestProjectConfig(startDir: string): string | null {
  let current = startDir;

  while (true) {
    const candidate = path.join(current, ".pi", "jj-workspaces.json");
    if (fs.existsSync(candidate)) return candidate;

    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function loadConfig(cwd: string): Required<WorkspacesConfig> {
  const globalConfigPath = path.join(os.homedir(), ".pi", "agent", "jj-workspaces.json");
  const projectConfigPath = findNearestProjectConfig(cwd);
  const merged = {
    workspaceRoot: path.join(os.homedir(), "workspaces"),
    defaultRevision: "@",
    ...readJsonIfExists(globalConfigPath),
    ...readJsonIfExists(projectConfigPath),
  };

  return {
    workspaceRoot: expandHome(merged.workspaceRoot),
    defaultRevision: merged.defaultRevision,
  };
}
