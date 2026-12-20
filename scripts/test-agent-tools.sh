#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd -P)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

session="$tmp/session.jsonl"
cat > "$session" <<'EOF'
{"type":"session_meta","timestamp":"2020-01-01T00:00:00Z","payload":{"session_id":"test-session","cwd":"/synthetic/repo","context_window":1000}}
not-json
{"type":"turn_context","timestamp":"2020-01-01T00:00:01Z","payload":{"model":"test-model","effort":"high","model_context_window":1000}}
{"type":"event_msg","timestamp":"2020-01-01T00:00:02Z","payload":{"type":"rate_limits","rate_limits":{"primary":{"used_percent":91,"resets_at":1893459600},"secondary":{"used_percent":95,"resets_at":1894064400}}}}
{"type":"event_msg","timestamp":"2020-01-01T00:00:03Z","payload":{"type":"token_count","info":{"model_context_window":1000,"last_token_usage":{"input_tokens":800,"cached_input_tokens":200,"output_tokens":50,"reasoning_output_tokens":10,"total_tokens":850},"total_token_usage":{"input_tokens":1800,"cached_input_tokens":600,"output_tokens":100,"reasoning_output_tokens":20,"total_tokens":1900}}}}
EOF
json=$("$root/scripts/agent-usage.sh" --json --session-file "$session" --context-size 1000)
[[ $(jq -r .session_id <<<"$json") == test-session ]]
[[ $(jq -r .malformed_json_lines <<<"$json") == 1 ]]
[[ $(jq -r .estimated_context_percent <<<"$json") == 85 ]]
[[ $(jq -r .five_hour_remaining_percent <<<"$json") == 9 ]]
[[ $(jq -r .latest_request.cached_input_ratio <<<"$json") == 25 ]]
[[ $(jq -r .latest_request.uncached_input_tokens <<<"$json") == 600 ]]
[[ $(jq -r .cumulative_session.cached_input_ratio <<<"$json") == 33.333333333333336 ]]
[[ $(jq -r .cumulative_session.uncached_input_tokens <<<"$json") == 1200 ]]
grep -q stop: <<<"$(jq -r .recommendation <<<"$json")"
grep -q stale <<<"$(jq -r '.warnings[]' <<<"$json")"
[[ $(jq -r .measurement_stale <<<"$json") == true ]]

make_usage_fixture() {
  local file=$1 session_id=$2 capacity=$3 latest_total=$4 cumulative_total=$5 timestamp=$6
  cat > "$file" <<EOF
{"type":"session_meta","timestamp":"$timestamp","payload":{"session_id":"$session_id","cwd":"$PWD"}}
{"type":"event_msg","timestamp":"$timestamp","payload":{"type":"token_count","info":{"model_context_window":$capacity,"last_token_usage":{"input_tokens":$latest_total,"cached_input_tokens":0,"output_tokens":0,"total_tokens":$latest_total},"total_token_usage":{"input_tokens":$cumulative_total,"cached_input_tokens":0,"output_tokens":0,"total_tokens":$cumulative_total}}}}
EOF
}

