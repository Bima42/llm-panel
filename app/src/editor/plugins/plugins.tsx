import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { useSharedHistoryContext } from '@/editor/providers/shared-history-content';
import SlashCommandPlugin from '@/editor/plugins/slash-command-plugin/slash-command-plugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import SyncCollapsibleBlocksPlugin from '@/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin';
import MessageBadgePlugin from '@/editor/plugins/message-badge-plugin/message-badge-plugin';
import StreamingPlugin from '@/editor/plugins/streaming-plugin/streaming-plugin';
import ShortcutsPlugin from '@/editor/plugins/shortcuts-plugin/shortcuts-plugin';
import { MarkdownHighlightPlugin } from '@/editor/plugins/markdown-highlight-plugin/markdown-highlight-plugin';
import { CodeHighlightPlugin } from '@/editor/plugins/markdown-highlight-plugin/code-highlight-plugin';
import { CodeBlockFencePlugin } from '@/editor/plugins/markdown-highlight-plugin/code-block-fence-plugin';
import CollapsibleBlockExitPlugin from '@/editor/plugins/collapsible-block-exit-plugin/collapsible-block-exit-plugin';
import { CommandsProvider } from '@/commands/commands-provider';

function Placeholder() {
    return <div className="pointer-events-none absolute top-1 left-1 text-muted-foreground opacity-50"></div>;
}

export default function EditorPlugins() {
    const { historyState } = useSharedHistoryContext();

    return (
        <>
            <RichTextPlugin
                contentEditable={
                    <div className="relative">
                        <ContentEditable
                            id="lexical-editor"
                            autoFocus
                            className="-z-1 h-screen text-xs font-mono p-1 outline-none border-0"
                        />
                    </div>
                }
                placeholder={<Placeholder />}
                ErrorBoundary={LexicalErrorBoundary}
            />

            {/* Lexical Plugins */}
            <AutoFocusPlugin defaultSelection={'rootEnd'} />
            <ClearEditorPlugin />
            <HistoryPlugin externalHistoryState={historyState} />
            <TabIndentationPlugin />

            {/* Custom Plugins */}
            <CollapsibleBlockExitPlugin />
            <CodeBlockFencePlugin />
            <MarkdownHighlightPlugin />
            <CodeHighlightPlugin />
            <ShortcutsPlugin />
            <MessageBadgePlugin />
            <StreamingPlugin />
            
            <CommandsProvider>
                <SlashCommandPlugin />
            </CommandsProvider>
            
            <SyncCollapsibleBlocksPlugin />
        </>
    );
}