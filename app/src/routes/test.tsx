import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Home } from 'lucide-react';
import { useAgentStore } from '@/providers/store-provider';
import { SimpleButton } from '@/components/ui/simple-button';

function TestAgentPageComponent() {
  const [prompt, setPrompt] = useState('');
  const { rawChunks, assistantResponse, isStreaming, sendMessage } =
    useAgentStore((state) => state);

  const handleSend = () => {
    if (prompt.trim() && !isStreaming) {
      sendMessage(prompt);
      setPrompt('');
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-surface text-text-primary">
      {/* --- Header --- */}
      <header className="flex items-center justify-between p-4 border-b border-border-neutral">
        <h1 className="text-2xl font-bold">Agent Test Page</h1>
        <Link to="/">
          <SimpleButton
            icon={Home}
            label="Home"
            className="text-secondary-foreground hover:bg-secondary-hover"
            size="md"
          />
        </Link>
      </header>

      {/* --- Main Content --- */}
      <main className="flex flex-1 flex-col gap-4 overflow-hidden p-4">
        {/* --- Output Panels (Vertically stacked) --- */}
        <div className="flex flex-1 flex-col gap-4 overflow-hidden">
          {/* --- Parsed Output Panel --- */}
          <div className="flex flex-1 flex-col rounded-md border border-border-neutral bg-surface-raised">
            <h2 className="border-b border-border-neutral p-4 text-lg font-semibold">
              Parsed Assistant Response
            </h2>
            <div className="flex-1 overflow-y-auto overflow-x-auto p-4">
              <pre className="text-sm whitespace-pre">
                <code>
                  {assistantResponse ||
                    'No answer events yet. Send a message to start.'}
                </code>
              </pre>
            </div>
          </div>

          {/* --- Raw Output Panel --- */}
          <div className="flex flex-1 flex-col rounded-md border border-border-neutral bg-surface-raised">
            <h2 className="border-b border-border-neutral p-4 text-lg font-semibold">
              Raw Stream Chunks
            </h2>
            <div className="flex-1 overflow-y-auto overflow-x-auto p-4">
              <pre className="text-sm whitespace-pre">
                <code>
                  {rawChunks.length > 0
                    ? rawChunks.join('\n')
                    : 'No raw chunks yet. Send a message to start.'}
                </code>
              </pre>
            </div>
          </div>
        </div>

        {/* --- Input Panel --- */}
        <div className="flex items-center gap-2 rounded-md border border-border-neutral bg-surface-raised p-2">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Type your message..."
            className="flex-1 resize-none bg-transparent p-2 focus:outline-none"
            rows={1}
            disabled={isStreaming}
          />
          <button
            onClick={handleSend}
            disabled={isStreaming || !prompt.trim()}
            className="rounded-md bg-accent-primary px-4 py-2 font-semibold text-text-on-accent hover:bg-accent-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isStreaming ? 'Streaming...' : 'Send'}
          </button>
        </div>
      </main>
    </div>
  );
}

export const Route = createFileRoute('/test')({
  component: TestAgentPageComponent,
});