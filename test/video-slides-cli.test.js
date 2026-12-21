import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const bin = path.resolve("bin/flipbook.js");

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-cli-us42-"));
  try { await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

test("flipbook show serves a slide with an embedded MP4 video", async () => fixture(async (dir) => {
  await fs.mkdir(path.join(dir, "assets"));
  await fs.writeFile(path.join(dir, "assets/clip.mp4"), Buffer.concat([Buffer.from([0, 0, 0, 20]), Buffer.from("ftypisom"), Buffer.alloc(8)]));
  await fs.writeFile(path.join(dir, "talk.slide.md"), '# Video\n\n![clip](assets/clip.mp4 "poster=assets/thumb.png")\n');

  const child = spawn(process.execPath, [bin, "show", "."], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
  try {
    const url = await new Promise((resolve, reject) => {
      let out = "";
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for server URL. Output:\n${out}`)), 8000);
      child.stdout.on("data", (chunk) => {
        out += chunk.toString();
        const match = out.match(/Open:\s*(http:\/\/[^\s]+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Server exited early (${code}): ${out}`));
      });
    });

    const data = await (await fetch(`${url}/api/presentation`)).json();
    assert.match(data.slides[0].html, /<video src="\/presentation-file\/assets\/clip\.mp4" poster="\/presentation-file\/assets\/thumb\.png" muted loop playsinline autoplay><\/video>/);
    const clipRes = await fetch(`${url}/presentation-file/assets/clip.mp4`);
    assert.equal(clipRes.status, 200);
  } finally {
    child.kill("SIGTERM");
  }
}));
