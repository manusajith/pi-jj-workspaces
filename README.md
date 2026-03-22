# pi-jj-workspaces

A pi package for creating, listing, and inspecting `jj` workspaces.

## What this package does today

- creates new `jj` workspaces under a configurable workspace root
- lists workspaces for the current repository
- shows basic current-workspace information
- exposes a tool the main agent can call for workspace creation

This package is intended to grow into the workspace/task layer for the broader `pi-jj-suite`.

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

### `/ws-new <name> [revision]`
Create a new workspace and insert a `cd <path>` helper into the editor.

### `/ws-list`
Insert the current repo's workspace list into the editor.

### `/ws-info`
Insert details about the current workspace into the editor.

## Tool

### `jj_workspace_create`
Create a new workspace programmatically.

Parameters:
- `name`
- `revision` (optional)
- `cwd` (optional)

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

## Notes

- This is an MVP workspace package, not the full suite implementation yet.
- It expects `jj` to be installed and available on your `PATH`.
- It intentionally focuses on workspace lifecycle, not background agents or review flows.
