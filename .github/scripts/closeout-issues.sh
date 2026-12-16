#!/bin/bash
set -euo pipefail

: "${GH_REPO:?GH_REPO is required}"
: "${PR_NUMBER:?PR_NUMBER is required}"

pr_json=$(gh pr view "$PR_NUMBER" --repo "$GH_REPO" --json state,mergedAt,mergeCommit,body,closingIssuesReferences)
state=$(printf '%s' "$pr_json" | jq -r '.state // ""')
if [ "$state" != "MERGED" ]; then
  echo "PR #${PR_NUMBER} is not merged (state=${state}); skipping issue closeout." >&2
  exit 1
fi

merge_sha=$(printf '%s' "$pr_json" | jq -r '.mergeCommit.oid // .mergeCommit // empty')
if [ -z "$merge_sha" ]; then
  merge_sha=$(gh pr view "$PR_NUMBER" --repo "$GH_REPO" --json mergeCommit --jq '.mergeCommit.oid // empty')
fi

body=$(printf '%s' "$pr_json" | jq -r '.body // ""')
issue_numbers=$(printf '%s' "$pr_json" | jq -r '.closingIssuesReferences[]?.number' | sort -u)
if [ -z "$issue_numbers" ]; then
  issue_numbers=$(printf '%s\n' "$body" | grep -Eoi '(close[sd]?|fix(e[sd])?|resolve[sd]?)[[:space:]]+#[0-9]+' | grep -Eo '[0-9]+' | sort -u || true)
fi

if [ -z "$issue_numbers" ]; then
  echo "PR #${PR_NUMBER} has no linked issues; nothing to close out."
  exit 0
fi

queue_labels="needs-triage needs-info ready-for-agent ready-for-human"
marker="<!-- dispatch-closeout-pr-${PR_NUMBER} -->"

for issue_number in $issue_numbers; do
  issue_json=$(gh issue view "$issue_number" --repo "$GH_REPO" --json number,state,labels,comments)
  has_marker=$(printf '%s' "$issue_json" | jq -r --arg marker "$marker" '[.comments[]?.body | select(contains($marker))] | length')
  if [ "$has_marker" -eq 0 ]; then
    gh issue comment "$issue_number" --repo "$GH_REPO" --body "Closed by #${PR_NUMBER}, which merged in ${merge_sha}.

${marker}"
  fi

  issue_state=$(printf '%s' "$issue_json" | jq -r '.state // ""')
  if [ "$issue_state" != "CLOSED" ]; then
    gh issue close "$issue_number" --repo "$GH_REPO"
  fi

  for label in $queue_labels; do
    has_label=$(printf '%s' "$issue_json" | jq -r --arg label "$label" '[.labels[]?.name | select(. == $label)] | length')
    if [ "$has_label" -gt 0 ]; then
      gh issue edit "$issue_number" --repo "$GH_REPO" --remove-label "$label" >/dev/null
    fi
  done

  final_json=$(gh issue view "$issue_number" --repo "$GH_REPO" --json state,labels)
  final_state=$(printf '%s' "$final_json" | jq -r '.state // ""')
  final_labels=$(printf '%s' "$final_json" | jq -r '[.labels[]?.name | select(. == "needs-triage" or . == "needs-info" or . == "ready-for-agent" or . == "ready-for-human")] | join(",")')
  echo "issue #${issue_number}: state=${final_state} queue_labels=${final_labels:-none}"
  if [ "$final_state" != "CLOSED" ] || [ -n "$final_labels" ]; then
    echo "Closeout verification failed for issue #${issue_number}." >&2
    exit 1
  fi
done
