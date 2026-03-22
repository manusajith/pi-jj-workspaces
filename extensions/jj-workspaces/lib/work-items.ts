import { loadShared } from "./shared.js";

export async function createLinkedWorkItem(options: {
  cwd: string;
  repoId: string;
  workspaceId: string;
  title: string;
  baseTarget: string;
}): Promise<{ id: string; title: string }> {
  const shared = await loadShared();
  const workItem = await shared.createWorkItem(
    options.cwd,
    {
      repoId: options.repoId,
      workspaceId: options.workspaceId,
      title: options.title,
      kind: "feature",
      status: "ready",
      baseTarget: options.baseTarget,
    },
    { source: "workspaces", processId: process.pid },
  );

  await shared.linkWorkspaceToWorkItem(options.cwd, options.workspaceId, workItem.id, {
    source: "workspaces",
    processId: process.pid,
  });

  return { id: workItem.id, title: workItem.title };
}
