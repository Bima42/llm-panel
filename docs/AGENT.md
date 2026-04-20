# Agent Module

**Path:** `app/src/agent/` (core logic) + `app/src/ipc/handlers/agent.ts` (IPC boundary) + `app/src/ipc/handlers/messages/` (message resolution) + `app/src/stores/agent-store.ts` (frontend state)

LLM streaming engine. Takes a list of structured messages and a model, streams a completion from OpenRouter via the OpenAI SDK, and delivers chunks to the frontend as JSON-serialized events. Includes a tool execution framework (currently unused — no tools registered).

## Boundaries

**Owns:**
- LLM streaming lifecycle (request, chunk processing, cancellation)
- Event protocol (JSON-serialized `AgentEvent` union over IPC)
- Tool execution framework (`ToolsEngine`, `BaseTool`, tool call loop)
- Model configuration and cost calculation (`ModelConfig`)
- Agent store (frontend streaming state: `isStreaming`, `assistantResponse`, chunk accumulation)
- API key validation and model listing (OpenRouter SDK)
- Message resolution (converting image references to base64 data URLs for LLM consumption)

**Does NOT own:**
- Model selection UI or persistence — owned by `app/src/stores/chat-store.ts` (`models[]`, `getModel()`, `setLLMModel()`)
- Editor integration of streamed content — owned by `StreamingPlugin` in `app/src/editor/plugins/streaming-plugin/`
- System prompt management — currently hardcoded in `app/src/ipc/handlers/agent.ts` as `"You are a helpful assistant."`
- Message construction from editor state — owned by `chatStore.getMessages()` which delegates to `app/src/ipc/handlers/messages/message-serializer.ts`
- Image file I/O — owned by `app/src/ipc/handlers/images.ts`

## Architecture Overview

For the full end-to-end send-message flow (user action → agent → streaming → editor), see `docs/OVERVIEW.md` → Send Message.

```
Frontend (Renderer)                       Backend (Main Process)
─────────────────────                     ──────────────────────

chatStore.getMessages()                    
       │                                  
       ▼                                  
agentStore.sendMessages(messages, model)   
       │                                  
       │ IPC: agent:stream                
       │──────────────────────────────────→ ipc/handlers/agent.ts → stream()
       │                                        │
       │                                        ├── resolveMessages(messages)
       │                                        │     └── reads image files from disk
       │                                        │     └── converts ContentPart images to base64 data URLs
       │                                        │
       │                                        ├── createModelConfig(model)
       │                                        │     └── reads API key from settings DB
       │                                        │
       │                                        ├── new Agent({ model, system_prompt })
       │                                        │
       │                                        └── for await (chunk of agent.stream())
       │                                              │
       │    IPC event: agent:stream:chunk              │
       │←──────────────────────────────────────────────┤ JSON string
       │                                               │
  _processStreamChunk()                                │
       │                                               │
       ├── JSON.parse → AgentEvent                     │
       ├── if 'answer': append to assistantResponse    │
       └── store raw chunk                             │
                                                       │
  StreamingPlugin reads                                │
  agentStore.assistantResponse                         │
  and appends to editor                                │
       │                                               │
       │    IPC event: agent:stream:end                │
       │←──────────────────────────────────────────────┘
       │
  _endStream() → isStreaming = false
  StreamingPlugin detects transition → finalizes editor
```

## Internal Structure

```
app/src/agent/
├── agent.ts              → Agent class: orchestrator, tool call loop
├── llm.ts                → LLMModel class: OpenAI SDK streaming, chunk processing
├── tools-engine.ts       → ToolsEngine: dispatches tool calls to matching BaseTool
├── tools/
│   └── base-tool.ts      → BaseTool: LangChain wrapper, schema gen, invoke
├── types/
│   ├── TEvent.ts         → AgentEvent union: Answer, Tool, Usage, Error
│   ├── TMessage.ts       → Message types: System, Human, AI, Tool, ContentPart
│   ├── TModel.ts         → ModelConfig class with cost calculation
│   └── TTools.ts         → ToolCall class: parse args, serialize result, toMessage()
└── agent-ipc.ts          → DEAD CODE (legacy pre-refactor, not imported anywhere)

app/src/ipc/handlers/
├── agent.ts              → Backend IPC handlers: stream, cancel, validateApiKey, getModels
└── messages/
    ├── message-resolver.ts  → Resolves image ContentParts to base64 data URLs
    └── message-serializer.ts → Converts editor state to Message[] (consumed by chatStore)

app/src/stores/
└── agent-store.ts        → Frontend Zustand store: streaming state, sendMessages, cancelStream
```

