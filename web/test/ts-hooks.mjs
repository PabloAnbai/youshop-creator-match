// Lets `node --test` run .ts files across Node 20.6+ / 22+ (with or without module.registerHooks),
// including `@/` path alias resolution for Next.js app/ and lib/ modules.
import { existsSync, readFileSync } from "node:fs";
import * as moduleApi from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve as resolvePath } from "node:path";
import ts from "typescript";

const WEB_ROOT = resolvePath(fileURLToPath(new URL("..", import.meta.url)));

export function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const directPath = resolvePath(WEB_ROOT, rel);
    if (existsSync(directPath)) {
      const url = pathToFileURL(directPath).href;
      return { url, shortCircuit: true };
    }
    const tsPath = `${directPath}.ts`;
    if (existsSync(tsPath)) {
      return { url: pathToFileURL(tsPath).href, shortCircuit: true };
    }
  }

  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && !/\.[a-z]+$/i.test(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) {
      return { url: candidate.href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}

export function load(url, context, nextLoad) {
  if (url.startsWith("file:") && url.endsWith(".json") && !url.includes("/node_modules/")) {
    const raw = readFileSync(fileURLToPath(url), "utf8");
    return { format: "module", source: `export default ${raw};`, shortCircuit: true };
  }
  if (!url.startsWith("file:") || !url.endsWith(".ts")) return nextLoad(url, context);
  const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return { format: "module", source: outputText, shortCircuit: true };
}

if (typeof moduleApi.registerHooks === "function") {
  moduleApi.registerHooks({ resolve, load });
} else if (typeof moduleApi.register === "function") {
  moduleApi.register(import.meta.url);
}
