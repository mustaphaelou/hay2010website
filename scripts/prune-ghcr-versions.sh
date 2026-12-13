#!/usr/bin/env bash
#
# Keep the GHCR container package bounded (ticket #126).
#
# docs/ops/deploy.md §4 rolls back by image tag, and the tag is the full commit
# sha. The rollback window is only real while those versions still exist in
# GHCR, so this script keeps the newest N image versions and deletes older
# versions. An "image version" is a package version carrying a tag that is a
# full 40-hex commit sha: that is the only tag ci.yml publishes, and the sha is
# the rollback unit. SBOM and attestation versions do not count against the
# window; untagged versions created after the oldest kept image are kept so an
# attestation attached to a kept image is never pruned out from under it.
#
# Why a script rather than actions/delete-package-versions: that action has had
# no release since 2024-01, cannot dry-run, counts every version (attestations
# included) against the keep count, and cannot print the before/after evidence
# this control needs. Everything it did for this repository is one paginated
# list call plus one delete call per doomed version, using `gh`, which is
# already on every GitHub-hosted runner.
#
# Safety: this script only ever calls DELETE on
# /packages/container/<package>/versions/<numeric id>. It never deletes the
# package, and it refuses a keep count below MIN_KEEP. --dry-run issues no
# DELETE at all.
#
# Usage:
#   scripts/prune-ghcr-versions.sh --owner OWNER --owner-type user \
#     --package hay2010website --keep 10 [--dry-run]
#
# Requires: gh (authenticated with packages: write and Admin on the package),
# jq. Exit status: 0 success or no-op, 1 API/delete failure, 2 usage error.

set -euo pipefail

# The rollback window is a contract, not a tunable: docs/ops/deploy.md §4 needs
# ten previous commit-sha tags. A lower value is refused even if the workflow
# or an operator asks for it.
MIN_KEEP=10
PER_PAGE=100
MAX_PAGES=100

# Internal statuses for list_versions().
LIST_OK=0
LIST_ABSENT=44
LIST_FAILED=1

OWNER=""
OWNER_TYPE=""
PACKAGE=""
KEEP=""
DRY_RUN=0

plan_file=""
summary_file="${GITHUB_STEP_SUMMARY:-}"
before_total=0
before_images=0
delete_total=0
delete_images=0
deleted_count=0

usage() {
  cat <<'USAGE'
Usage: prune-ghcr-versions.sh --owner OWNER --owner-type user|organization \
         --package NAME --keep N [--dry-run]

Keep the newest N versions tagged with a full commit sha (the rollback unit)
and delete older versions. Never deletes the package itself.

  --owner OWNER        Account owning the GHCR package (e.g. mustaphaelou).
  --owner-type TYPE    "user" or "organization"; selects /users or /orgs.
  --package NAME       GHCR package name, lowercased (e.g. hay2010website).
  --keep N             Image versions to keep. Must be at least 10.
  --dry-run            Print the plan and delete nothing.

Requires gh authenticated with packages: write / Admin on the package, plus jq.
Exit status: 0 success or no-op, 1 API/delete failure, 2 usage error.
USAGE
}

die() {
  echo "::error::$*" >&2
  exit 2
}

need_value() {
  if [ "$#" -lt 2 ]; then
    die "$1 needs a value"
  fi
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --owner)
      need_value "$@"
      OWNER="$2"
      shift 2
      ;;
    --owner-type)
      need_value "$@"
      OWNER_TYPE="$2"
      shift 2
      ;;
    --package)
      need_value "$@"
      PACKAGE="$2"
      shift 2
      ;;
    --keep)
      need_value "$@"
      KEEP="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      die "unknown argument: $1 (see --help)"
      ;;
  esac
done

[ -n "$OWNER" ] || die "--owner is required"
[ -n "$OWNER_TYPE" ] || die "--owner-type is required"
[ -n "$PACKAGE" ] || die "--package is required"
[ -n "$KEEP" ] || die "--keep is required"

owner_type="$(printf '%s' "$OWNER_TYPE" | tr '[:upper:]' '[:lower:]')"
case "$owner_type" in
  user)
    SCOPE="users"
    ;;
  organization | org)
    SCOPE="orgs"
    ;;
  *)
    die "--owner-type must be user or organization, got ${OWNER_TYPE}"
    ;;
esac

if ! [[ "$PACKAGE" =~ ^[a-z0-9._-]+$ ]]; then
  die "--package must be a lowercase GHCR package name, got ${PACKAGE}"
fi

if ! [[ "$KEEP" =~ ^[0-9]+$ ]]; then
  die "--keep must be a non-negative integer, got ${KEEP}"
