#!/usr/bin/env bash
set -euo pipefail

default_state="docs/agent/TASK_STATE.json"
state="$default_state"
command_name=
task_file=
task_id=
batch_id=
to_status=
stage=
baseline=
next_action=
repo=.
acceptance_authorized=false
modified_json=
usage_json=
usage_session_file=
usage_session_id=
decisions_json=
blockers_json=
implementation=
verification=
requirement_id=
requirement_status=

usage() {
  cat <<'EOF'
Usage:
  agent-state.sh init [--state FILE]
  agent-state.sh validate|show|recover [--state FILE] [--repo DIR]
  agent-state.sh add-task --task-file FILE [--state FILE]
  agent-state.sh checkpoint --task ID --stage STAGE --baseline COMMIT --next ACTION [--state FILE] [--repo DIR] [--usage-session-file FILE|--usage-session-id ID] [--decisions-json JSON] [--blockers-json JSON]
  agent-state.sh correction --task ID [--state FILE]
  agent-state.sh trace --task ID --requirement ID --status STATUS --implementation TEXT --verification TEXT [--state FILE]
  agent-state.sh authorize-batch --batch ID [--state FILE]
  agent-state.sh transition --task ID --to STATUS [--state FILE] [--acceptance-authorized]

State writes are atomic. Recovery is read-only.
EOF
}

