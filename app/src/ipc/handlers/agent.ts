import { OpenRouter } from "@openrouter/sdk";
import {
  DEFAULT_CONTEXT_LENGTH,
  type Model,
  type ModelConfig,
  type OpenRouterModel,
} from "@/types/TModel";
import { Agent } from "../../agent/agent";
import type { Message } from "../../agent/types/TMessage";
import { getSettings } from "./database";

export interface StreamChunkPayload {
    streamId: string;
    chunk: string;
}

export interface StreamErrorPayload {
    streamId: string;
    error: string;
}

export interface StreamEndPayload {
    streamId: string;
}

export interface AgentEvents {
    onStreamChunk: (streamId: string, callback: (chunk: string) => void) => () => void;
    onStreamError: (streamId: string, callback: (error: string) => void) => () => void;
    onStreamEnd: (streamId: string, callback: () => void) => () => void;
}

const activeStreams = new Map<string, AbortController>();

async function createModelConfig(model: Model): Promise<ModelConfig> {
  if (model.source === "custom") {
    return {
      model_id: model.modelId,
      base_url: model.baseUrl,
      api_key: "not-needed",
    };
  }

  const settings = await getSettings();
  const apiKey = settings.openRouterApiKey;

  if (!apiKey) {
    throw new Error(
      "OpenRouter API Key is not set. Please configure it in the application settings.",
    );
  }

  return {
    model_id: model.id,
    base_url: 'https://openrouter.ai/api/v1',
    api_key: apiKey,
  };
}

function cleanupStream(streamId: string, controller: AbortController): void {
    // Only remove the entry if it still matches the controller we registered.
    // A later stream started with the same streamId (unlikely — UUIDs — but cheap to guard)
    // should not have its entry removed by a prior stream's finally block.
    const current = activeStreams.get(streamId);
    if (current === controller) {
        activeStreams.delete(streamId);
    }
}

export async function* stream(
    streamId: string,
    messages: Message[],
    model: Model,
): AsyncGenerator<string, void, unknown> {
    const controller = new AbortController();
    activeStreams.set(streamId, controller);
    const signal = controller.signal;

    try {
        const modelConfig = await createModelConfig(model);

        const agent = new Agent({
            model: modelConfig,
            system_prompt: 'You are a helpful assistant.'
        });

        for await (const chunk of agent.stream(messages, signal)) {
            yield chunk;
        }
    } finally {
        cleanupStream(streamId, controller);
    }
}

export function cancel(streamId: string): void {
    const controller = activeStreams.get(streamId);
    if (!controller) {
        // No-op: streamId does not exist (already ended, already cancelled, or never started).
        return;
    }
    console.log(`Aborting agent stream ${streamId} via IPC...`);
    controller.abort();
    activeStreams.delete(streamId);
}

export async function validateApiKey(apiKey: string): Promise<{ success: boolean; error?: string }> {
    if (!apiKey || typeof apiKey !== 'string') {
        return {
            success: false,
            error: 'API Key is missing or invalid.'
        };
    }
    try {
        const client = new OpenRouter({ apiKey });
        await client.credits.getCredits();
        console.log('✅ OpenRouter API Key validated successfully.');
        return { success: true };
    } catch (error: any) {
        console.error('OpenRouter API Key validation failed:', error.message);
        return {
            success: false,
            error: 'Invalid API Key. Please check the key and your network connection.'
        };
    }
}

export async function getModels(): Promise<OpenRouterModel[]> {
    try {
        const settings = await getSettings();
        const apiKey = settings.openRouterApiKey;

        if (!apiKey) {
            throw new Error('OpenRouter API Key is not set. Please configure it in the application settings.');
        }

        const client = new OpenRouter({ apiKey });
        const response = await client.models.list();

        console.log(`✅ Fetched ${response.data.length} models from OpenRouter`);

        return response.data.map((m): OpenRouterModel => ({
            id: m.id,
            name: m.name,
            contextLength: m.contextLength ?? DEFAULT_CONTEXT_LENGTH,
            source: 'openrouter',
        }));
    } catch (error: any) {
        console.error('❌ Error fetching models from OpenRouter:', error.message);
        throw new Error(`Failed to fetch models: ${error.message}`);
    }
}
