import * as React from 'react';
import { useRef, useCallback, useEffect } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import {
    LexicalEditor,
    $getRoot,
    $getNodeByKey,
    EditorState,
    $createParagraphNode,
    $createTextNode
} from 'lexical';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { $isCollapsibleNode, ChildSection, CollapsibleNodeStatus } from '@/editor/nodes/collapsible-node';
import { getIconComponent } from '@/editor/utils/icon-mapper';

interface NestedFileEditorProps {
    namespace: string;
    content: string;
    onChange: (editorState: EditorState) => void;
    contentEditableRef: React.RefObject<HTMLDivElement | null>;
}

function NestedFileEditor({ namespace, content, onChange, contentEditableRef }: NestedFileEditorProps) {
    const config = {
        namespace,
        nodes: [],
        theme: {},
        onError: (error: Error) => {
            console.error('[NestedFileEditor] Error', error);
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
                        className="nested-editor-content"
                        ref={contentEditableRef}
                    />
                }
                placeholder={null}
                ErrorBoundary={LexicalErrorBoundary}
            />
            <OnChangePlugin onChange={onChange} />
        </LexicalComposer>
    );
}

function resolvePathInSections(
    sections: ChildSection[],
    path: number[]
): { child: ChildSection; absoluteStart: number } | null {
    let currentSections = sections;
    let absoluteOffset = 0;
    let target: ChildSection | null = null;

    for (let depth = 0; depth < path.length; depth++) {
        const idx = path[depth];
        if (idx >= currentSections.length) return null;

        const current = currentSections[idx];

        if (depth < path.length - 1) {
            absoluteOffset += current.start;
            currentSections = current.children;
        } else {
            absoluteOffset += current.start;
            target = current;
        }
    }

    if (!target) return null;
    return { child: target, absoluteStart: absoluteOffset };
}

function applyContentChange(
    rootContent: string,
    sections: ChildSection[],
    path: number[],
    newContent: string
): { content: string; childSections: ChildSection[] } {
    const resolved = resolvePathInSections(sections, path);
    if (!resolved) return { content: rootContent, childSections: sections };

    const { absoluteStart } = resolved;
    const targetSection = resolved.child;
    const oldLength = targetSection.end - targetSection.start;
    const delta = newContent.length - oldLength;

    const updatedContent =
        rootContent.substring(0, absoluteStart) +
        newContent +
        rootContent.substring(absoluteStart + oldLength);

    function patchSections(secs: ChildSection[], currentPath: number[]): ChildSection[] {
        const [head, ...tail] = currentPath;

        return secs.map((sec, i) => {
            if (i < head) {
                return sec;
            }

            if (i === head) {
                if (tail.length === 0) {
                    return { ...sec, end: sec.start + newContent.length };
                }
                const patchedChildren = patchSections(sec.children, tail);
                return { ...sec, end: sec.end + delta, children: patchedChildren };
            }

            return shiftSection(sec, delta);
        });
    }

    const updatedSections = patchSections(sections, path);

    return { content: updatedContent, childSections: updatedSections };
}

function shiftSection(section: ChildSection, delta: number): ChildSection {
    return {
        ...section,
        start: section.start + delta,
        end: section.end + delta,
    };
}

interface CollapsibleNodeComponentProps {
    nodeKey: string;
    icon: string;
    label: string;
    metadata: string;
    content: string;
    collapsed: boolean;
    childSections: ChildSection[];
    status: CollapsibleNodeStatus;
    parentEditor: LexicalEditor;
}

