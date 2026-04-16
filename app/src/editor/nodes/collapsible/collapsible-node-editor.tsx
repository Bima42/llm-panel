import {
    $getRoot,
    $createParagraphNode,
    $createTextNode,
    EditorState
} from 'lexical';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { cn } from '@/lib/utils';
import editorTheme from '@/editor/themes/editor';
import { CodeBlockNode } from '@/editor/nodes/code-block-node';
import { CodeHighlightNode } from '@/editor/nodes/code-highlight-node';
import { CodeBlockFencePlugin } from '@/editor/plugins/markdown-highlight-plugin/code-block-fence-plugin';
import { MarkdownHighlightPlugin } from '@/editor/plugins/markdown-highlight-plugin/markdown-highlight-plugin';
import { CodeHighlightPlugin } from '@/editor/plugins/markdown-highlight-plugin/code-highlight-plugin';

interface CollapsibleNodeEditorProps {
    namespace: string;
    content: string;
    onChange: (editorState: EditorState) => void;
    contentEditableRef: React.RefObject<HTMLDivElement | null>;
}

export function CollapsibleNodeEditor({ namespace, content, onChange, contentEditableRef }: CollapsibleNodeEditorProps) {
    const config = {
        namespace,
        nodes: [CodeBlockNode, CodeHighlightNode],
        theme: { ...editorTheme, paragraph: `${editorTheme.paragraph} m-0 p-0` },
        onError: (error: Error) => {
            console.error('[CollapsibleNodeEditor] Error', error);
        },
        editorState: () => {
            const root = $getRoot();
            root.clear();
            content.split('\n').forEach(line => {
                const p = $createParagraphNode();
                p.append($createTextNode(line || ''));
                root.append(p);
            });
        }
    };

    return (
        <LexicalComposer initialConfig={config}>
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
            <OnChangePlugin onChange={onChange} />
            <CodeBlockFencePlugin />
            <MarkdownHighlightPlugin />
            <CodeHighlightPlugin />
        </LexicalComposer>
    );
}