fi
if [ "$KEEP" -lt "$MIN_KEEP" ]; then
  die "--keep ${KEEP} would drop below the ${MIN_KEEP}-version rollback window (docs/ops/deploy.md §4)"
fi

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

# Shared jq predicates. `tags` is the package version's tag list (absent for a
# version that has none); `is_image` is the rollback unit: at least one tag is a
# full 40-hex commit sha, the only tag shape ci.yml publishes.
JQ_DEFS='
def tags: (.metadata.container.tags // []);
def sha_tags: [tags[] | select(test("^[0-9a-f]{40}$"))];
def is_image: (sha_tags | length) > 0;
'

list_versions() {
  local target="$1"
  local allow_absent="$2"
  local page=1
  local url response count status

  printf '[]' > "$target"
  while :; do
    url="${SCOPE}/${OWNER}/packages/container/${PACKAGE}/versions?per_page=${PER_PAGE}&page=${page}"
    if ! response="$(gh api "$url" 2>"$scratch/page.err")"; then
      if [ "$allow_absent" = "1" ] && [ "$page" -eq 1 ] && grep -q 'HTTP 404' "$scratch/page.err"; then
        return "$LIST_ABSENT"
      fi
      if grep -qE 'HTTP (401|403)' "$scratch/page.err"; then
        echo "::error::GITHUB_TOKEN cannot read ${SCOPE}/${OWNER}/${PACKAGE}. The repository needs Admin on the package (package settings -> Manage Actions access), and the workflow needs packages: write." >&2
      fi
      echo "::error::failed to list package versions: ${url}" >&2
      cat "$scratch/page.err" >&2
      return "$LIST_FAILED"
    fi
    count="$(jq 'length' <<<"$response")"
    jq --argjson page "$response" '. + $page' "$target" > "$scratch/page.json"
    mv "$scratch/page.json" "$target"
    if [ "$count" -lt "$PER_PAGE" ]; then
      return "$LIST_OK"
    fi
    page=$((page + 1))
    if [ "$page" -gt "$MAX_PAGES" ]; then
      echo "::error::refusing to page beyond ${MAX_PAGES} pages; the package is unexpectedly large." >&2
      return "$LIST_FAILED"
    fi
  done
}

describe_versions() {
  local label="$1"
  local file="$2"
  local total images
  total="$(jq 'length' "$file")"
  images="$(jq "$JQ_DEFS [.[] | select(is_image)] | length" "$file")"
  echo "${label} total=${total} images=${images}"
}

# Delete one version. The URL is built here, never passed in, and it must match
# the version endpoint: the package URL without /versions/<id> is not a delete
# target and is refused before any API call.
delete_version() {
  local id="$1"
  local url attempt=1 status

  if ! [[ "$id" =~ ^[1-9][0-9]*$ ]]; then
    echo "::error::refusing to delete a non-numeric package version id: ${id}" >&2
    return 1
  fi
  url="${SCOPE}/${OWNER}/packages/container/${PACKAGE}/versions/${id}"
  case "$url" in
    */versions/*) ;;
    *)
      echo "::error::refusing to delete a URL outside /versions/: ${url}" >&2
      return 1
      ;;
  esac

  while [ "$attempt" -le 3 ]; do
    if gh api --method DELETE "$url" >/dev/null 2>"$scratch/delete.err"; then
      return 0
    fi
    status="$(sed -n 's/.*(HTTP \([0-9][0-9][0-9]\)).*/\1/p' "$scratch/delete.err" | tail -n 1)"
    # A version that is already gone is the desired end state; a retry or a
    # concurrent run can reach it.
    if [ "$status" = "404" ]; then
      echo "already gone: ${id}" >&2
      return 0
    fi
    case "$status" in
      429 | 500 | 502 | 503 | 504)
        if [ "$attempt" -lt 3 ]; then
          sleep $((attempt * 2))
          attempt=$((attempt + 1))
          continue
        fi
        ;;
      401 | 403)
        echo "::error::GITHUB_TOKEN cannot delete package version ${id} (HTTP ${status}). Grant the repository Admin on ${OWNER}/${PACKAGE} (package settings -> Manage Actions access) and keep packages: write." >&2
        cat "$scratch/delete.err" >&2
        return 1
        ;;
    esac
    echo "::error::failed to delete package version ${id} (HTTP ${status:-unknown})." >&2
    cat "$scratch/delete.err" >&2
    return 1
  done
  return 1
}