## Event Protocol

All data flows from backend to frontend as JSON-serialized `AgentEvent` strings. Each string is one event. The frontend parses each chunk independently.

**Event types** (defined in `app/src/agent/types/TEvent.ts`):

| Type | Key Fields | When Emitted |
|------|-----------|--------------|
| `answer` | `content: string` (delta) | Each content token from the LLM |
| `tool` | `name`, `status`, `result?` | Tool lifecycle: `start` → `pending` → `end`/`error` |
| `usage` | `prompt_tokens`, `completion_tokens`, costs | After completion finishes (from OpenAI `usage` chunk) |
| `error` | `content: string` | On stream error or tool error |

```ts
// All events share:
interface BaseEvent {
    type: string;
    id: string;    // chunk.id from OpenAI (message-level, not token-level)
}
```

**Frontend processing** (`agentStore._processStreamChunk`):
- Parses JSON → `AgentEvent`
- Only acts on `type === 'answer'`: appends `event.content` to `assistantResponse`
- All other event types (`tool`, `usage`, `error`) are stored in `rawChunks` but **not processed** — tool events and usage tracking are not wired to any UI currently

## Message Types

The agent accepts structured `Message[]` arrays, not plain text strings. Messages can contain mixed content (text and images).

```ts
// app/src/agent/types/TMessage.ts

type ContentPart =
    | { type: 'text'; text: string }
    | { type: 'image'; imageId: string; extension: string }

interface Message {
    role: string;
    content?: string | null | Record<string, any>[] | ContentPart[];
    tool_call_id?: string;
    name?: string;
    tool_calls?: Record<string, any>[];
}
```

**Image resolution:** Before messages reach the LLM, `resolveMessages()` in `app/src/ipc/handlers/messages/message-resolver.ts` converts `ContentPart` entries with `type: 'image'` into `type: 'image_url'` entries with base64 data URLs. This ensures the LLM receives actual image data, not UUID references.

**Message construction:** `chatStore.getMessages()` calls `exportChatContent()` from `app/src/ipc/handlers/messages/message-serializer.ts` to convert editor state (flat text + message metadata + images) into `Message[]`. Each message turn interleaves text and image parts based on offset positions.

## Streaming Lifecycle

### 1. Initiation

**Entry:** `agentStore.sendMessages(messages, model)` in `app/src/stores/agent-store.ts`

```
sendMessages(messages, model)
    │
    ├── Guard: if already streaming, return
    ├── Guard: if !model, log error, return
    ├── Guard: if !messages || messages.length === 0, log error, return
    │
    ├── set { isStreaming: true, rawChunks: [], assistantResponse: '' }
    ├── set messages = messages   ← full conversation, not accumulated
    │
    ├── Register IPC listeners:
    │   ├── onStreamChunk → _processStreamChunk
    │   ├── onStreamError → _processStreamError
    │   └── onStreamEnd   → cleanup all 3 listeners + _endStream()
    │
    └── IPC invoke: window.electronAPI.agent.stream(messages, model)
```

**Note:** `sendMessages` receives the full `Message[]` array constructed by `chatStore.getMessages()`. The agent store does NOT construct messages — it receives them ready to send. Multi-turn context comes from the editor text (the full conversation is in the `Message[]` array), not from the store's message history.

### 2. Backend Processing

**Entry:** `app/src/ipc/handlers/agent.ts → stream(messages, model)`

```
stream(messages, model)
    │
    ├── Abort any previous stream (currentAbortController)
    ├── Create new AbortController
    │
    ├── resolveMessages(messages)
    │   ├── For each message, if content is ContentPart[]
    │   ├── Convert type: 'image' → type: 'image_url' with base64 data URL
    │   └── Read image files from database/images/ via readImage()
    │
    ├── createModelConfig(model)
    │   ├── Read settings from DB → get API key
    │   └── Build ModelConfig { model_id, prices, api_key, base_url }
    │
    ├── new Agent({ model: modelConfig, system_prompt: "You are a helpful assistant." })
    │
    └── for await (chunk of agent.stream(resolvedMessages, signal))
            yield chunk   ←── forwarded to IPC server.ts which sends as events
```

