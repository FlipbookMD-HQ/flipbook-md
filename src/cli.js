import { spawn } from "node:child_process";
import {
  addSavedTemplate,
  checkExportDependencies,
  discoverPresentation,
  exportCarousel,
  exportVideo,
  loadConfiguration,
  resolveExportOptions,
  startServer
} from "@flipbook-md/core";

function openBrowser(url) {
  const platform = process.platform;
  const command = platform === "darwin" ? "open"
    : platform === "win32" ? "cmd"
    : "xdg-open";
  const args = platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  } catch {
    // Printing the URL is enough if the browser cannot be launched.
  }
}

function printWarnings(presentation) {
  for (const warning of presentation.warnings ?? []) {
    console.warn(`  Warning [${warning.code}]: ${warning.message}`);
  }
}

export async function show(inputPath = ".") {
  const presentation = await discoverPresentation(inputPath);
  printWarnings(presentation);
  const instance = await startServer(presentation);
  console.log("");
  console.log(`  Flipbook MD — ${presentation.title}`);
  console.log(`  ${presentation.slides.length} slide(s)`);
  if (presentation.group) console.log(`  Group: ${presentation.group}`);
  if (presentation.style) console.log(`  Theme: ${presentation.style}`);
  else if (presentation.themeCss) console.log("  Custom theme: presentation.css");
  console.log("");
  console.log(`  Open: ${instance.url}`);
  console.log(`  Announcer: ${instance.url}/announcer`);
  console.log("  Press Ctrl+C to stop the server.");
  console.log("");
  openBrowser(instance.url);
  return instance;
}


export async function check(inputPath = ".") {
  const presentation = await discoverPresentation(inputPath);
  printWarnings(presentation);
  console.log("");
  if (!presentation.blueprint) console.log("  Flipbook MD — no blueprint");
  else console.log(`  Flipbook MD — ${presentation.slides.length} slide(s) match${presentation.group ? ` ${presentation.group}` : " the blueprint"}`);
  console.log("");
  return presentation;
}

export async function templateAdd(args, deckDir = process.cwd()) {
  const [name, ...flags] = args;
  if (!name || name.startsWith("-")) throw new Error("flipbook template add requires a template name.");
  const column = flagValue(flags, "--column");
  const row = flagValue(flags, "--row");
  const width = flagValue(flags, "--width");
  const height = flagValue(flags, "--height");
  const align = flagValue(flags, "--align");
  const deckOption = flagValue(flags, "--deck");
  if ([column, row, width, height, align].some((value) => value == null)) {
    throw new Error("flipbook template add requires --column, --row, --width, --height, and --align.");
  }
  const numbers = { column, row, width, height };
  for (const [key, value] of Object.entries(numbers)) {
    if (!/^\d+$/.test(value)) throw new Error(`flipbook template add: --${key} must be an integer.`);
    numbers[key] = Number(value);
  }
  const result = await addSavedTemplate({ name, align, ...numbers }, deckOption ?? deckDir);
  if (deckOption && !result.deckFile) {
    throw new Error(`No Flipbook deck found at "${deckOption}".`);
  }
  console.log("");
  console.log(`  Flipbook MD — template ${result.placement.name}`);
  console.log(`  Library: ${result.libraryFile}`);
  if (result.deckFile) console.log(`  Deck: ${result.deckFile}`);
  else console.log("  Warning: no deck found here, so templates.yml was not written. Pass --deck <path> or run inside a deck folder.");
  console.log("");
  return result;
}

function flagValue(args, name) {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("-")) return undefined;
  return value;
}

export async function exportSlides(inputPath = ".", options = {}) {
  const presentation = await discoverPresentation(inputPath);
  printWarnings(presentation);
  const resolved = resolveExportOptions(await loadConfiguration(presentation.root), options);
  const deps = await checkExportDependencies(resolved.format);
  if (!deps.ok) {
    throw new Error(`Missing export dependencies (${deps.missing.join(", ")}). Run: ${deps.installCommand}`);
  }
  const result = resolved.format === "video"
    ? await exportVideo(presentation, resolved)
    : await exportCarousel(presentation, { preset: resolved.preset, outputDir: resolved.outputDir, namePattern: resolved.namePattern });
  console.log("");
  if (result.format === "video") {
    console.log(`  Flipbook MD — exported a ${result.duration}s video`);
    console.log(`  Format: ${result.preset} (${result.width} × ${result.height}), ${result.fps} fps`);
    if (result.transition !== "none") console.log(`  Transition: ${result.transition}, ${result.transitionDuration}s`);
    if (result.audio) console.log("  Audio: enabled");
    console.log(`  Output: ${result.outputFile}`);
  } else {
    console.log(`  Flipbook MD — exported ${result.count} slide image(s)`);
    console.log(`  Format: ${result.preset} (${result.width} × ${result.height})`);
    console.log(`  Output: ${result.outputDir}`);
  }
  if (result.files?.includes("layout.json")) {
    console.log(`  Layout: ${result.outputDir}/layout.json`);
  }
  if (result.clipped?.length) {
    const details = result.clipped.map((entry) => {
      if (typeof entry === "number") return `slide ${entry}`;
      const el = entry.elements?.[0];
      if (!el) return `slide ${entry.slide}`;
      const label = el.text ? `${el.selector} "${el.text}"` : el.selector;
      return `slide ${entry.slide} (${label}, +${el.overflowPx}px)`;
    });
    console.log(`  Warning: ${details.join("; ")} do not fit the ${result.preset} image and are cut off. Shorten them or pick a taller preset.`);
  }
  console.log("");
  return result;
}
