import { OpenRouter } from '@openrouter/sdk';
import { getSettings } from './database';
import { Agent } from '../../agent/agent';
import { ModelConfig, Model, OpenRouterModel, DEFAULT_CONTEXT_LENGTH } from '@/types/TModel';
import { Message } from '../../agent/types/TMessage';

export interface AgentEvents {
    onStreamChunk: (callback: (chunk: string) => void) => () => void;
    onStreamError: (callback: (error: string) => void) => () => void;
    onStreamEnd: (callback: () => void) => () => void;
}

let currentAbortController: AbortController | null = null;

async function createModelConfig(model: Model): Promise<ModelConfig> {
    if (model.source === 'custom') {
        return {
            model_id: model.modelId,
            base_url: model.baseUrl,
            api_key: 'not-needed',
        };
    }

    const settings = await getSettings();
    const apiKey = settings.openRouterApiKey;

    if (!apiKey) {
        throw new Error('OpenRouter API Key is not set. Please configure it in the application settings.');
    }

    return {
        model_id: model.id,
        base_url: 'https://openrouter.ai/api/v1',
        api_key: apiKey,
    };
}

export async function* stream(messages: Message[], model: Model): AsyncGenerator<string, void, unknown> {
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

export function cancel(): void {
    if (currentAbortController) {
        console.log('Aborting current agent stream via IPC...');
        currentAbortController.abort();
        currentAbortController = null;
    }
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
