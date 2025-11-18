import { useState } from 'react';
import { useAgentStore, useChatStore } from '@/providers/store-provider';
import { Chat as ChatType } from '@/types/TChat';
import { AlertTriangle } from 'lucide-react';

interface ChatInteractionProps {
  currentChat: ChatType;
}

export function ChatInteraction({ currentChat }: ChatInteractionProps) {
  const [prompt, setPrompt] = useState('');

  const { rawChunks, assistantResponse, isStreaming, sendMessage } = useAgentStore((state) => state);
  const { models } = useChatStore((state) => state);

  const handleSend = () => {
    if (!prompt.trim() || isStreaming || !currentChat) {
      return;
    }

    const selectedModelId = currentChat.model;
    if (!selectedModelId) {
      console.error('No model selected in the current chat.');
      return;
    }

    const model = models.find((m) => m.id === selectedModelId);
    if (!model) {
      console.error(`Selected model with ID "${selectedModelId}" not found.`);
      return;
    }

    sendMessage(prompt, model);
    setPrompt('');
  };

  if (!currentChat.model) {
    return (
      <div className="mt-8 border-t border-border pt-6">
        <div className="rounded-md border-l-4 border-yellow-400 bg-yellow-50 p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <AlertTriangle className="h-5 w-5 text-yellow-500" aria-hidden="true" />
            </div>
            <div className="ml-3">
              <p className="text-sm text-yellow-800">
                Please select a model for this chat in the footer to begin the conversation.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 border-t border-border pt-6 space-y-4">
      <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
        ⚡️ Live Interaction
      </h2>
      
      {/* --- Output Panels --- */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-96">
        {/* --- Parsed Output Panel --- */}
        <div className="flex flex-col rounded-md border border-border bg-muted">
          <h3 className="border-b border-border px-4 py-2 text-sm font-semibold">
            Parsed Assistant Response
          </h3>
          <div className="flex-1 overflow-y-auto p-4">
            <pre className="text-xs whitespace-pre-wrap font-mono">
              <code>
                {assistantResponse ||
                  'The assistant response will appear here.'}
              </code>
            </pre>
          </div>
        </div>

        {/* --- Raw Output Panel --- */}
        <div className="flex flex-col rounded-md border border-border bg-muted">
          <h3 className="border-b border-border px-4 py-2 text-sm font-semibold">
            Raw Stream Chunks
          </h3>
          <div className="flex-1 overflow-y-auto p-4">
            <pre className="text-xs whitespace-pre-wrap font-mono">
              <code>
                {rawChunks.length > 0
                  ? rawChunks.join('\n')
                  : 'Raw stream data will appear here.'}
              </code>
            </pre>
          </div>
        </div>
      </div>

      {/* --- Input Panel --- */}
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted p-2">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Type your message to the agent..."
          className="flex-1 resize-none bg-transparent p-2 focus:outline-none text-sm"
          rows={2}
          disabled={isStreaming}
        />
        <button
          onClick={handleSend}
          disabled={isStreaming || !prompt.trim()}
          className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isStreaming ? 'Streaming...' : 'Send'}
        </button>
      </div>
    </div>
  );
}