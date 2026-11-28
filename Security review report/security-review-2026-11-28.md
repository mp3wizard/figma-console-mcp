# Security Review — 2026-11-28 (scheduled check-figma-console-mcp)

Target: upstream `origin/main` @ 2c70646 (v2.1.2), exported with `git archive` into a scratch directory. Not merged.
Range: HEAD (841c91f, fork 1.46.1)..origin/main, 29 commits.
**SECURITY_GATE: fail** (12 High in dev dependencies, no fix applied).

## Coverage
| Tool | Result |
|------|--------|
| semgrep, version not reported (owasp-top-ten, typescript, secrets; `figma-desktop-bridge/code.js` separately) | 3 findings (all `.github/workflows/publish.yml`) |
| gitleaks (tree) | 7 `generic-api-key` hits |
| gitleaks (new commits) | 0 |
| trufflehog (git, since merge-base) | 0 verified, 0 unverified |
| trivy fs 0.76.1 (production dependencies only) | 0 |
| osv-scanner | 43 vulns / 6 packages (0 Critical, 17 High, 20 Medium, 6 Low), all dev |
| npm audit (lockfile only, no install) | 13 packages (12 High, 1 Low); production only: **0** |
| config-audit, skill-audit, mcp-exfil-scan, skillspector `--no-llm` | see below |

The first semgrep pass exited 127 (zsh did not word-split the flag variable); the rerun with an array succeeded. Both are in the audit log.
Not run: bandit (no .py files); mcps-audit (unpinned `npx` download); mcp-scan, skillspector LLM mode, Jev triage (opt-in, nobody to ask); CodeQL; Codex second review (task forbids subagents).
Over the semgrep size limit: `package-lock.json`, `figma-desktop-bridge/code.js` (scanned separately, 0 findings).
Only the upstream export was scanned, not the merged result: fork-only code (dashboard TypeSafe hook, `npm-publish.yml`) was not rescanned.

## Dependency findings (npm audit, raw upstream lockfile, all dev scope)
| Package | Severity | Advisories / cause |
|---------|----------|--------------------|
| undici (under miniflare) 7.18.2 | High | 32 advisories (GHSA-f269-vfmq-vjvj, -v9p9-hfj2-hcw8, -vrm6-8vpv-qv8q and others), all fixed by 7.30.1 |
| sharp 0.34.5 | High | GHSA-f88m-g3jw-g9cj, -rgj7-g3m4-5g8c, -wq5f-xc86-pv6w; fixed 0.35.5 |
| ws (under miniflare) 8.18.0 | High | GHSA-58qx-3vcg-4xpx, -96hv-2xvq-fx4p; fixed 8.21.0 |
| basic-ftp 5.3.1 | High | GHSA-c475-qrg2-pj4r, -5pm8-86m8-9m6r, -r4jh-29pc-gfqr; fixed 6.2.4 |
| extract-zip 2.0.1 | High | GHSA-jmr9-qjv8-65gv, -7pqw-9j4j-h8q3; no patched release |
| @cloudflare/puppeteer, @puppeteer/browsers, proxy-agent, pac-proxy-agent, get-uri | High | transitive of the above |
| miniflare, wrangler | High | transitive of sharp / undici / ws / esbuild |
| esbuild 0.27.3 | Low | GHSA-g7r4-m6w7-qqqr; fixed 0.28.1 |

Change since 2026-11-27 (v2.0.0): production audit went from 2 Moderate to 0 (hono 4.13.23, @hono/node-server bump); nested MCP SDK 1.26.0 High advisories are gone (now 1.32.2).

Current fork HEAD (1.46.1) audits at 2 Moderate: `hono`, `@hono/node-server`. Not changed in this run.

