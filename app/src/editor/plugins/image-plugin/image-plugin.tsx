import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    $getSelection,
    $isParagraphNode,
    $isRangeSelection,
    COMMAND_PRIORITY_HIGH,
    COMMAND_PRIORITY_LOW,
    DRAGOVER_COMMAND,
    DROP_COMMAND,
    KEY_BACKSPACE_COMMAND,
    LexicalEditor,
    PASTE_COMMAND
} from 'lexical';
import { $insertNodeToNearestRoot } from '@lexical/utils';
import { ImageExtension } from '@/editor/utils/image-utils';
import { $createImageNode, $isImageNode, ImageNode } from '@/editor/nodes/image-node';
import { $wrapNodeParagraph } from '@/editor/utils/wrap-node-paragraph';
import { loadImageDimensions, mimeToExtension } from '@/editor/utils/image-utils';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';

async function handleImageInsertion(
    blob: Blob,
    editor: LexicalEditor,
    addImageToCache: (uuid: string, blob: Blob, extension: string) => string
): Promise<void> {
    const extension = mimeToExtension(blob.type);
    if (!extension) {
        console.warn(`Unsupported image format: ${blob.type}`);
        return;
    }

    let dimensions: { width: number; height: number };
    try {
        dimensions = await loadImageDimensions(blob);
    } catch (err) {
        console.error('Failed to read image dimensions', err);
        return;
    }

    const uuid = crypto.randomUUID();

    try {
        const buffer = new Uint8Array(await blob.arrayBuffer());
        await window.electronAPI.images.save(uuid, extension, buffer);
    } catch (err) {
        console.error('Failed to save image to disk', err);
        return;
    }

    addImageToCache(uuid, blob, extension);

    editor.update(() => {
        const imageNode = $createImageNode(uuid, extension as ImageExtension, dimensions.width, dimensions.height);
        $insertNodeToNearestRoot(imageNode);
    });
}

export default function ImagePlugin() {
    const [editor] = useLexicalComposerContext();
    const { addImageToCache } = useChatEditor();

    useEffect(() => {
        const removeTransform = editor.registerNodeTransform(ImageNode, $wrapNodeParagraph);

        const removePaste = editor.registerCommand<ClipboardEvent>(
            PASTE_COMMAND,
            (event) => {
                if (!event || !('clipboardData' in event) || !event.clipboardData) return false;

                const items = Array.from(event.clipboardData.items);
                const imageItems = items.filter(
                    (item) => item.kind === 'file' && item.type.startsWith('image/')
                );
                if (imageItems.length === 0) return false;

                event.preventDefault();
                imageItems.forEach((item) => {
                    const blob = item.getAsFile();
                    if (blob) handleImageInsertion(blob, editor, addImageToCache);
                });
                return true;
            },
            COMMAND_PRIORITY_HIGH
        );

        const removeDragover = editor.registerCommand<DragEvent>(
            DRAGOVER_COMMAND,
            (event) => {
                if (event.dataTransfer?.types.includes('Files')) {
                    event.preventDefault();
                    return true;
                }
                return false;
            },
            COMMAND_PRIORITY_LOW
        );

        const removeDrop = editor.registerCommand<DragEvent>(
            DROP_COMMAND,
            (event) => {
                const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
                    f.type.startsWith('image/')
                );
                if (files.length === 0) return false;

                event.preventDefault();
                files.forEach((file) => handleImageInsertion(file, editor, addImageToCache));
                return true;
            },
            COMMAND_PRIORITY_HIGH
        );

        const removeBackspace = editor.registerCommand(
            KEY_BACKSPACE_COMMAND,
            () => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
                if (selection.anchor.offset !== 0) return false;

                const paragraph = selection.anchor.getNode().getTopLevelElement();
                if (!$isParagraphNode(paragraph)) return false;

                const previous = paragraph.getPreviousSibling();
                if (!$isImageNode(previous)) return false;

                const isEmpty = paragraph.getTextContent() === '';
                if (isEmpty) {
                    const beforeImage = previous.getPreviousSibling();
                    paragraph.remove();
                    previous.remove();
                    if (beforeImage) beforeImage.selectEnd();
                } else {
                    previous.remove();
                }
                return true;
            },
            COMMAND_PRIORITY_HIGH
        );

        return () => {
            removeTransform();
            removePaste();
            removeDragover();
            removeDrop();
            removeBackspace();
        };
    }, [editor, addImageToCache]);

    return null;
}