export function CollapsibleNodeComponent({
    nodeKey,
    icon,
    label,
    metadata,
    content,
    collapsed,
    childSections,
    status,
    parentEditor
}: CollapsibleNodeComponentProps) {
    const IconComponent = getIconComponent(icon);
    const isFolder = childSections.length > 0;
    const isActive = status === 'loading' || status === 'streaming';

    const contentRef = useRef<string>(content);
    const contentEditableRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        contentRef.current = content;
    }, [content]);

    const showContent =
        status === 'ready' ? !collapsed :
        status === 'streaming' ? true :
        false;

    const syncToParent = useCallback(() => {
        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if ($isCollapsibleNode(node)) {
                node.setContent(contentRef.current);
            }
        }, { tag: 'nested-sync' });
    }, [parentEditor, nodeKey]);

    const handleToggle = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (isActive) return;

        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if (!$isCollapsibleNode(node)) return;

            const isCurrentlyCollapsed = node.__collapsed;

            if (!isCurrentlyCollapsed && !isFolder) {
                node.setContent(contentRef.current);
            }

            node.setCollapsed(!isCurrentlyCollapsed);
        });
    }, [nodeKey, parentEditor, isFolder, isActive]);

    const handleContentChange = useCallback((editorState: EditorState) => {
        editorState.read(() => {
            const root = $getRoot();
            contentRef.current = root
                .getChildren()
                .map(child => child.getTextContent())
                .join('\n');
        });
    }, []);

    useEffect(() => {
        const el = contentEditableRef.current;
        if (!el) return;
        const handleBlur = () => syncToParent();
        el.addEventListener('blur', handleBlur);
        return () => el.removeEventListener('blur', handleBlur);
    }, [syncToParent]);

    const handleToggleChild = useCallback((path: number[]) => {
        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if (!$isCollapsibleNode(node)) return;
            node.setChildSections(toggleAtPath([...node.__childSections], path));
        });
    }, [parentEditor, nodeKey]);

    const handleChildContentChange = useCallback((path: number[], newContent: string) => {
        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if (!$isCollapsibleNode(node)) return;

            const { content: updatedContent, childSections: updatedSections } =
                applyContentChange(node.__content, node.__childSections, path, newContent);

            node.setContent(updatedContent);
            node.setChildSections(updatedSections);
        }, { tag: 'nested-sync' });
    }, [parentEditor, nodeKey]);

    return (
        <span
            className={`collapsible-inline-node ${showContent ? 'is-expanded' : ''}`}
            contentEditable={false}
        >
            <span
                className="collapsible-inline-header"
                onClick={handleToggle}
                role="button"
                tabIndex={0}
                onKeyDown={(e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggle(e);
                    }
                }}
            >
                {isActive ? (
                    <Loader2
                        size={14}
                        className="chevron-icon animate-spin"
                    />
                ) : (
                    <ChevronRight
                        size={14}
                        className={`chevron-icon ${showContent ? 'rotate-90' : ''}`}
                    />
                )}
                {IconComponent}
                <span className="header-label">{label}: {metadata}</span>
                {status === 'streaming' && childSections.length > 0 && (
                    <span className="streaming-counter">
                        {childSections.length} file{childSections.length !== 1 ? 's' : ''}
                    </span>
                )}
            </span>

            {showContent && (
                <span
                    className="collapsible-inline-content"
                    onClick={(e: React.MouseEvent) => e.stopPropagation()}
                >
                    {isFolder ? (
                        childSections.map((child, i) => (
                            <ChildSectionRenderer
                                key={`${nodeKey}-child-${i}`}
                                child={child}
                                parentContent={content}
                                path={[i]}
                                onToggle={handleToggleChild}
                                onContentChange={handleChildContentChange}
                            />
                        ))
                    ) : (
                        <NestedFileEditor
                            namespace={`CollapsibleEditor-${nodeKey}`}
                            content={content}
                            onChange={handleContentChange}
                            contentEditableRef={contentEditableRef}
                        />
                    )}
                </span>
            )}
        </span>
    );
}

function toggleAtPath(sections: ChildSection[], path: number[]): ChildSection[] {
    const [head, ...tail] = path;
    return sections.map((section, i) => {
        if (i !== head) return section;
        if (tail.length === 0) {
            return { ...section, collapsed: !section.collapsed };
        }
        return { ...section, children: toggleAtPath(section.children, tail) };
    });
}

interface ChildSectionRendererProps {
    child: ChildSection;
    parentContent: string;
    path: number[];
    onToggle: (path: number[]) => void;
    onContentChange: (path: number[], newContent: string) => void;
}

function ChildSectionRenderer({
    child,
    parentContent,
    path,
    onToggle,
    onContentChange
}: ChildSectionRendererProps) {
    const IconComponent = getIconComponent(child.icon);
    const isFolder = child.children.length > 0;

    const childContent = parentContent.substring(child.start, child.end);

    const contentRef = useRef<string>(childContent);
    const contentEditableRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        contentRef.current = childContent;
    }, [childContent]);

    useEffect(() => {
        const el = contentEditableRef.current;
        if (!el || isFolder) return;

        const handleBlur = () => {
            onContentChange(path, contentRef.current);
        };

        el.addEventListener('blur', handleBlur);
        return () => el.removeEventListener('blur', handleBlur);
    }, [isFolder, onContentChange, path]);

    const handleEditorChange = useCallback((editorState: EditorState) => {
        editorState.read(() => {
            const root = $getRoot();
            contentRef.current = root
                .getChildren()
                .map(child => child.getTextContent())
                .join('\n');
        });
    }, []);

    const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle(path);
    };

    return (
        <span className={`collapsible-child-section ${child.collapsed ? '' : 'is-expanded'}`}>
            <span
                className="collapsible-inline-header"
                onClick={handleToggle}
                role="button"
                tabIndex={0}
                onKeyDown={(e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggle(e);
                    }
                }}
            >
                <ChevronRight
                    size={14}
                    className={`chevron-icon ${child.collapsed ? '' : 'rotate-90'}`}
                />
                {IconComponent}
                <span className="header-label">{child.label}: {child.metadata}</span>
            </span>

            {!child.collapsed && (
                <span className="collapsible-inline-content">
                    {isFolder ? (
                        child.children.map((subChild, i) => (
                            <ChildSectionRenderer
                                key={`child-${path.join('-')}-${i}`}
                                child={subChild}
                                parentContent={childContent}
                                path={[...path, i]}
                                onToggle={onToggle}
                                onContentChange={onContentChange}
                            />
                        ))
                    ) : (
                        <NestedFileEditor
                            namespace={`ChildEditor-${path.join('-')}`}
                            content={childContent}
                            onChange={handleEditorChange}
                            contentEditableRef={contentEditableRef}
                        />
                    )}
                </span>
            )}
        </span>
    );
}