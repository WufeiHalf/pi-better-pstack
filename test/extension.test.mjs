import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const SHEET = [
  "fable: acme/fable-5 @xhigh",
  "opus: acme/opus-5 @high",
  "haiku: acme/haiku @low",
  "",
].join("\n");

const agentDir = mkdtempSync(path.join(tmpdir(), "pi-better-pstack-ext-"));
process.env.PI_CODING_AGENT_DIR = agentDir;
writeFileSync(path.join(agentDir, "pstack-models.md"), SHEET);

const handlers = new Map();
const pi = {
  on: (event, handler) => {
    if (!handlers.has(event)) handlers.set(event, []);
    handlers.get(event).push(handler);
  },
  registerVirtualModel: () => {},
  registerCommand: () => {},
  getCommands: () => [],
  appendEntry: () => {},
};

const { default: piPstackExtension } = await import("../extensions/index.js");
piPstackExtension(pi);

const onToolCall = handlers.get("tool_call");
assert.equal(onToolCall?.length, 1, "extension registers exactly one tool_call handler");

test.after(() => {
  delete process.env.PI_CODING_AGENT_DIR;
  rmSync(agentDir, { recursive: true, force: true });
});

test("Agent call with bare preset alias gets the alias's configured level", () => {
  const input = { model: "haiku" };
  onToolCall[0]({ toolName: "Agent", input });
  assert.deepEqual(input, { model: "haiku", thinking: "low" });
});

test("Agent call with an explicit thinking level keeps it", () => {
  const input = { model: "pstack/opus", thinking: "max" };
  onToolCall[0]({ toolName: "Agent", input });
  assert.deepEqual(input, { model: "pstack/opus", thinking: "max" });
});

test("Agent call with prefixed alias and no thinking gets the alias level", () => {
  const input = { model: "pstack/opus" };
  onToolCall[0]({ toolName: "Agent", input });
  assert.deepEqual(input, { model: "pstack/opus", thinking: "high" });
});

test("Agent call with a non-preset model is untouched", () => {
  const input = { model: "anthropic/claude-x" };
  onToolCall[0]({ toolName: "Agent", input });
  assert.deepEqual(input, { model: "anthropic/claude-x" });
});

test("repeated tool_call on the same input does not double-apply", () => {
  const input = { model: "fable" };
  onToolCall[0]({ toolName: "Agent", input });
  onToolCall[0]({ toolName: "Agent", input });
  assert.deepEqual(input, { model: "fable", thinking: "xhigh" });
});