**IPC relay** in `app/src/ipc/server.ts`:
```ts
// server.ts iterates the generator and sends IPC events
for await (const chunk of generator) {
    event.sender.send('agent:stream:chunk', chunk);  // each chunk = JSON string
}
event.sender.send('agent:stream:end');
```

### 3. Agent → LLM Streaming

**`Agent.stream()`** in `app/src/agent/agent.ts`:

```
agent.stream(messages, signal)
    │
    └── llmModel.stream(conversationHistory, signal)
            │
            ├── Prepend { role: 'system', content: system_prompt }
            ├── client.chat.completions.create({ model, messages, stream: true, tools? })
            │
            └── for await (chunk of openai_stream)
                    │
                    └── _processChunk(chunk) → AgentEvent | null
                            │
                            ├── 'answer' → accumulate content, yield AnswerEvent
                            ├── 'tool'   → accumulate ToolCall args (no yield yet)
                            └── 'usage'  → calculate costs, yield UsageEvent
```

After the stream completes, if tool calls were accumulated:

```
    ├── yield final AnswerEvent with tool_calls array
    ├── ToolsEngine.execute(tool_calls)
    │       └── for each tool_call:
    │           ├── find matching BaseTool by name
    │           ├── yield ToolEvent(status: 'start')
    │           ├── tool.invoke(args)
    │           ├── yield ToolEvent(status: 'end', result)
    │           └── yield UsageEvent if tool has cost_details
    │
    ├── Push assistant message + tool results into conversationHistory
    └── llmModel.stream(conversationHistory) ← second pass with tool results
```

**Tool loop depth:** Single. The agent streams once, optionally executes tools, then streams a second time with results. No recursive tool calling.

### 4. Cancellation

**Frontend:** `agentStore.cancelStream()` → `window.electronAPI.agent.cancel()`

**Backend:** `app/src/ipc/handlers/agent.ts → cancel()` → `currentAbortController.abort()`

The `AbortSignal` propagates to:
1. `Agent.stream()` — checks `signal?.aborted`, returns early
2. `LLMModel.stream()` — passes `signal` to `client.chat.completions.create()` (OpenAI SDK AbortSignal support) and checks on each chunk
3. On `AbortError`: LLM catches it, logs "Stream cancelled by user", returns (no error event yielded)

