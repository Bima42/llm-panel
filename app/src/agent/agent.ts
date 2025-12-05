import { ErrorEvent } from './types/TEvent';
import { Message } from './types/TMessage';
import { ModelConfig } from './types/TModel';
import { LLMModel } from './llm';
import { BaseTool } from './tools/base-tool';

export class Agent {
    private llmModel: LLMModel;

    constructor({
        model,
        system_prompt,
        tools = []
    }: {
        model: ModelConfig;
        system_prompt: string;
        tools?: BaseTool[];
    }) {
        this.llmModel = new LLMModel({
            model,
            system_prompt,
            tools
        });
    }

    public async *stream(messages: Message[], signal?: AbortSignal): AsyncGenerator<string, void, unknown> {
        const conversationHistory = [...messages];

        try {
            yield* this.llmModel.stream(conversationHistory, signal);

            if (signal?.aborted) return;

            const full_response = this.llmModel.getFullResponse();
            const tool_calls = this.llmModel.getToolCalls();

            conversationHistory.push(full_response);

            if (tool_calls && tool_calls.length > 0) {
                for (const tool_call of tool_calls) {
                    if (tool_call.result !== null) {
                        conversationHistory.push(tool_call.toMessage());
                    }
                }

                yield* this.llmModel.stream(conversationHistory);
            }
        } catch (e: any) {
            if (signal?.aborted) return;

            const errorEvent: ErrorEvent = {
                id: 'error_agent_' + Date.now(),
                type: 'error',
                content: `Error during agent streaming: ${e.message}`
            };
            yield JSON.stringify(errorEvent);
        }
    }
}
