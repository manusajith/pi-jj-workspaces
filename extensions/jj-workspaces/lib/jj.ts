import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export interface WorkspaceInfo {
  name: string;
  path: string;
  current: boolean;
}

export interface WorkspaceCreateResult {
  repoRoot: string;
  repoName: string;
  workspacePath: string;
}

function runJj(args: string[], cwd: string): string {
  const result = spawnSync("jj", args, {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });

  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `jj ${args.join(" ")} failed`);
  }

  return result.stdout.trim();
}

export function getRepoRoot(cwd: string): string {
  return runJj(["root"], cwd);
}

export function createWorkspace(
  cwd: string,
  workspaceRoot: string,
  workspaceName: string,
  revision: string,
): WorkspaceCreateResult {
  const repoRoot = getRepoRoot(cwd);
  const repoName = path.basename(repoRoot);
  const workspacePath = path.join(workspaceRoot, `${repoName}-${workspaceName}`);

  if (fs.existsSync(workspacePath)) {
    throw new Error(`Workspace already exists: ${workspacePath}`);
  }

  fs.mkdirSync(workspaceRoot, { recursive: true });
  runJj(["workspace", "add", workspacePath, "--name", workspaceName, "-r", revision], cwd);

  return { repoRoot, repoName, workspacePath };
}

export function listWorkspaces(cwd: string): WorkspaceInfo[] {
  const output = runJj(["workspace", "list", "--color=never"], cwd);
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const current = line.startsWith("*");
      const normalized = current ? line.slice(1).trim() : line;
      const parts = normalized.split(/\s+/);
      const name = parts[0] ?? normalized;
      const pathMatch = normalized.match(/\(([^)]+)\)$/);
      return {
        name,
        path: pathMatch?.[1] ?? "",
        current,
      } satisfies WorkspaceInfo;
    });
}

export function currentWorkspaceName(cwd: string): string | null {
  return listWorkspaces(cwd).find((workspace) => workspace.current)?.name ?? null;
}

export function currentRevision(cwd: string): string {
  return runJj(["log", "-r", "@", "--no-graph", "-T", "commit_id.short()"], cwd);
}

export function canonicalPath(input: string): string {
  try {
    return fs.realpathSync(input);
  } catch {
    return input;
  }
}
