import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exportSlides, show } from "../src/cli.js";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-cli-theme-conflict-"));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

function runFlipbook(args, cwd) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(repo, "bin/flipbook.js"), ...args], { cwd });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

test("prints THEME_OVERRIDDEN warning to stderr when both style and presentation.css exist", { timeout: 60_000 }, async () => fixture(async (dir) => {
  await fs.writeFile(
    path.join(dir, "talk.slide.md"),
    "---\ntitle: Theme Conflict\nstyle: marvel-jarvis\n---\n# Slide One\n\nHello.\n"
  );
  await fs.writeFile(path.join(dir, "presentation.css"), ":root { --slide-bg: #123456; }\n");

  const checkResult = await runFlipbook(["check", "."], dir);
  assert.equal(checkResult.code, 0, checkResult.stderr);
  assert.match(checkResult.stderr, /THEME_OVERRIDDEN/);
  assert.match(checkResult.stderr, /presentation\.css/);
  assert.match(checkResult.stderr, /marvel-jarvis/);

  const warns = [];
  const originalWarn = console.warn;
  const originalLog = console.log;
  const originalPath = process.env.PATH;
  console.warn = (...args) => warns.push(args.join(" "));
  console.log = () => {};
  process.env.PATH = "";

  let instance;
  try {
    instance = await show(dir);
  } finally {
    console.warn = originalWarn;
    console.log = originalLog;
    process.env.PATH = originalPath;
  }

  try {
    assert.equal(warns.length, 1);
    assert.match(warns[0], /THEME_OVERRIDDEN/);
    assert.match(warns[0], /presentation\.css/);
    assert.match(warns[0], /marvel-jarvis/);
  } finally {
    await instance.close();
  }

  const exportWarns = [];
  console.warn = (...args) => exportWarns.push(args.join(" "));
  console.log = () => {};
  try {
    await exportSlides(dir, { preset: "instagram", outputDir: path.join(dir, "dist") });
  } finally {
    console.warn = originalWarn;
    console.log = originalLog;
  }
  assert.equal(exportWarns.length, 1);
  assert.match(exportWarns[0], /THEME_OVERRIDDEN/);
}));

test("does not print theme warning when only style or only presentation.css exists", async () => fixture(async (dir) => {
  const styleDir = path.join(dir, "style-only");
  await fs.mkdir(styleDir, { recursive: true });
  await fs.writeFile(
    path.join(styleDir, "talk.slide.md"),
    "---\ntitle: Style Only\nstyle: marvel-jarvis\n---\n# Slide One\n"
  );
  const styleCheck = await runFlipbook(["check", "."], styleDir);
  assert.equal(styleCheck.code, 0, styleCheck.stderr);
  assert.equal(styleCheck.stderr, "");

  const cssDir = path.join(dir, "css-only");
  await fs.mkdir(cssDir, { recursive: true });
  await fs.writeFile(path.join(cssDir, "talk.slide.md"), "# Slide One\n");
  await fs.writeFile(path.join(cssDir, "presentation.css"), ":root { --slide-bg: #123456; }\n");
  const cssCheck = await runFlipbook(["check", "."], cssDir);
  assert.equal(cssCheck.code, 0, cssCheck.stderr);
  assert.equal(cssCheck.stderr, "");
}));
