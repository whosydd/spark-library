import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { loadFanoutConfig } from "./config.ts";
import {
  MAX_TASKS,
  emptyUsage,
  runFanoutTask,
  sumUsage,
  type FanoutTaskInput,
  type FanoutTaskResult,
} from "./fanout-runner.ts";
import { renderFanoutInstructions } from "./render.ts";

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.dirname(SRC_DIR);
const WORKFLOW_FILE = path.join(EXT_DIR, "FANOUT.md");

function tell(ctx: ExtensionContext, text: string, level: "info" | "warning" | "error" = "info"): void {
  if (ctx.hasUI) ctx.ui.notify(text, level);
  else process.stderr.write(`[pi-fanout] ${text}\n`);
}

function validateTasks(raw: unknown): FanoutTaskInput[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("fanout 需要至少一个 task");
  if (raw.length > MAX_TASKS) throw new Error(`fanout 一次最多 ${MAX_TASKS} 个 task`);
  const seen = new Set<string>();
  const tasks: FanoutTaskInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") throw new Error("每个 task 需要是对象");
    const record = item as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    const prompt = typeof record.prompt === "string" ? record.prompt : "";
    if (!name) throw new Error("每个 task 需要非空 name");
    if (!prompt.trim()) throw new Error(`task ${name} 需要非空 prompt`);
    if (seen.has(name)) throw new Error(`重复的 task name: ${name}`);
    seen.add(name);
    const task: FanoutTaskInput = { name, prompt };
    if (typeof record.model === "string" && record.model.trim()) task.model = record.model.trim();
    if (typeof record.thinking === "string" && record.thinking.trim()) task.thinking = record.thinking.trim();
    if (typeof record.tools === "string" && record.tools.trim()) task.tools = record.tools.trim();
    if (typeof record.cwd === "string" && record.cwd.trim()) task.cwd = record.cwd.trim();
    tasks.push(task);
  }
  return tasks;
}

function formatResult(result: FanoutTaskResult): string {
  const text = result.text.trim();
  if (result.status === "completed") {
    return `## ${result.name}\n${text || "(empty report)"}`;
  }
  const header = `## ${result.name} (failed)`;
  const errorLine = result.error ? `ERROR: ${result.error}` : "ERROR: unknown";
  return text ? `${header}\n${errorLine}\n${text}` : `${header}\n${errorLine}`;
}

export default function fanoutExtension(pi: ExtensionAPI): void {
  pi.registerCommand("fanout", {
    description: "扇出 GitHub issue：worktree + pi 实现 + 两轴评审循环 + PR/closeout",
    handler: async (args, ctx) => {
      let template: string;
      try {
        template = fs.readFileSync(WORKFLOW_FILE, "utf8");
      } catch (error) {
        tell(ctx, `无法读取 ${WORKFLOW_FILE}：${error instanceof Error ? error.message : String(error)}`, "error");
        return;
      }
      const { config, warning } = loadFanoutConfig(ctx.cwd);
      if (warning) tell(ctx, warning, "warning");
      const instructions = renderFanoutInstructions({
        template,
        fanoutDir: EXT_DIR,
        reviewEngine: config.review.engine,
        standardsModel: config.review.models.standards,
        specModel: config.review.models.spec,
        standardsThinking: config.review.thinking.standards,
        specThinking: config.review.thinking.spec,
        argumentsText: args,
        cwd: ctx.cwd,
      });
      pi.sendUserMessage(instructions);
    },
  });

  pi.registerTool({
    name: "fanout",
    label: "Fanout",
    description:
      "并行启动多个独立的只读 `pi -p` 子进程（各自独立上下文、可不同模型），返回每个子任务的最终报告与 token 用量。用于两轴代码评审（Standards / Spec）或其他需要独立上下文并行检查的任务。",
    parameters: {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          minItems: 1,
          maxItems: MAX_TASKS,
          description: "并行子任务列表",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "子任务名称，如 standards / spec" },
              prompt: { type: "string", description: "子任务完整 prompt（子进程看不到本会话上下文）" },
              model: { type: "string", description: "可选，provider/model，默认继承当前会话模型" },
              thinking: {
                type: "string",
                enum: ["off", "minimal", "low", "medium", "high", "xhigh", "max"],
                description: "可选思考档位",
              },
              tools: { type: "string", description: "可选工具白名单，默认 read,grep,find,ls,bash" },
              cwd: { type: "string", description: "可选工作目录（相对当前 cwd）" },
            },
            required: ["name", "prompt"],
          },
        },
      },
      required: ["tasks"],
      additionalProperties: false,
    },
    async execute(_toolCallId, params: unknown, signal: AbortSignal | undefined, _onUpdate: unknown, ctx: ExtensionContext) {
      const record = (params ?? {}) as Record<string, unknown>;
      const tasks = validateTasks(record.tasks);
      const results = await Promise.all(tasks.map((task) => runFanoutTask(task, { cwd: ctx.cwd, signal })));
      const text = results.map(formatResult).join("\n\n");
      const usage = sumUsage(results.map((result) => result.usage ?? emptyUsage()));
      return {
        content: [{ type: "text" as const, text }],
        details: {
          tasks: results.map((result) => ({
            name: result.name,
            model: result.model,
            status: result.status,
            turns: result.turns,
            exitCode: result.exitCode,
            error: result.error,
            usage: result.usage,
          })),
        },
        usage,
      };
    },
  });
}
