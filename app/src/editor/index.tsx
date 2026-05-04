import { LexicalComposer } from "@lexical/react/LexicalComposer";
import type { LexicalEditor } from "lexical";
import { ChatEditorProvider } from "@/editor/providers/chat-editor-provider";
import { SharedHistoryContent } from "@/editor/providers/shared-history-content";
import { syncEditorFromDB } from "@/editor/utils/sync-editor-state";
import type { BaseChat, ChatImage } from "@/types/TChat";
import type { CollapsibleBlockSection } from "@/types/TCollapsibleBlock";
import type { MessageMetadata } from "@/types/TMessage";
import nodes from "./nodes";
import EditorPlugins from "./plugins/plugins";
import editorTheme from "./themes/editor";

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
  onImagesChange,
}: EditorProps) {
  const initialConfig = {
    namespace: "LLM Panel Editor",
    theme: editorTheme,
    nodes: [...nodes],
    onError: (error: Error) => {
      throw error;
    },
    editorState: (editor: LexicalEditor) => syncEditorFromDB(editor, chat),
  };

  return (
    <LexicalComposer initialConfig={initialConfig} key={`${"id" in chat ? chat.id : "draft"}`}>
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
