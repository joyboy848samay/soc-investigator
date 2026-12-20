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
{"type":"event_msg","timestamp":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","payload":{"type":"token_count","info":{"model_context_window":1000,"last_token_usage":{"input_tokens":$total,"cached_input_tokens":0,"output_tokens":0,"total_tokens":$total}}}}
{"type":"event_msg","payload":{"type":"rate_limits","rate_limits":{"primary":{"used_percent":$((100-remaining))},"secondary":{"used_percent":$((100-remaining))}}}}
EOF
}

make_state
make_session normal workflow-development 200 90
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == proceed ]]
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == "A,C" ]]
[[ $(jq -r '.blocked_tasks[0].id' <<<"$admit") == B ]]

# Authorized batch release opens only preparation gates whose dependencies are
# already engineering-ready, while preserving explicit technical blockers.
cat > "$tmp/release.json" <<'EOF'
{"schema_version":1,"tasks":[
{"id":"P","title":"Preparation","batch_id":"BATCH","batch_order":1,"scope":"approved scope","requirements":[],"dependencies":[],"authorization":{"approved":true,"execution_authorized":false},"status":"blocked","verification":{"profiles":["tools"]}},
{"id":"D","title":"Dependent","batch_id":"BATCH","batch_order":2,"scope":"approved scope","requirements":[],"dependencies":["P"],"authorization":{"approved":true,"execution_authorized":false},"status":"blocked","verification":{"profiles":["tools"]}},
{"id":"T","title":"Technical blocker","batch_id":"BATCH","batch_order":3,"scope":"approved scope","requirements":[],"dependencies":[],"authorization":{"approved":true,"execution_authorized":false},"status":"blocked","blockers":["fixture blocker"],"verification":{"profiles":["tools"]}}
]}
EOF
"$root/scripts/agent-state.sh" authorize-batch --state "$tmp/release.json" --batch BATCH
[[ $(jq -r '.tasks[]|select(.id=="P")|.status' "$tmp/release.json") == "in development" ]]
[[ $(jq -r '.tasks[]|select(.id=="D")|.status' "$tmp/release.json") == "blocked" ]]
[[ $(jq -r '.tasks[]|select(.id=="T")|.status' "$tmp/release.json") == "blocked" ]]
jq '(.tasks[]|select(.id=="P")|.status)="engineering verified"' "$tmp/release.json" > "$tmp/released-dep.json"
mv "$tmp/released-dep.json" "$tmp/release.json"
"$root/scripts/agent-state.sh" transition --state "$tmp/release.json" --task D --to "in development"
[[ $(jq -r '.tasks[]|select(.id=="D")|.status' "$tmp/release.json") == "in development" ]]

# Completion refuses voluntary handover while an eligible task remains, and
# distinguishes a genuinely blocked batch from a complete one.
set +e
completion=$("$root/scripts/agent-workflow.sh" complete --state "$tmp/release.json" --batch BATCH 2>/dev/null)
completion_status=$?
set -e
[[ $completion_status -ne 0 && $(jq -r .completion <<<"$completion") == "refused" ]]
jq '(.tasks[].status)="engineering verified"' "$tmp/release.json" > "$tmp/complete.json"
mv "$tmp/complete.json" "$tmp/release.json"
[[ $("$root/scripts/agent-workflow.sh" complete --state "$tmp/release.json" --batch BATCH | jq -r .completion) == "ready" ]]

# Independent work remains eligible while A is awaiting acceptance.
jq '(.tasks[]|select(.id=="A")|.status)="awaiting acceptance"' "$state" > "$tmp/awaiting.json"
mv "$tmp/awaiting.json" "$state"
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == "B,C" ]]

# Dependency blocking clears only after the dependency reaches an allowed state.
jq '(.tasks[]|select(.id=="A")|.status)="accepted"' "$state" > "$tmp/accepted.json"
mv "$tmp/accepted.json" "$state"
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == "B,C" ]]

make_session checkpoint workflow-development 750 90
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == proceed ]]
make_session stop workflow-development 800 90
admit=$(CODEX_SESSION_ID=workflow-development CODEX_THREAD_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == proceed ]]

# Missing identity and resource telemetry are allowed in cloud development.
set +e
env -u CODEX_SESSION_ID -u CODEX_THREAD_ID CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state" >/dev/null 2>&1
missing_status=$?
CODEX_SESSION_ID=unknown CODEX_THREAD_ID=unknown CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state" >/dev/null 2>&1
invalid_status=$?
set -e
[[ $missing_status -eq 0 && $invalid_status -eq 0 ]]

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
[[ $(jq -r .head_advance_classification <<<"$recovered") == unconfirmed_task_commit ]]
printf 'unrelated\n' > "$recovery_repo/unrelated.txt"
git -C "$recovery_repo" add unrelated.txt
git -C "$recovery_repo" commit -qm unrelated
recovered=$("$root/scripts/agent-workflow.sh" recover --state "$state" --repo "$recovery_repo")
[[ $(jq -r .head_advance_classification <<<"$recovered") == unexpected_head_advancement ]]



# Ordered work, interrupted work priority, and stale telemetry uncertainty.
make_state
jq '(.tasks[]|select(.id=="C")|.batch_order)=1 | (.tasks[]|select(.id=="A")|.batch_order)=2' "$state" > "$tmp/order.json"
mv "$tmp/order.json" "$state"
admit=$("$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks[0].id' <<<"$admit") == C ]]
jq '(.tasks[]|select(.id=="A")|.status)="in development"' "$state" > "$tmp/resume.json"
mv "$tmp/resume.json" "$state"
admit=$("$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks[0].id' <<<"$admit") == A ]]
sed -i 's/"timestamp":"[^"]*"/"timestamp":"2000-01-01T00:00:00Z"/g' "$session_dir/current.jsonl"
admit=$(CODEX_SESSION_ID=workflow-development CODEX_SESSION_DIR="$session_dir" "$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .telemetry_reliable <<<"$admit") == false ]]
"$root/scripts/agent-state.sh" correction --state "$state" --task A
"$root/scripts/agent-state.sh" correction --state "$state" --task A
admit=$("$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r '.eligible_tasks|map(.id)|join(",")' <<<"$admit") == C ]]
# Exhausting the independent work leaves a safe blocked handover.
jq '(.tasks[]|select(.id=="C")|.status)="awaiting acceptance"' "$state" > "$tmp/end.json"
mv "$tmp/end.json" "$state"
admit=$("$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .decision <<<"$admit") == "stop: no eligible approved task" ]]

# A fully engineering-ready batch hands off without asserting user acceptance.
jq '(.tasks[].status)="awaiting acceptance"' "$state" > "$tmp/ready.json"
mv "$tmp/ready.json" "$state"
admit=$("$root/scripts/agent-workflow.sh" admit --state "$state")
[[ $(jq -r .batch_status <<<"$admit") == "ready for user handover" ]]
if "$root/scripts/agent-state.sh" transition --state "$state" --task A --to accepted >/dev/null 2>&1; then
  echo "acceptance was inferred without user authorization" >&2
  exit 1
fi
echo "agent workflow tests passed"
