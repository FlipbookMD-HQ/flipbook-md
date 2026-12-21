import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const bin = path.resolve("bin/flipbook.js");

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-cli-us47-"));
  try { await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

function run(args, cwd, home) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, FLIPBOOK_HOME: home }
  });
}

test("template add warns outside a deck, prints Deck: inside a deck, and supports --deck <path>", async () => fixture(async (dir) => {
  const home = path.join(dir, "home");
  const loose = path.join(dir, "loose");
  const deck = path.join(dir, "deck");
  await fs.mkdir(loose, { recursive: true });
  await fs.mkdir(deck, { recursive: true });
  await fs.writeFile(path.join(deck, "talk.slide.md"), "# One\n");

  const warn = run(["template", "add", "hero", "--column", "1", "--row", "1", "--width", "2", "--height", "2", "--align", "center"], loose, home);
  assert.equal(warn.status, 0, warn.stderr);
  assert.match(warn.stdout, /Warning: no deck found/);
  assert.doesNotMatch(warn.stdout, /Deck:/);

  const explicit = run(["template", "add", "hero", "--column", "1", "--row", "1", "--width", "2", "--height", "2", "--align", "center", "--deck", deck], loose, home);
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.match(explicit.stdout, /Library:/);
  assert.match(explicit.stdout, /Deck: .*templates\.yml/);
}));

test("flipbook check and export succeed with <!-- class: ... --> and <!-- layout: ... --> without templates.yml", async () => fixture(async (dir) => {
  const home = path.join(dir, "home");
  await fs.writeFile(path.join(dir, "talk.slide.md"), "<!-- class: i-main -->\n<!-- layout: two-column -->\n# Slide\n\nBody.\n");
  const checked = run(["check", "."], dir, home);
  assert.equal(checked.status, 0, checked.stderr);

  const exported = run(["export", ".", "--output", path.join(dir, "dist")], dir, home);
  assert.equal(exported.status, 0, exported.stderr);
}));
