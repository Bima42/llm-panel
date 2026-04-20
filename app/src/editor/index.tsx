import { LexicalComposer } from '@lexical/react/LexicalComposer';
import editorTheme from './themes/editor';
import EditorPlugins from './plugins/plugins';
import nodes from './nodes';
import { SharedHistoryContent } from '@/editor/providers/shared-history-content';
import { LexicalEditor } from 'lexical';
import { ChatEditorProvider } from '@/editor/providers/chat-editor-provider';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { BaseChat, ChatImage } from '@/types/TChat';
import { MessageMetadata } from '@/types/TMessage';
import { syncEditorFromDB } from '@/editor/utils/sync-editor-state';

interface EditorProps {
    chat: BaseChat;
    onCollapsibleBlocksChange: (blocks: CollapsibleBlockSection[]) => void;
    onChange: (text: string) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    onImagesChange: (images: ChatImage[]) => void;
}

export default function Editor({
    chat,
    onChange,
    onCollapsibleBlocksChange,
    onMessagesChange,
    onImagesChange
}: EditorProps) {
    const initialConfig = {
        namespace: 'LLM Panel Editor',
        theme: editorTheme,
        nodes: [...nodes],
        onError: (error: Error) => {
            throw error;
        },
        editorState: (editor: LexicalEditor) => syncEditorFromDB(editor, chat)
    };

    return (
        <LexicalComposer initialConfig={initialConfig} key={`${'id' in chat ? chat.id : 'draft'}`}>
            <ChatEditorProvider
                chat={chat}
                onChatUpdate={onChange}
                onCollapsibleBlocksChange={onCollapsibleBlocksChange}
                onMessagesChange={onMessagesChange}
                onImagesChange={onImagesChange}
            >
                <SharedHistoryContent>
                    <EditorPlugins />
                </SharedHistoryContent>
            </ChatEditorProvider>
        </LexicalComposer>
    );
}