# Agent Module

```
app/src/agent/
├── agent.ts              → orchestrator, tool call loop
├── llm.ts                → LLMModel: OpenAI SDK streaming, chunk processing
├── tools-engine.ts       → dispatches tool calls to BaseTool implementations
├── tools/
│   └── base-tool.ts      → LangChain wrapper, schema gen, invoke
└── types/
    ├── TEvent.ts          → AgentEvent union (Answer, Tool, Usage, Error)
    ├── TMessage.ts        → Message types (System, Human, AI, Tool)
    └── TTools.ts          → ToolCall: arg accumulation, result serialization
```

Consumes shared types from `app/src/types/TModel.ts` (`ModelConfig`, `CostDetails`).

LLM streaming engine. Receives a ready-to-send `Message[]` and a `ModelConfig`, emits a stream of JSON-serialized `AgentEvent`. The `ModelConfig` is source-agnostic — it carries only `model_id`, `base_url`, and an optional `api_key`. Pricing and provider-specific logic live upstream in the IPC layer.

Full end-to-end flow: `docs/OVERVIEW.md` → Send Message.

## Owns

- LLM streaming lifecycle (request, chunk processing, cancellation)
- Event protocol (JSON-serialized AgentEvent union)
- Tool execution framework (ToolsEngine, BaseTool, tool call loop)

## What the Module Receives and Emits

**Receives** (from `app/src/ipc/handlers/agent.ts`):
- `Message[]` — array of already-resolved messages. Images are base64 data URLs, never UUIDs. The agent knows nothing about disk files.
- `ModelConfig` — connection details: `model_id`, `base_url`, and optional `api_key`. No pricing information; the agent is source‑agnostic.
- `AbortSignal` — for cancellation

**Emits**: an `AsyncGenerator<string>` where each string is a JSON-serialized `AgentEvent`. Types defined in `app/src/agent/types/TEvent.ts`:

| Type | When | Key Content |
|------|------|-------------|
| `answer` | Each LLM content token | `content: string` (delta) |
| `tool` | Tool call lifecycle | `name`, `status` (`start`/`pending`/`end`/`error`), `result?` |
| `usage` | After stream ends | `prompt_tokens`, `completion_tokens`, token counts with **zeroed costs** (cost calculation removed from active path; infrastructure retained) |
| `error` | On stream or tool error | `content: string` |

## Internal Mechanics

### Chunk Accumulation

`LLMModel` (`app/src/agent/llm.ts`) accumulates tool calls across chunks (each chunk can be an argument fragment). The final `AnswerEvent` with `tool_calls` is yielded only after the stream ends — not during.

### Tool Loop (Single-Depth)

```
agent.stream(messages, signal)
    └── llmModel.stream() → stream 1
            └── if tool_calls detected after stream:
                    ├── ToolsEngine.execute(tool_calls) → yield ToolEvents
                    ├── push assistant message + tool results into conversationHistory
                    └── llmModel.stream(conversationHistory) → stream 2
```

Single level only. No recursive tool calling.

### AbortSignal Propagation

The `AbortSignal` is passed from `agent.stream()` → `llmModel.stream()` → `client.chat.completions.create()` (OpenAI SDK). Checked on each chunk. On `AbortError`: logs "Stream cancelled by user", returns without emitting an `ErrorEvent`.

### No Tools Registered

The complete infrastructure (`ToolsEngine`, `BaseTool`, tool call loop) exists but `Agent` is always instantiated with `tools = []`. `ToolEvent` will never be emitted in the current state.

## Current State & Gotchas

- **No tools are registered.** The framework exists but is not used.
- **Costs are zeroed at source.** The agent still emits `UsageEvent`s with `input_cost`, `output_cost`, and `total_cost` fields, but all values are `0`. The `CostDetails` infrastructure (type, `BaseTool.cost_details` field) is retained for a future cost‑display feature. Removing the zero‑cost emission would break the event stream contract.
- **`BaseTool.cost_details` is never populated.** Even if tools are registered later, the tool‑execution path in `ToolsEngine` does not currently set `cost_details` on any tool. The `usage` event after a tool run is therefore never emitted. This is a future integration point, not a bug.