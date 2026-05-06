import { createStore } from "zustand/vanilla";
import type { AgentEvent } from "@/agent/types/TEvent";
import type { Message } from "@/agent/types/TMessage";
import type { Model } from "@/types/TModel";

export interface StreamState {
    isStreaming: boolean;
    assistantResponse: string;
    streamingMessageId: string | null;
}

export interface AgentStoreState {
    streams: Map<string, StreamState>;
    rawChunks: string[];

    sendMessages: (messages: Message[], model: Model) => string | null;
    cancelStream: (streamId: string) => void;
    getStream: (streamId: string | null) => StreamState | undefined;
    setStreamingMessageId: (streamId: string, id: string | null) => void;
    isAnyDraftStreaming: (
        tabs: Array<{ id: string; chatId: string | null }>,
        tabStreamIds: Map<string, string>,
        excludeTabId?: string,
    ) => boolean;
    _processStreamChunk: (streamId: string, chunk: string) => void;
    _processStreamError: (streamId: string, error: string) => void;
    _endStream: (streamId: string) => void;
    resetConversation: () => void;
}

function makeInitialStreamState(): StreamState {
    return {
        isStreaming: true,
        assistantResponse: '',
        streamingMessageId: null,
    };
}

function updateStream(
    streams: Map<string, StreamState>,
    streamId: string,
    updater: (prev: StreamState) => StreamState,
): Map<string, StreamState> {
    const prev = streams.get(streamId);
    if (!prev) return streams;
    const next = new Map(streams);
    next.set(streamId, updater(prev));
    return next;
}

// IPC listener unsubscribe functions keyed by streamId — stored outside Zustand (not serializable)
const streamCleanups = new Map<string, () => void>();

export const agentStore = createStore<AgentStoreState>()((set, get) => ({
    streams: new Map(),
    rawChunks: [],

    getStream: (streamId) => (streamId ? get().streams.get(streamId) : undefined),

    isAnyDraftStreaming: (tabs, tabStreamIds, excludeTabId) => {
        const { streams } = get();
        return tabs.some((tab) => {
            if (excludeTabId && tab.id === excludeTabId) return false;
            if (tab.chatId !== null) return false;
            const streamId = tabStreamIds.get(tab.id);
            if (!streamId) return false;
            return streams.get(streamId)?.isStreaming === true;
        });
    },

    setStreamingMessageId: (streamId, id) => {
        set((state) => ({
            streams: updateStream(state.streams, streamId, (prev) => ({
                ...prev,
                streamingMessageId: id,
            })),
        }));
    },

    _processStreamChunk: (streamId, chunk) => {
        set((state) => ({ rawChunks: [...state.rawChunks, chunk] }));
        try {
            const event: AgentEvent = JSON.parse(chunk);
            if (event.type === 'answer' && event.content) {
                set((state) => ({
                    streams: updateStream(state.streams, streamId, (prev) => ({
                        ...prev,
                        assistantResponse: prev.assistantResponse + event.content,
                    })),
                }));
            }
        } catch (e) {
            console.error('Failed to parse stream chunk:', chunk);
        }
    },

    _processStreamError: (_streamId, errorMsg) => {
        console.error('Received stream error from main process:', errorMsg);
    },

    _endStream: (streamId) => {
        set((state) => {
            if (!state.streams.has(streamId)) return state;
            const next = new Map(state.streams);
            next.set(streamId, {
                ...next.get(streamId)!,
                isStreaming: false,
            });
            return { streams: next };
        });
    },

    sendMessages: (messages, model) => {
        if (!model) {
            console.error('Cannot send messages: No model provided.');
            return null;
        }

        if (!messages || messages.length === 0) {
            console.error('Cannot send messages: Empty conversation.');
            return null;
        }

        const streamId = crypto.randomUUID();

        set((state) => {
            const next = new Map(state.streams);
            next.set(streamId, makeInitialStreamState());
            return { streams: next, rawChunks: [] };
        });

        const cleanupChunk = window.electronAPI.agent.onStreamChunk(streamId, (chunk) =>
            get()._processStreamChunk(streamId, chunk),
        );
        const cleanupError = window.electronAPI.agent.onStreamError(streamId, (err) =>
            get()._processStreamError(streamId, err),
        );

        let cleanupAll: () => void;

        const cleanupEnd = window.electronAPI.agent.onStreamEnd(streamId, () => {
            cleanupAll();
            get()._endStream(streamId);
        });

        cleanupAll = () => {
            cleanupChunk();
            cleanupError();
            cleanupEnd();
            streamCleanups.delete(streamId);
        };

        streamCleanups.set(streamId, cleanupAll);
        window.electronAPI.agent.stream(streamId, messages, model);

        return streamId;
    },

    cancelStream: (streamId) => {
        const cleanup = streamCleanups.get(streamId);
        if (cleanup) cleanup();

        window.electronAPI.agent.cancel(streamId);
        set((state) => {
            if (!state.streams.has(streamId)) return state;
            const next = new Map(state.streams);
            next.delete(streamId);
            return { streams: next };
        });
    },

    resetConversation: () => {
        set({
            streams: new Map(),
            rawChunks: [],
        });
    },
}));
