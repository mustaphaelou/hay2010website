# Security policy

HAY2010 is the institutional website of HAY2010, built with Next.js and an
embedded Payload CMS.

## Supported versions

Only the current production deployment from `main` is supported. Older
commits, tags and images do not receive security fixes.

## Reporting a vulnerability

Do not open a public issue, pull request or discussion for a suspected
vulnerability. Report it privately through GitHub's private vulnerability
reporting:

<https://github.com/mustaphaelou/hay2010website/security/advisories/new>

Please include the affected URL, commit or image digest, the impact, and the
steps needed to reproduce the issue. Keep any proof of concept minimal and do
not access data that does not belong to you.

The maintainer will acknowledge the report in the private advisory, investigate
it, and coordinate remediation and disclosure there.

## Scope

This policy covers the repository code, GitHub Actions workflows, published
container images and the production site. The security controls and their
evidence are documented in [the security program](docs/security/security-program.md)
and the [ASVS checklist](docs/security/asvs-checklist.md).

## Out of scope

Reports that require a compromised browser, extension, operating system or
administrator account are outside this policy. The public site has no account
registration or contact form in Phase 1.
