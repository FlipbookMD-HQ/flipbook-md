// Installs this CLI with Score and Motion from npm in an empty folder, and makes a song and a video as a new user would.
// FLIPBOOK_SCORE can name a packed Score (.tgz) to check it before it is published.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
// The Chromium on this computer belongs to the locked version of Playwright.
const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
const playwright = lock.packages["node_modules/playwright"].version;
const dir = mkdtempSync(path.join(tmpdir(), "flipbook-companions-"));
const run = (command, args) => execFileSync(command, args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const flipbook = (...args) => {
  console.log(`flipbook ${args.join(" ")}`);
  return run(process.execPath, ["node_modules/flipbook-md/bin/flipbook.js", ...args]);
};

try {
  run("npm", ["pack", root, "--silent"]);
  writeFileSync(path.join(dir, "package.json"), '{"private":true}\n');
  run("npm", [
    "install", "--no-audit", "--no-fund", `./flipbook-md-${version}.tgz`,
    process.env.FLIPBOOK_SCORE ?? "@flipbook-md/score@^0.3.0", "@flipbook-md/motion@^0.1.0", `playwright@${playwright}`
  ]);
  flipbook("score", "new", "my-song", "--title", "My song");
  flipbook("score", "export", "my-song");
  for (const file of ["track.wav", "track.mid", "beats.json"]) {
    if (!statSync(path.join(dir, "my-song/build", file)).size) throw new Error(`${file} is empty`);
  }
  flipbook("motion", "new", "my-video");
  flipbook("score", "check", "my-video");
  flipbook("score", "export", "my-video");
  flipbook("motion", "check", "my-video");
  flipbook("motion", "export", "my-video", "--format", "9x16", "--fps", "1");
  if (!statSync(path.join(dir, "my-video/build/main-9x16.mp4")).size) throw new Error("The video is empty");
  writeFileSync(path.join(dir, "talk.slide.md"), "# My video\n\n---\n\n![Robot](my-video/build/main-9x16.mp4)\n");
  flipbook("export", "talk.slide.md", "--format", "video", "--duration", "2", "--fps", "5", "--audio", "--output", "deck.mp4");
  const streams = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", "deck.mp4"]);
  if (!streams.includes("video") || !streams.includes("audio")) throw new Error(`The deck video has only: ${streams}`);
  console.log("Score and Motion work with this CLI.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
