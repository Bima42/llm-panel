import { LexicalComposer } from '@lexical/react/LexicalComposer';
import editorTheme from './themes/editor';
import EditorPlugins from './plugins/plugins';
import nodes from './nodes';
import { SharedHistoryContent } from '@/editor/providers/shared-history-content';
import { $createParagraphNode, $createTextNode, $getRoot, LexicalEditor } from 'lexical';
import { ChatEditorProvider } from '@/editor/providers/chat-editor-provider';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { BaseChat } from '@/types/TChat';
import { $createFolderContentNode } from './nodes/folder-node';
import { $createMessageBadgeNode } from './nodes/message-badge-node';
import { MessageMetadata, MessageRole } from '@/types/TMessage';
import { $createSlashCommandOutputNode } from './nodes/slash-command-output-node';

/**
 * Hydrates a Lexical editor instance by transforming a linear chat text and associated metadata
 * into a structured node tree.
 *
 * Handles three types of content:
 * 1. Plain text (converted to ParagraphNodes).
 * 2. Messages (converted to MessageBadgeNodes).
 * 3. Slash Command Outputs (Files, Trees, Diffs), which are either standalone or nested within Folders.
 *
 * The function iterates through sorted metadata ranges, slicing the raw text to fill gaps,
 * and reconstructing the hierarchy for nested folder content.
 */
function initializeEditorState(editor: LexicalEditor, chat: BaseChat) {
    editor.update(() => {
        const root = $getRoot();
        root.clear();

        const text = chat.text;
        const folders = chat.slash_command_output_sections.filter((s) => s.type === 'folder');
        const outputSections = chat.slash_command_output_sections.filter((s) => s.type !== 'folder');

        const folderContentMap = new Map<string, SlashCommandOutputSection[]>();
        folders.forEach((folder) => {
            const contained = outputSections.filter(
                (s) => s.range.start >= folder.range.start && s.range.end <= folder.range.end
            );
            folderContentMap.set(`${folder.range.start}-${folder.range.end}`, contained);
        });

        const standaloneSections = outputSections.filter(
            (s) => !folders.some((folder) => s.range.start >= folder.range.start && s.range.end <= folder.range.end)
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
                containedSections: folderContentMap.get(`${s.range.start}-${s.range.end}`) || []
            })),
            ...standaloneSections.map((s) => ({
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

            // Prevent trailing empty lines from creating unnecessary paragraphs
            if (lines.length > 0 && lines[lines.length - 1] === '') {
                lines.pop();
            }

            lines.forEach((line) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line || ''));
                root.append(p);
            });
        };

        const createOutputNodeFromSection = (section: SlashCommandOutputSection, content: string) => {
            let metadata = '';
            if (section.type === 'file') {
                metadata = section.metadata?.filePath as string;
            } else if (section.type === 'tree') {
                metadata = section.metadata?.rootPath as string;
            } else {
                metadata = (section.metadata as any)?.value || JSON.stringify(section.metadata);
            }

            // ✅ RÉSOLUTION DU CONFLIT : On garde la version avec le paramètre icon
            const node = $createSlashCommandOutputNode(
                section.type, 
                metadata, 
                section.metadata?.extension as string,
                true,
                section.icon  // ⭐ 5ème paramètre : restaure l'icône depuis la DB
            );

            // Content includes wrapper lines (```type metadata ... ```) as the range covers the whole block
            const lines = content.split('\n');
            lines.forEach((line) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line || ''));
                node.append(p);
            });

            return node;
        };

        allMetadata.forEach((item) => {
            // Fill gap between last item and current item with plain text
            if (item.start > lastIndex) {
                let textSlice = text.substring(lastIndex, item.start);

                // Strip leading newline if following a previous block to avoid double spacing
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
                const containedSections = item.containedSections;

                const folderNode = $createFolderContentNode(
                    folderSection.metadata?.folderPath as string,
                    folderSection.label
                );

                containedSections.forEach((childSection: SlashCommandOutputSection) => {
                    const fullContent = text.substring(childSection.range.start, childSection.range.end);
                    const childNode = createOutputNodeFromSection(childSection, fullContent);
                    folderNode.append(childNode);
                });

                root.append(folderNode);
                lastIndex = item.end;
            } else if (item.kind === 'section') {
                const section = item.data;
                const fullContent = text.substring(section.range.start, section.range.end);
                const node = createOutputNodeFromSection(section, fullContent);
                root.append(node);
                lastIndex = section.range.end;
            }
        });

        // Append remaining text after the last metadata item
        if (lastIndex < text.length) {
            let remainingText = text.substring(lastIndex);
            if (lastIndex > 0 && remainingText.startsWith('\n')) {
                remainingText = remainingText.substring(1);
            }
            appendTextChunk(remainingText);
        }

        // Ensure the editor doesn't end on a void/decorator node (Lexical requirement)
        const lastChild = root.getLastChild();
        const needsParagraph =
            root.getChildrenSize() === 0 ||
            (lastChild &&
                (lastChild.getType() === 'message-badge' ||
                    lastChild.getType() === 'file-content' ||
                    lastChild.getType() === 'folder-content' ||
                    lastChild.getType() === 'slash-command-output'));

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