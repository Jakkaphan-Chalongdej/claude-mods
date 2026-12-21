# pdpa-guard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Claude Code mod that blocks reads of secret files and masks secrets and Thai personal data in every tool result before the model sees it.

**Architecture:** Two `tool.call` hooks in `register.ts`: a guard (matcher per file tool + Bash) that returns `{ deny }` before running, and a wrapper on every tool that `await next(e)`, deep-masks every string in `result`, and returns `{ result: masked }` (core re-maps it for the model). Pure logic lives in `paths.ts`, `detect.ts`, `mask.ts`, `config.ts`; only `register.ts` touches `$` (same rule as `mods/office`).

**Tech Stack:** TypeScript hooks module on the Claude Code mod engine (`import type { Register } from 'claude-code'`), tests with `claude-code/testing`, run by `claude plugin test`.

**Spec:** `docs/superpowers/specs/2026-12-21-pdpa-guard-design.md`

## Global Constraints

- Folder `mods/pdpa-guard/`, layout as `mods/office/` (`.claude-plugin/plugin.json`, `hooks/hooks.json` → `["./register.ts"]`, `hooks/*.ts`, `tests/*.test.ts`).
- Manifest: `"name": "pdpa-guard"`, `"version": "0.1.0"`, author `jakkaphan.c`, license MIT.
- The mod never writes a detected value anywhere (toast, status, state, log). Only counts and kinds.
- `.env.example`, `.env.sample`, `.env.template` always pass.
- Labels: `[<KIND>#<n>]`, kinds `TH-ID`, `PHONE`, `EMAIL`, `BANK`, `SECRET`; same value → same label within one result; n starts at 1 per kind.
- User-facing text (toasts, deny reasons) in Thai, prefixed `pdpa-guard:`.
- A guard that throws must deny, not pass: `.catch(($, e, next) => next.called ? next(e) : { deny: 'pdpa-guard: ตรวจไม่สำเร็จ จึงบล็อกไว้ก่อน' })`. The masking wrapper that throws after `next` must also withhold: `{ deny: 'pdpa-guard: ซ่อนข้อมูลไม่สำเร็จ จึงไม่ส่งผลลัพธ์' }`.

## Review Focus

1. Thai ID written as `1-1037-02071-81-1`, `1 1037 02071 81 1`, or inside a longer digit run (e.g. a 16-digit card number): dashed/spaced forms masked; a 13-digit window inside a longer number not masked.
2. Bash reaching secrets indirectly: `cat ./config/.env.local`, `grep KEY .env`, `source .env`, `less "$HOME/.ssh/id_rsa"` denied; `cat .env.example` and `ls -la` allowed.
3. Huge results (a 5 MB log): masking must stay linear — no catastrophic regex backtracking; test a 1 MB string finishes under 1 s.
4. Image / PDF Read results (`type: 'image'`, `type: 'pdf'`): base64 never scanned or altered; with `blockImages: on` the call is denied before running; with off, passes and toasts once per call.
5. Error results (`isError: true`) whose `text` carries a secret (e.g. a stack trace printing a token): withheld as `{ deny: <masked text> }`.

---

### Task 1: Scaffold + secret-path rules

**Files:**
- Create: `mods/pdpa-guard/.claude-plugin/plugin.json`, `mods/pdpa-guard/hooks/hooks.json`, `mods/pdpa-guard/hooks/config.ts`, `mods/pdpa-guard/hooks/paths.ts`
- Test: `mods/pdpa-guard/tests/paths.test.ts`

**Interfaces:**
- Produces:
  - `type Config = { maskEmail: boolean; blockImages: boolean; allowPaths: string[] }`, `config(o: PluginOptions): Config` (string options `"on"|"off"`; `allowPaths` comma-separated globs, trimmed, empties dropped).
  - `isSecretPath(path: string, allow: string[]): boolean` — basename rules: `.env`, `.env.*` (not example/sample/template), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `id_ecdsa*` (not `*.pub`), `credentials*.json`, `.npmrc`, `.pypirc`, `.netrc`; `allow` globs (`*` and `**`) override.
  - `bashTouchesSecrets(command: string, allow: string[]): string | null` — returns a short reason or null. Tokenize on whitespace/`;|&<>()` and strip quotes; any token passing `isSecretPath` → reason; any command word in `env`, `printenv`, `export -p`, bare `set`, `docker inspect`, `/proc/*/environ` → reason.

