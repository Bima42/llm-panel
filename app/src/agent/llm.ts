import OpenAI from 'openai';
import { AIMessage, Message } from './types/TMessage';
import { AgentEvent, AnswerEvent, ErrorEvent } from './types/TEvent';
import { ModelConfig } from '@/types/TModel';
import { ToolCall } from './types/TTools';
import { BaseTool } from './tools/base-tool';
import { ToolsEngine } from './tools-engine';

export class LLMModel {
    private client: OpenAI;
    private model: ModelConfig;
    private system_prompt: string;
    private tools: BaseTool[];
    private tools_engine: ToolsEngine;

    private content: string = '';
    private tool_calls: ToolCall[] = [];

    constructor({
        model,
        system_prompt = '',
        tools = []
    }: {
        model: ModelConfig;
        system_prompt?: string;
        tools?: BaseTool[];
    }) {
        this.model = model;
        this.client = new OpenAI({
            baseURL: model.base_url,
            apiKey: model.api_key
        });
        this.system_prompt = system_prompt;
        this.tools = tools;
        this.tools_engine = new ToolsEngine(this.tools);
    }

    public async *stream(messages: Message[], signal?: AbortSignal): AsyncGenerator<string, void, unknown> {
        this.content = '';
        this.tool_calls = [];
        let message_id = '';

        try {
            const allMessages = [{ role: 'system', content: this.system_prompt }, ...messages];

            const stream_params: OpenAI.Chat.ChatCompletionCreateParamsStreaming = {
                model: this.model.model_id,
                messages: allMessages as OpenAI.Chat.ChatCompletionMessageParam[],
                stream: true
            };

            if (this.tools.length > 0) {
                stream_params.tools = this.tools.map((tool) => tool.toSchema()) as OpenAI.Chat.ChatCompletionTool[];
            }

            const stream = await this.client.chat.completions.create(stream_params, { signal });

            for await (const chunk of stream) {
                if (signal?.aborted) throw new Error('Aborted');

                const event = this._processChunk(chunk);
                if (event) {
                    message_id = event.id;
                    yield JSON.stringify(event);
                }
            }

            if (this.tool_calls.length > 0) {
                const finalAnswerEvent: AnswerEvent = {
                    id: message_id,
                    type: 'answer',
                    content: '',
                    tool_calls: this.tool_calls.map((tc) => ({
                        id: tc.tool_id,
                        type: 'function',
                        function: { name: tc.name, arguments: tc.arguments_str }
                    }))
                };
                yield JSON.stringify(finalAnswerEvent);

                for await (const toolEvent of this.tools_engine.execute(this.tool_calls)) {
                    yield JSON.stringify(toolEvent);
                }
            }
        } catch (e: any) {
            console.error(e);
            if (e.name === 'AbortError' || e.message === 'Aborted' || signal?.aborted) {
                console.log('⏹️ LLM Stream cancelled by user.');
                return;
            }

            const errorEvent: ErrorEvent = {
                id: 'error_' + Date.now(),
                type: 'error',
                content: `Error during streaming: ${e.message}`
            };
            yield JSON.stringify(errorEvent);
        }
    }

    private _processChunk(chunk: OpenAI.Chat.ChatCompletionChunk): AgentEvent | null {
        let current_event_type: string | null = null;
        const message_id = chunk.id || 'id_';
        const delta = chunk.choices[0]?.delta;

        if (chunk.usage) {
            current_event_type = 'usage';
        } else if (delta?.content) {
            current_event_type = 'answer';
        } else if (delta?.tool_calls) {
            current_event_type = 'tool';
        }

        switch (current_event_type) {
            case 'usage': {
                const usage = chunk.usage;
                if (!usage) return null;
                return {
                    id: message_id,
                    type: 'usage',
                    usage_type: 'chat',
                    prompt_tokens: usage.prompt_tokens,
                    completion_tokens: usage.completion_tokens,
                    input_cost: 0,
                    output_cost: 0,
                    total_cost: 0,
                };
            }
            case 'answer': {
                const content_chunk = delta.content || '';
                this.content += content_chunk;
                return { type: 'answer', content: content_chunk, id: message_id };
            }
            case 'tool': {
                delta.tool_calls?.forEach((tool_call) => {
                    if (tool_call.index === undefined) return;
                    if (this.tool_calls.length <= tool_call.index) {
                        this.tool_calls.push(new ToolCall(tool_call.id || '', message_id));
                    }
                    const current_tool = this.tool_calls[tool_call.index];
                    if (tool_call.function?.name) {
                        current_tool.name = tool_call.function.name;
                    }
                    if (tool_call.function?.arguments) {
                        current_tool.arguments_str += tool_call.function.arguments;
                    }
                });
                return null;
            }
            default:
                return null;
        }
    }

    public getToolCalls(): ToolCall[] {
        return this.tool_calls;
    }

    public getFullResponse(): AIMessage {
        const content = this.tool_calls.length > 0 ? null : this.content;
        return {
            role: 'assistant',
            content: content,
            tool_calls:
                this.tool_calls.length > 0
                    ? this.tool_calls.map((tc) => ({
                          id: tc.tool_id,
                          type: 'function',
                          function: { name: tc.name, arguments: tc.arguments_str }
                      }))
                    : undefined
        };
    }
}