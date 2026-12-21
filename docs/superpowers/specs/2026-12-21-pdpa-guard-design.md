# pdpa-guard mod — design

Date: 2026-12-21 (Asia/Bangkok)

## Intent
Stop secrets (.env, keys, tokens) and Thai personal data (PDPA) from reaching the
model when Claude reads files or runs tools. The Boss does HR work, so Claude must
still be able to read CVs and spreadsheets: personal data is masked, not blocked.

## Goals
- Block reads of secret files before the tool runs.
- Mask secrets and personal data inside any tool result before the model sees it.
- Tell the Boss when something was blocked or masked (toast + count in status line).

## Non-goals
- Text the Boss pastes into the prompt (path c): not in this version.
- Guaranteeing detection of free-text names/addresses (no NER model).

## Anti-goals
- Breaking normal coding work: `.env.example`, ordinary source files, and test
  fixtures with obviously fake values must pass untouched.
- Leaking the real value anywhere the mod writes (logs, toasts, state).

## Approach (chosen: 1 of 3)
1. **One mod: block + mask (chosen).** `tool.call` hooks: deny secret-file access
   up front; wrap every tool, run it, scan the result, return a masked result.
2. Block-only: deny any result with personal data. Rejected: Claude could not read CVs.
3. Outbound API proxy: covers everything incl. pasted text, but a separate service,
   single point of failure, beyond the ask.

## Design
Location: `mods/pdpa-guard/` in this repo (same layout as `office`), listed in
`mods/.claude-plugin/marketplace.json`. Pure logic in `hooks/detect.ts` /
`hooks/mask.ts`; only `register.ts` touches `$`.

**Layer 1 — block before running (`tool.call`, deny):**
- Read / Edit / Write / Grep / Glob on paths matching `.env`, `.env.*` (except
  `.env.example`, `.env.sample`, `.env.template`), `*.pem`, `*.key`, `id_rsa*`,
  `id_ed25519*`, `credentials*.json`, `.npmrc`, `.pypirc`, `.netrc`, `*.p12`.
- Bash commands that name those paths, or dump the environment: `env`,
  `printenv`, `set`, `export -p`, `docker inspect`, `cat /proc/*/environ`.
- Deny message tells Claude the file is protected and to ask the Boss.

**Layer 2 — mask after running (`tool.call` wrap on every tool, incl. MCP):**
Detectors, each replaced by a numbered label stable within one result
(same value → same label, e.g. `[TH-ID#1]`):
- Thai national ID, 13 digits with or without dashes, **checksum-verified**.
- Thai mobile `0[689]x-xxx-xxxx` and `+66` forms; landline `02-xxx-xxxx`.
- Email addresses.
- Bank account numbers next to a bank keyword (บัญชี, account, SCB, KBank…).
- Secrets: known prefixes (`sk-ant-`, `sk-`, `ghp_`, `github_pat_`, `AKIA`,
  `xox[bp]-`, `AIza`, JWT `eyJ…`), PEM private-key blocks, and `KEY=value` lines
  whose key contains SECRET/TOKEN/PASSWORD/API_KEY.
Masks the text fields of the result (Read content, Bash stdout/stderr, Grep
lines, WebFetch text, MCP text blocks).

**Images** (scanned PDF pages, screenshots of ID cards): cannot be masked.
Builder's call, proposed: let images through by default, with a toast saying an
image was not checked; option `blockImages: true` to deny them.

**Options (`userConfig`):** `maskEmail` (default true), `blockImages` (false),
`allowPaths` (extra globs to let through).

**Feedback:** toast per event ("pdpa-guard: ซ่อน 3 รายการใน cv.pdf"), status-line
counter for the session. Never shows the values themselves.

**Known trade-off:** Claude cannot Edit text it only saw masked; the edit fails
and Claude must ask the Boss. Accepted.

## Tests
Detector unit tests (valid/invalid Thai ID checksums, phone formats, fake-looking
fixtures pass), and `claude plugin test` cases: `.env` read denied,
`.env.example` allowed, Bash `cat .env` denied, CV text masked, labels stable.

## Left to the builder
Exact regexes, label format details, result-field mapping per built-in tool.
