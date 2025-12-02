import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { useSharedHistoryContext } from '@/components/editor/providers/shared-history-content';
import SlashCommandPlugin from '@/components/editor/plugins/slash-command-plugin/slash-command-plugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import SyncSlashSectionsPlugin from '@/components/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin';
import MessageBadgePlugin from '@/components/editor/plugins/message-badge-plugin/message-badge-plugin';
import StreamingPlugin from '@/components/editor/plugins/streaming-plugin/streaming-plugin';
import ShortcutsPlugin from '@/components/editor/plugins/shortcuts-plugin/shortcuts-plugin';
import { MarkdownHighlightPlugin } from '@/components/editor/plugins/markdown-highlight-plugin/markdown-highlight-plugin';
import { CodeHighlightPlugin } from '@/components/editor/plugins/markdown-highlight-plugin/code-highlight-plugin';
import { CodeBlockFencePlugin } from '@/components/editor/plugins/markdown-highlight-plugin/code-block-fence-plugin';
import FileNodeExitPlugin from '@/components/editor/plugins/file-node-exit-plugin/file-node-exit-plugin';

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
            <SyncSlashSectionsPlugin />
            <ClearEditorPlugin />
            <HistoryPlugin externalHistoryState={historyState} />
            <TabIndentationPlugin />

            {/* Custom Plugins */}
            <FileNodeExitPlugin />
            <CodeBlockFencePlugin />
            <MarkdownHighlightPlugin />
            <CodeHighlightPlugin />
            <ShortcutsPlugin />
            <MessageBadgePlugin />
            <StreamingPlugin />
            <SlashCommandPlugin />
        </>
    );
}
