# pi-fanout（项目级 pi 扩展）

把 GitHub issue 扇出为独立 worktree + Rex tab 的开发流程：pi 实现、右侧两个独立交互式 pi 评审 pane（Standards / Spec 两轴；可切回 Claude Code 单 pane）、多轮修复、PR watcher 与 closeout。

## 命令

`/fanout <issue 编号...> [-r N]` — 启动一个或多个 ticket（原 `/skill:dispatch`）。指令文本在 `FANOUT.md`，由扩展在注入时填入路径、评审引擎与模型。

## 工具

`fanout` — LLM 可调用的并行工具：一次启动最多 8 个独立的只读 `pi -p` 子进程（各自上下文、可不同模型/工具集），返回每份最终报告和 token 用量。review 流程不再调用它（评审用两个独立交互式 pi pane）；保留给其它并行检查场景。

## 配置

可选 `<repo>/.pi/fanout.json`（缺省用默认值）：

```json
{
  "review": {
    "engine": "pi",
    "models": {
      "standards": "opencode-go/muse-ember-1.1",
      "spec": "opencode-go/kimi-k3.1-pro"
    }
  }
}
```

`review.engine`：`pi`（默认，两个只读 `pi -p` 子进程）或 `claude`（Claude Code 原生 subagent）。`review.thinking`：两轴子进程的思考等级（`off|minimal|low|medium|high|xhigh|max`，默认 `high`）；思考 token 按 output 计费，便宜模型可用 `max`。

## 文件

- `src/index.ts` — 注册 `/fanout` 命令与 `fanout` 工具（配置里的模型/思考等级会传给两个评审 pane 的 `pi --model/--thinking`）。
- `FANOUT.md` — `/fanout` 注入的完整工作流指令。
- `prompts/` — implement / fix / pr-fix / review-standards / review-spec / review-claude 模板。
- `scripts/` — ticket-control.sh（轮询实现提交、开评审 pane、解析 `FINDINGS:`、发修复指令）、pr-watch.sh、pr-closeout.sh、render-pr-fix.sh。
- `test/` — `node --test test/*.test.ts`。
