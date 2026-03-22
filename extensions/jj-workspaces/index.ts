import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { Text } from "@mariozechner/pi-tui";
import { Type } from "@sinclair/typebox";
import { loadConfig } from "./lib/config.js";
import {
  canonicalPath,
  createWorkspace,
  currentRevision,
  currentWorkspaceName,
  getRepoRoot,
  listWorkspaces as listJjWorkspaces,
  type WorkspaceInfo,
} from "./lib/jj.js";
import { parseNameAndRevision, sanitizeWorkspaceName } from "./lib/naming.js";
import { loadShared } from "./lib/shared.js";
import { createLinkedWorkItem } from "./lib/work-items.js";

interface CreateResult {
  repoId: string;
  workspaceId: string;
  workItemId?: string;
  workspaceName: string;
  workspacePath: string;
  revision: string;
}

interface RegisteredWorkspaceRow {
  id: string;
  name: string;
  path: string;
  health: string;
  linkedWorkItemId?: string;
  workItemTitle?: string;
  workItemStatus?: string;
  current: boolean;
}

function renderRegisteredList(workspaces: RegisteredWorkspaceRow[]): string {
  return [
    "# registered jj workspaces",
    "",
    ...workspaces.map((workspace) => {
      const workItem = workspace.workItemTitle
        ? ` | work item: ${workspace.workItemTitle}${workspace.workItemStatus ? ` [${workspace.workItemStatus}]` : ""}`
        : "";
      return `- ${workspace.current ? "*" : " "} ${workspace.name} [${workspace.health}]${workspace.path ? ` — ${workspace.path}` : ""}${workItem}`;
    }),
  ].join("\n");
}

async function ensureRepoRegistered(cwd: string, overrideName?: string): Promise<{ shared: any; repo: any }> {
  const shared = await loadShared();
  await shared.initializeRegistry(cwd);
  const repoRoot = getRepoRoot(cwd);
  const canonicalRepoPath = canonicalPath(repoRoot);
  const repos = await shared.listRepos(cwd, true);
  const existing = repos.find((repo: any) => repo.canonicalPath === canonicalRepoPath);
  if (existing) return { shared, repo: existing };

  const repo = await shared.addRepo(
    cwd,
    {
      name: overrideName?.trim() || repoRoot.split("/").pop() || "repo",
      rootPath: repoRoot,
      canonicalPath: canonicalRepoPath,
      defaultBase: loadConfig(cwd).defaultRevision,
    },
    { source: "workspaces", processId: process.pid },
  );
  return { shared, repo };
}

async function syncCurrentRepoWorkspaces(cwd: string): Promise<{ repo: any; rows: RegisteredWorkspaceRow[] }> {
  const { shared, repo } = await ensureRepoRegistered(cwd);
  const jjWorkspaces = listJjWorkspaces(cwd);
  const registered = await shared.listWorkspaces(cwd, { repoId: repo.id, includeArchived: true });
  const workItems = await shared.listWorkItems(cwd, { repoId: repo.id, includeArchived: true });

  for (const workspace of jjWorkspaces) {
    const canonicalWorkspacePath = canonicalPath(workspace.path || cwd);
    const existing = registered.find((item: any) => item.canonicalPath === canonicalWorkspacePath);
    const patch = {
      path: workspace.path || cwd,
      canonicalPath: canonicalWorkspacePath,
      currentRevision: currentRevision(workspace.path || cwd),
      health: "healthy",
      lastSyncedAt: Date.now(),
    };

    if (existing) {
      await shared.updateWorkspace(cwd, existing.id, patch, { source: "workspaces", processId: process.pid });
    } else {
      await shared.registerWorkspace(
        cwd,
        {
          repoId: repo.id,
          name: workspace.name,
          path: workspace.path || cwd,
          canonicalPath: canonicalWorkspacePath,
          baseTarget: loadConfig(cwd).defaultRevision,
          currentRevision: patch.currentRevision,
          health: "healthy",
        },
        { source: "workspaces", processId: process.pid },
      );
    }
  }

  const refreshed = await shared.listWorkspaces(cwd, { repoId: repo.id, includeArchived: false });
  const refreshedItems = await shared.listWorkItems(cwd, { repoId: repo.id, includeArchived: true });
  const currentName = currentWorkspaceName(cwd);

  return {
    repo,
    rows: refreshed.map((workspace: any) => {
      const workItem = refreshedItems.find((item: any) => item.workspaceId === workspace.id && item.status !== "archived");
      return {
        id: workspace.id,
        name: workspace.name,
        path: workspace.path,
        health: workspace.health,
        linkedWorkItemId: workItem?.id,
        workItemTitle: workItem?.title,
        workItemStatus: workItem?.status,
        current: workspace.name === currentName,
      } satisfies RegisteredWorkspaceRow;
    }),
  };
}

