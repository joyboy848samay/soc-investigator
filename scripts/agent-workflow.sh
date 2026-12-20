#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  scripts/agent-workflow.sh admit [--batch ID] [--state FILE] [--repo DIR]
  scripts/agent-workflow.sh complete [--batch ID] [--state FILE] [--repo DIR]
  scripts/agent-workflow.sh verify --profile docs|tools|app
  scripts/agent-workflow.sh recover [--state FILE] [--repo DIR]

Telemetry uses reliable session identity when available and is optional in cloud tasks. No task is executed by this tool.
EOF
}

root=$(cd "$(dirname "$0")/.." && pwd -P)
state=docs/agent/TASK_STATE.json
repo=.
command_name=${1:-}
profile=
batch=
shift || true
while (($#)); do
  case "$1" in
    --state) [[ $# -ge 2 ]] || { echo "--state requires a value" >&2; exit 2; }; state=$2; shift 2 ;;
    --repo) [[ $# -ge 2 ]] || { echo "--repo requires a value" >&2; exit 2; }; repo=$2; shift 2 ;;
    --batch) [[ $# -ge 2 ]] || { echo "--batch requires a value" >&2; exit 2; }; batch=$2; shift 2 ;;
    --profile) [[ $# -ge 2 ]] || { echo "--profile requires a value" >&2; exit 2; }; profile=$2; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

fail() { echo "agent-workflow: $*" >&2; exit 1; }

case "$command_name" in
  admit)
    "$root/scripts/agent-state.sh" validate --state "$state" >/dev/null || fail "task state is invalid"
    usage_json=$("$root/scripts/agent-usage.sh" --json 2>/dev/null) || usage_json='{"warnings":["telemetry unavailable"]}'
    decision=proceed
    tasks=$(jq -c --arg batch "$batch" '
      . as $root |
      [$root.tasks[] | select($batch=="" or .batch_id==$batch) | select((.status=="approved" or .status=="in development")) | {
        id,
        title,
        order: (.batch_order // 0),
        resume: (.status=="in development"),
        eligible: (((.correction_attempts // 0)<2) and (.authorization.approved // false) and ((.scope // "")|length>0) and ([(.dependencies // [])[] as $dep | $root.tasks[] | select(.id==$dep) | .status | select(. != "engineering verified" and . != "accepted" and . != "awaiting acceptance")] | length)==0),
        blocked_by: [(.dependencies // [])[] as $dep | $root.tasks[] | select(.id==$dep and .status != "engineering verified" and .status != "accepted" and .status != "awaiting acceptance") | {id,status}],
        authorization_approved: (.authorization.approved // false),
        scope_present: ((.scope // "")|length>0)
      }]' "$state")
    eligible=$(jq -c '[.[] | select(.eligible)] | sort_by((.resume|not), .order)' <<<"$tasks")
    blocked=$(jq -c '[.[] | select(.eligible|not)]' <<<"$tasks")
    if [[ "$decision" == proceed && $(jq 'length' <<<"$eligible") -gt 0 ]]; then
      next="select the first eligible task and checkpoint before implementation"
    elif [[ "$decision" == proceed ]]; then
      decision="stop: no eligible approved task"
      next="wait for authorization, dependency completion or a new approved task; known browser infrastructure blockers do not block independent eligible tasks"
    else
      next="record a checkpoint or resolve the current task condition"
    fi
    jq -n --arg batch "$batch" --slurpfile state "$state" --arg decision "$decision" --arg next "$next" --argjson usage "$usage_json" --argjson eligible "$eligible" --argjson blocked "$blocked" '{batch_status:(if all($state[0].tasks[] | select($batch=="" or .batch_id==$batch); .status=="engineering verified" or .status=="awaiting acceptance" or .status=="accepted") then "ready for user handover" elif any($state[0].tasks[] | select($batch=="" or .batch_id==$batch); .status=="blocked") then "contains blocked work" else "in progress" end),telemetry_available:($usage.session_id != null),telemetry_reliable:($usage.measurement_age_seconds != null and $usage.measurement_stale != true),checkpoint_policy:"checkpoint at meaningful stage and feature boundaries",decision:$decision,next_safe_action:$next,session_id:$usage.session_id,context_percent:$usage.estimated_context_percent,allowance_remaining:{five_hour:$usage.five_hour_remaining_percent,weekly:$usage.weekly_remaining_percent},eligible_tasks:$eligible,blocked_tasks:$blocked}'
    ;;
  complete)
    "$root/scripts/agent-state.sh" validate --state "$state" >/dev/null || fail "task state is invalid"
    usage_json=$("$root/scripts/agent-usage.sh" --json 2>/dev/null) || usage_json='{"warnings":["telemetry unavailable"]}'
    tasks=$(jq -c --arg batch "$batch" '. as $root | [$root.tasks[] | select($batch=="" or .batch_id==$batch) | select((.status=="approved" or .status=="in development")) | {id,title,order:(.batch_order//0),eligible:(((.correction_attempts//0)<2) and (.authorization.approved//false) and ((.scope//"")|length>0) and ([(.dependencies//[])[] as $dep | $root.tasks[] | select(.id==$dep) | .status | select(. != "engineering verified" and . != "accepted" and . != "awaiting acceptance")]|length)==0)}] | [.[]|select(.eligible)] | sort_by(.order)' "$state")
    if [[ $(jq 'length' <<<"$tasks") -gt 0 ]]; then
      jq -n --argjson usage "$usage_json" --argjson eligible "$tasks" '{completion:"refused",reason:"eligible work remains",eligible_tasks:$eligible,telemetry_available:($usage.session_id!=null)}'
      exit 1
    fi
    if jq -e --arg batch "$batch" 'any(.tasks[]; ($batch=="" or .batch_id==$batch) and .status=="blocked")' "$state" >/dev/null; then
      jq -n --argjson usage "$usage_json" '{completion:"blocked",reason:"genuine blocked work remains",telemetry_available:($usage.session_id!=null)}'
      exit 2
    fi
    jq -n --argjson usage "$usage_json" '{completion:"ready",reason:"no eligible or blocked work remains",telemetry_available:($usage.session_id!=null)}'
    ;;
  verify)
    [[ -n "$profile" ]] || fail "--profile is required"
    case "$profile" in
      docs) git -C "$repo" diff --check ;;
      tools)
        bash -n "$root/scripts/agent-usage.sh" "$root/scripts/agent-state.sh" "$root/scripts/agent-commit.sh" "$root/scripts/agent-workflow.sh" "$root/scripts/test-agent-tools.sh" "$root/scripts/test-agent-state.sh" "$root/scripts/test-agent-workflow.sh"
        "$root/scripts/test-agent-tools.sh"
        "$root/scripts/test-agent-state.sh"
        "$root/scripts/test-agent-workflow.sh"
        ;;
      app) "$root/scripts/verify.sh" && npm run build:dev ;;
      *) fail "invalid verification profile: $profile" ;;
    esac
    ;;
  recover)
    recovery=$("$root/scripts/agent-state.sh" recover --state "$state" --repo "$repo") || exit $?
    baseline=$(jq -r .baseline <<<"$recovery")
    if [[ $(jq -r .baseline_matches <<<"$recovery") == true ]]; then
      classification=unchanged
    else
      committed_paths=$(git -C "$repo" diff --name-only "$baseline..HEAD" | jq -R -s 'split("\n")|map(select(length>0))')
      expected_paths=$(jq -c '.active.modified_files // []' "$state")
      if [[ $(jq --argjson committed "$committed_paths" --argjson expected "$expected_paths" '($committed|length)>0 and all($committed[]; . as $path | ($expected|index($path)) != null)' <<<"{}") == true ]]; then
        classification=unconfirmed_task_commit
      else
        classification=unexpected_head_advancement
      fi
    fi
    jq --arg classification "$classification" '. + {head_advance_classification:$classification}' <<<"$recovery"
    ;;
  *) usage >&2; exit 2 ;;
esac
