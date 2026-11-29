# Change request — upgrade Sharp to 0.35.6

Date: **2026-11-29**.

Status: **implemented and submitted for review**, against `main` @ `311fca5`.
This is a dependency maintenance change; no application source, content, schema
or configuration change is proposed.

## 1. Requested change

Upgrade the project's direct `sharp` dependency from **0.35.4** to **0.35.6**,
the npm `latest` stable release at the time of the change. Keep the dependency
pinned to an exact version, as it was before.

The request referred to 0.35.5. The direct dependency was actually 0.35.4;
0.35.5 was installed only as Next.js's nested optional Sharp dependency. The
upgrade moves both consumers to one deduplicated 0.35.6 installation.

## 2. Files in scope

| File                                        | Change                                                                                                                                                          |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                              | Pin direct `sharp` dependency to `0.35.6`.                                                                                                                      |
| `package-lock.json`                         | Resolve Sharp and its platform packages to 0.35.6, libvips packages to 1.3.5, and `semver` to 7.8.6. Remove the duplicate Next.js Sharp 0.35.5 dependency tree. |
| `docs/build/cms.md`                         | Record Sharp 0.35.6 in the pinned-package table.                                                                                                                |
| `docs/build/change-request-sharp-0.35.6.md` | This request and its verification record.                                                                                                                       |

Explicitly excluded: the staged changes to `GLOSSARY.md` and
`docs/adr/0003-operational-client-logos-without-cms-evidence-gate.md` predate
this session and are not part of this request.

## 3. Reason and impact

Sharp performs CMS image resizing and cropping and is also consumed by Next.js
for image optimization. Moving to the current stable patch release keeps the
image stack supported and removes the duplicate 0.35.5 installation previously
required by Next.js.

The installed runtime reports Sharp **0.35.6** with libvips **8.18.8**. Sharp's
Node engine requirement remains `>=20.9.0`, below the project's documented Node
22 production floor.

Expected operational impact:

- A normal dependency install and application deployment are required.
- Native optional packages are selected per platform. Production verification
  must confirm the intended binary, especially `@img/sharp-linux-arm64` on the
  ARM64 deployment target described in `docs/hosting/deployment-decision.md`.
- No database migration, environment-variable change, storage change, content
  migration or Payload type regeneration is required.
- Existing image-processing calls in `payload.config.ts` and `scripts/seed.ts`
  are unchanged.

## 4. Verification performed

Environment: Node **26.13.1**, npm **11.20.0**, Linux x64.

| Check                                        | Result                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `npm install sharp@0.35.6 --save-exact`      | Pass; dependency and lockfile updated.                                        |
| `npm ls sharp`                               | Pass; direct Sharp and Next.js both resolve to deduplicated 0.35.6.           |
| Sharp PNG smoke test                         | Pass; generated a 2 × 2 PNG (97 bytes) using Sharp 0.35.6 and libvips 8.18.8. |
| `npm run typecheck`                          | Pass.                                                                         |
| `npm run build`                              | Pass; optimized build, TypeScript and all 18 static pages completed.          |
| `npx eslint . --ignore-pattern '.agents/**'` | Pass.                                                                         |
| `git diff --check`                           | Pass.                                                                         |

The unqualified `npm run lint` command fails because it scans the separate
`.agents/worktrees/integ-referentiel-editorial/` checkout, including its generated
`.next` files and migrations. Those failures are unrelated to this dependency
change. Excluding `.agents/**` allows the repository's own source to pass. No
lint configuration was changed in this request.

No new automated test was added: the change has no application-code surface, and
the native image path was exercised directly with a PNG smoke test.

## 5. Risks and follow-up

- **Native binary compatibility:** verify the production platform's Sharp
  binary during deployment and exercise a real media resize/crop after release.
- **Existing audit findings:** npm reports 18 dependency audit findings (15
  moderate, 3 high) across the wider dependency tree. No `npm audit fix` was run;
  addressing them is outside this request.
- **Lint scope:** the repository-wide lint command's `.agents/` worktree issue
  remains and should be handled separately.

## 6. Deployment and acceptance

1. Install from the updated lockfile with `npm ci` in the normal build pipeline.
2. Confirm the build resolves the platform-appropriate Sharp 0.35.6 and libvips
   packages.
3. Deploy through the existing pipeline; no special migration step is needed.
4. In the deployed CMS, upload an image and verify thumbnail, resized and cropped
   output. Exercise a Next.js optimized image URL as well.
5. Monitor application logs for native module loading or image-processing errors.

Rollback: revert the four files in §2 to their previous versions, reinstall from
the previous lockfile, rebuild and redeploy. No data rollback is required.

## 7. Approval requested

Approve the Sharp 0.35.6 dependency upgrade and its associated lockfile and
documentation changes. Acceptance is based on the checks in §4 plus the
post-deployment media smoke test in §6.
