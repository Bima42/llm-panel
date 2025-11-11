import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin';
import TabFocusPlugin from './tab-focus-plugin/tab-focus-plugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import { ClickableLinkPlugin } from '@lexical/react/LexicalClickableLinkPlugin';
import { useSharedHistoryContext } from '@/components/editor/providers/shared-history-content';
import SlashCommand from '@/components/editor/plugins/slash-command/slash-command';

export default function EditorPlugins() {
    const { historyState } = useSharedHistoryContext();
    const [editor] = useLexicalComposerContext();
    const isEditable = editor.isEditable();

    return (
        <>
            <RichTextPlugin
                contentEditable={
                    <div className="relative">
                        <ContentEditable
                            id="lexical-editor"
                            autoFocus
                            className="-z-1 z-20 h-screen  p-1 mt-[80px] outline-none border-0 "
                        />
                    </div>
                }
                ErrorBoundary={LexicalErrorBoundary}
            />

            <AutoFocusPlugin defaultSelection={'rootStart'} />
            <CheckListPlugin />
            <ClearEditorPlugin />
            <ClickableLinkPlugin disabled={isEditable} />
            <HistoryPlugin externalHistoryState={historyState} />
            <HorizontalRulePlugin />
            <LinkPlugin />
            <ListPlugin />
            <MarkdownShortcutPlugin />
            <TabFocusPlugin />
            <TabIndentationPlugin maxIndent={7} />
            <TablePlugin />

            {isEditable && <SlashCommand />}
        </>
    );
}