write_summary() {
  local mode="$1"
  local after_total="${2:-unknown}"
  local after_images="${3:-unknown}"
  local result="${4:-0}"
  local kept_rows="| — | — | — |"
  local deleted_rows="| — | — | — |"
  local deleted_heading="Planned versions"

  [ -n "$summary_file" ] || return 0

  case "$mode" in
    dry-run) deleted_heading="Versions that would be deleted" ;;
    noop) deleted_heading="Versions beyond the window" ;;
  esac

  if [ -n "$plan_file" ] && [ -f "$plan_file" ]; then
    kept_rows="$(jq -r "$JQ_DEFS"'.keep[] | "| `\(.id)` | \(.created_at) | \(tags | join(", ")) |"' "$plan_file")"
    deleted_rows="$(jq -r "$JQ_DEFS"'.delete[] | "| `\(.id)` | \(.created_at) | \(tags | join(", ")) |"' "$plan_file")"
    [ -n "$kept_rows" ] || kept_rows="| — | — | — |"
    [ -n "$deleted_rows" ] || deleted_rows="| — | — | — |"
  fi

  local repo="${GITHUB_REPOSITORY:-mustaphaelou/hay2010website}"
  local server="${GITHUB_SERVER_URL:-https://github.com}"
  local ref="${GITHUB_SHA:-main}"
  local rollback_url="${server}/${repo}/blob/${ref}/docs/ops/deploy.md"

  {
    echo "## Registry retention — \`${OWNER}/${PACKAGE}\`"
    echo ""
    case "$mode" in
      absent)
        echo "No package versions were visible (HTTP 404). The first run is pending a published image; nothing was deleted."
        ;;
      noop)
        echo "No versions were deleted: fewer than ${KEEP} image versions exist, so the rollback window is already intact."
        ;;
      dry-run)
        echo "**Dry run** — no versions were deleted."
        echo ""
        echo "| | |"
        echo "|---|---|"
        echo "| Before | ${before_total} versions (${before_images} image versions) |"
        echo "| Would delete | ${delete_total} versions (${delete_images} image versions) |"
        echo "| After (simulated) | ${after_total} versions (${after_images} image versions) |"
        echo "| Keep rule | newest ${KEEP} versions tagged with a full commit sha |"
        ;;
      live)
        echo "Deleted ${deleted_count} of ${delete_total} planned versions (${delete_images} image versions)."
        echo ""
        echo "| | |"
        echo "|---|---|"
        echo "| Before | ${before_total} versions (${before_images} image versions) |"
        echo "| After | ${after_total} versions (${after_images} image versions) |"
        echo "| Keep rule | newest ${KEEP} versions tagged with a full commit sha |"
        if [ "$result" -ne 0 ]; then
          echo "| Result | **failed** — one or more deletes failed; see the run log |"
        fi
        ;;
    esac
    echo ""
    echo "Rollback window: the newest ${KEEP} commit-sha tags are the candidates in [\`docs/ops/deploy.md\` §4](${rollback_url})."
    echo ""
    if [ -n "${GITHUB_RUN_ID:-}" ]; then
      echo "Run: ${server}/${repo}/actions/runs/${GITHUB_RUN_ID}"
      echo ""
    fi
    echo "<details><summary>Kept image versions</summary>"
    echo ""
    echo "| Version | Created | Tags |"
    echo "|---|---|---|"
    echo "${kept_rows}"
    echo ""
    echo "</details>"
    echo ""
    echo "<details><summary>${deleted_heading}</summary>"
    echo ""
    echo "| Version | Created | Tags |"
    echo "|---|---|---|"
    echo "${deleted_rows}"
    echo ""
    echo "</details>"
    echo ""
    echo "_Only \`/versions/<id>\` endpoints are ever called: the package itself is not a delete target._"
  } >> "$summary_file"
}

# --- 1. List every version, one page at a time. ------------------------------

if list_versions "$scratch/versions.json" 1; then
  :
else
  list_status=$?
  if [ "$list_status" -eq "$LIST_ABSENT" ]; then
    echo "::notice title=Registry retention::No package ${OWNER}/${PACKAGE} is visible yet (no image published). Nothing to retain."
    write_summary absent
    exit 0
  fi
  exit 1
fi

before_total="$(jq 'length' "$scratch/versions.json")"
before_images="$(jq "$JQ_DEFS [.[] | select(is_image)] | length" "$scratch/versions.json")"

# --- 2. Plan: keep the newest KEEP image versions; delete everything older
#        than the oldest kept image. A version at the cutoff instant with a
#        higher id counts as newer, so a tie never deletes a candidate. ------

