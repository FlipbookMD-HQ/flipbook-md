import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-cli-fidelity-"));
  try { await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

function runFlipbook(args, cwd, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(repo, "bin/flipbook.js"), ...args], {
      cwd,
      env: { ...process.env, ...env }
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

test("flipbook export fails early with installCommand when Chromium is missing", async () => fixture(async (dir) => {
  const emptyBrowsers = path.join(dir, "empty-browsers");
  await fs.mkdir(emptyBrowsers);
  await fs.writeFile(path.join(dir, "talk.slide.md"), "# One\n\nHello.\n");
  const out = path.join(dir, "dist");
  const result = await runFlipbook(["export", ".", "--output", out], dir, { PLAYWRIGHT_BROWSERS_PATH: emptyBrowsers });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /npx playwright install chromium/);
  await assert.rejects(fs.access(out));
}));

test("flipbook export --format video fails early with ffmpeg installCommand when PATH has no ffmpeg", async () => fixture(async (dir) => {
  await fs.writeFile(path.join(dir, "talk.slide.md"), "# One\n\nHello.\n");
  const out = path.join(dir, "out.mp4");
  const result = await runFlipbook(["export", ".", "--format", "video", "--duration", "2", "--output", out], dir, { PATH: "" });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /ffmpeg/);
  await assert.rejects(fs.access(out));
}));

test("flipbook export --help mentions Chromium and ffmpeg", async () => {
  const result = await runFlipbook(["--help"], repo);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /Chromium/);
  assert.match(result.stdout, /ffmpeg/);
});

test("flipbook export warning names the slide, overflowing element, and overflow px", async () => fixture(async (dir) => {
  const longText = "Overflowing paragraph ".repeat(120);
  await fs.writeFile(path.join(dir, "talk.slide.md"), `# Fits\n\nShort.\n\n---\n\n# Big\n\n${longText}\n`);
  const out = path.join(dir, "dist");
  const result = await runFlipbook(["export", ".", "--preset", "linkedin-landscape", "--output", out], dir);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /Warning: slide 2 \(p "Overflowing paragraph.*\+\d+px\) do not fit/);
}));
