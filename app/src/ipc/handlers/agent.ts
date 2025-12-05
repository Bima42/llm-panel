import { OpenRouter } from '@openrouter/sdk';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';
import { getSettings } from './database';
import { Agent } from '../../agent/agent';
import { ModelConfig } from '../../agent/types/TModel';
import { Message } from '../../agent/types/TMessage';

export interface AgentEvents {
    onStreamChunk: (callback: (chunk: string) => void) => () => void;
    onStreamError: (callback: (error: string) => void) => () => void;
    onStreamEnd: (callback: () => void) => () => void;
}

let currentAbortController: AbortController | null = null;

/**
 * Helper to create model configuration from settings
 */
async function createModelConfig(model: OpenRouterModel): Promise<ModelConfig> {
    const settings = await getSettings();
    const apiKey = settings.openRouterApiKey;

    if (!apiKey) {
        throw new Error('OpenRouter API Key is not set. Please configure it in the application settings.');
    }

    return new ModelConfig({
        model_id: model.id,
        input_price_per_m: parseFloat(model.pricing.prompt) * 1_000_000,
        output_price_per_m: parseFloat(model.pricing.completion) * 1_000_000,
        api_key: apiKey,
        base_url: 'https://openrouter.ai/api/v1'
    });
}

/**
 * Handles the streaming chat request using an AsyncGenerator.
 */
export async function* stream(messages: Message[], model: OpenRouterModel): AsyncGenerator<string, void, unknown> {
    if (currentAbortController) {
        currentAbortController.abort();
    }

    currentAbortController = new AbortController();
    const signal = currentAbortController.signal;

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
        if (currentAbortController && currentAbortController.signal === signal) {
            currentAbortController = null;
        }
    }
}

/**
 * Cancels the current streaming request.
 */
export function cancel(): void {
    if (currentAbortController) {
        console.log('Aborting current agent stream via IPC...');
        currentAbortController.abort();
        currentAbortController = null;
    }
}

/**
 * Validates the provided API Key against OpenRouter.
 */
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

/**
 * Fetches available models from OpenRouter using the stored API Key.
 */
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

        return response.data;
    } catch (error: any) {
        console.error('❌ Error fetching models from OpenRouter:', error.message);
        throw new Error(`Failed to fetch models: ${error.message}`);
    }
}