**Frontend side:** `cancelStream()` also immediately sets `isStreaming = false` (doesn't wait for the backend end event).

### 5. End

When the generator exhausts (or errors):
1. `server.ts` sends `agent:stream:end` event
2. Frontend `onStreamEnd` listener fires → cleans up all three listeners → calls `_endStream()`
3. `_endStream()` sets `isStreaming = false`
4. `StreamingPlugin` (editor module) detects `isStreaming` transition `true→false` → finalizes editor content

## Core Classes

### Agent (`app/src/agent/agent.ts`)

Thin orchestrator. Stateless across requests — a new `Agent` is created per stream call.

```ts
constructor({ model: ModelConfig, system_prompt: string, tools?: BaseTool[] })
stream(messages: Message[], signal?: AbortSignal): AsyncGenerator<string>
```

Responsibility: wraps `LLMModel` with the tool call re-invocation loop. If the LLM returns tool calls, executes them via `ToolsEngine`, appends results to conversation, and streams again.

### LLMModel (`app/src/agent/llm.ts`)

Core streaming engine. Stateful during a single `stream()` call — accumulates `content` and `tool_calls`.

```ts
constructor({ model: ModelConfig, system_prompt?: string, tools?: BaseTool[] })
stream(messages: Message[], signal?: AbortSignal): AsyncGenerator<string>
getFullResponse(): AIMessage          // accumulated content or tool calls
getToolCalls(): ToolCall[]             // accumulated tool calls from stream
```

Uses the **OpenAI SDK** (`openai` package) with `base_url` set to OpenRouter. Creates a streaming chat completion, processes each chunk via `_processChunk()`.

**`_processChunk()` classification logic:**
1. If `chunk.usage` exists → `'usage'` event
2. Else if `delta.content` exists → `'answer'` event
3. Else if `delta.tool_calls` exists → `'tool'` (accumulates, no yield)

Tool calls are accumulated across chunks (index-based). The final `AnswerEvent` with `tool_calls` is yielded after the stream completes.

### ModelConfig (`app/src/agent/types/TModel.ts`)

Carries model identity, pricing, and API credentials. Created per-request from `OpenRouterModel` + stored API key.

```ts
class ModelConfig {
    model_id: string;
    input_price_per_m: number;     // price per million tokens
    output_price_per_m: number;
    api_key?: string;
    base_url: string;              // default: 'https://openrouter.ai/api/v1'

    calculateCost(prompt_tokens, completion_tokens): CostDetails
}
```

**Price conversion:** OpenRouter SDK returns pricing as cost-per-token strings (e.g., `"0.000003"`). The IPC handler multiplies by `1_000_000` to convert to per-million-token pricing for `ModelConfig`.

### ToolCall (`app/src/agent/types/TTools.ts`)

Mutable state object for a single tool invocation. Accumulated during streaming, executed after.

```ts
class ToolCall {
    tool_id: string;           // from OpenAI delta
    id: string;                // chunk.id
    name: string;              // function name (accumulated from deltas)
    arguments_str: string;     // raw JSON string (accumulated from deltas)
    arguments: Record<string, any> | null;   // parsed (after parseArguments())
    result: any | null;
    result_str: string | null;

    parseArguments(): void     // JSON.parse arguments_str
    setResult(result): void    // stores result + serialized result_str
    toMessage(): ToolMessage   // { role: 'tool', tool_call_id, name, content }
}
```

## Tool Framework

Infrastructure exists but **no tools are currently registered**. The Agent is always instantiated with `tools = []`.

### BaseTool (`app/src/agent/tools/base-tool.ts`)

Wraps a LangChain `StructuredTool` with Zod schema validation.

```ts
class BaseTool<T extends AnyZodObject> {
    tool: StructuredTool<T>;       // LangChain tool instance
    is_streaming: boolean;         // if true, invoke() returns AsyncGenerator
    cost_details: CostDetails | null;
    result: any | null;

    toSchema(): Record<string, any>    // OpenAI function calling schema
    invoke(args): Promise<any>         // parse JSON string → invoke tool
}
```

`toSchema()` produces OpenAI-compatible function definitions using `zod-to-json-schema`. This is what gets passed to `stream_params.tools` in `LLMModel.stream()`.

### ToolsEngine (`app/src/agent/tools-engine.ts`)

Dispatcher. Matches tool calls to registered `BaseTool` instances by name.

```ts
class ToolsEngine {
    execute(tool_calls: ToolCall[]): AsyncGenerator<BaseEvent>
}
```

Two execution paths per tool:
- **Standard:** `invoke()` → single result → `ToolEvent(status: 'end')`
- **Streaming:** `invoke()` returns generator → iterates chunks → `ToolEventStream(status: 'pending')` per chunk → `ToolEvent(status: 'end')`

Error handling: tool not found → `ToolEvent(status: 'error')` + `ErrorEvent`. Exception during invoke → same pattern.

## Message Resolution

### resolveMessages (`app/src/ipc/handlers/messages/message-resolver.ts`)

Called in `server.ts` before passing messages to the agent. Converts image references to base64 data URLs.

```ts
async function resolveMessages(messages: Message[]): Promise<Message[]>
```

For each message:
- If `content` is not a `ContentPart[]`, pass through unchanged
- If `content` is a `ContentPart[]`, process each part:
  - `type: 'text'` → pass through
  - `type: 'image'` → read image file from disk via `readImage()`, convert to base64 data URL, return `{ type: 'image_url', image_url: { url } }`

**Dependency:** `readImage` from `app/src/ipc/handlers/images.ts` for disk reads. `extensionToMime` from `app/src/editor/utils/image-utils.ts` for MIME type resolution.

### exportChatContent (`app/src/ipc/handlers/messages/message-serializer.ts`)

Called by `chatStore.getMessages()` to construct the `Message[]` array from editor state.

```ts
function exportChatContent(
    text: string,
    messages: MessageMetadata[],
    images: ChatImage[] = []
): Message[]
```

For each message turn (sorted by `start` position):
1. Extract the text slice for this turn: `text.slice(turnStart, turnEnd)`
2. Find images whose `start` falls within this turn's range
3. Interleave text and image parts:
   - Text before each image → `{ type: 'text', text }`
   - Each image → `{ type: 'image', imageId, extension }`
   - Remaining text after last image → `{ type: 'text', text }`
4. If no images in this turn, fall back to a single text part or plain string

**Utility:** `messagesToText(messages: Message[]): string` — flattens `Message[]` into plain text by joining all `type: 'text'` parts. Used by `chatStore.getTokenCount()` for token counting.

## IPC Boundary

### Backend Handlers (`app/src/ipc/handlers/agent.ts`)

| Export | Signature | Purpose |
|--------|-----------|---------|
| `stream` | `(messages, model) → AsyncGenerator<string>` | Start streaming. Creates Agent per-call. Resolves images before streaming. |
| `cancel` | `() → void` | Aborts current AbortController |
| `validateApiKey` | `(apiKey) → { success, error? }` | Tests key via `OpenRouter.credits.getCredits()` |
| `getModels` | `() → OpenRouterModel[]` | Lists all models via `OpenRouter.models.list()` |

**AbortController lifecycle:** Module-level `currentAbortController`. `stream()` aborts any previous one before creating a new one. `cancel()` aborts and nulls it. The `finally` block in `stream()` clears it after completion.

### IPC Channels

| Channel | Direction | Payload |
|---------|-----------|---------|
| `agent:stream` | invoke (renderer → main) | `(Message[], OpenRouterModel)` |
| `agent:stream:chunk` | event (main → renderer) | `string` (JSON AgentEvent) |
| `agent:stream:error` | event (main → renderer) | `string` (error message) |
| `agent:stream:end` | event (main → renderer) | (none) |
| `agent:cancel` | invoke (renderer → main) | (none) |
| `agent:validateApiKey` | invoke (renderer → main) | `string` → `{ success, error? }` |
| `agent:getModels` | invoke (renderer → main) | (none) → `OpenRouterModel[]` |

**Streaming pattern:** `agent:stream` is an `ipcMain.handle` that returns void. Data flows via `event.sender.send()` on chunk/error/end channels. The renderer registers listeners BEFORE invoking the stream.

## Frontend Store (`app/src/stores/agent-store.ts`)

Zustand vanilla store. Consumed by editor plugins via `useAgentStore()` from `app/src/providers/store-provider.tsx`.

| State | Type | Purpose |
|-------|------|---------|
| `messages` | `Message[]` | Current request messages (overwritten each call, not accumulated) |
| `rawChunks` | `string[]` | All raw JSON chunks (for debugging / future use) |
| `assistantResponse` | `string` | Accumulated answer content (only `answer` events) |
| `isStreaming` | `boolean` | Active stream indicator |
| `streamingMessageId` | `string \| null` | Set by StreamingPlugin, tracks active assistant badge |

| Action | Purpose |
|--------|---------|
| `sendMessages(messages, model)` | Start new stream. Registers IPC listeners, invokes stream. |
| `cancelStream()` | IPC cancel + immediate `isStreaming = false` |
| `_processStreamChunk(chunk)` | Parse JSON, accumulate answer content |
| `_processStreamError(error)` | Log only (no UI error state) |
| `_endStream()` | Set `isStreaming = false` |
| `setStreamingMessageId(id)` | Used by StreamingPlugin to track active badge |
| `resetConversation()` | Clear all state |

## Model Selection Flow

Models are fetched and stored in the **chat store**, not the agent store. The agent store receives a resolved model object.

```
App Mount (routes/__root.tsx)
    │
    └── chatStore.fetchModels()
            │
            └── IPC: window.electronAPI.agent.getModels()
                    │
                    └── OpenRouter SDK: client.models.list()
                            │
                            └── chatStore.models = OpenRouterModel[]

User sends message:
    │
    ├── chatStore.getModel()
    │       └── models.find(m => m.id === activeChat.model)
    │           activeChat = currentDraft || currentChat
    │           default model: 'anthropic/claude-3.5-sonnet'
    │
    ├── chatStore.getMessages()
    │       └── exportChatContent(text, messages, images) → Message[]
    │
    └── agentStore.sendMessages(messages, model)
```

**Model persistence:** Each chat stores `model?: string` (the model ID). `chatStore.setLLMModel(modelId)` updates the active chat/draft. `chatStore.getModel()` resolves the ID to the full `OpenRouterModel` object from the cached list.

## Bridge: Agent ↔ Editor

The editor's `StreamingPlugin` (`app/src/editor/plugins/streaming-plugin/streaming-plugin.tsx`) consumes the agent store:

```
agentStore.isStreaming       → detect start/end transitions
agentStore.assistantResponse → text to append to editor
agentStore.streamingMessageId → set by plugin, read by MessageBadgeNode
```

The `ShortcutsPlugin` (`app/src/editor/plugins/shortcuts-plugin/shortcuts-plugin.tsx`) triggers the flow:
1. `Cmd+Enter` → reads `chatStore.getMessages()` + `chatStore.getModel()`
2. Calls `agentStore.sendMessages(messages, model)`
3. `StreamingPlugin` reacts to `isStreaming` transition and handles editor insertion

See `docs/EDITOR.md` → Streaming Flow for the editor-side lifecycle.

## Conventions

- **One Agent per request.** `app/src/ipc/handlers/agent.ts` creates a new `Agent` instance for every `stream()` call. No persistent agent state across requests.
- **Events are JSON strings.** Every chunk yielded by the generator is `JSON.stringify(event)`. The frontend always `JSON.parse()` each chunk independently. No binary protocol, no streaming JSON.
- **Single AbortController.** Only one stream can be active at a time. Starting a new stream aborts the previous one. Frontend `cancelStream()` sets `isStreaming = false` immediately without waiting for the backend end event.
- **System prompt is hardcoded.** `"You are a helpful assistant."` in `app/src/ipc/handlers/agent.ts → stream()`. Not configurable per-chat despite prompts infrastructure existing elsewhere.
- **Tool loop is single-depth.** Agent streams → optionally executes tools → streams once more with results. No recursive tool calling.
- **Price conversion at IPC boundary.** OpenRouter returns per-token pricing strings. `createModelConfig()` in `app/src/ipc/handlers/agent.ts` converts to per-million-token floats via `parseFloat(price) * 1_000_000`.
- **Image resolution happens before streaming.** `resolveMessages()` in `server.ts` converts `ContentPart` image references to base64 data URLs before passing messages to the agent. The LLM never sees UUID references — only actual image data.
- **Message construction happens in chatStore.** `chatStore.getMessages()` calls `exportChatContent()` which interleaves text and image parts per message turn. The agent store receives the fully constructed `Message[]` array.

## Current State & Gotchas

- **`app/src/agent/agent-ipc.ts` is dead code.** Legacy file from before the IPC refactor into `app/src/ipc/handlers/`. Uses channel `'agent:stream:start'` (vs current `'agent:stream'`), imports a non-existent `'../db/database'` module, and is not imported by any file in the codebase. Safe to delete.
- **No tools are registered.** The entire tool framework (`ToolsEngine`, `BaseTool`, tool call loop in `Agent`) exists but `Agent` is always constructed with `tools = []`. Tool events will never be emitted in current state.
- **`rawChunks` are stored but unused.** The agent store accumulates all JSON chunks in `rawChunks[]` but nothing reads them. No usage/cost display, no tool status UI.
- **Error events are logged, not surfaced.** `_processStreamError` only calls `console.error`. No error state in the store, no toast, no UI feedback for stream errors. The `agent:stream:error` IPC event from `server.ts` is only sent on unhandled exceptions (the generator itself yields `ErrorEvent` as regular chunks, which are parsed but not acted upon).
- **`sendMessages` overwrites `messages` array.** `set({ messages })` on every call. The full conversation context comes from `chatStore.getMessages()`, not accumulated in the agent store. The `messages` state is effectively unused after the IPC call — nothing reads it.
- **Cancel race condition.** `cancelStream()` sets `isStreaming = false` immediately. The backend end event arrives later and calls `_endStream()` which sets `isStreaming = false` again. Harmless but redundant. If `sendMessages` is called between cancel and the backend end event, the end listener from the previous stream could fire and clear the new stream's state — though the listener cleanup in `onStreamEnd` mitigates this.
- **`fetchModels` is in the agent IPC namespace** (`window.electronAPI.agent.getModels()`) but the result is stored in `chatStore.models`. This cross-store dependency is wired through the root route (`__root.tsx` calls `chatStore.fetchModels()` which calls the agent IPC channel).
- **No retry logic.** A failed stream is terminal. No automatic retry on network errors or rate limits.
- **`resolveMessages` reads images from disk synchronously within the IPC handler.** For chats with many images, this could be slow. Currently acceptable because image counts per message are typically low.
- **`message-serializer.ts` has a cross-module import.** It imports `ImageExtension` and `extensionToMime` from `app/src/editor/utils/image-utils.ts`, creating a dependency from the IPC layer to the editor module. See `docs/IPC.md` → Gotchas for details.