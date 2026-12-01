# Token Efficiency & AI-Assisted Engineering Guide

This document defines repository navigation standards, context hygiene rules, and best practices for engineers and AI coding agents analyzing or contributing to **YouShop Creator Match**. Its goal is to maximize implementation accuracy while minimizing unnecessary token consumption, context bloat, and latency.

Operational rules enforced automatically for coding agents are maintained in the **Token efficiency** section of [`AGENTS.md`](../AGENTS.md).

---

## 1. Repository Code Map

Start from the map below instead of scanning the entire repository when the task already specifies a feature, route, or module:

| Domain | Primary Files & Directories |
|---|---|
| Ranking & shared contracts | `web/lib/match.ts`, `web/lib/types.ts`, `web/lib/labels.ts` |
| Gemini explanations & rate limiting | `web/lib/gemini.ts`, `web/lib/guide.ts`, `web/lib/rate-limit.ts`, `web/app/api/explain/` |
| YouTube analysis pipeline | `web/lib/youtube-data.ts`, `web/lib/creator-analysis.ts`, `web/lib/creator-semantic.ts`, `web/app/api/analyze/youtube/` |
| Identity resolution & search | `web/lib/identity-resolution.ts`, `web/app/api/creators/search/` |
| ETL & OAuth integrations | `web/lib/etl/providers/`, `web/lib/etl/schemas.ts`, `web/lib/etl/http-client.ts`, `web/app/api/oauth/[platform]/` |
| Creator catalog & data adapters | `web/lib/creators.ts`, `web/lib/public-creator-adapter.ts`, `web/lib/profile-store.ts`, `web/lib/client-data.ts`, `web/public/data/` |
| Pages & UI components | `web/app/page.tsx`, `web/app/analyze/`, `web/components/analyze/`, `web/app/directory/`, `web/app/creators/[slug]/`, `web/components/` |
| Catalog validation pipeline | `pipeline/validate_catalog.py` |
| Documentation | `docs/architecture.md`, `docs/data.md`, `docs/analysis.md`, `docs/technical-debt.md`, `docs/vision.md`, `docs/creator-data-onboarding.md` |

---

## 2. Files and Directories Excluded from Context

Do not read generated artifacts, dependency trees, or local caches into an LLM context window:

- **`web/package-lock.json`** (~250 KB, ~60k tokens per full read). When inspecting a dependency version or resolution entry, extract only the target field with a short script rather than reading the file.
- **`web/node_modules/`** — except for targeted Next.js 16 reference guides under `web/node_modules/next/dist/docs/` when modifying Next.js APIs or configuration (per `web/AGENTS.md`).
- **`web/.next/`** — compiled Next.js build output.
- **`.venv/`, `.cache/`, `.pytest_cache/`, `__pycache__/`** — local Python virtual environments and caches.
- **`kaiky/`** — local untracked reference directory.

---

## 3. Working with Large Source Files

The following files represent the highest token density in the source tree:

- `web/lib/creator-analysis.ts` (~29 KB)
- `web/lib/identity-resolution.ts` (~29 KB)
- `web/lib/etl/providers/youtube-provider.ts` (~23 KB)
- `web/public/data/public-creators.json` (~18 KB)

**Guideline:** Search for the target symbol, function, or JSON key first, then read only the relevant line range instead of loading the entire file.

---

## 4. Incremental Verification & Output Control

- **During iteration**, run only the test suite covering the modified module:
  ```bash
  cd web && node --import ./test/ts-hooks.mjs --test lib/<module>.test.ts
  ```
- **Before finalizing**, run the full validation gate once:
  ```bash
  cd web && npm test && npm run lint && npm run build
  ```
- **Trim verbose command output:** Pipe long logs (e.g., `| tail -40`) and inspect full output only when a command fails.

---

## 5. Improving AI-Assisted Implementation Workflows

Effective collaboration with AI coding agents relies on precision, bounded context, and repeatable engineering discipline:

### 5.1 Scope Tasks Explicitly
Provide concrete boundaries up front so the agent moves directly to implementation instead of spending turns exploring the repository. A well-scoped task specifies:
- **Target files or domain** (e.g., `web/lib/match.ts` and `web/lib/match.test.ts`).
- **Expected behavior or change** in 1–2 concise sentences.
- **Acceptance criteria** (e.g., specific unit tests passing or schema contract preserved).
- **Verification scope** (e.g., targeted tests during iteration, full build once at the end).

### 5.2 Maintain Context Window Hygiene
- **One task per session:** Start a fresh conversation once a task is complete. Every turn re-sends prior context, so long multi-topic threads compound token cost and degrade focus.
- **Compact long sessions:** When a complex task spans many turns, compact or summarize the thread before moving to the next phase.
- **Clarify before exploring:** If requirements are ambiguous, resolve the ambiguity with a single targeted question rather than speculatively reading multiple directories.

### 5.3 Match Model Capability to Task Complexity
Allocate reasoning-heavy models where architectural judgment matters, and faster, lower-cost models for bounded edits:
- **Lightweight/fast models:** Copy updates, CSS/layout tweaks, mechanical refactors, and quick repository lookups.
- **High-reasoning models:** Multi-module refactors, identity resolution logic, ETL/API contract changes, and root-cause debugging.
- **Multi-agent or deep-planning modes:** Reserve for large, cross-cutting initiatives where parallelization or exhaustive verification justifies the higher token budget.

### 5.4 Lead with Evidence When Debugging
When investigating a failure, include the exact stack trace, failing test name, HTTP status, or line number in the initial prompt. Providing observed output eliminates exploratory reproduction steps.

### 5.5 Keep Agent Instructions Synchronized
Treat [`AGENTS.md`](../AGENTS.md) and this guide as living architecture artifacts. Whenever modules are added, moved, or deprecated, update the code map in both files so human contributors and AI agents remain aligned.
