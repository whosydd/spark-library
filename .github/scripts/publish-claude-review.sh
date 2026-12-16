#!/bin/bash
set -euo pipefail

: "${GH_REPO:?GH_REPO is required}"
: "${PR_NUMBER:?PR_NUMBER is required}"
: "${RUNNER_TEMP:?RUNNER_TEMP is required}"

work_dir="${RUNNER_TEMP}/claude-review"
report_file="${work_dir}/report.md"
status_file="${work_dir}/status"
comment_file="${work_dir}/comment.md"
mkdir -p "$work_dir"

status=$(cat "$status_file" 2>/dev/null || printf 'error')
if [ ! -s "$report_file" ]; then
  printf '## Claude PR 最终门禁：无报告\n\nClaude 评审未生成报告。\n\nFINDINGS: 1\n' > "$report_file"
fi

case "$status" in
  clean) heading="通过（无阻塞发现）" ;;
  findings) heading="发现需要处理的问题" ;;
  *) heading="运行失败" ;;
esac

{
  printf '<!-- dispatch-claude-review -->\n'
  printf '## Claude PR 最终门禁：%s\n\n' "$heading"
  printf 'Commit: `%s`\n\n' "${HEAD_SHA:-${GITHUB_SHA:-unknown}}"
  cat "$report_file"
  printf '\n'
} > "$comment_file"

comment_id=$(gh api --paginate "repos/${GH_REPO}/issues/${PR_NUMBER}/comments?per_page=100" \
  --jq '.[] | select(.user.login == "github-actions[bot]" and (.body | contains("<!-- dispatch-claude-review -->"))) | .id' | tail -n 1)

if [ -n "$comment_id" ]; then
  jq -n --rawfile body "$comment_file" '{body: $body}' | \
    gh api --method PATCH "repos/${GH_REPO}/issues/comments/${comment_id}" --input -
else
  jq -n --rawfile body "$comment_file" '{body: $body}' | \
    gh api --method POST "repos/${GH_REPO}/issues/${PR_NUMBER}/comments" --input -
fi
