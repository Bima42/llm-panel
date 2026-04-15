import { useRef, useEffect, useCallback } from 'react';
import { $getNodeByKey, $setSelection, LexicalEditor } from 'lexical';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { cn } from '@/lib/utils';
import { CollapsibleNode, $isCollapsibleNode, ChildSection } from '@/editor/nodes/collapsible/collapsible-node';
import { CodeBlockNode } from '@/editor/nodes/code-block-node';
import { CodeHighlightNode } from '@/editor/nodes/code-highlight-node';
import { buildFolderEditorState, extractFolderEditorState } from '@/editor/nodes/collapsible/collapsible-folder-serialize';
import { useDeferredSync } from '@/editor/nodes/collapsible/collapsible-sync';
import editorTheme from '@/editor/themes/editor';
import SlashCommandPlugin from '@/editor/plugins/slash-command-plugin/slash-command-plugin';
import { CommandsProvider } from '@/commands/commands-provider';
import { MarkdownHighlightPlugin } from '@/editor/plugins/markdown-highlight-plugin/markdown-highlight-plugin';
import { CodeHighlightPlugin } from '@/editor/plugins/markdown-highlight-plugin/code-highlight-plugin';
import { CodeBlockFencePlugin } from '@/editor/plugins/markdown-highlight-plugin/code-block-fence-plugin';

function ClearSelectionOnBlurPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        return editor.registerRootListener((rootElement, prevRootElement) => {
            const handleFocusOut = (e: FocusEvent) => {
                if (!rootElement?.contains(e.relatedTarget as Node)) {
                    editor.update(() => $setSelection(null));
                }
            };

            prevRootElement?.removeEventListener('focusout', handleFocusOut as EventListener);
            rootElement?.addEventListener('focusout', handleFocusOut as EventListener);
        });
    }, [editor]);

    return null;
}

interface FolderEditorInnerProps {
    nodeKey: string;
    parentEditor: LexicalEditor;
    folderEditorRef: React.RefObject<LexicalEditor | null>;
    pendingSyncRef: React.RefObject<ReturnType<typeof setTimeout> | null>;
}

function FolderEditorInner({
    nodeKey,
    parentEditor,
    folderEditorRef,
    pendingSyncRef
}: FolderEditorInnerProps) {
    const [editor] = useLexicalComposerContext();
    const contentEditableRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        folderEditorRef.current = editor;
        return () => {
            folderEditorRef.current = null;
        };
    }, [editor, folderEditorRef]);

    const syncToParent = useCallback(() => {
        const { content, childSections } = extractFolderEditorState(editor);
        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if ($isCollapsibleNode(node)) {
                node.setContent(content);
                node.setChildSections(childSections);
            }
        }, { tag: 'nested-sync' });
    }, [editor, parentEditor, nodeKey]);

    useDeferredSync(contentEditableRef, pendingSyncRef, syncToParent);

    return (
        <>
            <RichTextPlugin
                contentEditable={
                    <ContentEditable
                        className={cn(
                            "outline-none font-mono text-xs leading-relaxed",
                            "text-zinc-700 dark:text-zinc-200",
                            "bg-transparent p-0 m-0"
                        )}
                        ref={contentEditableRef}
                    />
                }
                placeholder={null}
                ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <TabIndentationPlugin />
            <CodeBlockFencePlugin />
            <MarkdownHighlightPlugin />
            <CodeHighlightPlugin />
            <ClearSelectionOnBlurPlugin />
            <CommandsProvider>
                <SlashCommandPlugin />
            </CommandsProvider>
        </>
    );
}

interface CollapsibleFolderEditorProps {
    nodeKey: string;
    content: string;
    childSections: ChildSection[];
    parentEditor: LexicalEditor;
    folderEditorRef: React.RefObject<LexicalEditor | null>;
    pendingSyncRef: React.RefObject<ReturnType<typeof setTimeout> | null>;
}

export function CollapsibleFolderEditor({
    nodeKey,
    content,
    childSections,
    parentEditor,
    folderEditorRef,
    pendingSyncRef
}: CollapsibleFolderEditorProps) {
    const config = {
        namespace: `FolderEditor-${nodeKey}`,
        nodes: [CollapsibleNode, CodeBlockNode, CodeHighlightNode],
        theme: { ...editorTheme, paragraph: `${editorTheme.paragraph} m-0 p-0` },
        onError: (error: Error) => {
            console.error('[CollapsibleFolderEditor]', error);
        },
        editorState: () => buildFolderEditorState(content, childSections)
    };

    return (
        <LexicalComposer initialConfig={config}>
            <FolderEditorInner
                nodeKey={nodeKey}
                parentEditor={parentEditor}
                folderEditorRef={folderEditorRef}
                pendingSyncRef={pendingSyncRef}
            />
        </LexicalComposer>
    );
}