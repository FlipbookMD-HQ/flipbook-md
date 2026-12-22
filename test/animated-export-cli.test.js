import test from "node:test";
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const bin = path.resolve("bin/flipbook.js");

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-cli-us43-"));
  try { await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

function run(args, cwd) {
  return spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
}

test("flipbook --help mentions layout.json, animated media, and --audio", () => {
  const help = run(["--help"], process.cwd());
  assert.equal(help.status, 0);
  assert.match(help.stdout, /layout\.json/);
  assert.match(help.stdout, /GIF\/MP4/);
  assert.match(help.stdout, /--audio/);
});

test("flipbook export writes layout.json and animates a GIF fixture in video export", { timeout: 120_000 }, async () => fixture(async (dir) => {
  await fs.mkdir(path.join(dir, "assets"));
  const gifPath = path.join(dir, "assets/anim.gif");
  await execFileAsync("ffmpeg", [
    "-y", "-f", "lavfi", "-i", "testsrc=duration=1:size=64x64:rate=5", gifPath
  ]);
  await fs.writeFile(path.join(dir, "talk.slide.md"), "# GIF\n\n![anim](assets/anim.gif)\n");
  const outMp4 = path.join(dir, "dist/out.mp4");
  const res = run(["export", ".", "--format", "video", "--duration", "1", "--fps", "10", "--preset", "x", "--output", outMp4], dir);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /Layout: .*layout\.json/);
  const layout = JSON.parse(await fs.readFile(path.join(dir, "dist/layout.json"), "utf8"));
  assert.equal(layout.length, 1);
  assert.equal(layout[0].src, "assets/anim.gif");
}));

test("flipbook export --audio includes audio from MP4 clips and stays silent without it", { timeout: 120_000 }, async () => fixture(async (dir) => {
  await fs.mkdir(path.join(dir, "assets"));
  const clipPath = path.join(dir, "assets/clip.mp4");
  await execFileAsync("ffmpeg", [
    "-y", "-f", "lavfi", "-i", "color=c=blue:s=64x64:d=1:r=10",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", clipPath
  ]);
  await fs.writeFile(path.join(dir, "talk.slide.md"), "# Clip\n\n![clip](assets/clip.mp4)\n");

  const silentOut = path.join(dir, "dist/silent.mp4");
  const silentRes = run(["export", ".", "--format", "video", "--duration", "1", "--fps", "10", "--preset", "x", "--output", silentOut], dir);
  assert.equal(silentRes.status, 0, silentRes.stderr);
  const { stdout: silentProbe } = await execFileAsync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", silentOut]);
  assert.equal(JSON.parse(silentProbe).streams.some((s) => s.codec_type === "audio"), false);

  const audioOut = path.join(dir, "dist/audio.mp4");
  const audioRes = run(["export", ".", "--format", "video", "--duration", "1", "--fps", "10", "--preset", "x", "--audio", "--output", audioOut], dir);
  assert.equal(audioRes.status, 0, audioRes.stderr);
  assert.match(audioRes.stdout, /Audio: enabled/);
  const { stdout: audioProbe } = await execFileAsync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", audioOut]);
  assert.equal(JSON.parse(audioProbe).streams.some((s) => s.codec_type === "audio"), true);
}));