async function createAndRegisterWorkspace(options: {
  cwd: string;
  rawName: string;
  revision?: string;
  createWorkItem?: boolean;
  workItemTitle?: string;
}): Promise<CreateResult> {
  const workspaceName = sanitizeWorkspaceName(options.rawName);
  if (!workspaceName) {
    throw new Error("Workspace name is empty after sanitization.");
  }

  const config = loadConfig(options.cwd);
  const revision = options.revision ?? config.defaultRevision;
  const result = createWorkspace(options.cwd, config.workspaceRoot, workspaceName, revision);
  const { shared, repo } = await ensureRepoRegistered(options.cwd);

  const workspaceRecord = await shared.registerWorkspace(
    options.cwd,
    {
      repoId: repo.id,
      name: workspaceName,
      path: result.workspacePath,
      canonicalPath: canonicalPath(result.workspacePath),
      baseTarget: revision,
      currentRevision: currentRevision(result.workspacePath),
      health: "healthy",
    },
    { source: "workspaces", processId: process.pid },
  );

  let workItemId: string | undefined;
  if (options.createWorkItem) {
    const workItem = await createLinkedWorkItem({
      cwd: options.cwd,
      repoId: repo.id,
      workspaceId: workspaceRecord.id,
      title: options.workItemTitle?.trim() || options.rawName.trim(),
      baseTarget: revision,
    });
    workItemId = workItem.id;
  }

  return {
    repoId: repo.id,
    workspaceId: workspaceRecord.id,
    workItemId,
    workspaceName,
    workspacePath: result.workspacePath,
    revision,
  };
}

