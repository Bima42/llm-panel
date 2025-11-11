import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { EditorState } from 'lexical';
import { $convertToMarkdownString } from '@lexical/markdown';

import editorTheme from './themes/editor';
import EditorPlugins from './plugins/plugins';
import nodes from './nodes';
import { $convertFromMarkdownString } from '@lexical/markdown';
import { VOLTAIRE_TRANSFORMERS } from '@/components/editor/plugins/markdown-transformers/markdown-transformers';
import { SharedHistoryContent } from '@/components/editor/providers/shared-history-content';

export default function Editor({ content, onChange }: { content: string; onChange?: (markdown: string) => void }) {
    const initialConfig = {
        namespace: 'Voltaire Editor',
        theme: editorTheme,
        nodes: [...nodes],
        onError: (error: Error) => {
            throw error;
        },
        editorState: () => {
            return $convertFromMarkdownString(content, VOLTAIRE_TRANSFORMERS);
        }
    };

    const handleChange = (editorState: EditorState) => {
        if (!onChange) return;

        editorState.read(() => {
            const markdown = $convertToMarkdownString(VOLTAIRE_TRANSFORMERS);
            onChange(markdown);
        });
    };

    return (
        <LexicalComposer initialConfig={initialConfig}>
            <SharedHistoryContent>
                <EditorPlugins />
                {onChange && <OnChangePlugin onChange={handleChange} />}
            </SharedHistoryContent>
        </LexicalComposer>
    );
}
