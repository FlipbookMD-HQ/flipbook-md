import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const bin = path.resolve("bin/flipbook.js");

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-cli-us46-"));
  try { await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

function run(args, cwd) {
  return spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
}

test("flipbook export --help mentions --name-pattern", () => {
  const help = run(["--help"], process.cwd());
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--name-pattern/);
});

test("flipbook export --name-pattern '{index}' produces 01.png and configuration.yml name_pattern works", async () => fixture(async (dir) => {
  await fs.writeFile(path.join(dir, "talk.slide.md"), "# <em>(re)</em>criar.\n\nBody.\n\n---\n\n# Second\n\nTwo.\n");
  const out = path.join(dir, "dist");
  const res = run(["export", ".", "--name-pattern", "{index}", "--output", out], dir);
  assert.equal(res.status, 0, res.stderr);
  const files = (await fs.readdir(out)).sort();
  assert.deepEqual(files, ["01.png", "02.png", "README.txt", "layout.json"]);

  await fs.writeFile(path.join(dir, "configuration.yml"), "export:\n  name_pattern: \"{index}\"\n");
  const outCfg = path.join(dir, "dist-cfg");
  const resCfg = run(["export", ".", "--output", outCfg], dir);
  assert.equal(resCfg.status, 0, resCfg.stderr);
  assert.deepEqual((await fs.readdir(outCfg)).sort(), ["01.png", "02.png", "README.txt", "layout.json"]);

  const bad = run(["export", ".", "--name-pattern", "{bad}"], dir);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Invalid namePattern/);
}));
