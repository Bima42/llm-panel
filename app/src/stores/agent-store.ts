import { createStore } from 'zustand/vanilla';
import { AgentEvent } from '@/agent/types/TEvent';
import { Message } from '@/agent/types/TMessage';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';

export interface AgentStoreState {
    messages: Message[];
    rawChunks: string[];
    assistantResponse: string;
    isStreaming: boolean;
    streamingMessageId: string | null;

    sendMessages: (messages: Message[], model: OpenRouterModel) => void;
    cancelStream: () => void;
    _processStreamChunk: (chunk: string) => void;
    _processStreamError: (error: string) => void;
    _endStream: () => void;
    resetConversation: () => void;
    setStreamingMessageId: (id: string | null) => void;
}

export const agentStore = createStore<AgentStoreState>()((set, get) => ({
    messages: [],
    rawChunks: [],
    assistantResponse: '',
    isStreaming: false,
    streamingMessageId: null,

    setStreamingMessageId: (id) => set({ streamingMessageId: id }),

    _processStreamChunk: (chunk) => {
        set((state) => ({ rawChunks: [...state.rawChunks, chunk] }));
        try {
            const event: AgentEvent = JSON.parse(chunk);
            if (event.type === 'answer' && event.content) {
                set((state) => ({
                    assistantResponse: state.assistantResponse + event.content
                }));
            }
        } catch (e) {
            console.error('Failed to parse stream chunk:', chunk);
        }
    },

    _processStreamError: (errorMsg) => {
        console.error('Received stream error from main process:', errorMsg);
    },

    _endStream: () => {
        set({ isStreaming: false });
    },

    sendMessages: (messages, model) => {
        if (get().isStreaming) return;

        if (!model) {
            console.error('Cannot send messages: No model provided.');
            set({ isStreaming: false });
            return;
        }

        if (!messages || messages.length === 0) {
            console.error('Cannot send messages: Empty conversation.');
            return;
        }

        set({
            isStreaming: true,
            rawChunks: [],
            assistantResponse: '',
            messages
        });

        const cleanupChunk = window.electronAPI.agent.onStreamChunk(get()._processStreamChunk);
        const cleanupError = window.electronAPI.agent.onStreamError(get()._processStreamError);
        const cleanupEnd = window.electronAPI.agent.onStreamEnd(() => {
            cleanupChunk();
            cleanupError();
            cleanupEnd();
            get()._endStream();
        });
        window.electronAPI.agent.stream(messages, model);
    },

    cancelStream: () => {
        window.electronAPI.agent.cancel();
        set({ isStreaming: false });
    },

    resetConversation: () => {
        set({
            messages: [],
            rawChunks: [],
            assistantResponse: '',
            isStreaming: false,
            streamingMessageId: null
        });
    }
}));