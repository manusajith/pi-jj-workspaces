export interface SharedApi {
  addRepo: Function;
  archiveWorkspace: Function;
  createWorkItem: Function;
  initializeRegistry: Function;
  linkWorkspaceToWorkItem: Function;
  listRepos: Function;
  listWorkItems: Function;
  listWorkspaces: Function;
  registerWorkspace: Function;
  updateWorkspace: Function;
}

let sharedPromise: Promise<SharedApi> | null = null;

export async function loadShared(): Promise<SharedApi> {
  if (!sharedPromise) {
    sharedPromise = (async () => {
      try {
        return (await import("pi-jj-shared")) as unknown as SharedApi;
      } catch {
        return (await import(new URL("../../../../pi-jj-shared/extensions/jj-shared/lib/index.ts", import.meta.url).href)) as unknown as SharedApi;
      }
    })();
  }

  return sharedPromise;
}
