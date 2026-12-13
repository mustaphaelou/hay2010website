# Image SBOM and attestation evidence — 2026-12-13

Evidence for ticket [#125](https://github.com/mustaphaelou/hay2010website/issues/125)
under spec [#104](https://github.com/mustaphaelou/hay2010website/issues/104): the
image build emits an SBOM, an artifact attestation is bound to the image digest,
and the build still pushes exactly one commit-SHA tag.

**Status: the first real run succeeded on 2026-12-13.** The image job of the
`main` push run [49162708139](https://github.com/mustaphaelou/hay2010website/actions/runs/49162708139)
completed the SBOM read-back and the attestation verification before the smoke
test. The issue's original push (`cb9146b3…`) also succeeded on 2026-12-13; this
note records the repeat run after the Trivy tag fix, because it has the clearest
log.

## Run evidence

| | |
|---|---|
| Workflow run | https://github.com/mustaphaelou/hay2010website/actions/runs/49162708139 |
| Commit | `00111761a40d28bdbae68b081113f5682766a7cb` |
| Image reference | `ghcr.io/mustaphaelou/hay2010website:00111761a40d28bdbae68b081113f5682766a7cb` |
| Digest | `sha256:1c83099e1bdb8cbf3417cc431b4374394ae6a70393674d69f66907a8d653df6f` |
| Pushed tags | exactly the 40-character commit SHA; no mutable tag |
| Attestation identity | GitHub OIDC (`id-token: write`), `actions/attest@v4`, `create-storage-record: false`, `push-to-registry: true` |

The image job's verification step printed:

```text
$ docker buildx imagetools inspect ghcr.io/mustaphaelou/hay2010website@sha256:1c83099e1bdb8cbf3417cc431b4374394ae6a70393674d69f66907a8d653df6f --format '{{ json .SBOM }}'
SBOM: 4373675 bytes, 3845 SPDXID entries, sha256 ae70fc514eb8ff517c98f54e3ffe7323319d0c582d434eb300de195590558705

$ gh attestation verify oci://ghcr.io/mustaphaelou/hay2010website@sha256:1c83099e1bdb8cbf3417cc431b4374394ae6a70393674d69f66907a8d653df6f --repo mustaphaelou/hay2010website
```

`gh attestation verify` exited 0 (the job would have failed otherwise). Both
commands and their output are in the run's **Attestation** job summary. The smoke
test that follows proves the same digest serves the staging and production
postures with no rebuild.

## What is enforced in the repository

- `docker/build-push-action@v7` with `sbom: true` and `provenance: true`, one
  `tags: ${{ env.IMAGE }}:${{ github.sha }}` value.
- `actions/attest@v4` signs the build step's digest, not a tag.
- The `Verify the SBOM and the attestation against the digest` step reads the
  registry SBOM and runs `gh attestation verify` against the digest; a missing
  SBOM or a failed verification fails the image job.
- `tests/architecture.test.ts` (`image supply chain (#125)`) fails if the SBOM,
  provenance, digest output, attestation step, verification step or SHA-only tag
  disappears; a mutation test proves the guard rejects ten regressions.

## Remote-only gaps

- **Registry retention is separate.** The ten-version retention workflow keeps
  the image attestations for kept images; the first run is recorded in
  [2026-12-13-registry-retention.md](2026-12-13-registry-retention.md).
- **Attestation storage record.** `create-storage-record: false` is deliberate:
  the org-owned storage record needs a permission this user-owned repository
  does not have. The attestation is pushed to the registry and verified with
  `gh attestation verify`, which is the contract this ticket asks for.