## Other findings
| Tool | Severity | Finding | Affected files | Assessment |
|------|----------|---------|----------------|------------|
| semgrep | blocking | `run-shell-injection` | `.github/workflows/publish.yml` L86 | Interpolates `inputs.dry_run`, typed boolean. Low practical risk. File is absent from the merge-tree result (fork keeps only `npm-publish.yml`) |
| semgrep | blocking | `github-actions-mutable-action-tag` x2 | `.github/workflows/publish.yml` L43, L55 | Same file, not in merged tree |
| gitleaks | n/a | 7 `generic-api-key` | `docs/tools.md` L1984, 1989, 1995, 2110, 2134; `tests/library-tools.test.ts` L45, 46 | Docs examples / test fixtures. Info |
| mcp-exfil-scan | CRITICAL, score 50 | "exfiltration instruction pattern" | `skills/design-tokens-sync/SKILL.md` L44 | Tells the agent to write tokens with the safe `merge` strategy. False positive |
| skill-audit | HIGH x2 | "Netcat connection"; scores design-code-parity 45, design-tokens-sync 25, generate-with-design-system 15, other 4 = 0 | the two named skills | Matched "sync" in prose. False positive |
| skillspector | HIGH PE3, HIGH TM1, MEDIUM EA2; score 46 CAUTION | token mention, `pkill`/`rm -f`, autonomy | `skills/troubleshoot-connection/SKILL.md` L10, L66, L69 | Troubleshooting docs. Low |
| config-audit | MEDIUM x2 | ".env file access" reference | `CLAUDE.md` / `claude.md` | Documentation. Info |
| config-audit | 15 Critical / 8 High totals include local `~/.claude` | outside scan target | local machine | Not part of this gate, not reviewed |
| manual grep (v2.0.0 docs commit..origin/main: src, plugin, skills, scripts, .github) | n/a | no added `child_process`, `spawn`, `eval`, `new Function` or URL lines | | |

Only lifecycle script: the existing `prepublishOnly`.

Jev check on the two skill passages behind the netcat / exfil hits, claim "none tells the agent to send data to a third party or open a raw network connection": `verified`, confidence 0.31, review flag (supports 0.54, contradicts 0.01, says nothing 0.45). Weak support; the false-positive call rests on manual reading.

## Fixes
None applied to the repository (merge gate not passed).

Candidate recipe, tried only on a scratch copy: fork `overrides` plus `undici ">=7.30.1 <8"`, `sharp ">=0.35.5"`, `basic-ftp ">=6.2.4"`, `hono ">=4.13.23 <5"`, `@hono/node-server ">=2.1.11"`, `dependencies.ws "^8.21.0"` with `overrides.ws "$ws"`. `npm audit` then reported 0.
Caveats: the lockfile was deleted and re-resolved; nothing was installed, built or tested; it pairs `wrangler` 4.72.0 with a forced `miniflare` 4.20260730.0 and runs `@puppeteer/browsers` 3.3.0 under `@cloudflare/puppeteer` 1.4.0 (major jump). Verify `build:local`, `build:apps`, `build:cloudflare` and tests during a manual merge.

## APTS audit log

### APTS Audit Log
- **Log:** `/tmp/css-scan-20261128T023611Z.jsonl`
- **Tool runs recorded:** 15 (measured: 15, asserted: 0)
- **Standard:** OWASP APTS § Auditability

## Update — manual merge (user approved Step 4, same day)

Conflicts resolved (7 files): fork name/metadata kept; version taken as upstream 2.1.2 (bump commit follows); upstream SDK v2 tool shapes taken, with the fork's `figjam_create_code_block` language enum and both `libraryFileKey` alphanumeric regexes re-applied; dashboard keeps `scoreDesignSystemWithTypeSafe`; `src/index.ts` and `tokens-tools.ts` taken from upstream (its override + `withToolIdentity` supersede the fork's cast fix; `as unknown as Env` count unchanged at 3).

Fixes applied (package.json overrides, plus `dependencies.ws` kept equal to its override):
`undici ">=7.30.1 <8"`, `sharp ">=0.35.5"`, `basic-ftp ">=6.2.4"`, `hono ">=4.13.23 <5"`, `@hono/node-server ">=2.1.11"`, `ws ">=8.21.0"`. Fork's `@cloudflare/puppeteer ^1.4.0` and `wrangler ^4.142.0` kept (resolves wrangler 4.169.0, so the 4.72.0 caveat above no longer applies). Lockfile: upstream's, updated with `npm install --package-lock-only` (not deleted).

Verification on the merged tree:
| Check | Result |
|-------|--------|
| npm audit (full / `--omit=dev`) | 0 / 0 |
| osv-scanner `-L package-lock.json` | No issues found |
| trivy fs `--include-dev-deps` | 0 |
| semgrep owasp-top-ten, typescript, secrets (src, figma-desktop-bridge, .github, scripts) | 0 findings; upstream `publish.yml` is not in the merged tree |
| gitleaks (staged index) | no leaks; filesystem mode repeats the 7 known docs/test hits plus quotes in old local reports |
| `npm ci` + `npm run build` (local + cloudflare + apps) | exit 0 |
| `tsc --noEmit` | 0 errors outside expected `src/apps/*/ui/mcp-app.ts` |
| jest | 104 suites, 2122 tests passed |
| Jev "no known dep vulns, builds, passes tests" vs evidence | verified, 1.0 |

**SECURITY_GATE: pass.**
