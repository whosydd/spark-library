import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";
import { defaultFanoutConfig, loadFanoutConfig } from "../src/config.ts";
import {
  DEFAULT_CHILD_TOOLS,
  addUsage,
  buildChildArgs,
  emptyUsage,
  parsePiJsonStream,
  sumUsage,
} from "../src/fanout-runner.ts";
import { renderFanoutInstructions } from "../src/render.ts";

test("config: missing file returns defaults", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fanout-cfg-"));
  const { config, warning } = loadFanoutConfig(dir);
  assert.deepEqual(config, defaultFanoutConfig());
  assert.equal(warning, undefined);
});

test("config: valid override merges over defaults", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fanout-cfg-"));
  fs.mkdirSync(path.join(dir, ".pi"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, ".pi", "fanout.json"),
    JSON.stringify({ review: { engine: "claude", models: { spec: "opencode-go/gemini-4-argon" }, thinking: { spec: "max" } } }),
  );
  const { config, warning } = loadFanoutConfig(dir);
  assert.equal(warning, undefined);
  assert.equal(config.review.engine, "claude");
  assert.equal(config.review.models.standards, "opencode-go/muse-ember-1.1");
  assert.equal(config.review.models.spec, "opencode-go/gemini-4-argon");
  assert.equal(config.review.thinking.standards, "high");
  assert.equal(config.review.thinking.spec, "max");
});

test("config: invalid engine and bad JSON fall back with a warning", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fanout-cfg-"));
  fs.mkdirSync(path.join(dir, ".pi"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".pi", "fanout.json"), JSON.stringify({ review: { engine: "codex" } }));
  const invalid = loadFanoutConfig(dir);
  assert.equal(invalid.config.review.engine, "pi");
  assert.match(invalid.warning ?? "", /review\.engine/);

  fs.writeFileSync(path.join(dir, ".pi", "fanout.json"), "{ not json");
  const broken = loadFanoutConfig(dir);
  assert.equal(broken.config.review.engine, "pi");
  assert.match(broken.warning ?? "", /无法解析/);
});

test("render: replaces placeholders and marks empty arguments", () => {
  const rendered = renderFanoutInstructions({
    template:
      "dir={{FANOUT_DIR}} engine={{REVIEW_ENGINE}} s={{STANDARDS_MODEL}} p={{SPEC_MODEL}} st={{STANDARDS_THINKING}} pt={{SPEC_THINKING}} args={{ARGUMENTS}} cwd={{CWD}}",
    fanoutDir: "/repo/.pi/extensions/pi-fanout",
    reviewEngine: "pi",
    standardsModel: "m1",
    specModel: "m2",
    standardsThinking: "high",
    specThinking: "max",
    argumentsText: "  ",
    cwd: "/repo",
  });
  assert.equal(
    rendered,
    "dir=/repo/.pi/extensions/pi-fanout engine=pi s=m1 p=m2 st=high pt=max args=(空) cwd=/repo",
  );
});

test("parsePiJsonStream: last assistant text wins and usage is summed", () => {
  const lines = [
    JSON.stringify({ type: "session", version: 3 }),
    JSON.stringify({
      type: "message_end",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "partial" }],
        stopReason: "toolUse",
        usage: { input: 100, output: 10, cacheRead: 0, cacheWrite: 0, totalTokens: 110, cost: { total: 0.001 } },
      },
    }),
    JSON.stringify({
      type: "message_end",
      message: {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "hmm" },
          { type: "text", text: "## Standards\nok" },
        ],
        stopReason: "stop",
        usage: { input: 200, output: 20, cacheRead: 50, cacheWrite: 0, totalTokens: 270, cost: { input: 0.1, output: 0.2, total: 0.3 } },
      },
    }),
  ].join("\n");
  const parsed = parsePiJsonStream(lines);
  assert.equal(parsed.text, "## Standards\nok");
  assert.equal(parsed.turns, 2);
  assert.equal(parsed.failure, undefined);
  assert.equal(parsed.usage.input, 300);
  assert.equal(parsed.usage.output, 30);
  assert.equal(parsed.usage.cacheRead, 50);
  assert.equal(parsed.usage.totalTokens, 380);
  assert.equal(parsed.usage.cost.total, 0.301);
});

test("parsePiJsonStream: a retried error is cleared by the following success; a trailing error sticks", () => {
  const retried = [
    JSON.stringify({ type: "message_end", message: { role: "assistant", content: [], stopReason: "error", errorMessage: "429" } }),
    JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "ok" }], stopReason: "stop" } }),
  ].join("\n");
  assert.equal(parsePiJsonStream(retried).failure, undefined);

  const trailing = [
    JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "ok" }], stopReason: "stop" } }),
    JSON.stringify({ type: "message_end", message: { role: "assistant", content: [], stopReason: "error", errorMessage: "context exceeded" } }),
  ].join("\n");
  assert.equal(parsePiJsonStream(trailing).failure, "context exceeded");
  assert.equal(parsePiJsonStream(trailing).text, "ok");
});

test("usage helpers aggregate cost and totals", () => {
  const total = emptyUsage();
  addUsage(total, { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, cost: { input: 0.1, output: 0.2, cacheRead: 0.3, cacheWrite: 0.4, total: 1 } });
  assert.equal(total.totalTokens, 10);
  assert.equal(total.cost.total, 1);
  const sum = sumUsage([total, total]);
  assert.equal(sum.input, 2);
  assert.equal(sum.cost.total, 2);
  assert.equal(sum.totalTokens, 20);
});

test("buildChildArgs pins headless flags, model, thinking, tools and prompt", () => {
  const args = buildChildArgs({ name: "standards", prompt: "review it", model: "opencode-go/gpt-6-luna", thinking: "high" });
  assert.ok(args.includes("-p"));
  assert.ok(args.includes("--no-session"));
    assert.ok(args.includes("--approve"));
  assert.ok(args.includes("--mode"));
  assert.ok(args.includes("json"));
  assert.equal(args[args.indexOf("--model") + 1], "opencode-go/gpt-6-luna");
  assert.equal(args[args.indexOf("--thinking") + 1], "high");
  assert.equal(args[args.indexOf("--tools") + 1], DEFAULT_CHILD_TOOLS);
  assert.equal(args[args.length - 1], "review it");

  const defaults = buildChildArgs({ name: "spec", prompt: "p" });
  assert.equal(defaults[defaults.indexOf("--tools") + 1], DEFAULT_CHILD_TOOLS);
  assert.equal(defaults.includes("--thinking"), false);
});
