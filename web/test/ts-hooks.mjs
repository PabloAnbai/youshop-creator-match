// Lets `node --test` run .ts and .tsx files across Node 20.6+ / 22+ (with or without module.registerHooks),
// including `@/` path alias resolution for Next.js app/, components/, and lib/ modules.
import { existsSync, readFileSync, statSync } from "node:fs";
import * as moduleApi from "node:module";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const WEB_ROOT = resolvePath(fileURLToPath(new URL("..", import.meta.url)));
const NEXT_IMAGE_STUB_URL = pathToFileURL(resolvePath(WEB_ROOT, "test/next-image-stub.mjs")).href;

function resolveExistingFile(basePath) {
  if (existsSync(basePath) && statSync(basePath).isFile()) {
    return basePath;
  }
  for (const suffix of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const candidate = `${basePath}${suffix}`;
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

export function resolve(specifier, context, nextResolve) {
  if (specifier === "next/image") {
    return { url: NEXT_IMAGE_STUB_URL, shortCircuit: true };
  }

  if (specifier.startsWith("@/")) {
    const resolved = resolveExistingFile(resolvePath(WEB_ROOT, specifier.slice(2)));
    if (resolved) {
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
  }

  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file:") &&
    !/\.[a-z]+$/i.test(specifier)
  ) {
    const parentDir = dirname(fileURLToPath(context.parentURL));
    const resolved = resolveExistingFile(resolvePath(parentDir, specifier));
    if (resolved) {
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}

export function load(url, context, nextLoad) {
  if (url.startsWith("file:") && url.endsWith(".json") && !url.includes("/node_modules/")) {
    const raw = readFileSync(fileURLToPath(url), "utf8");
    return { format: "module", source: `export default ${raw};`, shortCircuit: true };
  }
  const isTs = url.endsWith(".ts");
  const isTsx = url.endsWith(".tsx");
  if (!url.startsWith("file:") || (!isTs && !isTsx)) return nextLoad(url, context);
  const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      ...(isTsx ? { jsx: ts.JsxEmit.ReactJSX } : {}),
    },
  });
  return { format: "module", source: outputText, shortCircuit: true };
}

if (typeof moduleApi.registerHooks === "function") {
  moduleApi.registerHooks({ resolve, load });
} else if (typeof moduleApi.register === "function") {
  moduleApi.register(import.meta.url);
}
