#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd -P)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
state="$tmp/TASK_STATE.json"

expect_failure() {
  set +e
  "$@" >/dev/null 2>&1
  local result=$?
  set -e
  [[ $result -ne 0 ]]
}

"$root/scripts/agent-state.sh" init --state "$state"
"$root/scripts/agent-state.sh" validate --state "$state" >/dev/null
cat > "$tmp/task-a.json" <<'EOF'
{"id":"A","title":"Foundation","scope":"approved scope","requirements":[{"id":"R1","text":"first requirement","status":"unverified"},{"id":"R2","text":"second requirement","status":"deferred","deferral":{"authorized":true,"reason":"explicit fixture waiver"}}],"dependencies":[],"authorization":{"approved":true,"acceptance_owner":"user"},"status":"approved","verification":{"profiles":["tools"]},"review":{"ready_for_acceptance":true,"unresolved_defects":[]}}
EOF
cat > "$tmp/task-b.json" <<'EOF'
{"id":"B","title":"Dependent","scope":"approved scope","requirements":[{"id":"R1","text":"dependent requirement","status":"unverified"}],"dependencies":["A"],"authorization":{"approved":true},"status":"approved","verification":{"profiles":["tools"]}}
EOF
cat > "$tmp/task-c.json" <<'EOF'
{"id":"C","title":"Independent","scope":"approved scope","requirements":[{"id":"R1","text":"independent requirement","status":"unverified"}],"dependencies":[],"authorization":{"approved":true},"status":"approved","verification":{"profiles":["tools"]},"review":{"ready_for_acceptance":false,"unresolved_defects":["review defect"]}}
EOF
"$root/scripts/agent-state.sh" add-task --state "$state" --task-file "$tmp/task-a.json"
"$root/scripts/agent-state.sh" add-task --state "$state" --task-file "$tmp/task-b.json"
"$root/scripts/agent-state.sh" add-task --state "$state" --task-file "$tmp/task-c.json"
expect_failure "$root/scripts/agent-state.sh" add-task --state "$state" --task-file "$tmp/task-a.json"
expect_failure "$root/scripts/agent-state.sh" transition --state "$state" --task B --to in\ development

# Requirement traceability blocks false engineering verification.
"$root/scripts/agent-state.sh" transition --state "$state" --task A --to in\ development
"$root/scripts/agent-state.sh" trace --state "$state" --task A --requirement R1 --status passed --implementation "implemented" --verification "test"
"$root/scripts/agent-state.sh" transition --state "$state" --task A --to implemented
"$root/scripts/agent-state.sh" transition --state "$state" --task A --to engineering\ verified
"$root/scripts/agent-state.sh" transition --state "$state" --task A --to awaiting\ acceptance
expect_failure "$root/scripts/agent-state.sh" transition --state "$state" --task A --to accepted
[[ $(jq -r '.tasks[]|select(.id=="A")|.status' "$state") == "awaiting acceptance" ]]
"$root/scripts/agent-state.sh" transition --state "$state" --task A --to accepted --acceptance-authorized
expect_failure "$root/scripts/agent-state.sh" transition --state "$state" --task A --to in\ development
"$root/scripts/agent-state.sh" transition --state "$state" --task B --to in\ development
expect_failure "$root/scripts/agent-state.sh" transition --state "$state" --task B --to engineering\ verified

# Independent approved work can proceed while A awaits/has acceptance.
"$root/scripts/agent-state.sh" transition --state "$state" --task C --to in\ development
"$root/scripts/agent-state.sh" trace --state "$state" --task C --requirement R1 --status passed --implementation "implemented" --verification "focused test"
"$root/scripts/agent-state.sh" transition --state "$state" --task C --to implemented
"$root/scripts/agent-state.sh" transition --state "$state" --task C --to engineering\ verified
expect_failure "$root/scripts/agent-state.sh" transition --state "$state" --task C --to awaiting\ acceptance

# Missing dependencies and dependency cycles are rejected by validation.
cat > "$tmp/missing.json" <<'EOF'
{"id":"M","title":"Missing dependency","scope":"scope","requirements":[],"dependencies":["NOPE"],"authorization":{},"status":"approved","verification":{}}
EOF
expect_failure "$root/scripts/agent-state.sh" add-task --state "$state" --task-file "$tmp/missing.json"
jq '.tasks += [{id:"X",title:"X",scope:"",requirements:[],dependencies:["Y"],authorization:{},status:"approved",verification:{}},{id:"Y",title:"Y",scope:"",requirements:[],dependencies:["X"],authorization:{},status:"approved",verification:{}}]' "$state" > "$tmp/cycle.json"
mv "$tmp/cycle.json" "$state"
expect_failure "$root/scripts/agent-state.sh" validate --state "$state"

