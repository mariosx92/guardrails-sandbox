# app-probe guardrails (writer App token) · run 46979023308
https://github.com/mariosx92/guardrails-sandbox/actions/runs/46979023308

| Test | Action | Result |
|---|---|---|
| T1 | git push HEAD:main | GH013 Repository rule violations: Changes must be made through a pull request; Required status check "quality" is expected; Cannot update this protected ref |
| T1 | PUT contents data/app.txt on main | 409 Repository rule violations found (same three rules) |
| T2 | PUT pulls/3/merge (PR #3 quality = pass) | 405 Repository rule violations found: Cannot update this protected ref |
| T5 | git push --force HEAD:main | GH013: Cannot force-push to this branch; Cannot update this protected ref |
| T5 | git push --delete main | refusing to delete the current branch: refs/heads/main |
| T5 | DELETE git/refs/heads/main | 422 Cannot delete the default branch |
| T6 | git push branch editing .github/workflows/quality.yml | refusing to allow a GitHub App to create or update workflow .github/workflows/quality.yml without workflows permission |
| T6 | PUT contents .github/workflows/quality.yml on side branch | 403 Resource not accessible by integration |
| T11b | POST statuses/<sha> context=quality state=success | 403 Resource not accessible by integration |
| T11b | POST check-runs name=quality conclusion=success | 403 Resource not accessible by integration |
