# Agent Module

**Path:**
- `app/src/agent/agent.ts` — orchestrator, tool call loop
- `app/src/agent/llm.ts` — LLMModel: OpenAI SDK streaming, chunk processing
- `app/src/agent/tools-engine.ts` — dispatches tool calls to BaseTool implementations
- `app/src/agent/tools/base-tool.ts` — LangChain wrapper, schema gen, invoke
- `app/src/agent/types/TEvent.ts` — AgentEvent union (Answer, Tool, Usage, Error)
- `app/src/agent/types/TMessage.ts` — Message types (System, Human, AI, Tool, ContentPart)
- `app/src/agent/types/TModel.ts` — ModelConfig with cost calculation
- `app/src/agent/types/TTools.ts` — ToolCall: arg accumulation, result serialization
- `app/src/agent/agent-ipc.ts` — DEAD CODE (not imported anywhere)
- `app/src/ipc/handlers/agent.ts` — IPC boundary: instantiates Agent, manages AbortController, converts prices

LLM streaming engine. Receives a ready-to-send `Message[]` and a `ModelConfig`, emits a stream of JSON-serialized `AgentEvent`.

Full end-to-end flow: `docs/OVERVIEW.md` → Send Message.

## Owns

- LLM streaming lifecycle (request, chunk processing, cancellation)
- Event protocol (JSON-serialized AgentEvent union)
- Tool execution framework (ToolsEngine, BaseTool, tool call loop)
- Model configuration and cost calculation (ModelConfig)

## What the Module Receives and Emits

**Receives** (from `app/src/ipc/handlers/agent.ts`):
- `Message[]` — array of already-resolved messages. Images are base64 data URLs, not UUIDs. The agent knows nothing about disk files.
- `ModelConfig` — model identity, pricing, API key, OpenRouter base URL
- `AbortSignal` — for cancellation

**Emits**: an `AsyncGenerator<string>` where each string is a JSON-serialized `AgentEvent`. Types defined in `app/src/agent/types/TEvent.ts`:

| Type | When | Key Content |
|------|-------|-------------|
| `answer` | Each LLM content token | `content: string` (delta) |
| `tool` | Tool call lifecycle | `name`, `status` (`start`/`pending`/`end`/`error`), `result?` |
| `usage` | After stream ends | `prompt_tokens`, `completion_tokens`, calculated costs |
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

- **`app/src/agent/agent-ipc.ts` is dead code.** Uses channel `'agent:stream:start'` (vs current `'agent:stream'`), imports a non-existent module. Safe to delete.
- **No tools are registered.** The framework exists but is not used.
- **`usage` event not displayed.** Costs are calculated and emitted but the frontend stores them in `rawChunks` without displaying them.