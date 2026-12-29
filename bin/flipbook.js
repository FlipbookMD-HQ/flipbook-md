#!/usr/bin/env node
import { show, exportSlides, check, templateAdd } from "../src/cli.js";
import { isCompanion, runCompanion } from "../src/companion.js";
import { PRESETS } from "@flipbook-md/core";

const [command, ...rest] = process.argv.slice(2);
// The path is optional. A first argument that is a flag means the current directory.
const hasPath = rest.length > 0 && !rest[0].startsWith("-");
const inputPath = hasPath ? rest[0] : ".";
const args = hasPath ? rest.slice(1) : rest;
const EXPORT_FLAGS = ["--format", "--preset", "--output", "--duration", "--fps", "--transition", "--transition-duration", "--name-pattern", "--audio"];
function option(name) {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  // A negative number is a value, so the range check can report it.
  if (value == null || (value.startsWith("-") && !/^-\d/.test(value))) {
    throw new Error(`${name} needs a value.`);
  }
  return value;
}
function rejectUnknownFlags(known) {
  const unknown = args.find((arg) => arg.startsWith("--") && !known.includes(arg));
  if (unknown) throw new Error(`Unknown option: ${unknown}. Run "flipbook --help" for usage.`);
}
try {
  if (isCompanion(command)) {
    process.exitCode = await runCompanion(command, rest);
  } else if (!command || command === "show") {
    await show(command ? inputPath : ".");
  } else if (command === "check") {
    await check(inputPath);
  } else if (command === "template") {
    if (inputPath !== "add") throw new Error(`Unknown template command: ${inputPath}. Use "flipbook template add".`);
    await templateAdd(args);
  } else if (command === "export") {
    rejectUnknownFlags(EXPORT_FLAGS);
    await exportSlides(inputPath, {
      format: option("--format"),
      preset: option("--preset"),
      outputDir: option("--output"),
      duration: option("--duration"),
      fps: option("--fps"),
      transition: option("--transition"),
      transitionDuration: option("--transition-duration"),
      namePattern: option("--name-pattern"),
      audio: args.includes("--audio") ? true : undefined
    });
  } else if (["--help", "-h", "help"].includes(command)) {
    console.log(`Flipbook MD

Usage:
  flipbook show [path]
  flipbook check [path]
  flipbook template add <name> --column <n> --row <n> --width <n> --height <n> --align start|center|end [--deck <path>]
  flipbook export [path] [--format carousel|video] [--preset <preset>] [--output <dir-or-file>] [--name-pattern <pattern>]
  flipbook export [path] --format video --duration <seconds> [--fps <n>] [--preset <preset>]
                  [--transition none|fade|slide] [--transition-duration <seconds>] [--audio]

Music and animation (optional packages, Node.js 22 or newer):
  flipbook score new <folder>       Create a song that already plays
  flipbook score check [path]       Check a score
  flipbook score export [path]      Make the music and its timing
  flipbook motion new <folder>      Create a video project
  flipbook motion check [path]      Check a video project
  flipbook motion preview [path]    Play it in the browser
  flipbook motion export [path]     Export vertical and horizontal videos
  Install them with: npm install -g @flipbook-md/score @flipbook-md/motion
  For every option, run: flipbook score --help, or flipbook motion --help

A flag you omit is read from configuration.yml in the deck. Video duration is the whole MP4, in seconds.

Examples:
  flipbook show .
  flipbook check .
  flipbook template add quote --column 1 --row 2 --width 2 --height 1 --align start
  flipbook export examples/system-design.slide.md --preset instagram
  flipbook export . --preset x --output dist/x-carousel
  flipbook export . --format video --duration 60 --preset instagram
  flipbook export . --format video --duration 60 --transition fade

Export presets:
${Object.values(PRESETS).map((preset) => `  ${preset.label.padEnd(20)}${`${preset.width} × ${preset.height}`.padEnd(13)}${preset.use}`).join("\n")}

Carousel and video export need Chromium. After npm install, run: npx playwright install chromium
Video export also needs ffmpeg on PATH (and animates GIF/MP4/WebM clips at their measured layout.json slots; pass --audio to include clip audio).`);
  } else throw new Error(`Unknown command: ${command}. Run "flipbook --help" for usage.`);
} catch (error) {
  if (Array.isArray(error.violations)) console.error(error.violations.join("\n"));
  else console.error(`\nFlipbook MD: ${error.message}\n`);
  process.exitCode = 1;
}