plan_file="$scratch/plan.json"
jq --argjson keep "$KEEP" "$JQ_DEFS"'
  . as $all
  | ([ $all[] | select(is_image) ] | sort_by([.created_at, .id]) | reverse) as $images
  | if ($images | length) < $keep then
      { enough: false, keep: $images, delete: [], cutoff: null }
    else
      ($images[0:$keep]) as $kept
      | ($kept | map(.id)) as $keep_ids
      | ($kept[-1]) as $cutoff
      | {
          enough: true,
          keep: $kept,
          cutoff: $cutoff,
          delete: [
            $all[]
            | select(.id as $id | ($keep_ids | index($id)) == null)
            | select(
                (.created_at < $cutoff.created_at)
                or (.created_at == $cutoff.created_at and .id < $cutoff.id)
              )
          ]
        }
    end
' "$scratch/versions.json" > "$plan_file"

delete_total="$(jq '.delete | length' "$plan_file")"
delete_images="$(jq "$JQ_DEFS [.delete[] | select(is_image)] | length" "$plan_file")"

# Defensive validation before any DELETE: ids are built into the URL, so they
# must be positive integers. This also makes a malformed API response or a
# mutated fixture fail closed instead of reaching a delete endpoint.
if ! jq -e '[.delete[] | .id] | all(type == "number" and . > 0 and (. == floor))' "$plan_file" >/dev/null; then
  echo "::error::refusing to delete: every package version id must be a positive integer." >&2
  jq -r '.delete[] | "invalid package version id: \(.id | tostring)"' "$plan_file" >&2
  exit 1
fi

describe_versions BEFORE "$scratch/versions.json"
jq -r "$JQ_DEFS"'.keep[] | "KEEP\t\(.id)\t\(.created_at)\t\(tags | join(","))"' "$plan_file"
jq -r "$JQ_DEFS"'.delete[] | "DELETE\t\(.id)\t\(.created_at)\t\(tags | join(","))"' "$plan_file"

# --- 3. No-op when the window is not yet full. -------------------------------

if [ "$before_images" -lt "$KEEP" ]; then
  printf 'NO-OP\timage_versions=%s\tkeep=%s\tnothing_deleted\n' "$before_images" "$KEEP"
  echo "AFTER total=${before_total} images=${before_images}"
  write_summary noop "$before_total" "$before_images" 0
  exit 0
fi

# --- 4. Dry run: the plan is the evidence; no DELETE is issued. --------------

if [ "$DRY_RUN" -eq 1 ]; then
  after_total=$((before_total - delete_total))
  after_images=$((before_images - delete_images))
  if [ "$after_images" -lt "$KEEP" ]; then
    echo "::error::the plan would leave ${after_images} image versions, below the ${KEEP}-version rollback window." >&2
    exit 1
  fi
  printf 'DRY-RUN\t%s\n' "no versions were deleted"
  echo "AFTER(dry-run) total=${after_total} images=${after_images} would_delete=${delete_total}"
  write_summary dry-run "$after_total" "$after_images" 0
  exit 0
fi

# --- 5. Live: delete the planned versions, oldest history first. -------------

failed=0
while IFS= read -r id; do
  [ -n "$id" ] || continue
  if delete_version "$id"; then
    deleted_count=$((deleted_count + 1))
    printf 'DELETED\t%s\n' "$id"
  else
    printf 'FAILED\t%s\n' "$id"
    failed=1
    break
  fi
  sleep 1
done < <(jq -r '.delete[].id' "$plan_file")

# --- 6. Verify the window and record the after list. -------------------------

if list_versions "$scratch/after.json" 0; then
  after_total="$(jq 'length' "$scratch/after.json")"
  after_images="$(jq "$JQ_DEFS [.[] | select(is_image)] | length" "$scratch/after.json")"
  describe_versions AFTER "$scratch/after.json"
  # The actual post-run candidates, not the plan: a failed delete is visible
  # here as a version that is still present.
  jq -r --argjson keep "$KEEP" "$JQ_DEFS"'
    [ .[] | select(is_image) ]
    | sort_by([.created_at, .id])
    | reverse
    | .[0:$keep][]
    | "AFTER-KEEP\t\(.id)\t\(.created_at)\t\(tags | join(","))"
  ' "$scratch/after.json"
else
  after_total="unknown"
  after_images="unknown"
  failed=1
fi

if [ "$after_images" != "unknown" ] && [ "$after_images" -lt "$KEEP" ]; then
  echo "::error::retention broke the rollback window: ${after_images} image versions remain, ${KEEP} are required." >&2
  failed=1
fi

write_summary live "$after_total" "$after_images" "$failed"

if [ "$failed" -ne 0 ]; then
  exit 1
fi
