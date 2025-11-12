import { LexicalComposer } from '@lexical/react/LexicalComposer';
import editorTheme from './themes/editor';
import EditorPlugins from './plugins/plugins';
import nodes from './nodes';
import { SharedHistoryContent } from '@/components/editor/providers/shared-history-content';
import { $getRoot, $createParagraphNode, $createTextNode } from 'lexical';
import { MessageMetadata } from '@/types/TMessage';
import { MessageProvider } from '@/components/editor/providers/message-context';

interface EditorProps {
    content: string;
    messages?: MessageMetadata[];
    onChange?: (text: string) => void;
}

export default function Editor({ content, messages = [], onChange }: EditorProps) {
    const initialConfig = {
        namespace: 'Voltaire Editor',
        theme: editorTheme,
        nodes: [...nodes],
        onError: (error: Error) => {
            throw error;
        },
        editorState: () => {
            const root = $getRoot();
            const paragraph = $createParagraphNode();

            if (content) {
                paragraph.append($createTextNode(content));
            }

            root.append(paragraph);
        }
    };

    return (
        <LexicalComposer initialConfig={initialConfig}>
            <MessageProvider messages={messages}>
                <SharedHistoryContent>
                    <EditorPlugins onChange={onChange} />
                </SharedHistoryContent>
            </MessageProvider>
        </LexicalComposer>
    );
}
