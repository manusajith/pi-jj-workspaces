# pi-jj-workspaces

A pi package for creating, registering, listing, and inspecting `jj` workspaces as first-class suite objects.

## What this package does today

- creates new `jj` workspaces under a configurable workspace root
- registers workspaces in the shared `pi-jj-shared` registry
- keeps the current repo's workspace records in sync with live `jj` workspace data
- can create a linked work item for a new workspace
- shows current-workspace info using shared registry state
- can archive workspace records in shared state

This package is the workspace lifecycle and task-binding layer for the broader `pi-jj-suite`.

## Install

From this repo directory:

```bash
pi install .
```

After publishing:

```bash
pi install npm:pi-jj-workspaces
```

## Commands

### `/ws-sync`
Scan the current repo's `jj` workspaces and register or refresh them in the shared registry.

### `/ws-new <name> [revision]`
Create and register a new workspace.

### `/ws-new-task <name> [revision]`
Create and register a new workspace plus a linked work item.

### `/ws-list`
List registered workspaces for the current repo.

### `/ws-info`
Show current workspace details from shared registry state.

### `/ws-archive <name>`
Archive a registered workspace record in shared state.

## Tool

### `jj_workspace_create`
Create and register a new workspace programmatically.

Parameters:
- `name`
- `revision` (optional)
- `cwd` (optional)
- `createWorkItem` (optional)
- `workItemTitle` (optional)

## Shared registry integration

This package uses `pi-jj-shared` as the canonical state layer for:
- repo registration
- workspace records
- linked work-item binding
- workspace metadata refresh

Live `jj` commands remain the source of truth for actual workspace topology, but this package writes normalized metadata into the shared suite registry.

## Config

### Global config

```text
~/.pi/agent/jj-workspaces.json
```

Example:

```json
{
  "workspaceRoot": "~/workspaces",
  "defaultRevision": "@"
}
```

### Project config

```text
.pi/jj-workspaces.json
```

Nearest project config is discovered by walking upward from the current working directory.

## Development

```bash
npm run check
npm run pack:dry-run
```

If `pi-jj-shared` is not installed in a local source setup, you can optionally point at its library entrypoint:

```bash
export PI_JJ_SHARED_PATH=/path/to/pi-jj-shared/extensions/jj-shared/lib/index.ts
```

## Notes

- This package expects `jj` to be installed and available on your `PATH`.
- It depends on `pi-jj-shared` for canonical suite state.
- It intentionally focuses on workspace lifecycle first; work-item binding is layered on top of this foundation.
