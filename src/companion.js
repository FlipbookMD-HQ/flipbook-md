import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

/** Optional packages that add a command group. Each exports `main(args)` from `./cli`. */
const COMPANIONS = {
  motion: { name: "Flipbook Motion", package: "@flipbook-md/motion" },
  score: { name: "Flipbook Score", package: "@flipbook-md/score" }
};

export const isCompanion = (command) => Object.hasOwn(COMPANIONS, command);

function report(args, { code, message, hint }) {
  if (args.includes("--json")) {
    console.log(JSON.stringify({ ok: false, files: [], warnings: [], errors: [{ code, message, hint }] }, null, 2));
  } else {
    console.error(`\nFlipbook MD: ${message} ${hint}\n`);
  }
  return 1;
}

/**
 * Hands every argument to an optional package and returns its exit code. The package is looked up
 * beside this CLI only, never in the current folder: opening a project must not run its code.
 */
export async function runCompanion(command, args) {
  const companion = COMPANIONS[command];
  let manifest;
  try {
    manifest = require.resolve(`${companion.package}/package.json`);
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return report(args, {
      code: "PACKAGE_MISSING",
      message: `${companion.name} is not installed.`,
      hint: `Run: npm install -g ${companion.package}`
    });
  }
  const { engines } = JSON.parse(readFileSync(manifest, "utf8"));
  const needed = Number(/\d+/.exec(engines?.node ?? "")?.[0] ?? 0);
  if (Number(process.versions.node.split(".")[0]) < needed) {
    return report(args, {
      code: "NODE_VERSION",
      message: `${companion.name} needs Node.js ${needed} or newer. This is ${process.versions.node}.`,
      hint: "Update Node.js: https://nodejs.org"
    });
  }
  const { main } = await import(pathToFileURL(require.resolve(`${companion.package}/cli`)));
  return main(args);
}
