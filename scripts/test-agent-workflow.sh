#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd -P)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
state="$tmp/TASK_STATE.json"
session_dir="$tmp/sessions"
mkdir -p "$session_dir"

make_state() {
  cat > "$state" <<'EOF'
{"schema_version":1,"tasks":[
{"id":"A","title":"Independent A","scope":"approved scope","requirements":[],"dependencies":[],"authorization":{"approved":true},"status":"approved","verification":{"profiles":["tools"]}},
{"id":"B","title":"Dependent B","scope":"approved scope","requirements":[],"dependencies":["A"],"authorization":{"approved":true},"status":"approved","verification":{"profiles":["tools"]}},
{"id":"C","title":"Independent C","scope":"approved scope","requirements":[],"dependencies":[],"authorization":{"approved":true},"status":"approved","verification":{"profiles":["tools"]}}
],"active":null,"history":[]}
EOF
}

make_session() {
  local name=$1 id=$2 total=$3 remaining=$4
  cat > "$session_dir/current.jsonl" <<EOF
{"type":"session_meta","payload":{"session_id":"$id","cwd":"$PWD"}}
{"type":"event_msg","payload":{"type":"token_count","info":{"model_context_window":1000,"last_token_usage":{"input_tokens":$total,"cached_input_tokens":0,"output_tokens":0,"total_tokens":$total}}}}
{"type":"event_msg","payload":{"type":"rate_limits","rate_limits":{"primary":{"used_percent":$((100-remaining))},"secondary":{"used_percent":$((100-remaining))}}}}
EOF
}

make_state
make_session normal workflow-development 200 90
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == proceed ]]
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == "A,C" ]]
[[ $(jq -r '.blocked_tasks[0].id' <<<"$admit") == B ]]

# Independent work remains eligible while A is awaiting acceptance.
jq '(.tasks[]|select(.id=="A")|.status)="awaiting acceptance"' "$state" > "$tmp/awaiting.json"
mv "$tmp/awaiting.json" "$state"
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == "C" ]]

# Dependency blocking clears only after the dependency reaches an allowed state.
jq '(.tasks[]|select(.id=="A")|.status)="accepted"' "$state" > "$tmp/accepted.json"
mv "$tmp/accepted.json" "$state"
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == "B,C" ]]

make_session checkpoint workflow-development 750 90
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == checkpoint* ]]
make_session stop workflow-development 800 90
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == stop* ]]

# Unknown identity/resources stop autonomous admission; no fallback is allowed.
set +e
env -u CODEX_SESSION_ID -u CODEX_THREAD_ID CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state" >/dev/null 2>&1
missing_status=$?
CODEX_SESSION_ID=unknown CODEX_THREAD_ID=unknown CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state" >/dev/null 2>&1
invalid_status=$?
set -e
[[ $missing_status -ne 0 && $invalid_status -ne 0 ]]

# Invalid state is a verification/admission failure; recovery remains delegated
# to the existing read-only state helper.
printf '{bad\n' > "$tmp/invalid.json"
set +e
"$root/scripts/agent-workflow.sh" admit --state "$tmp/invalid.json" >/dev/null 2>&1
invalid_state_status=$?
set -e
[[ $invalid_state_status -ne 0 ]]

# The commit helper's tools profile must syntax-check and execute this
# regression; a failed workflow test is routed through verification_failure.
grep -q 'scripts/agent-workflow.sh' "$root/scripts/agent-commit.sh"
grep -q 'scripts/test-agent-workflow.sh' "$root/scripts/agent-commit.sh"
grep -q 'scripts/test-agent-workflow.sh || verification_failure' "$root/scripts/agent-commit.sh"

# Recovery distinguishes a commit limited to checkpointed task paths from an
# unrelated HEAD advance.
recovery_repo="$tmp/recovery-repo"
mkdir -p "$recovery_repo"
git -C "$recovery_repo" init -q
git -C "$recovery_repo" config user.email test@example.invalid
git -C "$recovery_repo" config user.name Test
printf 'base\n' > "$recovery_repo/base.txt"
git -C "$recovery_repo" add base.txt
git -C "$recovery_repo" commit -qm baseline
recovery_base=$(git -C "$recovery_repo" rev-parse --short HEAD)
"$root/scripts/agent-state.sh" checkpoint --state "$state" --repo "$recovery_repo" --task A --stage implementation --baseline "$recovery_base" --next "recover commit" --modified-json '["task.txt"]' --usage-session-file "$session_dir/current.jsonl"
printf 'task\n' > "$recovery_repo/task.txt"
git -C "$recovery_repo" add task.txt
git -C "$recovery_repo" commit -qm task
recovered=$("$root/scripts/agent-workflow.sh" recover --state "$state" --repo "$recovery_repo")
[[ $(jq -r .head_advance_classification <<<"$recovered") == successful_task_commit ]]
printf 'unrelated\n' > "$recovery_repo/unrelated.txt"
git -C "$recovery_repo" add unrelated.txt
git -C "$recovery_repo" commit -qm unrelated
recovered=$("$root/scripts/agent-workflow.sh" recover --state "$state" --repo "$recovery_repo")
[[ $(jq -r .head_advance_classification <<<"$recovered") == unexpected_head_advancement ]]

"$root/scripts/agent-workflow.sh" verify --profile tools >/dev/null
echo "agent workflow tests passed"
