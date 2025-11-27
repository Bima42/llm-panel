import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { useSharedHistoryContext } from '@/components/editor/providers/shared-history-content';
import SlashCommand from '@/components/editor/plugins/slash-command/slash-command';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import SyncSlashSectionsPlugin from '@/components/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin';
import MessageBadgePlugin from '@/components/editor/plugins/message-badge-plugin/message-badge-plugin';
import SendCommandPlugin from '@/components/editor/plugins/send-command-plugin/send-command-plugin';
import StreamingPlugin from '@/components/editor/plugins/streaming-plugin/streaming-plugin';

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
            <AutoFocusPlugin defaultSelection={'rootEnd'} />
            <MessageBadgePlugin />
            <SyncSlashSectionsPlugin />
            <SendCommandPlugin />
            <StreamingPlugin />
            <ClearEditorPlugin />
            <HistoryPlugin externalHistoryState={historyState} />
            <TabIndentationPlugin />
            <SlashCommand />
        </>
    );
}
