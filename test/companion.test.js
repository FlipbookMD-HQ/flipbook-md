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

/** A stand-in for an optional package that prints its arguments and exits with 7. */
function fakePackage(root, name, node = ">=20") {
  const dir = path.join(root, "@flipbook-md", name);
  mkdirSync(dir, { recursive: true });
  const manifest = {
    name: `@flipbook-md/${name}`,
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

for (const name of ["motion", "score"]) {
  test(`${name} receives every argument unchanged and sets the exit code`, (t) => {
    const modules = fakePackage(temp(t), name);
    for (const args of [[], ["new", "my video", "--title", "-x"], ["check", "--json"], ["export", "a b", "--output", "c"], ["--help"]]) {
      const result = flipbook([name, ...args], { modules });
      assert.deepEqual(JSON.parse(result.stdout), args);
      assert.equal(result.status, 7);
    }
  });

  test(`${name}: a missing package shows its install command`, (t) => {
    const cwd = temp(t);
    const text = flipbook([name, "check", "video"], { cwd });
    assert.equal(text.status, 1);
    assert.ok(text.stderr.includes(`npm install -g @flipbook-md/${name}`));
    const json = flipbook([name, "check", "--json"], { cwd });
    assert.equal(json.status, 1);
    assert.equal(json.stderr, "");
    assert.equal(JSON.parse(json.stdout).errors[0].code, "PACKAGE_MISSING");
  });
}

test("a package in the current folder is not run", (t) => {
  const cwd = temp(t);
  fakePackage(path.join(cwd, "node_modules"), "motion");
  const result = flipbook(["motion", "check"], { cwd });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
});

test("an old Node.js is explained before the package loads", (t) => {
  const modules = fakePackage(temp(t), "motion", ">=999");
  const result = flipbook(["motion", "check", "--json"], { modules });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).errors[0].code, "NODE_VERSION");
});

test("help shows every Score and Motion command and how to install them", () => {
  const { status, stdout } = flipbook(["--help"]);
  assert.equal(status, 0);
  for (const command of ["score new", "score check", "score export", "motion new", "motion check", "motion preview", "motion export"]) {
    assert.ok(stdout.includes(`flipbook ${command}`), command);
  }
  assert.ok(stdout.includes("npm install -g @flipbook-md/score @flipbook-md/motion"));
});