# Exact context-policy boundaries.
for boundary in 599:continue 600:reduce 750:reduce 850:checkpoint 900:stop; do
  total=${boundary%%:*}
  expected_action=${boundary##*:}
  boundary_file="$tmp/boundary-$total.jsonl"
  make_usage_fixture "$boundary_file" "boundary-$total" 1000 "$total" "$total" "2026-12-18T10:00:00Z"
  action=$("$root/scripts/agent-usage.sh" --max-age 315360000 --json --session-file "$boundary_file" | jq -r .context_recommendation)
  [[ "$action" == *"$expected_action"* ]]
done

# Exact remaining-allowance boundaries apply conservatively to the lower
# remaining window.
for allowance in 71:normal 70:continue 40:continue 39:reduce 20:checkpoint 10:checkpoint 9:stop; do
  remaining=${allowance%%:*}
  expected_action=${allowance##*:}
  allowance_file="$tmp/allowance-$remaining.jsonl"
  make_usage_fixture "$allowance_file" "allowance-$remaining" 1000 100 100 "2026-12-18T10:00:00Z"
  printf '{"type":"event_msg","timestamp":"2026-12-18T10:00:01Z","payload":{"type":"rate_limits","rate_limits":{"primary":{"used_percent":%s},"secondary":{"used_percent":%s}}}}\n' "$((100-remaining))" "$((100-remaining))" >> "$allowance_file"
  action=$("$root/scripts/agent-usage.sh" --max-age 315360000 --json --session-file "$allowance_file" | jq -r .allowance_recommendation)
  [[ "$action" == *"$expected_action"* ]]
done

# Capacity changes and compaction: latest request/capacity drive occupancy;
# cumulative totals may rise while occupancy falls.
compaction="$tmp/compaction.jsonl"
make_usage_fixture "$compaction" compaction 1000 800 800 "2026-12-18T10:00:00Z"
cat >> "$compaction" <<'EOF'
{"type":"event_msg","timestamp":"2026-12-18T10:01:00Z","payload":{"type":"token_count","info":{"model_context_window":2000,"last_token_usage":{"input_tokens":300,"cached_input_tokens":0,"output_tokens":0,"total_tokens":300},"total_token_usage":{"input_tokens":1100,"cached_input_tokens":0,"output_tokens":0,"total_tokens":1100}}}}
EOF
compacted=$("$root/scripts/agent-usage.sh" --json --session-file "$compaction" | jq '.')
[[ $(jq -r .context_window_tokens <<<"$compacted") == 2000 ]]
[[ $(jq -r .estimated_context_percent <<<"$compacted") == 15 ]]
[[ $(jq -r .estimated_context_remaining_tokens <<<"$compacted") == 1700 ]]
[[ $(jq -r .cumulative_session.total_tokens <<<"$compacted") == 1100 ]]
cat >> "$compaction" <<'EOF'
{"type":"event_msg","timestamp":"2026-12-18T10:02:00Z","payload":{"type":"token_count","info":{"model_context_window":2000,"last_token_usage":{"input_tokens":100,"cached_input_tokens":0,"output_tokens":0,"total_tokens":100},"total_token_usage":{"input_tokens":1200,"cached_input_tokens":0,"output_tokens":0,"total_tokens":1200}}}}
EOF
compacted=$("$root/scripts/agent-usage.sh" --json --session-file "$compaction" | jq '.')
[[ $(jq -r .estimated_context_percent <<<"$compacted") == 5 ]]
[[ $(jq -r .estimated_context_remaining_tokens <<<"$compacted") == 1900 ]]
[[ $(jq -r .cumulative_session.total_tokens <<<"$compacted") == 1200 ]]

# Automatic selection warns on multiple repository sessions; explicit ID selects
# the requested session rather than relying on file recency.
multi="$tmp/multiple"
mkdir -p "$multi"
make_usage_fixture "$multi/old.jsonl" old-session 1000 100 100 "2026-12-18T10:00:00Z"
make_usage_fixture "$multi/new.jsonl" new-session 1000 200 200 "2026-12-18T10:01:00Z"
touch -d '2 minutes ago' "$multi/old.jsonl"
touch -d '1 minute ago' "$multi/new.jsonl"
automatic=$(env -u CODEX_SESSION_ID -u CODEX_THREAD_ID CODEX_SESSION_DIR="$multi" "$root/scripts/agent-usage.sh" --json)
[[ $(jq -r .session_id <<<"$automatic") == new-session ]]
grep -q 'Multiple sessions matched' <<<"$(jq -r '.warnings[]' <<<"$automatic")"
explicit=$(CODEX_SESSION_DIR="$multi" "$root/scripts/agent-usage.sh" --json --session-id old-session)
[[ $(jq -r .session_id <<<"$explicit") == old-session ]]

# Runtime identity wins over a newer conflicting review session. Missing or
# invalid runtime identity never falls back for autonomous monitoring.
runtime="$tmp/runtime"
mkdir -p "$runtime"
make_usage_fixture "$runtime/development.jsonl" development-session 1000 300 300 "2026-12-18T10:00:00Z"
make_usage_fixture "$runtime/review.jsonl" review-session 1000 900 900 "2026-12-18T10:01:00Z"
touch -d '2 minutes ago' "$runtime/development.jsonl"
touch -d '1 minute ago' "$runtime/review.jsonl"
runtime_json=$(CODEX_SESSION_ID=development-session CODEX_THREAD_ID=development-session CODEX_SESSION_DIR="$runtime" "$root/scripts/agent-usage.sh" --json)
[[ $(jq -r .session_id <<<"$runtime_json") == development-session ]]
! grep -q 'Multiple sessions matched' <<<"$(jq -r '.warnings[]' <<<"$runtime_json")"
set +e
missing_identity=$(env -u CODEX_SESSION_ID -u CODEX_THREAD_ID CODEX_SESSION_DIR="$runtime" "$root/scripts/agent-usage.sh" --json --require-identity 2>/dev/null)
missing_status=$?
set -e
[[ $missing_status -ne 0 ]]
invalid_identity=$(CODEX_SESSION_ID=missing-session CODEX_THREAD_ID=missing-session CODEX_SESSION_DIR="$runtime" "$root/scripts/agent-usage.sh" --json)
[[ $(jq -r .session_id <<<"$invalid_identity") == null ]]
grep -q 'fallback is disabled' <<<"$(jq -r '.warnings[]' <<<"$invalid_identity")"
set +e
CODEX_SESSION_ID=missing-session CODEX_THREAD_ID=missing-session CODEX_SESSION_DIR="$runtime" "$root/scripts/agent-usage.sh" --json --require-identity >/dev/null 2>&1
invalid_status=$?
set -e
[[ $invalid_status -ne 0 ]]

# Explicit files must have a known, self-consistent identity; a duplicate
# rollout filename is reported rather than silently treated as another session.
duplicate="$tmp/rollout-2026-12-18T10-00-00-deadbeef.jsonl"
make_usage_fixture "$duplicate" embedded-session 1000 100 100 "2026-12-18T10:00:00Z"
identity=$("$root/scripts/agent-usage.sh" --json --session-file "$duplicate")
[[ $(jq -r .session_id <<<"$identity") == embedded-session ]]
grep -q 'file name does not match' <<<"$(jq -r '.warnings[]' <<<"$identity")"
set +e
"$root/scripts/agent-usage.sh" --json --session-file "$tmp/no-identity.jsonl" >/dev/null 2>&1
unknown_status=$?
set -e
[[ $unknown_status -ne 0 ]]
set +e
"$root/scripts/agent-usage.sh" --json --session-id absent-session --session-dir "$multi" >/dev/null 2>&1
missing_status=$?
set -e
[[ $missing_status -eq 0 ]]
missing=$(CODEX_SESSION_DIR="$multi" "$root/scripts/agent-usage.sh" --json --session-id absent-session)
[[ $(jq -r .session_id <<<"$missing") == null ]]
grep -q 'unknown' <<<"$(jq -r '.warnings[]' <<<"$missing")"

repo="$tmp/repo"
mkdir -p "$repo/docs"
git -C "$repo" init -q
git -C "$repo" config user.email test@example.invalid
git -C "$repo" config user.name Test
printf 'base\\n' > "$repo/base.txt"
git -C "$repo" add base.txt
git -C "$repo" commit -q -m baseline
baseline=$(git -C "$repo" rev-parse HEAD)
mkdir -p "$repo/docs"
printf 'changed\\n' > "$repo/docs/with spaces.txt"
"$root/scripts/agent-commit.sh" --repo "$repo" --task TEST --message test --baseline "$baseline" --file 'docs/with spaces.txt' --verify docs --dry-run >/dev/null
[[ -z "$(git -C "$repo" diff --cached --name-only)" ]]
set +e
"$root/scripts/agent-commit.sh" --repo "$repo" --task TEST --message test --baseline "$baseline" --file . --verify docs --dry-run >/dev/null 2>&1
unsafe_status=$?
set -e
[[ $unsafe_status -ne 0 ]]
printf 'staged\n' >> "$repo/base.txt"
git -C "$repo" add base.txt
set +e
"$root/scripts/agent-commit.sh" --repo "$repo" --task TEST --message test --baseline "$baseline" --file 'docs/with spaces.txt' --verify docs --dry-run >/dev/null 2>&1
staged_status=$?
set -e
[[ $staged_status -ne 0 ]]
git -C "$repo" restore --staged base.txt
printf 'unrelated\\n' > "$repo/unrelated.txt"
"$root/scripts/agent-commit.sh" --repo "$repo" --task TEST --message test --baseline "$baseline" --file 'docs/with spaces.txt' --verify docs --authorize >/dev/null
[[ "$(git -C "$repo" log -1 --pretty=%s)" == test ]]
[[ -f "$repo/unrelated.txt" ]]

init_isolated_repo() {
  local target=$1
  mkdir -p "$target"
  git -C "$target" init -q
  git -C "$target" config user.email test@example.invalid
  git -C "$target" config user.name Test
  printf 'base\n' > "$target/base.txt"
  git -C "$target" add base.txt
  git -C "$target" commit -q -m baseline
  git -C "$target" rev-parse HEAD
}

# Failed verification leaves HEAD unchanged and staged content recoverable.
failrepo="$tmp/fail-verification"
failbase=$(init_isolated_repo "$failrepo")
mkdir -p "$failrepo/scripts" "$failrepo/docs"
cat > "$failrepo/scripts/verify.sh" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF
chmod +x "$failrepo/scripts/verify.sh"
printf 'original\n' > "$failrepo/docs/fail.txt"
git -C "$failrepo" add scripts/verify.sh docs/fail.txt
git -C "$failrepo" commit -q -m setup
failbase=$(git -C "$failrepo" rev-parse HEAD)
printf 'verified\n' > "$failrepo/docs/fail.txt"
set +e
"$root/scripts/agent-commit.sh" --repo "$failrepo" --task TEST --message should-not-commit --baseline "$failbase" --file docs/fail.txt --verify app --authorize >/dev/null 2>&1
fail_status=$?
set -e
[[ $fail_status -ne 0 ]]
[[ "$(git -C "$failrepo" rev-parse HEAD)" == "$failbase" ]]
[[ "$(git -C "$failrepo" diff --cached --name-only)" == docs/fail.txt ]]
[[ "$(git -C "$failrepo" show :docs/fail.txt)" == verified* ]]

# Verification mutation is detected; index retains the verified snapshot while
# the worktree retains the later user-visible change.
mutrepo="$tmp/mutation"
mutbase=$(init_isolated_repo "$mutrepo")
mkdir -p "$mutrepo/scripts" "$mutrepo/docs"
cat > "$mutrepo/scripts/verify.sh" <<'EOF'
#!/usr/bin/env bash
printf 'during\n' > docs/target.txt
EOF
chmod +x "$mutrepo/scripts/verify.sh"
printf 'original\n' > "$mutrepo/docs/target.txt"
cat > "$mutrepo/package.json" <<'EOF'
{"scripts":{"build:dev":"true"}}
EOF
git -C "$mutrepo" add scripts/verify.sh docs/target.txt package.json
git -C "$mutrepo" commit -q -m setup
mutbase=$(git -C "$mutrepo" rev-parse HEAD)
printf 'staged\n' > "$mutrepo/docs/target.txt"
set +e
"$root/scripts/agent-commit.sh" --repo "$mutrepo" --task TEST --message should-not-commit --baseline "$mutbase" --file docs/target.txt --verify app --authorize >/dev/null 2>&1
mut_status=$?
set -e
[[ $mut_status -ne 0 ]]
[[ "$(git -C "$mutrepo" rev-parse HEAD)" == "$mutbase" ]]
[[ "$(git -C "$mutrepo" show :docs/target.txt)" == staged* ]]
[[ "$(cat "$mutrepo/docs/target.txt")" == during* ]]

# Tracked deletion is committed as a deletion.
delrepo="$tmp/deletion"
delbase=$(init_isolated_repo "$delrepo")
mkdir -p "$delrepo/docs"
printf 'remove\n' > "$delrepo/docs/delete-me.txt"
git -C "$delrepo" add docs/delete-me.txt
git -C "$delrepo" commit -q -m add-delete-target
delbase=$(git -C "$delrepo" rev-parse HEAD)
rm "$delrepo/docs/delete-me.txt"
"$root/scripts/agent-commit.sh" --repo "$delrepo" --task TEST --message delete --baseline "$delbase" --file docs/delete-me.txt --verify docs --authorize >/dev/null
[[ ! -e "$delrepo/docs/delete-me.txt" ]]
git -C "$delrepo" diff-tree --no-commit-id --name-status -r HEAD | grep -q '^D.*docs/delete-me.txt$'

assert_repo_state_rejected() {
  local target=$1 expected_head=$2
  set +e
  "$root/scripts/agent-commit.sh" --repo "$target" --task TEST --message rejected --baseline "$expected_head" --file base.txt --verify docs --dry-run >/dev/null 2>&1
  local result=$?
  set -e
  [[ $result -ne 0 ]]
  [[ "$(git -C "$target" rev-parse HEAD)" == "$expected_head" ]]
  [[ -z "$(git -C "$target" diff --cached --name-only)" ]]
}

mergerepo="$tmp/merge"
mergebase=$(init_isolated_repo "$mergerepo")
printf '%s\n' "$mergebase" > "$mergerepo/.git/MERGE_HEAD"
assert_repo_state_rejected "$mergerepo" "$mergebase"
rm "$mergerepo/.git/MERGE_HEAD"

rebaserepo="$tmp/rebase"
rebasebase=$(init_isolated_repo "$rebaserepo")
mkdir "$rebaserepo/.git/rebase-merge"
assert_repo_state_rejected "$rebaserepo" "$rebasebase"
rm -rf "$rebaserepo/.git/rebase-merge"

detachedrepo="$tmp/detached"
detachedbase=$(init_isolated_repo "$detachedrepo")
git -C "$detachedrepo" checkout -q --detach
assert_repo_state_rejected "$detachedrepo" "$detachedbase"

echo "agent tool tests passed"