export default function jjWorkspacesExtension(pi: ExtensionAPI) {
  pi.registerTool({
    name: "jj_workspace_create",
    label: "JJ Workspace Create",
    description: "Create a new jj workspace and register it in the shared jj-suite registry.",
    promptSnippet: "Create and register a new jj workspace for the current repository.",
    parameters: Type.Object({
      name: Type.String({ description: "Workspace name" }),
      revision: Type.Optional(Type.String({ description: "Base revision, default from config" })),
      cwd: Type.Optional(Type.String({ description: "Repository cwd. Defaults to current cwd." })),
      createWorkItem: Type.Optional(Type.Boolean({ description: "Create a linked work item", default: false })),
      workItemTitle: Type.Optional(Type.String({ description: "Optional linked work item title" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const details = await createAndRegisterWorkspace({
        cwd: params.cwd ?? ctx.cwd,
        rawName: params.name,
        revision: params.revision,
        createWorkItem: params.createWorkItem,
        workItemTitle: params.workItemTitle,
      });

      return {
        content: [{ type: "text", text: `Created workspace ${details.workspaceName} at ${details.workspacePath}` }],
        details,
      };
    },
    renderCall(args, theme) {
      return new Text(
        `${theme.fg("toolTitle", theme.bold("jj_workspace_create"))}\n${theme.fg("accent", args.name)}${theme.fg("muted", ` @ ${args.revision || loadConfig(process.cwd()).defaultRevision}`)}`,
        0,
        0,
      );
    },
  });

  pi.registerCommand("ws-sync", {
    description: "Register and refresh jj workspaces for the current repo in the shared registry",
    handler: async (_args, ctx) => {
      const { rows } = await syncCurrentRepoWorkspaces(ctx.cwd);
      ctx.ui.setEditorText(renderRegisteredList(rows));
      ctx.ui.notify(`Synced ${rows.length} workspaces`, "success");
    },
  });

  pi.registerCommand("ws-new", {
    description: "Create and register a new jj workspace: /ws-new <name> [revision]",
    handler: async (args, ctx) => {
      const parsed = parseNameAndRevision(args);
      if (!parsed.name) {
        ctx.ui.notify("Usage: /ws-new <name> [revision]", "error");
        return;
      }

      const result = await createAndRegisterWorkspace({
        cwd: ctx.cwd,
        rawName: parsed.name,
        revision: parsed.revision,
      });
      ctx.ui.notify(`Created ${result.workspaceName}`, "success");
      ctx.ui.setEditorText(`cd ${result.workspacePath}`);
    },
  });

  pi.registerCommand("ws-new-task", {
    description: "Create a new workspace and a linked work item: /ws-new-task <name> [revision]",
    handler: async (args, ctx) => {
      const parsed = parseNameAndRevision(args);
      if (!parsed.name) {
        ctx.ui.notify("Usage: /ws-new-task <name> [revision]", "error");
        return;
      }

      const result = await createAndRegisterWorkspace({
        cwd: ctx.cwd,
        rawName: parsed.name,
        revision: parsed.revision,
        createWorkItem: true,
        workItemTitle: parsed.name,
      });
      ctx.ui.notify(`Created ${result.workspaceName} and linked work item`, "success");
      ctx.ui.setEditorText(`cd ${result.workspacePath}`);
    },
  });

  pi.registerCommand("ws-list", {
    description: "List registered jj workspaces for the current repository",
    handler: async (_args, ctx) => {
      const { rows } = await syncCurrentRepoWorkspaces(ctx.cwd);
      if (rows.length === 0) {
        ctx.ui.notify("No registered jj workspaces found", "info");
        return;
      }
      ctx.ui.setEditorText(renderRegisteredList(rows));
      ctx.ui.notify("Inserted registered workspace list into the editor", "info");
    },
  });

  pi.registerCommand("ws-info", {
    description: "Show current workspace info from the shared registry",
    handler: async (_args, ctx) => {
      const current = currentWorkspaceName(ctx.cwd);
      if (!current) {
        ctx.ui.notify("No current workspace detected", "warning");
        return;
      }

      const { shared, repo } = await ensureRepoRegistered(ctx.cwd);
      const workspaces = await shared.listWorkspaces(ctx.cwd, { repoId: repo.id, includeArchived: true });
      const workspace = workspaces.find((item: any) => item.name === current);
      if (!workspace) {
        ctx.ui.notify("Current workspace is not registered. Run /ws-sync first.", "warning");
        return;
      }
      const workItems = await shared.listWorkItems(ctx.cwd, { workspaceId: workspace.id, includeArchived: true });
      const linked = workItems.find((item: any) => item.status !== "archived");
      ctx.ui.setEditorText(
        [
          "# workspace info",
          "",
          `- id: ${workspace.id}`,
          `- name: ${workspace.name}`,
          `- path: ${workspace.path || ctx.cwd}`,
          `- health: ${workspace.health}`,
          `- base target: ${workspace.baseTarget || "(none)"}`,
          `- current revision: ${workspace.currentRevision || "(unknown)"}`,
          `- linked work item: ${linked ? `${linked.title} [${linked.status}]` : "(none)"}`,
        ].join("\n"),
      );
      ctx.ui.notify(`Workspace: ${current}`, "info");
    },
  });

  pi.registerCommand("ws-archive", {
    description: "Archive a registered workspace record: /ws-archive <name>",
    handler: async (args, ctx) => {
      const name = sanitizeWorkspaceName(args.trim());
      if (!name) {
        ctx.ui.notify("Usage: /ws-archive <name>", "error");
        return;
      }

      const { shared, repo } = await ensureRepoRegistered(ctx.cwd);
      const workspaces = await shared.listWorkspaces(ctx.cwd, { repoId: repo.id, includeArchived: true });
      const workspace = workspaces.find((item: any) => item.name === name);
      if (!workspace) {
        ctx.ui.notify(`Workspace not found: ${name}`, "error");
        return;
      }

      await shared.archiveWorkspace(ctx.cwd, workspace.id, { source: "workspaces", processId: process.pid });
      ctx.ui.notify(`Archived ${name}`, "warning");
    },
  });

  pi.on("session_start", async (_event, ctx) => {
    try {
      const current = currentWorkspaceName(ctx.cwd);
      if (current) {
        await syncCurrentRepoWorkspaces(ctx.cwd);
        ctx.ui.setStatus("jj-workspaces", ctx.ui.theme.fg("accent", `ws:${current}`));
      }
    } catch {
      // Ignore non-jj directories.
    }
  });
}