- [ ] **Step 1:** Write manifest with `userConfig`: `maskEmail` (`on`/`off`, default `on`), `blockImages` (`on`/`off`, default `off`), `allowPaths` (string, default `""`); `hooks.json` = `{ "modules": ["./register.ts"] }`; a stub `register.ts` exporting an empty `register`.
- [ ] **Step 2: Failing tests** in `paths.test.ts` (plain `test`/`expect` from `claude-code/testing`):
  - `isSecretPath` true: `/a/.env`, `.env.local`, `config/.env.production`, `~/.ssh/id_rsa`, `server.pem`, `credentials.json`, `credentials-prod.json`, `.npmrc`.
  - false: `.env.example`, `.env.sample`, `id_rsa.pub`, `env.ts`, `src/environment.ts`, `README.md`.
  - allow: `isSecretPath('fixtures/.env.test', ['fixtures/**'])` false.
  - `bashTouchesSecrets` non-null: `cat .env`, `cat ./config/.env.local`, `grep KEY .env`, `source .env`, `less "$HOME/.ssh/id_rsa"`, `env`, `printenv AWS_SECRET`, `docker inspect web`, `cat /proc/1/environ`.
  - null: `cat .env.example`, `ls -la`, `npm run env:check`, `echo setup`, `git status`.
  - `config({})` → `{ maskEmail: true, blockImages: false, allowPaths: [] }`; `config({ allowPaths: ' a/**, ,b ' })` → `['a/**','b']`.
- [ ] **Step 3:** Run `claude plugin test mods/pdpa-guard` → FAIL (functions missing).
- [ ] **Step 4:** Implement `config.ts`, `paths.ts`.
- [ ] **Step 5:** Run `claude plugin test mods/pdpa-guard` → PASS.
- [ ] **Step 6:** Commit `feat(pdpa-guard): scaffold and secret-path rules`.

### Task 2: Detectors and masking

**Files:**
- Create: `mods/pdpa-guard/hooks/detect.ts`, `mods/pdpa-guard/hooks/mask.ts`
- Test: `mods/pdpa-guard/tests/mask.test.ts`

**Interfaces:**
- Consumes: `Config` (Task 1).
- Produces:
  - `thaiIdValid(digits13: string): boolean` — `sum(d[i]*(13-i), i<12)`; valid when `(11 - sum % 11) % 10 === d[12]`.
  - `type Counts = Partial<Record<'TH-ID'|'PHONE'|'EMAIL'|'BANK'|'SECRET', number>>`
  - `class Labeler { label(kind, value): string; counts(): Counts }` — one per result; stable labels.
  - `maskText(text: string, cfg: Config, lb: Labeler): string`
  - `maskDeep(value: unknown, cfg: Config): { value: unknown; counts: Counts; images: number }` — walks objects/arrays, masks strings, returns new objects (input is frozen); skips the `base64` field of any object whose `type` is `image` or `pdf` (or whose `source.type === 'base64'`) and counts it in `images`.

