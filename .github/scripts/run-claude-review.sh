#!/bin/bash
set -u

work_dir="${RUNNER_TEMP:?}/claude-review"
prompt_file="${work_dir}/prompt.md"
report_file="${work_dir}/report.md"
status_file="${work_dir}/status"
raw_output="${work_dir}/claude-output.txt"
error_log="${work_dir}/claude-stderr.txt"
mkdir -p "$work_dir"
rm -f "$report_file" "$status_file" "$raw_output" "$error_log"

write_error() {
  local message="$1"
  {
    printf '## Claude PR 最终门禁：无法完成评审\n\n'
    printf '%s\n\n' "$message"
    printf 'FINDINGS: 1\n'
  } > "$report_file"
  printf 'error\n' > "$status_file"
}

if [ ! -s "$prompt_file" ]; then
  write_error "缺少评审上下文文件（${prompt_file}）。"
  exit 0
fi

if [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  write_error '仓库 Actions Secret 未配置 `ANTHROPIC_API_KEY`。请在 GitHub 仓库 Settings → Secrets and variables → Actions 添加该 Secret（可选变量：`ANTHROPIC_BASE_URL`、`CLAUDE_REVIEW_MODEL`），然后重新运行本工作流。'
  exit 0
fi

if ! command -v claude >/dev/null 2>&1; then
  write_error '未找到 `claude` CLI。'
  exit 0
fi

unset GH_TOKEN GITHUB_TOKEN
if [ -z "${ANTHROPIC_BASE_URL:-}" ]; then
  unset ANTHROPIC_BASE_URL
fi
if [ -n "${CLAUDE_REVIEW_MODEL:-}" ]; then
  export ANTHROPIC_MODEL="$CLAUDE_REVIEW_MODEL"
  export ANTHROPIC_DEFAULT_HAIKU_MODEL="$CLAUDE_REVIEW_MODEL"
  export ANTHROPIC_DEFAULT_SONNET_MODEL="$CLAUDE_REVIEW_MODEL"
  export ANTHROPIC_DEFAULT_OPUS_MODEL="$CLAUDE_REVIEW_MODEL"
fi

set -- --bare --no-session-persistence --output-format text --permission-mode dontAsk --tools "Read,Grep,Glob" --allowedTools "Read,Grep,Glob"
if [ -n "${CLAUDE_REVIEW_MODEL:-}" ]; then
  set -- "$@" --model "$CLAUDE_REVIEW_MODEL"
fi

if command -v timeout >/dev/null 2>&1; then
  timeout 900 claude "$@" < "$prompt_file" > "$raw_output" 2> "$error_log"
  claude_exit=$?
else
  claude "$@" < "$prompt_file" > "$raw_output" 2> "$error_log"
  claude_exit=$?
fi

if [ "$claude_exit" -ne 0 ] || [ ! -s "$raw_output" ]; then
  reason="Claude Code 退出码 ${claude_exit}，未产生有效输出。"
  if [ -s "$error_log" ]; then
    reason="${reason} stderr 前 1000 字符：$(head -c 1000 "$error_log" | tr '\n' ' ')"
  fi
  {
    printf '## Claude PR 最终门禁：运行失败\n\n'
    printf '%s\n\n' "$reason"
    printf 'FINDINGS: 1\n'
  } > "$report_file"
  printf 'error\n' > "$status_file"
  exit 0
fi

cp "$raw_output" "$report_file"
findings=$(tr -d '\r' < "$report_file" | grep -E 'FINDINGS:[[:space:]]*[0-9]+' | tail -n 1 | sed -E 's/.*FINDINGS:[[:space:]]*([0-9]+).*/\1/')
if [ -z "$findings" ]; then
  {
    printf '\n\n---\n\n## Claude PR 最终门禁：报告格式错误\n\n'
    printf '评审输出缺少 `FINDINGS: <n>` 行，按未通过处理。\n\n'
    printf 'FINDINGS: 1\n'
  } >> "$report_file"
  printf 'error\n' > "$status_file"
  exit 0
fi

if [ "$findings" -eq 0 ]; then
  printf 'clean\n' > "$status_file"
else
  printf 'findings\n' > "$status_file"
fi
exit 0
