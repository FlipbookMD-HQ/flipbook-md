import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const BIN = fileURLToPath(new URL("../bin/flipbook.js", import.meta.url));

function temp(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "flipbook-companion-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A stand-in for @flipbook-md/motion that prints its arguments and exits with 7. */
function fakeMotion(root, node = ">=20") {
  const dir = path.join(root, "@flipbook-md", "motion");
  mkdirSync(dir, { recursive: true });
  const manifest = {
    name: "@flipbook-md/motion",
    type: "module",
    engines: { node },
    exports: { "./cli": "./cli.js", "./package.json": "./package.json" }
  };
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
  writeFileSync(path.join(dir, "cli.js"), "export const main = async (args) => (console.log(JSON.stringify(args)), 7);\n");
  return root;
}

const flipbook = (args, { modules = "", cwd } = {}) =>
  spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8", env: { ...process.env, NODE_PATH: modules } });

test("motion receives every argument unchanged and sets the exit code", (t) => {
  const modules = fakeMotion(temp(t));
  for (const args of [[], ["new", "my video", "--title", "-x"], ["check", "--json"], ["--help"]]) {
    const result = flipbook(["motion", ...args], { modules });
    assert.deepEqual(JSON.parse(result.stdout), args);
    assert.equal(result.status, 7);
  }
});

test("a missing package shows its install command", (t) => {
  const cwd = temp(t);
  const text = flipbook(["motion", "new", "video"], { cwd });
  assert.equal(text.status, 1);
  assert.match(text.stderr, /npm install -g @flipbook-md\/motion/);
  const json = flipbook(["motion", "check", "--json"], { cwd });
  assert.equal(json.status, 1);
  assert.equal(json.stderr, "");
  assert.equal(JSON.parse(json.stdout).errors[0].code, "PACKAGE_MISSING");
});

test("a package in the current folder is not run", (t) => {
  const cwd = temp(t);
  fakeMotion(path.join(cwd, "node_modules"));
  const result = flipbook(["motion", "check"], { cwd });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
});

test("an old Node.js is explained before the package loads", (t) => {
  const modules = fakeMotion(temp(t), ">=999");
  const result = flipbook(["motion", "check", "--json"], { modules });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).errors[0].code, "NODE_VERSION");
});