Detector rules (order: SECRET first, then TH-ID, BANK, PHONE, EMAIL so labels don't overlap):
- SECRET: `-----BEGIN [A-Z ]*PRIVATE KEY-----` … `-----END … -----` block; tokens `sk-ant-[\w-]{20,}`, `sk-[A-Za-z0-9]{20,}`, `gh[pousr]_[A-Za-z0-9]{30,}`, `github_pat_\w{20,}`, `AKIA[0-9A-Z]{16}`, `xox[bpas]-[\w-]{10,}`, `AIza[\w-]{35}`, JWT `eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+`; and in `NAME=value` / `NAME: value` / `"name": "value"` where NAME matches `/SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY/i`, mask only the value (non-empty, not `""`, not `<...>`/`xxx`/`changeme`).
- TH-ID: `(?<!\d)\d[-\s]?\d{4}[-\s]?\d{5}[-\s]?\d{2}[-\s]?\d(?!\d)`, digits stripped, `thaiIdValid`.
- BANK: within 30 chars after `/บัญชี|account|acct|SCB|KBank|กสิกร|ไทยพาณิชย์|กรุงเทพ|กรุงไทย|BBL|KTB|BAY|TTB/i`, a `\d{3}-?\d-?\d{5}-?\d` or 10–12-digit run.
- PHONE: `(?<!\d)(?:\+66[-\s]?|0)[689]\d[-\s]?\d{3}[-\s]?\d{4}(?!\d)` and landline `(?<!\d)0[2-7][-\s]?\d{3}[-\s]?\d{4}(?!\d)`.
- EMAIL (when `cfg.maskEmail`): `[\w.+-]+@[\w-]+(\.[\w-]+)+`; skip `noreply@anthropic.com` and `*@example.(com|org)`.

- [ ] **Step 1: Failing tests** in `mask.test.ts`:
  - `thaiIdValid('1103702071811')` true, `('3109900123453')` true, `('1103702071812')` false.
  - `maskText('เลขบัตร 1103702071811')` → `'เลขบัตร [TH-ID#1]'`; dashed `1-1037-02071-81-1` and spaced forms masked; `1103702071812` unchanged; `41037020718119999` (longer run) unchanged.
  - Two different IDs → `#1`, `#2`; same ID twice → both `#1`.
  - `081-234-5678`, `0812345678`, `+66 81 234 5678` → `[PHONE#1]`; `02-123-4567` → `[PHONE#…]`; `version 1.0812345678` (digit-adjacent) unchanged.
  - `somchai@gmail.com` → `[EMAIL#1]`; unchanged with `maskEmail: false`; `dev@example.com` unchanged.
  - `บัญชี กสิกร 123-4-56789-0` → contains `[BANK#1]`.
  - `API_KEY=abc123def456` → `API_KEY=[SECRET#1]`; `API_KEY=` and `API_KEY=changeme` unchanged; `sk-ant-` + 30 chars masked; a PEM block → single `[SECRET#1]`.
  - `maskDeep({ type: 'text', file: { content: 'tel 0812345678', numLines: 1 } })` → content masked, `numLines` kept, `counts.PHONE === 1`.
  - `maskDeep({ type: 'image', file: { base64: 'AKIA' + 'A'.repeat(16) } })` → base64 unchanged, `images === 1`.
  - Performance: `maskText('9'.repeat(1_000_000) + ' a@b.co', …)` under 1000 ms.
- [ ] **Step 2:** Run `claude plugin test mods/pdpa-guard` → FAIL.
- [ ] **Step 3:** Implement `detect.ts` (regex table + `thaiIdValid`) and `mask.ts`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(pdpa-guard): detectors and masking for Thai PII and secrets`.

### Task 3: Wiring — guard, mask wrapper, feedback

**Files:**
- Modify: `mods/pdpa-guard/hooks/register.ts`
- Modify: `mods/.claude-plugin/marketplace.json` (add entry `{ "name": "pdpa-guard", "source": "./pdpa-guard", "description": "Blocks secret files and masks Thai personal data (PDPA) before tool results reach the model", "version": "0.1.0" }`)
- Test: `mods/pdpa-guard/tests/wiring.test.ts`

**Interfaces:**
- Consumes: `config`, `isSecretPath`, `bashTouchesSecrets` (Task 1); `maskDeep`, `maskText`, `Labeler`, `Counts` (Task 2).
- Produces: `register: Register`.

Behaviour:
- `register` sets module-level `cfg = config(options)`.
- Guard hooks, each with the deny-on-throw `.catch` from Global Constraints:
  - `{ tool: 'Read' }`, `'Edit'`, `'Write'`, `'NotebookEdit'` on `e.file_path` / `e.notebook_path`; `'Grep'` on `e.path` and `e.glob` when it names a secret file (Glob is left alone: it lists names, not contents) → `{ deny: 'pdpa-guard: <path> เป็นไฟล์ความลับ ห้ามอ่าน ถ้าจำเป็นให้ถามบอสก่อน' }`.
  - `'Read'` with `cfg.blockImages` and extension in `png jpg jpeg gif webp pdf` → deny `'pdpa-guard: ไฟล์ภาพ/PDF ตรวจข้อมูลส่วนบุคคลไม่ได้ จึงบล็อกไว้ (ปิดได้ที่ blockImages)'`.
  - `'Bash'`: `bashTouchesSecrets` non-null → deny with that reason.
- Mask wrapper: `on('tool.call', hook)` with no matcher (every tool, MCP included). `const ran = await next(e)`; if `ran.deny` → return `ran`; if `ran.isError` → mask `ran.text`; if anything was masked return `{ deny: maskedText }`, else `ran`. Otherwise `maskDeep(ran.result, cfg)`; if `counts` empty and `images === 0` → return `ran` unchanged (keeps `ref`); else return `{ result: masked.value, context: ran.context }`.
- Feedback (wrapped in try/catch, never breaks the call): when counts non-empty, `$.ui.toast('pdpa-guard: ซ่อน <total> รายการ (<kind>×n, …) ใน <tool>')`; session total kept in an atom `{ plugin: 'pdpa-guard', key: 'masked' }` (declare in `types/index.d.ts`, `"types"` in manifest) and `$.ui.status('🛡 PDPA ซ่อนแล้ว <n>')`; `images > 0` → toast `'pdpa-guard: มีภาพ/PDF ที่ตรวจไม่ได้ส่งให้โมเดล'`.

- [ ] **Step 1: Failing tests** in `wiring.test.ts` (engine beneath answered with `on('tool.call', { tool }, () => ({ result }))`, toasts captured via `on('ui.toast', …)`):
  - `$.tool.call({ tool: 'Read', file_path: '/p/.env' })` → `isError`, text contains `pdpa-guard`; the beneath hook never ran.
  - Read `/p/.env.example` → passes, result unchanged.
  - Bash `cat .env` denied; Bash `ls` passes.
  - Read returning `{ type: 'text', file: { content: 'ID 1103702071811 tel 0812345678' } }` → model-side result content `'ID [TH-ID#1] tel [PHONE#1]'`; one toast containing `2`; toast does not contain `1103702071811`.
  - Bash returning `{ stdout: 'TOKEN=ghp_' + 'a'.repeat(36), stderr: '' }` → stdout `TOKEN=[SECRET#1]`.
  - An MCP-shaped result `{ content: [{ type: 'text', text: 'mail somchai@gmail.com' }] }` from tool `mcp__x__y` → masked.
  - Clean result → returned unchanged (same `ref`).
  - Error result `{ isError: true, text: 'boom sk-ant-' + 'x'.repeat(30) }` → denied, text has `[SECRET#1]`, not the key.
  - `{ options: { blockImages: 'on' } }`: Read `/p/scan.pdf` denied; with default, Read image result passes with base64 intact and the image toast.
  - A guard whose rule throws (Read with `file_path: undefined as any`) → denied, not passed.
- [ ] **Step 2:** Run `claude plugin test mods/pdpa-guard` → FAIL.
- [ ] **Step 3:** Implement `register.ts`, `types/index.d.ts`, marketplace entry.
- [ ] **Step 4:** Run `claude plugin test mods/pdpa-guard` → PASS; `claude plugin validate mods/pdpa-guard` → no errors.
- [ ] **Step 5:** Commit `feat(pdpa-guard): block secret files and mask tool results`.

### Task 4: Live check

- [ ] **Step 1:** In a scratch folder, create `.env` (`API_KEY=sk-test-fake`), `.env.example`, and `cv.txt` with `1103702071811`, `081-234-5678`, `somchai@gmail.com`.
- [ ] **Step 2:** Start `claude --plugin-dir mods/pdpa-guard` there; ask it to read `.env` (expect deny), `cat .env` (deny), read `cv.txt` (expect labels, toast), read `.env.example` (passes).
- [ ] **Step 3:** Record results in the PR description; no commit unless a fix is needed.
