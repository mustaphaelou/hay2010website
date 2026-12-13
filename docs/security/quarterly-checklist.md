# Quarterly security checklist

Quarterly verification of the controls that only exist in a dashboard or in
repository settings. Each row records the date, the check, the result, the
evidence path and who signed it off. Raw exports and screenshots stay in the
private store; repository-controlled evidence is committed under
`docs/security/evidence/`.

## 2026-12-13 — repository automation

| Check | Result | Evidence |
|---|---|---|
| CodeQL default setup | Configured for JavaScript/TypeScript on pull requests and the weekly schedule; setup run succeeded and the first analysis uploaded | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) |
| Dependabot alerts and security updates | Alerts enabled; automated security fixes enabled and not paused; Dependabot opened its first update pull requests | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) |
| Secret scanning and push protection | Secret scanning and push protection confirmed on; generic patterns and validity checks blocked by the repository plan, with dashboard steps recorded | [2026-12-13-repository-automation.md](evidence/2026-12-13-repository-automation.md) |

Infrastructure controls — Cloudflare Access on the back office, WAF and
rate-limit rules, Coolify two-factor and exposure, SSH and firewall rules, R2
token scope, and container options — are verified in the recurring quarterly run
and evidenced from the private store.
