import { ipcMain, ipcRenderer } from 'electron';
import { Agent } from './agent';
import { ModelConfig } from './types/TModel';
import { Message } from './types/TMessage';
import type { database as DatabaseInstance } from '../db/database';
import { OpenRouter } from '@openrouter/sdk';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';

export const agentApiContract = {
  stream: 'agent:stream:start',
  validateApiKey: 'agent:validateApiKey',
  getModels: 'agent:getModels',
} as const;

export const AGENT_STREAM_EVENTS = {
  CHUNK: 'agent:stream:chunk',
  ERROR: 'agent:stream:error',
  END: 'agent:stream:end',
};

type AgentStreamChunkCallback = (chunk: string) => void;
type AgentStreamErrorCallback = (error: string) => void;
type AgentStreamEndCallback = () => void;

export interface AgentPreloadAPI {
  stream: (messages: Message[], model: OpenRouterModel) => void;
  onStreamChunk: (callback: AgentStreamChunkCallback) => () => void;
  onStreamError: (callback: AgentStreamErrorCallback) => () => void;
  onStreamEnd: (callback: AgentStreamEndCallback) => () => void;
  validateApiKey: (
    apiKey: string
  ) => Promise<{ success: boolean; error?: string }>;
  getModels: () => Promise<OpenRouterModel[]>;
}

// ============================================================================
// MAIN PROCESS LOGIC (Back-end)
// ============================================================================

class AgentIPC {
  public registerIPC(database: typeof DatabaseInstance): void {
    const createModelConfig = async (
      model: OpenRouterModel
    ): Promise<ModelConfig> => {
      const settings = await database.getSettings();
      const apiKey = settings.openRouterApiKey;

      if (!apiKey) {
        throw new Error(
          'OpenRouter API Key is not set. Please configure it in the application settings.'
        );
      }
      return new ModelConfig({
        model_id: model.id,
        input_price_per_m: parseFloat(model.pricing.prompt) * 1_000_000,
        output_price_per_m: parseFloat(model.pricing.completion) * 1_000_000,
        api_key: apiKey,
        base_url: 'https://openrouter.ai/api/v1',
      });
    };

    // IPC handler for streaming
    ipcMain.handle(
      agentApiContract.stream,
      async (event, messages: Message[], model: OpenRouterModel) => {
        try {
          const modelConfig = await createModelConfig(model);
          const agent = new Agent({
            model: modelConfig,
            system_prompt: 'You are a helpful assistant.',
          });

          for await (const chunk of agent.stream(messages)) {
            event.sender.send(AGENT_STREAM_EVENTS.CHUNK, chunk);
          }
        } catch (error: any) {
          console.error('Error during agent stream in main process:', error);
          const errorMessage =
            error.message || 'An unknown error occurred in the agent.';
          event.sender.send(AGENT_STREAM_EVENTS.ERROR, errorMessage);
        } finally {
          event.sender.send(AGENT_STREAM_EVENTS.END);
        }
      }
    );

    // IPC handler for API Key validation
    ipcMain.handle(
      agentApiContract.validateApiKey,
      async (_event, apiKey: string) => {
        if (!apiKey || typeof apiKey !== 'string') {
          return {
            success: false,
            error: 'API Key is missing or invalid.',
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
            error:
              'Invalid API Key. Please check the key and your network connection.',
          };
        }
      }
    );

    ipcMain.handle(
      agentApiContract.getModels,
      async (_event): Promise<OpenRouterModel[]> => {
        try {
          const settings = await database.getSettings();
          const apiKey = settings.openRouterApiKey;

          if (!apiKey) {
            throw new Error(
              'OpenRouter API Key is not set. Please configure it in the application settings.'
            );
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
    );

    console.log('✅ Agent IPC handler registered');
  }

  public createPreloadAPI(): AgentPreloadAPI {
    const createIpcListener = (
      channel: string,
      callback: (...args: any[]) => void
    ) => {
      const handler = (_event: unknown, ...args: any[]) => callback(...args);
      ipcRenderer.on(channel, handler);
      return () => ipcRenderer.removeListener(channel, handler);
    };

    return {
      stream: (messages: Message[], model: OpenRouterModel) =>
        ipcRenderer.invoke(agentApiContract.stream, messages, model),
      onStreamChunk: (callback) =>
        createIpcListener(AGENT_STREAM_EVENTS.CHUNK, callback),
      onStreamError: (callback) =>
        createIpcListener(AGENT_STREAM_EVENTS.ERROR, callback),
      onStreamEnd: (callback) =>
        createIpcListener(AGENT_STREAM_EVENTS.END, callback),
      validateApiKey: (apiKey: string) =>
        ipcRenderer.invoke(agentApiContract.validateApiKey, apiKey),
      getModels: () =>
        ipcRenderer.invoke(agentApiContract.getModels),
    };
  }
}

export const agent = new AgentIPC();