#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(`check failed: ${message}`);
  process.exit(1);
}

function ensure(relativePath) {
  if (!fs.existsSync(path.join(root, relativePath))) fail(`missing file: ${relativePath}`);
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", stdio: "pipe" });
  if (result.status !== 0) fail(`${command} ${args.join(" ")} failed`);
  return result.stdout;
}

[
  "package.json",
  "README.md",
  "LICENSE",
  "extensions/jj-workspaces/index.ts",
  "extensions/jj-workspaces/lib/config.ts",
  "extensions/jj-workspaces/lib/jj.ts",
  "extensions/jj-workspaces/lib/naming.ts",
  "extensions/jj-workspaces/lib/shared.ts",
  "extensions/jj-workspaces/lib/work-items.ts",
  "scripts/check.mjs",
].forEach(ensure);

const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
if (readme.includes("/Users/")) fail("README contains hardcoded local paths");

const versionCheck = run("node", ["-e", "console.log('ok')"]);
if (!versionCheck.includes("ok")) fail("basic node execution failed");

console.log("check passed");
