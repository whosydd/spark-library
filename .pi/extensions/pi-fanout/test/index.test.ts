import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";
import fanoutExtension from "../src/index.ts";

interface RegisteredCommand {
  description?: string;
  handler: (args: string, ctx: unknown) => Promise<void>;
}

test("extension registers the fanout command and injects the rendered workflow", async () => {
  const commands: Record<string, RegisteredCommand> = {};
  const tools: Record<string, unknown> = {};
  const sent: string[] = [];
  const fakePi = {
    registerCommand(name: string, options: RegisteredCommand) {
      commands[name] = options;
    },
    registerTool(tool: { name: string }) {
      tools[tool.name] = tool;
    },
    sendUserMessage(text: string) {
      sent.push(text);
    },
  };
  fanoutExtension(fakePi as never);
  assert.ok(commands.fanout, "command fanout registered");
  assert.ok(tools.fanout, "tool fanout registered");

  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "fanout-cmd-"));
  await commands.fanout.handler("28 29 -r 5", { cwd, hasUI: false });

  assert.equal(sent.length, 1);
  const message = sent[0];
  assert.match(message, /本次调用参数：`28 29 -r 5`/);
  assert.match(message, new RegExp(`fanout_dir.*${path.sep}\\.pi${path.sep}extensions${path.sep}pi-fanout`));
  assert.match(message, /默认评审引擎：`pi`/);
  assert.match(message, /Standards = `opencode-go\/muse-ember-1.1`/);
  assert.match(message, /Spec = `opencode-go\/kimi-k3.1-pro`/);
  assert.match(message, /思考等级：Standards = `high`，Spec = `high`/);
  assert.doesNotMatch(message, /\{\{FANOUT_DIR\}\}|\{\{REVIEW_ENGINE\}\}|\{\{ARGUMENTS\}\}/);
});

test("extension picks up .pi/fanout.json overrides", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "fanout-cmd-"));
  fs.mkdirSync(path.join(cwd, ".pi"), { recursive: true });
  fs.writeFileSync(
    path.join(cwd, ".pi", "fanout.json"),
    JSON.stringify({ review: { engine: "claude", models: { standards: "m-one", spec: "m-two" }, thinking: { standards: "low", spec: "max" } } }),
  );
  const commands: Record<string, RegisteredCommand> = {};
  const sent: string[] = [];
  fanoutExtension({
    registerCommand(name: string, options: RegisteredCommand) {
      commands[name] = options;
    },
    registerTool() {},
    sendUserMessage(text: string) {
      sent.push(text);
    },
  } as never);

  await commands.fanout.handler("", { cwd, hasUI: false });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /默认评审引擎：`claude`/);
  assert.match(sent[0], /Standards = `m-one`/);
  assert.match(sent[0], /Spec = `m-two`/);
  assert.match(sent[0], /思考等级：Standards = `low`，Spec = `max`/);
  assert.match(sent[0], /本次调用参数：`\(空\)`/);
});
