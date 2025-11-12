import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot } from 'lexical';
import { useEffect } from 'react';

interface OnChangePluginProps {
    onChange: (text: string) => void;
}

export function OnChangePlugin({ onChange }: OnChangePluginProps) {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        return editor.registerUpdateListener(({ editorState }) => {
            editorState.read(() => {
                const root = $getRoot();
                const plainText = root.getTextContent();
                onChange(plainText);
            });
        });
    }, [editor, onChange]);

    return null;
}