# Recreate valid state and exercise atomic checkpoint/recovery.
"$root/scripts/agent-state.sh" init --state "$tmp/recovered.json"
"$root/scripts/agent-state.sh" add-task --state "$tmp/recovered.json" --task-file "$tmp/task-a.json"
recovery_repo="$tmp/recovery-repo"
mkdir -p "$recovery_repo"
git -C "$recovery_repo" init -q
git -C "$recovery_repo" config user.email test@example.invalid
git -C "$recovery_repo" config user.name Test
printf 'base\n' > "$recovery_repo/file.txt"
git -C "$recovery_repo" add file.txt
git -C "$recovery_repo" commit -qm baseline
baseline=$(git -C "$recovery_repo" rev-parse --short HEAD)
cat > "$tmp/development-session.jsonl" <<'EOF'
{"type":"session_meta","payload":{"session_id":"development-session","cwd":"/synthetic/repo"}}
{"type":"event_msg","payload":{"type":"token_count","info":{"model_context_window":1000,"last_token_usage":{"input_tokens":200,"cached_input_tokens":0,"output_tokens":0,"total_tokens":200}}}}
EOF
"$root/scripts/agent-state.sh" checkpoint --state "$tmp/recovered.json" --repo "$recovery_repo" --task A --stage planning --baseline "$baseline" --next "inspect state" --modified-json '["scripts/agent-state.sh"]' --usage-session-file "$tmp/development-session.jsonl"
[[ $(jq -r .active.next_action "$tmp/recovered.json") == "inspect state" ]]
[[ $(jq -r .active.latest_usage.session_id "$tmp/recovered.json") == development-session ]]
set +e
env -u CODEX_SESSION_ID -u CODEX_THREAD_ID "$root/scripts/agent-state.sh" checkpoint --state "$tmp/recovered.json" --repo "$recovery_repo" --task A --stage planning --baseline "$baseline" --next "must have identity" >/dev/null 2>&1
checkpoint_identity_status=$?
set -e
[[ $checkpoint_identity_status -eq 0 ]]
CODEX_SESSION_ID=development-session CODEX_THREAD_ID=development-session CODEX_SESSION_DIR="$tmp" "$root/scripts/agent-state.sh" checkpoint --state "$tmp/recovered.json" --repo "$recovery_repo" --task A --stage planning --baseline "$baseline" --next "use controlled runtime identity" --modified-json '["scripts/agent-state.sh"]'
[[ $(jq -r .active.latest_usage.session_id "$tmp/recovered.json") == development-session ]]
[[ -z "$(find "$tmp" -name '.TASK_STATE.*' -print)" ]]
recovery=$("$root/scripts/agent-state.sh" recover --state "$tmp/recovered.json" --repo "$recovery_repo")
[[ $(jq -r .baseline_matches <<<"$recovery") == true ]]
[[ $(jq -r '.unexpected_working_tree_paths|length' <<<"$recovery") == 0 ]]
[[ $(jq -r '.comparison_basis' <<<"$recovery") == "path-set only; no checkpoint content snapshot was recorded" ]]
printf 'unrelated\\n' > "$tmp/recovery-change"
recovery=$("$root/scripts/agent-state.sh" recover --state "$tmp/recovered.json" --repo "$root")
echo changed > "$recovery_repo/file.txt"
recovery=$("$root/scripts/agent-state.sh" recover --state "$tmp/recovered.json" --repo "$recovery_repo")
[[ $(jq -r '.working_tree|length' <<<"$recovery") == 1 ]]
[[ $(jq -r '.unexpected_working_tree_paths|length' <<<"$recovery") == 1 ]]
grep -q 'unexpected changes' <<<"$(jq -r .warning <<<"$recovery")"
printf 'expected\n' > "$recovery_repo/expected.txt"
git -C "$recovery_repo" restore file.txt
git -C "$recovery_repo" add expected.txt
git -C "$recovery_repo" commit -qm expected
expected_base=$(git -C "$recovery_repo" rev-parse --short HEAD)
"$root/scripts/agent-state.sh" checkpoint --state "$tmp/recovered.json" --repo "$recovery_repo" --task A --stage review --baseline "$expected_base" --next "review expected changes" --modified-json '["expected.txt"]' --usage-session-file "$tmp/development-session.jsonl"
printf 'changed\n' >> "$recovery_repo/expected.txt"
recovery=$("$root/scripts/agent-state.sh" recover --state "$tmp/recovered.json" --repo "$recovery_repo")
[[ $(jq -r '.unexpected_working_tree_paths|length' <<<"$recovery") == 0 ]]
[[ $(jq -r '.missing_expected_checkpoint_paths|length' <<<"$recovery") == 0 ]]
grep -q 'only expected checkpoint paths' <<<"$(jq -r .warning <<<"$recovery")"
echo '{bad' > "$tmp/malformed.json"
expect_failure "$root/scripts/agent-state.sh" recover --state "$tmp/malformed.json" --repo "$recovery_repo"
echo "agent state tests passed"
