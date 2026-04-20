import {
    DecoratorNode,
    NodeKey,
    LexicalNode,
    SerializedLexicalNode,
    Spread,
    LexicalEditor,
    EditorConfig,
    DOMExportOutput,
    DOMConversionMap,
    DOMConversionOutput,
    $applyNodeReplacement
} from 'lexical';
import { ReactNode } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { ImageExtension } from '@/editor/utils/image-utils';

interface ImageNodeComponentProps {
    imageId: string;
    width: number;
    height: number;
}

function ImageNodeComponent({ imageId, width, height }: ImageNodeComponentProps) {
    const { imageBlobUrls, imageLoadErrors } = useChatEditor();
    const blobUrl = imageBlobUrls.get(imageId);
    const hasError = imageLoadErrors.has(imageId);

    const aspectRatio = width > 0 && height > 0 ? `${width} / ${height}` : undefined;
    const computedWidth = width > 0 ? Math.min(width, 240) : undefined;

    if (hasError) {
        return (
            <div
                className={cn(
                    'inline-flex items-center gap-2 rounded border border-dashed',
                    'border-zinc-300 dark:border-zinc-700',
                    'bg-zinc-50 dark:bg-zinc-900',
                    'text-zinc-500 dark:text-zinc-400 text-xs px-3 py-2'
                )}
            >
                <ImageOff size={14} />
                <span>Image not available</span>
            </div>
        );
    }

    if (!blobUrl) {
        return (
            <div
                className={cn(
                    'rounded border border-zinc-200 dark:border-zinc-800',
                    'bg-zinc-100 dark:bg-zinc-900 animate-pulse',
                    'flex items-center justify-center'
                )}
                style={{ aspectRatio, width: computedWidth, maxWidth: '100%' }}
            >
                <Loader2 size={20} className="text-zinc-400 animate-spin" />
            </div>
        );
    }

    return (
        <img
            src={blobUrl}
            className="rounded"
            style={{ maxWidth: '240px', width: computedWidth, height: 'auto' }}
            draggable={false}
            alt=""
        />
    );
}

export type SerializedImageNode = Spread<
    {
        imageId: string;
        extension: ImageExtension;
        width: number;
        height: number;
    },
    SerializedLexicalNode
>;

function $convertImageElement(domNode: HTMLElement): DOMConversionOutput | null {
    const imageId = domNode.getAttribute('data-image-id');
    const extension = domNode.getAttribute('data-extension') as ImageExtension | null;
    const width = parseInt(domNode.getAttribute('data-width') || '0', 10);
    const height = parseInt(domNode.getAttribute('data-height') || '0', 10);

    if (!imageId || !extension) return null;

    const node = $createImageNode(imageId, extension, width, height);
    return { node };
}

export class ImageNode extends DecoratorNode<ReactNode> {
    __imageId: string;
    __extension: ImageExtension;
    __width: number;
    __height: number;

    static getType(): string {
        return 'image';
    }

    static clone(node: ImageNode): ImageNode {
        return new ImageNode(
            node.__imageId,
            node.__extension,
            node.__width,
            node.__height,
            node.__key
        );
    }

    constructor(
        imageId: string,
        extension: ImageExtension,
        width: number,
        height: number,
        key?: NodeKey
    ) {
        super(key);
        this.__imageId = imageId;
        this.__extension = extension;
        this.__width = width;
        this.__height = height;
    }

    isInline(): boolean {
        return false;
    }

    createDOM(_config: EditorConfig): HTMLElement {
        const div = document.createElement('div');
        div.className = 'image-node-container my-2 select-none';
        return div;
    }

    updateDOM(): false {
        return false;
    }

    exportDOM(): DOMExportOutput {
        const span = document.createElement('span');
        span.setAttribute('data-lexical-image', 'true');
        span.setAttribute('data-image-id', this.__imageId);
        span.setAttribute('data-extension', this.__extension);
        span.setAttribute('data-width', String(this.__width));
        span.setAttribute('data-height', String(this.__height));
        span.textContent = '[image]';
        return { element: span };
    }

    static importDOM(): DOMConversionMap | null {
        return {
            span: (domNode: HTMLElement) => {
                if (!domNode.hasAttribute('data-lexical-image')) return null;
                return {
                    conversion: $convertImageElement,
                    priority: 1
                };
            }
        };
    }

    static importJSON(serializedNode: SerializedImageNode): ImageNode {
        return $createImageNode(
            serializedNode.imageId,
            serializedNode.extension,
            serializedNode.width,
            serializedNode.height
        );
    }

    exportJSON(): SerializedImageNode {
        return {
            imageId: this.__imageId,
            extension: this.__extension,
            width: this.__width,
            height: this.__height,
            type: 'image',
            version: 1
        };
    }

    decorate(_editor: LexicalEditor, _config: EditorConfig): ReactNode {
        return (
            <ImageNodeComponent
                imageId={this.__imageId}
                width={this.__width}
                height={this.__height}
            />
        );
    }

    getTextContent(): string {
        return '';
    }
}

export function $createImageNode(
    imageId: string,
    extension: ImageExtension,
    width: number,
    height: number
): ImageNode {
    return $applyNodeReplacement(new ImageNode(imageId, extension, width, height));
}

export function $isImageNode(node: LexicalNode | null | undefined): node is ImageNode {
    return node instanceof ImageNode;
}