fail() { echo "agent-state: $*" >&2; exit 1; }
[[ $# -gt 0 ]] || { usage >&2; exit 2; }
command_name=$1
shift
while (($#)); do
  case "$1" in
    --state) [[ $# -ge 2 ]] || fail "--state requires a value"; state=$2; shift 2 ;;
    --task-file) [[ $# -ge 2 ]] || fail "--task-file requires a value"; task_file=$2; shift 2 ;;
    --task) [[ $# -ge 2 ]] || fail "--task requires a value"; task_id=$2; shift 2 ;;
    --batch) [[ $# -ge 2 ]] || fail "--batch requires a value"; batch_id=$2; shift 2 ;;
    --to) [[ $# -ge 2 ]] || fail "--to requires a value"; to_status=$2; shift 2 ;;
    --stage) [[ $# -ge 2 ]] || fail "--stage requires a value"; stage=$2; shift 2 ;;
    --baseline) [[ $# -ge 2 ]] || fail "--baseline requires a value"; baseline=$2; shift 2 ;;
    --next) [[ $# -ge 2 ]] || fail "--next requires a value"; next_action=$2; shift 2 ;;
    --repo) [[ $# -ge 2 ]] || fail "--repo requires a value"; repo=$2; shift 2 ;;
    --acceptance-authorized) acceptance_authorized=true; shift ;;
    --requirement) [[ $# -ge 2 ]] || fail "--requirement requires a value"; requirement_id=$2; shift 2 ;;
    --status) [[ $# -ge 2 ]] || fail "--status requires a value"; requirement_status=$2; shift 2 ;;
    --implementation) [[ $# -ge 2 ]] || fail "--implementation requires a value"; implementation=$2; shift 2 ;;
    --verification) [[ $# -ge 2 ]] || fail "--verification requires a value"; verification=$2; shift 2 ;;
    --modified-json) [[ $# -ge 2 ]] || fail "--modified-json requires a value"; modified_json=$2; shift 2 ;;
    --usage-json) [[ $# -ge 2 ]] || fail "--usage-json requires a value"; usage_json=$2; shift 2 ;;
    --usage-session-file) [[ $# -ge 2 ]] || fail "--usage-session-file requires a value"; usage_session_file=$2; shift 2 ;;
    --usage-session-id) [[ $# -ge 2 ]] || fail "--usage-session-id requires a value"; usage_session_id=$2; shift 2 ;;
    --decisions-json) [[ $# -ge 2 ]] || fail "--decisions-json requires a value"; decisions_json=$2; shift 2 ;;
    --blockers-json) [[ $# -ge 2 ]] || fail "--blockers-json requires a value"; blockers_json=$2; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1" ;;
  esac
done

validate_file() {
  local file=$1
  [[ -f "$file" ]] || fail "state file is missing: $file"
  jq -e '
    def statuses: ["approved","in development","implemented","engineering verified","awaiting acceptance","accepted","blocked"];
    def req_statuses: ["passed","failed","unverified","missing","deferred"];
    def ids: [.tasks[]?.id];
    def has_cycle($root; $id; $stack):
      if ($stack|index($id)) != null then true
      else ([$root.tasks[]? | select(.id==$id) | (.dependencies // [])] | add // []) as $deps
        | any($deps[]?; has_cycle($root; .; $stack + [$id]))
      end;
    (.schema_version == 1) and
    (.tasks | type == "array") and
    ([.tasks[] | type] | all(. == "object")) and
    ((ids | length) == (ids | unique | length)) and
    (all(.tasks[]; ((.correction_attempts // 0)|type=="number" and .>=0 and .==floor) and ((.batch_order // 0)|type=="number") and (.id|type=="string" and length>0) and (.title|type=="string" and length>0) and (.scope|type=="string") and ((.requirements // [])|type=="array") and ((.dependencies // [])|type=="array") and ((.authorization // {})|type=="object") and (.authorization.approved == true) and ((.verification // {})|type=="object") and ((.status // "approved")|IN(statuses[])))) and
    (([.tasks[].dependencies[]?] - [.tasks[].id]) | length == 0) and
    (all(.tasks[]; all((.requirements // [])[]; (.id|type=="string" and length>0) and (.text|type=="string" and length>0) and ((.status // "unverified")|IN(req_statuses[]))))) and
    (. as $root | ([ids[] | has_cycle($root; .; [])] | any) | not)
  ' "$file" >/dev/null 2>&1 || fail "invalid task state: $file"
}

atomic_write() {
  local file=$1 content=$2 dir tmp
  dir=$(dirname "$file")
  mkdir -p "$dir"
  tmp=$(mktemp "$dir/.TASK_STATE.XXXXXX")
  printf '%s\n' "$content" > "$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$file"
}

write_jq() {
  local file=$1 filter arg_count jq_args=()
  shift
  arg_count=$#
  while ((arg_count)); do
    if ((arg_count == 1)); then filter=$1; else jq_args+=("$1"); fi
    shift
    arg_count=$((arg_count-1))
  done
  local content
  set -- "${jq_args[@]}"
  content=$(jq "$@" "$filter" "$file") || fail "state update could not be prepared"
  printf '%s\n' "$content" | jq -e . >/dev/null || fail "state update is not valid JSON"
  local dir tmp
  dir=$(dirname "$file")
  tmp=$(mktemp "$dir/.TASK_STATE.XXXXXX")
  printf '%s\n' "$content" > "$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$file"
}

case "$command_name" in
  init)
    [[ ! -e "$state" ]] || fail "state file already exists: $state"
    atomic_write "$state" '{"schema_version":1,"tasks":[],"active":null,"history":[]}'
    ;;
  validate)
    validate_file "$state"
    echo "valid: $state"
    ;;
  show)
    validate_file "$state"
    jq -S . "$state"
    ;;
  add-task)
    [[ -n "$task_file" ]] || fail "--task-file is required"
    validate_file "$state"
    jq -e 'type=="object" and (.id|type=="string" and length>0) and .status=="approved" and .authorization.approved==true' "$task_file" >/dev/null 2>&1 || fail "task record must be explicitly approved"
    task_id=$(jq -r .id "$task_file")
    jq -e --arg id "$task_id" '([.tasks[].id] | index($id)) == null' "$state" >/dev/null || fail "duplicate task ID: $task_id"
    merged=$(jq --slurpfile task "$task_file" '.tasks += [$task[0]]' "$state")
    tmp_state=$(mktemp)
    printf '%s\n' "$merged" > "$tmp_state"
    validate_file "$tmp_state"
    rm -f "$tmp_state"
    write_jq "$state" --slurpfile task "$task_file" '.tasks += [$task[0]]'
    ;;
  checkpoint)
    [[ -n "$task_id" && -n "$stage" && -n "$baseline" && -n "$next_action" ]] || fail "checkpoint requires --task, --stage, --baseline and --next"
    validate_file "$state"
    jq -e --arg id "$task_id" 'any(.tasks[]; .id==$id)' "$state" >/dev/null || fail "unknown task: $task_id"
    git -C "$repo" rev-parse --verify "$baseline^{commit}" >/dev/null 2>&1 || fail "baseline is not a commit in repository: $baseline"
    [[ -z "$usage_session_file" || -z "$usage_session_id" ]] || fail "choose one explicit usage session selector"
    if [[ -n "$usage_session_file" || -n "$usage_session_id" ]]; then
      usage_tool=$(cd "$(dirname "$0")" && pwd -P)/agent-usage.sh
      if [[ -n "$usage_session_file" ]]; then usage_json=$("$usage_tool" --json --session-file "$usage_session_file") || fail "usage session could not be identified"; fi
      if [[ -n "$usage_session_id" ]]; then usage_json=$("$usage_tool" --json --session-id "$usage_session_id") || fail "usage session could not be identified"; fi
    elif [[ -z "$usage_json" ]]; then
      usage_tool=$(cd "$(dirname "$0")" && pwd -P)/agent-usage.sh
      usage_json=$("$usage_tool" --json --require-identity 2>/dev/null) || usage_json='{"session_id":null,"selected_session_file":null,"warnings":["telemetry unavailable; checkpoint each bounded work unit"]}'
    fi
    if [[ -n "$usage_json" ]]; then
      jq -e 'type=="object" and (.warnings|type=="array")' <<<"$usage_json" >/dev/null || fail "usage checkpoint must include an identified session and selected file"
    fi
    checkpoint_head=$(git -C "$repo" rev-parse HEAD)
    checkpoint_diff=$(git -C "$repo" diff HEAD --binary | sha256sum | awk '{print $1}')
    write_jq "$state" --arg head "$checkpoint_head" --arg diff "$checkpoint_diff" --arg id "$task_id" --arg stage "$stage" --arg baseline "$baseline" --arg next "$next_action" --arg modified "$modified_json" --arg usage "$usage_json" --arg decisions "$decisions_json" --arg blockers "$blockers_json" '
      . as $root | ($root.tasks[] | select(.id==$id)) as $task |
      .active = ((.active // {}) + {task_id:$id,stage:$stage,baseline:$baseline,next_action:$next,checkpoint_head:$head,tracked_diff_sha256:$diff}) |
      .active.completed_requirements=[$task.requirements[]? | select(.status=="passed" or (.status=="deferred" and .deferral.authorized==true and (.deferral.reason|type=="string" and length>0))) | .id] |
      .active.pending_requirements=[$task.requirements[]? | select(.status!="passed" and .status!="deferred") | .id] |
      (if $modified != "" then .active.modified_files=($modified|fromjson) else . end) |
      (if $usage != "" then .active.latest_usage=($usage|fromjson) else . end) |
      (if $decisions != "" then .active.decisions=($decisions|fromjson) else . end) |
      (if $blockers != "" then .active.blockers=($blockers|fromjson) else . end) |
      .active.updated_at=(now|todateiso8601)'
    ;;
  correction)
    [[ -n "$task_id" ]] || fail "--task required"
    validate_file "$state"
    jq -e --arg id "$task_id" 'any(.tasks[]; .id==$id)' "$state" >/dev/null || fail "unknown task"
    write_jq "$state" --arg id "$task_id" '(.tasks[] | select(.id==$id)) |= (.correction_attempts=((.correction_attempts // 0)+1) | if .correction_attempts>=2 then .status="blocked" else . end)'
    ;;
  trace)
    [[ -n "$task_id" && -n "$requirement_id" && -n "$requirement_status" && -n "$implementation" && -n "$verification" ]] || fail "trace requires task, requirement, status, implementation and verification"
    validate_file "$state"
    jq -e --arg id "$task_id" --arg rid "$requirement_id" --arg status "$requirement_status" 'any(.tasks[] | select(.id==$id) | .requirements[]?; .id==$rid and ($status|IN("passed","failed","unverified","missing","deferred")))' "$state" >/dev/null || fail "unknown task/requirement or invalid requirement status"
    if [[ "$requirement_status" == deferred ]]; then
      jq -e --arg id "$task_id" --arg rid "$requirement_id" 'any(.tasks[] | select(.id==$id) | .requirements[] | select(.id==$rid); .deferral.authorized==true and (.deferral.reason|type=="string" and length>0))' "$state" >/dev/null || fail "deferral requires explicit authorization and reason"
    fi
    write_jq "$state" --arg id "$task_id" --arg rid "$requirement_id" --arg status "$requirement_status" --arg impl "$implementation" --arg verification "$verification" '
      (.tasks[] | select(.id==$id) | .requirements[] | select(.id==$rid)) |= (.status=$status | .implementation=$impl | .verification=$verification)'
    ;;
  authorize-batch)
    [[ -n "$batch_id" ]] || fail "--batch required"
    validate_file "$state"
    jq -e --arg batch "$batch_id" 'any(.tasks[]; .batch_id==$batch and .authorization.approved==true)' "$state" >/dev/null || fail "batch has no approved tasks: $batch_id"
    write_jq "$state" --arg batch "$batch_id" --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '
      . as $root |
      .tasks |= map(if .batch_id==$batch then
        .authorization = ((.authorization // {}) + {execution_authorized:true} + {authorization_history:((.authorization.authorization_history // []) + [{event:"execution_authorized", at:$at, batch:$batch}])}) |
        (if .status=="blocked" and ((.blockers // [])|length)==0 and (.blocker == null or .blocker == "") and all((.dependencies // [])[]?; . as $dep | any($root.tasks[]; .id==$dep and (.status=="engineering verified" or .status=="accepted" or .status=="awaiting acceptance"))) then
          .status="in development" | .authorization.authorization_history += [{event:"preparation_gate_released", at:$at, batch:$batch}]
        else . end)
      else . end)'
    ;;
  transition)
    [[ -n "$task_id" && -n "$to_status" ]] || fail "transition requires --task and --to"
    validate_file "$state"
    jq -e --arg id "$task_id" --arg to "$to_status" --argjson authorized "$acceptance_authorized" '
      def allowed($from;$to):
        (($from=="approved" and ($to=="in development" or $to=="blocked")) or
         ($from=="in development" and ($to=="implemented" or $to=="blocked")) or
         ($from=="implemented" and ($to=="engineering verified" or $to=="in development" or $to=="blocked")) or
         ($from=="engineering verified" and ($to=="awaiting acceptance" or $to=="blocked" or $to=="in development")) or
         ($from=="awaiting acceptance" and ($to=="accepted" or $to=="in development" or $to=="blocked")) or
         ($from=="blocked" and $to=="in development"));
      . as $root | .tasks[] | select(.id==$id) as $task |
      (($task.status // "approved") as $from |
       allowed($from;$to) and
       (if $to=="accepted" then ($authorized and $from=="awaiting acceptance") else true end) and
       (if $to=="engineering verified" or $to=="awaiting acceptance" or $to=="accepted" then all($task.requirements[]?; .status=="passed" or (.status=="deferred" and .deferral.authorized==true and (.deferral.reason|type=="string" and length>0))) else true end) and
       (if $to=="awaiting acceptance" then (($task.review.ready_for_acceptance // false) == true and (($task.review.unresolved_defects // [])|length) == 0) else true end) and
       (if $to=="in development" then (($task.correction_attempts // 0)<2) and ([$task.dependencies[]? as $dep | $root.tasks[] | select(.id==$dep) | .status | select(.=="engineering verified" or .=="accepted" or .=="awaiting acceptance")] | length) == (($task.dependencies // [])|length) else true end))
    ' "$state" >/dev/null 2>&1 || fail "invalid, unauthorized, incomplete, or dependency-blocked transition"
    write_jq "$state" --arg id "$task_id" --arg to "$to_status" '(.tasks[] | select(.id==$id)).status=$to'
    ;;
  recover)
    validate_file "$state"
    jq -e '.active != null and (.active.task_id|type=="string")' "$state" >/dev/null || fail "no active task to recover"
    active_id=$(jq -r .active.task_id "$state")
    baseline_value=$(jq -r '.active.baseline // empty' "$state")
    current_head=$(git -C "$repo" rev-parse HEAD 2>/dev/null || true)
    baseline_head=$(git -C "$repo" rev-parse --verify "$baseline_value^{commit}" 2>/dev/null || true)
    status_json=$(git -C "$repo" status --porcelain=v1 --untracked-files=all 2>/dev/null | jq -R -s 'split("\n")|map(select(length>0))')
    path_json=$(git -C "$repo" status --porcelain=v1 --untracked-files=all 2>/dev/null | sed -E 's/^.. //' | jq -R -s 'split("\n")|map(select(length>0))')
    expected_json=$(jq -c '.active.modified_files // []' "$state")
    jq -n --arg task "$active_id" --arg baseline "$baseline_value" --arg resolved_baseline "$baseline_head" --arg head "$current_head" --arg next_action "$(jq -r .active.next_action "$state")" --argjson wt "$status_json" --argjson paths "$path_json" --argjson expected "$expected_json" --argjson same "$([ -n "$baseline_head" ] && [ "$baseline_head" = "$current_head" ] && echo true || echo false)" '{task_id:$task,baseline:$baseline,resolved_baseline:$resolved_baseline,current_head:$head,baseline_matches:$same,working_tree:$wt,working_tree_paths:$paths,expected_checkpoint_paths:$expected,unexpected_working_tree_paths:($paths- $expected),missing_expected_checkpoint_paths:($expected- $paths),comparison_basis:"path-set only; no checkpoint content snapshot was recorded",content_comparison:"unknown",next_safe_action:$next_action,warning:(if ($same|not) then "Git baseline differs or cannot be resolved; inspect changes before continuing." elif (($paths-$expected)|length)>0 then "Working tree contains unexpected changes; inspect them before continuing." elif (($expected-$paths)|length)>0 then "Expected checkpoint paths are missing or changed state; inspect them before continuing." elif ($paths|length)>0 then "Working tree contains only expected checkpoint paths; content comparison is unavailable." else null end)}'
    ;;
  *) usage >&2; exit 2 ;;
esac
