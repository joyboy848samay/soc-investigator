#!/usr/bin/env bash
set -euo pipefail

usage() { echo "Usage: scripts/agent-commit.sh --task ID --message MESSAGE --baseline COMMIT --file PATH [--file PATH ...] [--verify auto|docs|tools|app] [--dry-run | --authorize] [--repo DIR]"; }
task=; message=; baseline=; verify=auto; repo=; authorize=false; dry_run=true; files=()
while (($#)); do
  case "$1" in
    --task) [[ $# -ge 2 ]] || { echo "--task requires a value" >&2; exit 2; }; task=$2; shift 2 ;;
    --message) [[ $# -ge 2 ]] || { echo "--message requires a value" >&2; exit 2; }; message=$2; shift 2 ;;
    --baseline) [[ $# -ge 2 ]] || { echo "--baseline requires a value" >&2; exit 2; }; baseline=$2; shift 2 ;;
    --file) [[ $# -ge 2 ]] || { echo "--file requires a value" >&2; exit 2; }; files+=( "$2" ); shift 2 ;;
    --verify) [[ $# -ge 2 ]] || { echo "--verify requires a value" >&2; exit 2; }; verify=$2; shift 2 ;;
    --repo) [[ $# -ge 2 ]] || { echo "--repo requires a value" >&2; exit 2; }; repo=$2; shift 2 ;;
    --authorize) authorize=true; dry_run=false; shift ;;
    --dry-run) dry_run=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done
fail() { echo "agent-commit: $*" >&2; exit 1; }
[[ -n "$task" ]] || fail "--task is required"
[[ -n "$message" ]] || fail "--message must be nonempty"
[[ -n "$baseline" ]] || fail "--baseline is required"
((${#files[@]} > 0)) || fail "at least one --file is required"

script_root=$(cd "$(dirname "$0")/.." && pwd -P)
if [[ -z "$repo" ]]; then repo=$script_root; else repo=$(cd "$repo" 2>/dev/null && pwd -P) || fail "repository path is unavailable"; fi
git_root=$(git -C "$repo" rev-parse --show-toplevel 2>/dev/null) || fail "not inside a Git repository"
[[ "$git_root" == "$repo" ]] || fail "repository path is not its Git root"
cd "$repo"
[[ -n "$(git rev-parse --verify -q HEAD 2>/dev/null || true)" ]] || fail "repository has no HEAD"
expected=$(git rev-parse --verify -q "$baseline^{commit}" 2>/dev/null || true)
[[ -n "$expected" ]] || fail "baseline does not resolve to a commit"
[[ "$(git rev-parse HEAD)" == "$expected" ]] || fail "current HEAD does not match expected baseline"
[[ -n "$(git symbolic-ref --quiet --short HEAD 2>/dev/null || true)" ]] || fail "detached HEAD is not allowed"
git_dir=$(git rev-parse --git-dir)
[[ ! -f "$git_dir/MERGE_HEAD" && ! -d "$git_dir/rebase-merge" && ! -d "$git_dir/rebase-apply" ]] || fail "merge or rebase in progress"
[[ -z "$(git diff --cached --name-only)" ]] || fail "unexpected pre-staged changes exist; unstage them manually"

contains_file() { local path=$1 item; for item in "${files[@]}"; do [[ "$path" == "$item" ]] && return 0; done; return 1; }
for file in "${files[@]}"; do
  [[ "$file" != /* && "$file" != *$'\n'* && "$file" != . && "$file" != */ && "$file" != ../* && "$file" != */../* && "$file" != */.. ]] || fail "unsafe path: $file"
  [[ "$file" != .git && "$file" != .git/* ]] || fail "Git metadata path is not allowed"
  if [[ ! -e "$file" && -z "$(git ls-files --error-unmatch -- "$file" 2>/dev/null || true)" ]]; then fail "file is neither present nor tracked: $file"; fi
done
while IFS= read -r -d '' record; do
  path=${record:3}
  :
done < <(git status --porcelain=v1 --untracked-files=all -z)

if [[ "$verify" == auto ]]; then
  verify=docs
  for file in "${files[@]}"; do
    if [[ "$file" == src/* || "$file" == tests/* || "$file" == browser-tests/* || "$file" == package.json || "$file" == package-lock.json ]]; then verify=app; fi
    if [[ "$file" == scripts/* && "$verify" != app ]]; then verify=tools; fi
  done
fi
case "$verify" in docs|tools|app) ;; *) fail "invalid verification profile: $verify" ;; esac
if [[ "$verify" == docs ]]; then
  for file in "${files[@]}"; do [[ "$file" == AGENTS.md || "$file" == docs/* ]] || fail "docs profile cannot verify application/tool paths"; done
elif [[ "$verify" == tools ]]; then
  for file in "${files[@]}"; do [[ "$file" == scripts/* || "$file" == docs/* || "$file" == AGENTS.md ]] || fail "tools profile cannot verify application paths"; done
fi

echo "Repository: $repo"
echo "Branch / baseline: $(git branch --show-current) / $(git rev-parse --short HEAD)"
echo "Task: $task"
echo "Verification profile: $verify"
printf 'Intended file: %s\n' "${files[@]}"
if $dry_run; then
  echo "Mode: dry-run (no mutation)"
  git diff --stat -- "${files[@]}"
  exit 0
fi
$authorize || fail "real commit requires --authorize"

git add -- "${files[@]}"
[[ -n "$(git diff --cached --name-only)" ]] || fail "empty commit: intended files have no staged changes"
while IFS= read -r path; do contains_file "$path" || fail "staging included unexpected path: $path"; done < <(git diff --cached --name-only)
git diff --cached --check
staged_hash=$(git diff --cached --binary | sha256sum | awk '{print $1}')
staged_failure() {
  status=$?
  echo "agent-commit: verification or commit preparation failed; staged work remains recoverable:" >&2
  git diff --cached --name-status >&2 || true
  exit "$status"
}
verification_failure() {
  echo "agent-commit: engineering verification failed; staged work remains recoverable:" >&2
  git diff --cached --name-status >&2 || true
  exit 1
}
trap staged_failure ERR
case "$verify" in
  docs) git diff --cached --check ;;
  tools)
    bash -n scripts/agent-usage.sh scripts/agent-state.sh scripts/agent-commit.sh scripts/agent-workflow.sh scripts/test-agent-tools.sh scripts/test-agent-state.sh scripts/test-agent-workflow.sh || verification_failure
    scripts/test-agent-tools.sh || verification_failure
    scripts/test-agent-state.sh || verification_failure
    scripts/test-agent-workflow.sh || verification_failure
    ;;
  app)
    scripts/verify.sh || verification_failure
    npm run build:dev || verification_failure
    ;;
esac
[[ -z "$(git diff --name-only -- "${files[@]}")" ]] || fail "intended files changed during verification; staged work remains"
[[ "$staged_hash" == "$(git diff --cached --binary | sha256sum | awk '{print $1}')" ]] || fail "staged content changed during verification"
git diff --cached --check
trap - ERR
if ! git commit --message "$message"; then
  echo "agent-commit: commit failed; staged work remains recoverable:" >&2
  git diff --cached --name-status >&2 || true
  exit 1
fi
echo "Committed: $(git rev-parse HEAD)"
git status --short
