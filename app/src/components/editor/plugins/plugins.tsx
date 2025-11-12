import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin';
import TabFocusPlugin from './tab-focus-plugin/tab-focus-plugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { ClickableLinkPlugin } from '@lexical/react/LexicalClickableLinkPlugin';
import { useSharedHistoryContext } from '@/components/editor/providers/shared-history-content';
import SlashCommand from '@/components/editor/plugins/slash-command/slash-command';
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin';
import { OnChangePlugin } from '@/components/editor/plugins/on-change-plugin/on-change-plugin';
import { MessageBadgePlugin } from '@/components/editor/plugins/message-badge-plugin/message-badge-plugin';

export default function EditorPlugins({ onChange }: { onChange?: (text: string) => void }) {
    const { historyState } = useSharedHistoryContext();
    const [editor] = useLexicalComposerContext();
    const isEditable = editor.isEditable();

    return (
        <>
            <PlainTextPlugin
                contentEditable={
                    <div className="relative">
                        <ContentEditable
                            id="lexical-editor"
                            autoFocus
                            className="-z-1 h-screen p-1 outline-none border-0"
                        />
                    </div>
                }
                ErrorBoundary={LexicalErrorBoundary}
            />

            {onChange && <OnChangePlugin onChange={onChange} />}
            <MessageBadgePlugin />
            <AutoFocusPlugin defaultSelection={'rootStart'} />
            <ClearEditorPlugin />
            <ClickableLinkPlugin disabled={isEditable} />
            <HistoryPlugin externalHistoryState={historyState} />
            <HorizontalRulePlugin />
            <TabFocusPlugin />
            <TabIndentationPlugin maxIndent={7} />

            {isEditable && <SlashCommand />}
        </>
    );
}
