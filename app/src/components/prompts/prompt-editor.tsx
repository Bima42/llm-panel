import { useState, useEffect, useRef } from 'react';
import { Prompt } from '@/types/TPrompt';
import { Trash2 } from 'lucide-react';
import { SimpleButton } from '../ui/simple-button';
import { EditableText } from '../ui/editable-text';
import { ScrollArea } from '../ui/scroll-area';
import { useTokenCount } from '@/hooks/use-token-count';

interface PromptEditorProps {
    prompt: Prompt | null;
    onUpdate: (id: string, updates: Partial<Prompt>) => void;
    onDelete: (prompt: Prompt) => void;
}

export function PromptEditor({ prompt, onUpdate, onDelete }: PromptEditorProps) {
    const [name, setName] = useState('');
    const [content, setContent] = useState('');
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const tokenCount = useTokenCount(content);

    useEffect(() => {
        if (prompt) {
            setName(prompt.name);
            setContent(prompt.content);
        } else {
            setName('');
            setContent('');
        }
    }, [prompt]);

    // Auto-resize textarea based on content
    useEffect(() => {
        const textarea = textareaRef.current;
        if (textarea) {
            // Reset height to auto to get the correct scrollHeight
            textarea.style.height = 'auto';
            // Set height to scrollHeight to fit content
            textarea.style.height = `${textarea.scrollHeight}px`;
        }
    }, [content]);

    // Auto-save logic using a simple useEffect with a timeout
    useEffect(() => {
        if (!prompt || (name === prompt.name && content === prompt.content)) {
            return;
        }
        const handler = setTimeout(() => {
            onUpdate(prompt.id, { name, content });
        }, 500);
        return () => {
            clearTimeout(handler);
        };
    }, [name, content, prompt, onUpdate]);

    if (!prompt) {
        return (
            <main className="flex-1 flex items-center justify-center bg-chat-background">
                <div className="text-center">
                    <p className="text-xs text-muted-foreground">Select a prompt to start editing</p>
                    <p className="text-xs text-muted-foreground">or create a new one from the sidebar.</p>
                </div>
            </main>
        );
    }

    return (
        <main className="flex-1 flex flex-col bg-chat-background">
            <header className="flex items-center justify-between px-3 py-2">
                <EditableText
                    value={name}
                    onChange={setName}
                    placeholder="Untitled Prompt"
                    className="flex-grow text-sm font-medium"
                />
                <div className="flex-shrink-0 flex items-center gap-2 ml-3">
                    <span className="text-xs text-muted-foreground">{tokenCount} tokens</span>
                    <SimpleButton
                        icon={Trash2}
                        onClick={() => onDelete(prompt)}
                        label="Delete prompt"
                        className="group text-secondary-foreground hover:bg-secondary-hover"
                        iconClassName="text-muted-foreground group-hover:text-destructive"
                        size="sm"
                    />
                </div>
            </header>

            <div className="flex-1 min-h-0 overflow-hidden">
                <ScrollArea className="h-full">
                    <div className="px-3 pt-2 pb-4">
                        <textarea
                            ref={textareaRef}
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder="Enter your prompt instructions here..."
                            className="w-full min-h-[200px] resize-none overflow-hidden border-none outline-none focus:ring-0 text-xs leading-5 bg-transparent"
                        />
                    </div>
                </ScrollArea>
            </div>
        </main>
    );
}
