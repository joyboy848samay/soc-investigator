#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: scripts/agent-usage.sh [--json] [--session-file FILE | --session-id ID]
       [--session-dir DIR] [--max-age SECONDS] [--context-size TOKENS] [--require-identity]
EOF
}

json_mode=false
session_file=
session_id=
session_dir="${CODEX_SESSION_DIR:-${HOME:-}/.codex/sessions}"
max_age="${AGENT_USAGE_MAX_AGE:-86400}"
context_override=
require_identity=false
while (($#)); do
  case "$1" in
    --json) json_mode=true; shift ;;
    --session-file) [[ $# -ge 2 ]] || { echo "--session-file requires a value" >&2; exit 2; }; session_file=$2; shift 2 ;;
    --session-id) [[ $# -ge 2 ]] || { echo "--session-id requires a value" >&2; exit 2; }; session_id=$2; shift 2 ;;
    --session-dir) [[ $# -ge 2 ]] || { echo "--session-dir requires a value" >&2; exit 2; }; session_dir=$2; shift 2 ;;
    --max-age) [[ $# -ge 2 ]] || { echo "--max-age requires a value" >&2; exit 2; }; max_age=$2; shift 2 ;;
    --context-size) [[ $# -ge 2 ]] || { echo "--context-size requires a value" >&2; exit 2; }; context_override=$2; shift 2 ;;
    --require-identity) require_identity=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done
command -v jq >/dev/null 2>&1 || { echo "agent-usage: jq is required" >&2; exit 2; }
repo_cwd=$(pwd -P)
now_epoch=$(date +%s)
selected=
selection_warning=
requested_session_id=
runtime_identity=false

if [[ -n "$session_file" ]]; then
  selected=$session_file
elif [[ -n "$session_id" ]]; then
  requested_session_id=$session_id
  while IFS= read -r candidate; do
    if jq -e -R --arg id "$session_id" 'fromjson? | select(.type=="session_meta" and ((.payload.session_id // .payload.id) == $id))' "$candidate" >/dev/null 2>&1; then selected=$candidate; break; fi
  done < <(find "$session_dir" -type f -name '*.jsonl' -print 2>/dev/null | sort)
else
  if [[ -n "${CODEX_SESSION_ID:-}" ]]; then
    runtime_identity=true
    requested_session_id=$CODEX_SESSION_ID
    session_id=$CODEX_SESSION_ID
    while IFS= read -r candidate; do
      if jq -e -R --arg id "$session_id" 'fromjson? | select(.type=="session_meta" and ((.payload.session_id // .payload.id) == $id))' "$candidate" >/dev/null 2>&1; then selected=$candidate; break; fi
    done < <(find "$session_dir" -type f -name '*.jsonl' -print 2>/dev/null | sort)
    [[ -n "$selected" ]] || selection_warning="CODEX_SESSION_ID did not match a session metadata record; automatic fallback is disabled."
  elif $require_identity; then
    echo "agent-usage: CODEX_SESSION_ID is required for autonomous monitoring" >&2
    exit 1
  else
  candidate_count=0
  while IFS= read -r candidate; do
    meta_cwd=$(jq -r -R 'fromjson? | select(.type=="session_meta") | .payload.cwd // empty' "$candidate" 2>/dev/null | head -1)
    if [[ "$meta_cwd" == "$repo_cwd" ]]; then
      candidate_count=$((candidate_count+1))
      if [[ -z "$selected" || "$candidate" -nt "$selected" ]]; then selected=$candidate; fi
    fi
  done < <(find "$session_dir" -type f -name '*.jsonl' -print 2>/dev/null | sort)
  [[ $candidate_count -le 1 ]] || selection_warning="Multiple sessions matched this repository; selected the most recently modified session."
  [[ $candidate_count -gt 0 ]] || { selected=; selection_warning="No session matched the current repository cwd; automatic selection is unavailable."; }
  fi
fi

[[ -z "$selected" || -f "$selected" ]] || { echo "agent-usage: session file not found: $selected" >&2; exit 1; }
if [[ -n "$selected" ]]; then
  selected_session_id=$(jq -r -R 'fromjson? | select(.type=="session_meta") | .payload.session_id // .payload.id // empty' "$selected" 2>/dev/null | head -1)
  [[ -n "$selected_session_id" ]] || { echo "agent-usage: selected session identity is unknown: $selected" >&2; exit 1; }
  if [[ -n "$requested_session_id" && "$selected_session_id" != "$requested_session_id" ]]; then
    echo "agent-usage: selected session identity does not match --session-id" >&2
    exit 1
  fi
  selected_basename=$(basename "$selected")
  if [[ "$selected_basename" =~ rollout-.*-[0-9a-fA-F-]{8,}\.jsonl$ && "$selected_basename" != *-"$selected_session_id".jsonl ]]; then
    selection_warning="Selected session file name does not match its embedded session identifier; identity is still taken from session metadata."
  fi
  summary=$(jq -R -s --arg context_override "$context_override" '
    def records: [split("\n")[] | select(length > 0) | fromjson? | select(type == "object")];
    def last($x): ($x | sort_by(.timestamp // "") | last // {});
    def num($x): if ($x|type)=="number" and ($x|isfinite) then $x else null end;
    def count($x): if ($x|type)=="number" and ($x|isfinite) and $x >= 0 then $x else null end;
    def pct($x): if ($x|type)=="number" and ($x|isfinite) and $x >= 0 and $x <= 100 then $x else null end;
    def str($x): if ($x|type)=="string" and ($x|length)>0 then $x else null end;
    def rem($x): if pct($x) != null then 100-$x else null end;
    def reset($x): if ($x|type)=="number" then (try ($x|todateiso8601) catch null) else null end;
    (records) as $r | ([($r[])|select(.type=="session_meta")]|last) as $m |
    ([($r[])|select(.type=="token_usage_record")]|last) as $t |
    ([($r[])|select((.type=="token_count") or (.type=="event_msg" and .payload.type=="token_count"))]|last) as $tc |
    ([($r[])|select(.type=="turn_context")]|last) as $c |
    ([($r[])|select(.type=="event_msg" and .payload.rate_limits)]|last) as $e |
    ($tc.payload.info // {}) as $info |
    ($info.last_token_usage // $t.payload.usage // {}) as $latest |
    ($info.total_token_usage // {}) as $cumulative |
    ($e.payload.rate_limits // {}) as $rl |
    (if $context_override != "" then ($context_override|tonumber?) else ($info.model_context_window // $m.payload.context_window // $c.payload.model_context_window // null) end) as $cw_raw |
    (if ($cw_raw|type)=="number" and ($cw_raw|isfinite) and $cw_raw > 0 then $cw_raw else null end) as $cw |
    count($latest.total_tokens // null) as $used |
    (if ($latest.input_tokens|type)=="number" and ($latest.cached_input_tokens|type)=="number" then (($latest.input_tokens-$latest.cached_input_tokens)|if . < 0 then 0 else . end) else null end) as $latest_uncached |
    (if ($cumulative.input_tokens|type)=="number" and ($cumulative.cached_input_tokens|type)=="number" then (($cumulative.input_tokens-$cumulative.cached_input_tokens)|if . < 0 then 0 else . end) else null end) as $cumulative_uncached |
    {session_id:str($m.payload.session_id // $m.payload.id),model:str($t.payload.model // $c.payload.model),reasoning_effort:str($c.payload.effort),measurement_timestamp:($tc.timestamp // $t.timestamp // $m.timestamp),context_window_tokens:num($cw),estimated_context_tokens:count($used),estimated_context_percent:(if ($cw|type)=="number" and ($used|type)=="number" then 100*$used/$cw else null end),estimated_context_remaining_tokens:(if ($cw|type)=="number" and ($used|type)=="number" then (($cw-$used)|floor|if . < 0 then 0 else . end) else null end),latest_request:{input_tokens:count($latest.input_tokens),cached_input_tokens:count($latest.cached_input_tokens),uncached_input_tokens:count($latest_uncached),cached_input_ratio:(if ($latest.input_tokens|type)=="number" and $latest.input_tokens > 0 and ($latest.cached_input_tokens|type)=="number" and $latest.cached_input_tokens <= $latest.input_tokens then 100*$latest.cached_input_tokens/$latest.input_tokens else null end),output_tokens:count($latest.output_tokens),reasoning_tokens:count($latest.reasoning_output_tokens),total_tokens:count($latest.total_tokens)},cumulative_session:{input_tokens:count($cumulative.input_tokens),cached_input_tokens:count($cumulative.cached_input_tokens),uncached_input_tokens:count($cumulative_uncached),cached_input_ratio:(if ($cumulative.input_tokens|type)=="number" and $cumulative.input_tokens > 0 and ($cumulative.cached_input_tokens|type)=="number" and $cumulative.cached_input_tokens <= $cumulative.input_tokens then 100*$cumulative.cached_input_tokens/$cumulative.input_tokens else null end),output_tokens:count($cumulative.output_tokens),reasoning_tokens:count($cumulative.reasoning_output_tokens),total_tokens:count($cumulative.total_tokens)},five_hour_used_percent:pct($rl.primary.used_percent),five_hour_remaining_percent:rem($rl.primary.used_percent),five_hour_resets_at:reset($rl.primary.resets_at),weekly_used_percent:pct($rl.secondary.used_percent),weekly_remaining_percent:rem($rl.secondary.used_percent),weekly_resets_at:reset($rl.secondary.resets_at),input_tokens:count($latest.input_tokens),cached_input_tokens:count($latest.cached_input_tokens),uncached_input_tokens:count($latest_uncached),output_tokens:count($latest.output_tokens),reasoning_tokens:count($latest.reasoning_output_tokens),malformed_json_lines:((split("\n")|map(select(length>0))|length)-($r|length)),warnings:[]}' "$selected")
else
  $require_identity && { echo "agent-usage: reliable session identity could not be resolved" >&2; exit 1; }
  summary=$(jq -n --arg warning "$selection_warning" '{session_id:null,selected_session_file:null,model:null,reasoning_effort:null,measurement_timestamp:null,context_window_tokens:null,estimated_context_tokens:null,estimated_context_percent:null,estimated_context_remaining_tokens:null,latest_request:{input_tokens:null,cached_input_tokens:null,uncached_input_tokens:null,cached_input_ratio:null,output_tokens:null,reasoning_tokens:null,total_tokens:null},cumulative_session:{input_tokens:null,cached_input_tokens:null,uncached_input_tokens:null,cached_input_ratio:null,output_tokens:null,reasoning_tokens:null,total_tokens:null},five_hour_used_percent:null,five_hour_remaining_percent:null,five_hour_resets_at:null,weekly_used_percent:null,weekly_remaining_percent:null,weekly_resets_at:null,input_tokens:null,cached_input_tokens:null,uncached_input_tokens:null,output_tokens:null,reasoning_tokens:null,malformed_json_lines:null,warnings:[$warning]}')
fi

summary=$(jq --arg file "$selected" --arg selection_warning "$selection_warning" --argjson now "$now_epoch" --arg max_age "$max_age" --argjson cw "${AGENT_CONTEXT_WARN:-60}" --argjson cr "${AGENT_CONTEXT_REDUCE:-75}" --argjson cc "${AGENT_CONTEXT_CHECKPOINT:-85}" --argjson cs "${AGENT_CONTEXT_STOP:-90}" --argjson an "${AGENT_ALLOWANCE_NORMAL:-70}" --argjson ar "${AGENT_ALLOWANCE_REDUCE:-40}" --argjson ac "${AGENT_ALLOWANCE_CHECKPOINT:-20}" --argjson az "${AGENT_ALLOWANCE_STOP:-10}" '
  .selected_session_file=(if $file=="" then null else $file end) |
  .measurement_age_seconds=(if .measurement_timestamp then (try (($now-((.measurement_timestamp[0:19]+"Z")|fromdateiso8601))|if . < 0 then 0 else . end) catch null) else null end) |
  .warnings=(([ $selection_warning ]|map(select(length>0))) + (if .measurement_age_seconds == null then ["Measurement timestamp is unavailable or invalid; freshness is unknown."] elif .measurement_age_seconds > ($max_age|tonumber? // 86400) then ["Measurement is stale according to --max-age."] else [] end) + (if .context_window_tokens==null then ["Context-window size is unavailable; context percentage is unknown."] else [] end) + (if .five_hour_remaining_percent==null or .weekly_remaining_percent==null then ["One or more allowance measurements are unavailable."] else [] end)) |
  .measurement_stale=(.measurement_age_seconds != null and .measurement_age_seconds > ($max_age|tonumber? // 86400)) |
  .context_recommendation=(if .measurement_age_seconds == null then "warn: measurement freshness is unknown" elif .measurement_stale then "warn: measurement is stale; do not infer current context capacity" elif .estimated_context_percent==null then "warn: context usage is unknown" elif .estimated_context_percent >= $cs then "stop: do not start substantial new work" elif .estimated_context_percent >= $cc then "checkpoint: finish the safe operation" elif .estimated_context_percent >= $cr then "reduce context and prepare recovery information" elif .estimated_context_percent >= $cw then "reduce unnecessary context loading" else "continue normally" end) |
  .allowance_recommendation=(if .five_hour_remaining_percent==null or .weekly_remaining_percent==null then "warn: allowance data is unknown" elif ([.five_hour_remaining_percent,.weekly_remaining_percent]|min) < $az then "stop: finish a safe checkpoint" elif ([.five_hour_remaining_percent,.weekly_remaining_percent]|min) <= $ac then "checkpoint: finish a safe checkpoint" elif ([.five_hour_remaining_percent,.weekly_remaining_percent]|min) < $ar then "reduce exploration and review overhead" elif ([.five_hour_remaining_percent,.weekly_remaining_percent]|min) <= $an then "continue approved tasks" else "normal development" end) |
  .recommendation=(if (.context_recommendation|startswith("stop")) or (.allowance_recommendation|startswith("stop")) then "stop: "+.context_recommendation+"; "+.allowance_recommendation elif (.context_recommendation|startswith("warn")) or (.allowance_recommendation|startswith("warn")) then .context_recommendation+"; "+.allowance_recommendation else .context_recommendation+"; "+.allowance_recommendation end) |
  .warnings += ["Measurements are advisory and may be stale; they are not guaranteed real-time usage limits.","Cached tokens are separate from billing savings and allowance.","Estimated context consumption is not exact."]' <<< "$summary")

if $json_mode; then jq -c . <<< "$summary"; else
  jq -r '"Selected session: "+(.selected_session_file // "unknown"),"Session identifier: "+(.session_id // "unknown"),"Model / reasoning effort: "+((.model // "unknown")+" / "+(.reasoning_effort // "unknown")),"Measurement: "+(.measurement_timestamp // "unknown")+" ("+((.measurement_age_seconds // "unknown")|tostring)+"s old)","Context occupancy (estimated latest request): "+((.estimated_context_percent // "unknown")|tostring)+"%; "+((.estimated_context_remaining_tokens // "unknown")|tostring)+" tokens headroom of "+((.context_window_tokens // "unknown")|tostring),"Latest request: input "+((.latest_request.input_tokens // "unknown")|tostring)+", cached "+((.latest_request.cached_input_tokens // "unknown")|tostring)+" ("+((.latest_request.cached_input_ratio // "unknown")|tostring)+"%), uncached "+((.latest_request.uncached_input_tokens // "unknown")|tostring)+", output "+((.latest_request.output_tokens // "unknown")|tostring)+", reasoning "+((.latest_request.reasoning_tokens // "unknown")|tostring)+", total "+((.latest_request.total_tokens // "unknown")|tostring),"Cumulative session: input "+((.cumulative_session.input_tokens // "unknown")|tostring)+", cached "+((.cumulative_session.cached_input_tokens // "unknown")|tostring)+" ("+((.cumulative_session.cached_input_ratio // "unknown")|tostring)+"%), uncached "+((.cumulative_session.uncached_input_tokens // "unknown")|tostring)+", output "+((.cumulative_session.output_tokens // "unknown")|tostring)+", reasoning "+((.cumulative_session.reasoning_tokens // "unknown")|tostring)+", total "+((.cumulative_session.total_tokens // "unknown")|tostring),"Allowance: five-hour "+((.five_hour_used_percent // "unknown")|tostring)+"% used / "+((.five_hour_remaining_percent // "unknown")|tostring)+"% remaining; weekly "+((.weekly_used_percent // "unknown")|tostring)+"% used / "+((.weekly_remaining_percent // "unknown")|tostring)+"% remaining","Recommendation: "+.recommendation,(if (.warnings|length)>0 then "Warnings:" else empty end),(.warnings[]|" - "+.)' <<< "$summary"
fi
