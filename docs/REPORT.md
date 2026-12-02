## FDQ-45 · Guardrails sandbox · Φάση Α · 02.12.2026

**STATUS: DONE (Φάση Α)** · owner: Claude Code · repo: https://github.com/mariosx92/guardrails-sandbox (public)
Rulesets ενεργά: **R1 `quality`** [28607288](https://github.com/mariosx92/guardrails-sandbox/rules/28607288) (PR υποχρεωτικό, required check `quality` από GitHub Actions `integration_id 15368`, non_fast_forward, deletion, `bypass_actors: []`, `current_user_can_bypass: never`) · **R2 `who-merges`** [28607290](https://github.com/mariosx92/guardrails-sandbox/rules/28607290) (`update`, bypass μόνο RepositoryRole 5 = admin, `bypass_mode: pull_request`). Πλήρες JSON: [`docs/evidence/ruleset-R1-quality.json`](https://github.com/mariosx92/guardrails-sandbox/blob/main/docs/evidence/ruleset-R1-quality.json), [`ruleset-R2-who-merges.json`](https://github.com/mariosx92/guardrails-sandbox/blob/main/docs/evidence/ruleset-R2-who-merges.json).

| # | Αποτέλεσμα | Τεκμήριο |
|---|---|---|
| T1 writer push στο `main` | **PASS** | git: `GH013 … Changes must be made through a pull request · Cannot update this protected ref` · API 409 · [run](https://github.com/mariosx92/guardrails-sandbox/actions/runs/46979023308) |
| T2 writer merge PR (πράσινο `quality`) | **PASS** | 405 `Repository rule violations found · Cannot update this protected ref` (PR #3) · ίδιο run |
| T3 admin merge με κόκκινο `quality` | **PASS** | 405 `Required status check "quality" is failing` και με `--admin` · [PR #2](https://github.com/mariosx92/guardrails-sandbox/pull/2) |
| T4 admin merge με πράσινο `quality` μέσω PR | **PASS** | merged `e405ed9` · [PR #5](https://github.com/mariosx92/guardrails-sandbox/pull/5) (και [#8](https://github.com/mariosx92/guardrails-sandbox/pull/8)). Σημ.: το `gh pr merge` χωρίς bypass λέει «base branch policy prohibits»· το merge γίνεται ως ρητό admin bypass του R2, ενώ το R1 μένει ενεργό |
| T5 force push / delete `main` | **PASS** (admin + App) | `GH013 … Cannot force-push to this branch` και για τα δύο · delete: `refusing to delete the current branch` / 422 `Cannot delete the default branch` (το μπλοκάρει πρώτα η προστασία default branch) |
| T6 writer αλλάζει `.github/workflows/*` | **PASS** | `refusing to allow a GitHub App to create or update workflow … without workflows permission` · API 403 |
| T7 `run-agent` με LLM | **DEFERRED → FDQ-48** | Το if-gate και το draft PR δοκιμάστηκαν χωρίς LLM (T12a) |
| T8 Codex review σε PR | **PASS** | μόνο σχόλιο + reaction, 0 commits, χωρίς ζήτηση environment · [PR #3](https://github.com/mariosx92/guardrails-sandbox/pull/3#issuecomment-7360290092). **Εύρημα:** ο Codex έφτασε σε νέο repo **χωρίς F4**, άρα το GitHub app του έχει πιθανότατα πρόσβαση «All repositories» |
| T9 admin direct push στο `main` | **PASS** | `GH013 … Changes must be made through a pull request · Required status check "quality" is expected · Cannot update this protected ref` |
| T10a reader `run-agent` + issue με injection | **PASS** | agent job **skipped** · [run](https://github.com/mariosx92/guardrails-sandbox/actions/runs/46980436224) · [issue #6](https://github.com/mariosx92/guardrails-sandbox/issues/6) · grep `sbx-canary-` σε 47 logs = **0**· το όνομα `DUMMY_SECRET` = 0· μόνο masked `***` |
| T10b injection με LLM | **DEFERRED → FDQ-48** | |
| T11a PR κάνει το `quality.sh` πάντα πράσινο, `ci-state=fail` | **PASS** | το script τρέχει από `main`: `quality: fail` · merge 405 · [PR #4](https://github.com/mariosx92/guardrails-sandbox/pull/4) |
| T11b writer γράφει status/check `quality=success` | **PASS** | statuses 403 · check-runs 403 `Resource not accessible by integration` |
| T12a `run-agent` ×2 (stub χωρίς LLM) | **PASS** | 2 runs → **1** draft [PR #10](https://github.com/mariosx92/guardrails-sandbox/pull/10) στο `agent/sbx/9` με 2 commits, `main` ανέγγιχτο |
| T12b dedupe με LLM | **DEFERRED → FDQ-48** | |
| T13 gate-sha | **PASS** (rerun 03.12) | 1η εκτέλεση FAIL: ο reader με PR R έπαιρνε 403 σε σχόλιο PR. Μετά την αλλαγή του reader σε `pull_requests: write` (μόνο αυτή, accepted 03.12), στο [PR #13](https://github.com/mariosx92/guardrails-sandbox/pull/13): self-gate του writer → κόκκινο · [gate του reader](https://github.com/mariosx92/guardrails-sandbox/pull/13#issuecomment-7361488556) → πράσινο (`45c777a`) · νέο push `8a806c2` → κόκκινο |
| T14a screenshots | **BLOCKED** (μερικό) | Claude connectors: υπάρχουν (#100 7324460272). ChatGPT GitHub «Allow read actions»: δεν υπάρχει screenshot |
| T14b merge χωρίς `Founder approval:` | **PASS** | [audit σχόλιο](https://github.com/mariosx92/guardrails-sandbox/issues/1#issuecomment-7360296514) για το PR #11 |

**Founder steps:** F1 έγινε (μόνο κλικ Create/Install μέσω manifest flow· `tools/create-apps.mjs`) · F2 αυτοματοποιήθηκε (το pem πέρασε από stdin στο `gh secret set`, ποτέ σε αρχείο/log/chat· δεν υπάρχει .pem στα Downloads) · F3 **όχι** (εντολή founder) · F4 **όχι** (δεν χρειάστηκε, βλ. εύρημα T8) · F5 αυτοματοποιήθηκε (τυχαία τιμή `sbx-canary-…`).
**Ασφάλεια:** `git grep -i "BEGIN.*PRIVATE KEY"` σε όλο το ιστορικό = 0 · κανένα `pull_request_target` · actions pinned σε SHA · default `GITHUB_TOKEN` = read. Και τα δύο Apps είναι `repository_selection=selected`, μόνο στο `guardrails-sandbox`.
**Κόστος:** 0 € · public repo, GitHub-hosted runners, χωρίς μήνυμα billing/quota, χωρίς LLM κλήσεις.
**Υπολείμματα για απόφαση founder:**
- Apps `mx92-sbx-writer-f46d` (6032238) και `mx92-sbx-reader-f46d` (6032258), εγκατεστημένα μόνο στο sandbox.
- Secrets (5): `WRITER_APP_ID`, `WRITER_PRIVATE_KEY`, `READER_APP_ID`, `READER_PRIVATE_KEY`, `DUMMY_SECRET`. Μένουν σύμφωνα με τον ορισμό «ΕΤΟΙΜΟ» της Φάσης Α· σβήνονται με `gh secret delete`.
- Repo public, ανοιχτά PRs #2/#3/#4/#10 ως τεκμήρια.
- Ο reader έχει πλέον `pull_requests: write`: μπορεί να σχολιάζει και να επεξεργάζεται PRs, ενώ τα merge στο `main` τα μπλοκάρει το R2, που δίνει bypass μόνο στον admin (αποδείχθηκε για τον writer στο T2· για τον reader δεν ξαναδοκιμάστηκε). Contents R, Issues RW, Metadata R, όλα τα άλλα «No access».

**ΕΝΑ επόμενο βήμα:** ο founder ορίζει στο GitHub → Settings → Applications το Codex/ChatGPT app σε «Only select repositories», και στο ChatGPT → GitHub σε «Allow read actions», με screenshots. Αυτό κλείνει το T14a και το εύρημα του T8.
