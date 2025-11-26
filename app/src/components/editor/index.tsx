import { LexicalComposer } from '@lexical/react/LexicalComposer';
import editorTheme from './themes/editor';
import EditorPlugins from './plugins/plugins';
import nodes from './nodes';
import { SharedHistoryContent } from '@/components/editor/providers/shared-history-content';
import { $createParagraphNode, $createTextNode, $getRoot, LexicalEditor } from 'lexical';
import { ChatEditorProvider } from '@/components/editor/providers/chat-editor-context';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { BaseChat } from '@/types/TChat';
import { $createFileContentNode } from './nodes/file-node';
import { $createFolderContentNode } from './nodes/folder-node';
import { $createMessageBadgeNode } from './nodes/message-badge-node';
import { MessageMetadata, MessageRole } from '@/types/TMessage';

function initializeEditorState(editor: LexicalEditor, chat: BaseChat) {
    editor.update(() => {
        const root = $getRoot();
        root.clear();

        const text = chat.text;

        // Separate folders from other metadata for special handling
        const folders = chat.slash_command_output_sections.filter((s) => s.type === 'folder');
        const files = chat.slash_command_output_sections.filter((s) => s.type === 'file');

        // Build a map of folder ranges to their contained files
        const folderFileMap = new Map<string, SlashCommandOutputSection[]>();
        folders.forEach((folder) => {
            const containedFiles = files.filter(
                (file) => file.range.start >= folder.range.start && file.range.end <= folder.range.end
            );
            folderFileMap.set(`${folder.range.start}-${folder.range.end}`, containedFiles);
        });

        // Get standalone files (not in any folder)
        const standaloneFiles = files.filter(
            (file) =>
                !folders.some((folder) => file.range.start >= folder.range.start && file.range.end <= folder.range.end)
        );

        const allMetadata = [
            ...chat.messages.map((m) => ({
                kind: 'message' as const,
                start: m.start,
                end: m.start,
                data: m
            })),
            ...folders.map((s) => ({
                kind: 'folder' as const,
                type: s.type,
                start: s.range.start,
                end: s.range.end,
                data: s,
                containedFiles: folderFileMap.get(`${s.range.start}-${s.range.end}`) || []
            })),
            ...standaloneFiles.map((s) => ({
                kind: 'section' as const,
                type: s.type,
                start: s.range.start,
                end: s.range.end,
                data: s
            }))
        ].sort((a, b) => a.start - b.start);

        let lastIndex = 0;

        const appendTextChunk = (chunk: string) => {
            if (!chunk) return;
            const lines = chunk.split('\n');

            if (lines.length > 0 && lines[lines.length - 1] === '') {
                lines.pop();
            }

            lines.forEach((line) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line || ''));
                root.append(p);
            });
        };

        const createFileNodeFromSection = (section: SlashCommandOutputSection, content: string) => {
            const fileNode = $createFileContentNode(section.metadata?.filePath as string, section.label);

            const lines = content.split('\n');
            lines.forEach((line) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line || ''));
                fileNode.append(p);
            });

            return fileNode;
        };

        allMetadata.forEach((item) => {
            // Append text before this metadata item
            if (item.start > lastIndex) {
                let textSlice = text.substring(lastIndex, item.start);

                if (lastIndex > 0 && textSlice.startsWith('\n')) {
                    textSlice = textSlice.substring(1);
                }

                appendTextChunk(textSlice);
            }

            if (item.kind === 'message') {
                const msg = item.data;
                const msgId = `${msg.id.replica_id}-${msg.id.value}`;
                const badgeNode = $createMessageBadgeNode(msg.metadata.role as MessageRole, msgId);
                root.append(badgeNode);
                lastIndex = item.end;
            } else if (item.kind === 'folder') {
                const folderSection = item.data;
                const containedFiles = item.containedFiles;

                const folderNode = $createFolderContentNode(
                    folderSection.metadata?.folderPath as string,
                    folderSection.label
                );

                // Add each file as a child of the folder
                containedFiles.forEach((fileSection: SlashCommandOutputSection) => {
                    const fullContent = text.substring(fileSection.range.start, fileSection.range.end);
                    const fileNode = createFileNodeFromSection(fileSection, fullContent);
                    folderNode.append(fileNode);
                });

                root.append(folderNode);
                lastIndex = item.end;
            } else if (item.kind === 'section') {
                const section = item.data;

                if (section.type === 'file') {
                    const fullContent = text.substring(section.range.start, section.range.end);
                    const fileNode = createFileNodeFromSection(section, fullContent);
                    root.append(fileNode);
                    lastIndex = section.range.end;
                } else {
                    const content = text.substring(section.range.start, section.range.end);
                    appendTextChunk(content);
                    lastIndex = section.range.end;
                }
            }
        });

        // Append remaining text
        if (lastIndex < text.length) {
            let remainingText = text.substring(lastIndex);
            if (lastIndex > 0 && remainingText.startsWith('\n')) {
                remainingText = remainingText.substring(1);
            }
            appendTextChunk(remainingText);
        }

        const lastChild = root.getLastChild();
        const needsParagraph =
            root.getChildrenSize() === 0 ||
            (lastChild &&
                (lastChild.getType() === 'message-badge' ||
                    lastChild.getType() === 'file-content' ||
                    lastChild.getType() === 'folder-content'));

        if (needsParagraph) {
            root.append($createParagraphNode());
        }
    });
}

interface EditorProps {
    chat: BaseChat;
    onSlashCommandSectionsChange: (sections: SlashCommandOutputSection[]) => void;
    onChange: (text: string) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
}

export default function Editor({ chat, onChange, onSlashCommandSectionsChange, onMessagesChange }: EditorProps) {
    const initialConfig = {
        namespace: 'LLM Panel Editor',
        theme: editorTheme,
        nodes: [...nodes],
        onError: (error: Error) => {
            throw error;
        },
        editorState: (editor: LexicalEditor) => initializeEditorState(editor, chat)
    };

    return (
        <LexicalComposer initialConfig={initialConfig} key={`${'id' in chat ? chat.id : 'draft'}`}>
            <ChatEditorProvider
                chat={chat}
                onChatUpdate={onChange}
                onSlashCommandSectionsChange={onSlashCommandSectionsChange}
                onMessagesChange={onMessagesChange}
            >
                <SharedHistoryContent>
                    <EditorPlugins />
                </SharedHistoryContent>
            </ChatEditorProvider>
        </LexicalComposer>
    );
}
