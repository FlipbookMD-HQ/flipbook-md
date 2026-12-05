import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { exportSlides, show } from "../src/cli.js";

async function fixture(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flipbook-md-"));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test("flipbook show serves Audience Player (/) and Presenter View (/announcer)", async () => fixture(async (dir) => {
  await fs.writeFile(
    path.join(dir, "talk.slide.md"),
    "---\ntitle: Presenter Test\n---\n# Slide One\n\nFirst slide.\n\n<!-- notes:\nRemember to pause here.\n-->\n\n---\n\n# Slide Two\n\nSecond slide.\n"
  );

  const logs = [];
  const originalLog = console.log;
  const originalPath = process.env.PATH;
  console.log = (...args) => logs.push(args.join(" "));
  process.env.PATH = "";

  let instance;
  try {
    instance = await show(dir);
  } finally {
    console.log = originalLog;
    process.env.PATH = originalPath;
  }

  try {
    const output = logs.join("\n");
    assert.match(output, /Open:\s+http:\/\/127\.0\.0\.1:\d+/);
    assert.match(output, /Announcer:\s+http:\/\/127\.0\.0\.1:\d+\/announcer/);

    const audienceRes = await fetch(`${instance.url}/`);
    assert.equal(audienceRes.status, 200);
    const audienceHtml = await audienceRes.text();
    assert.match(audienceHtml, /class="audience"/);
    assert.match(audienceHtml, /id="slide"/);
    assert.match(audienceHtml, /class="hud"/);
    assert.match(audienceHtml, /id="grid-toggle"/);
    assert.match(audienceHtml, /href="\/announcer"/);
    assert.match(audienceHtml, /id="overview-grid"/);
    assert.match(audienceHtml, /id="laser-dot"/);
    assert.match(audienceHtml, /id="qa-toggle"/);
    assert.match(audienceHtml, /id="qa-spotlight"/);

    const announcerRes = await fetch(`${instance.url}/announcer`);
    assert.equal(announcerRes.status, 200);
    const announcerHtml = await announcerRes.text();
    assert.match(announcerHtml, /class="announcer"/);
    assert.match(announcerHtml, /id="slide"/);
    assert.match(announcerHtml, /id="up-next-slide"/);
    assert.match(announcerHtml, /id="speaker-timer"/);
    assert.match(announcerHtml, /id="timer-toggle"/);
    assert.match(announcerHtml, /id="timer-reset"/);
    assert.match(announcerHtml, /id="wall-clock"/);
    assert.match(announcerHtml, /id="notes-scale-down"/);
    assert.match(announcerHtml, /id="notes-scale-up"/);
    assert.match(announcerHtml, /id="slide-strip"/);
    assert.match(announcerHtml, /id="laser-toggle"/);
    assert.match(announcerHtml, /id="tab-qa"/);
    assert.match(announcerHtml, /id="qa-panel"/);

    const apiRes = await fetch(`${instance.url}/api/presentation`);
    assert.equal(apiRes.status, 200);
    const presentation = await apiRes.json();
    assert.equal(presentation.title, "Presenter Test");
    assert.equal(presentation.slides.length, 2);
  } finally {
    await instance.close();
  }
}));

test("carousel PNG export produces expected slide images", { timeout: 60_000 }, async () => fixture(async (dir) => {
  await fs.writeFile(
    path.join(dir, "deck.slide.md"),
    "---\ntitle: Carousel Parity\n---\n# First\n\nBody one.\n\n---\n\n# Second\n\nBody two.\n"
  );
  const outputDir = path.join(dir, "carousel-out");
  const originalLog = console.log;
  console.log = () => {};
  let result;
  try {
    result = await exportSlides(dir, { preset: "instagram", outputDir });
  } finally {
    console.log = originalLog;
  }
  assert.equal(result.count, 2);
  const files = (await fs.readdir(outputDir)).filter((name) => name.endsWith(".png"));
  assert.equal(files.length, 2);
}));
