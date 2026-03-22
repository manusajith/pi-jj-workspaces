import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { Text } from "@mariozechner/pi-tui";
import { Type } from "@sinclair/typebox";
import { loadConfig } from "./lib/config.js";
import { createWorkspace, currentWorkspaceName, listWorkspaces, type WorkspaceInfo } from "./lib/jj.js";
import { parseNameAndRevision, sanitizeWorkspaceName } from "./lib/naming.js";

interface CreateResult {
  workspaceName: string;
  workspacePath: string;
  revision: string;
}

function renderList(workspaces: WorkspaceInfo[]): string {
  return [
    "# jj workspaces",
    "",
    ...workspaces.map((workspace) =>
      `- ${workspace.current ? "*" : " "} ${workspace.name}${workspace.path ? ` — ${workspace.path}` : ""}`,
    ),
  ].join("\n");
}

export default function jjWorkspacesExtension(pi: ExtensionAPI) {
  pi.registerTool({
    name: "jj_workspace_create",
    label: "JJ Workspace Create",
    description: "Create a new jj workspace under a configured workspace root.",
    promptSnippet: "Create a new jj workspace for the current repository.",
    parameters: Type.Object({
      name: Type.String({ description: "Workspace name" }),
      revision: Type.Optional(Type.String({ description: "Base revision, default @" })),
      cwd: Type.Optional(Type.String({ description: "Repository cwd. Defaults to current cwd." })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const cwd = params.cwd ?? ctx.cwd;
      const config = loadConfig(cwd);
      const workspaceName = sanitizeWorkspaceName(params.name);
      if (!workspaceName) {
        return {
          content: [{ type: "text", text: "Workspace name is empty after sanitization." }],
          details: {},
        };
      }

      const result = createWorkspace(cwd, config.workspaceRoot, workspaceName, params.revision ?? config.defaultRevision);
      const details: CreateResult = {
        workspaceName,
        workspacePath: result.workspacePath,
        revision: params.revision ?? config.defaultRevision,
      };

      return {
        content: [{ type: "text", text: `Created workspace ${workspaceName} at ${result.workspacePath}` }],
        details,
      };
    },
    renderCall(args, theme) {
      return new Text(
        `${theme.fg("toolTitle", theme.bold("jj_workspace_create"))}\n${theme.fg("accent", args.name)}${theme.fg("muted", ` @ ${args.revision || "@"}`)}`,
        0,
        0,
      );
    },
  });

  pi.registerCommand("ws-new", {
    description: "Create a new jj workspace: /ws-new <name> [revision]",
    handler: async (args, ctx) => {
      const parsed = parseNameAndRevision(args);
      if (!parsed.name) {
        ctx.ui.notify("Usage: /ws-new <name> [revision]", "error");
        return;
      }

      const config = loadConfig(ctx.cwd);
      const workspaceName = sanitizeWorkspaceName(parsed.name);
      const result = createWorkspace(ctx.cwd, config.workspaceRoot, workspaceName, parsed.revision ?? config.defaultRevision);
      ctx.ui.notify(`Created ${workspaceName}`, "success");
      ctx.ui.setEditorText(`cd ${result.workspacePath}`);
    },
  });

  pi.registerCommand("ws-list", {
    description: "List jj workspaces for the current repository",
    handler: async (_args, ctx) => {
      const workspaces = listWorkspaces(ctx.cwd);
      if (workspaces.length === 0) {
        ctx.ui.notify("No jj workspaces found", "info");
        return;
      }
      ctx.ui.setEditorText(renderList(workspaces));
      ctx.ui.notify("Inserted workspace list into the editor", "info");
    },
  });

  pi.registerCommand("ws-info", {
    description: "Show current workspace info",
    handler: async (_args, ctx) => {
      const current = currentWorkspaceName(ctx.cwd);
      if (!current) {
        ctx.ui.notify("No current workspace detected", "warning");
        return;
      }
      const workspace = listWorkspaces(ctx.cwd).find((item) => item.name === current);
      ctx.ui.setEditorText(
        [
          "# workspace info",
          "",
          `- name: ${workspace?.name ?? current}`,
          `- path: ${workspace?.path || ctx.cwd}`,
        ].join("\n"),
      );
      ctx.ui.notify(`Workspace: ${current}`, "info");
    },
  });

  pi.on("session_start", async (_event, ctx) => {
    try {
      const current = currentWorkspaceName(ctx.cwd);
      if (current) {
        ctx.ui.setStatus("jj-workspaces", ctx.ui.theme.fg("accent", `ws:${current}`));
      }
    } catch {
      // Ignore non-jj directories.
    }
  });
}
