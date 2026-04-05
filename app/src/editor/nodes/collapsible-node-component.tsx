import * as React from 'react';
import { useRef, useCallback, useEffect } from 'react';
import { ChevronRight } from 'lucide-react';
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
import { $isCollapsibleNode, ChildSection } from '@/editor/nodes/collapsible-node';
import { getIconComponent } from '@/editor/utils/icon-mapper';

// ── NestedFileEditor ──────────────────────────────────────────────────────────

interface NestedFileEditorProps {
    /** Unique namespace for the nested Lexical instance (must be stable). */
    namespace: string;
    /** Raw fenced markdown content to initialize the editor with. */
    content: string;
    /** Called on every keystroke — updates a ref (no re-render). */
    onChange: (editorState: EditorState) => void;
    /** Ref forwarded to the ContentEditable DOM node (used for blur detection). */
    contentEditableRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * A minimal nested Lexical editor for fenced markdown content.
 *
 * Used by both the top-level file mode and the folder's child file renderer.
 * Content is split into ParagraphNodes (one per line) on init.
 * Changes are tracked via a ref (no re-renders on keystroke).
 * Sync to the parent node happens on blur only.
 */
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

// ── Offset update helpers ─────────────────────────────────────────────────────

/**
 * Walks a path into a ChildSection tree and returns the target child plus its
 * cumulative absolute start offset within the root content string.
 *
 * Returns null if the path is invalid.
 */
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
            // Not the target yet — accumulate the parent's absolute start
            absoluteOffset += current.start;
            currentSections = current.children;
        } else {
            // Target found
            absoluteOffset += current.start;
            target = current;
        }
    }

    if (!target) return null;
    return { child: target, absoluteStart: absoluteOffset };
}

/**
 * Immutably updates the ChildSection tree and the parent content string when
 * the file at `path` has been edited with `newContent`.
 *
 * Algorithm:
 * 1. Locate the target child via path (computing its absolute offset).
 * 2. Replace the corresponding substring in `rootContent`.
 * 3. Propagate the size delta to all siblings after the target and their parent.
 *
 * Child-level relative offsets are NOT affected by the delta because they are
 * relative to their own parent's content — only the parent's *end* changes.
 */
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

    // Replace the substring in the root content
    const updatedContent =
        rootContent.substring(0, absoluteStart) +
        newContent +
        rootContent.substring(absoluteStart + oldLength);

    // Recursively update sections: adjust the target's end and sibling offsets
    function patchSections(secs: ChildSection[], currentPath: number[]): ChildSection[] {
        const [head, ...tail] = currentPath;

        return secs.map((sec, i) => {
            if (i < head) {
                // Before the target branch — unchanged
                return sec;
            }

            if (i === head) {
                if (tail.length === 0) {
                    // This IS the target — update its end only
                    return { ...sec, end: sec.start + newContent.length };
                }
                // This is an ancestor — recurse into children, then extend own end
                const patchedChildren = patchSections(sec.children, tail);
                return { ...sec, end: sec.end + delta, children: patchedChildren };
            }

            // i > head: sibling after the target — shift both start and end
            return shiftSection(sec, delta);
        });
    }

    const updatedSections = patchSections(sections, path);

    return { content: updatedContent, childSections: updatedSections };
}

/**
 * Shifts a ChildSection and all of its descendants' absolute-equivalent offsets
 * by `delta`. Since children use relative offsets, only the top-level start/end
 * of this section need to change — the children remain correct relative to their
 * (now shifted) parent.
 */
function shiftSection(section: ChildSection, delta: number): ChildSection {
    return {
        ...section,
        start: section.start + delta,
        end: section.end + delta,
        // Children keep their relative offsets intact — no recursion needed
    };
}

// ── Main component ────────────────────────────────────────────────────────────

interface CollapsibleNodeComponentProps {
    nodeKey: string;
    icon: string;
    label: string;
    metadata: string;
    content: string;
    collapsed: boolean;
    childSections: ChildSection[];
    parentEditor: LexicalEditor;
}

/**
 * React component for rendering a CollapsibleNode (inline DecoratorNode).
 *
 * Two rendering modes:
 * - File mode   (childSections.length === 0): nested Lexical editor for editable content
 * - Folder mode (childSections.length > 0):   recursive ChildSectionRenderer for children
 *
 * Sync strategy — blur-only:
 * - Content changes update a local ref only (zero cursor jumps during typing)
 * - On blur: immediate sync to parent node via parentEditor.update()
 * - Before collapsing: force-flush current content (safety net)
 */
export function CollapsibleNodeComponent({
    nodeKey,
    icon,
    label,
    metadata,
    content,
    collapsed,
    childSections,
    parentEditor
}: CollapsibleNodeComponentProps) {
    const IconComponent = getIconComponent(icon);
    const isFolder = childSections.length > 0;

    // Track current content without triggering re-renders
    const contentRef = useRef<string>(content);

    // Ref to the nested editor's ContentEditable for blur detection (file mode)
    const contentEditableRef = useRef<HTMLDivElement | null>(null);

    // ── Sync content to parent node ──────────────────────────────────────────

    const syncToParent = useCallback(() => {
        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if ($isCollapsibleNode(node)) {
                node.setContent(contentRef.current);
            }
        }, { tag: 'nested-sync' });
    }, [parentEditor, nodeKey]);

    // ── Toggle collapsed state ───────────────────────────────────────────────

    const handleToggle = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();

        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if (!$isCollapsibleNode(node)) return;

            const isCurrentlyCollapsed = node.__collapsed;

            // Flush content before collapsing (safety net for file nodes)
            if (!isCurrentlyCollapsed && !isFolder) {
                node.setContent(contentRef.current);
            }

            node.setCollapsed(!isCurrentlyCollapsed);
        });
    }, [nodeKey, parentEditor, isFolder]);

    // ── Track nested editor content changes (file mode) ──────────────────────

    const handleContentChange = useCallback((editorState: EditorState) => {
        editorState.read(() => {
            const root = $getRoot();
            contentRef.current = root
                .getChildren()
                .map(child => child.getTextContent())
                .join('\n');
        });
    }, []);

    // ── Attach blur listener to sync file content (file mode) ────────────────

    useEffect(() => {
        const el = contentEditableRef.current;
        if (!el) return;
        const handleBlur = () => syncToParent();
        el.addEventListener('blur', handleBlur);
        return () => el.removeEventListener('blur', handleBlur);
    }, [syncToParent]);

    // ── Toggle a child section's collapsed state (folder mode) ───────────────

    const handleToggleChild = useCallback((path: number[]) => {
        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if (!$isCollapsibleNode(node)) return;
            node.setChildSections(toggleAtPath([...node.__childSections], path));
        });
    }, [parentEditor, nodeKey]);

    // ── Handle a child file's content change (folder mode) ───────────────────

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

    // ── Render ───────────────────────────────────────────────────────────────

    return (
        <span
            className={`collapsible-inline-node ${collapsed ? '' : 'is-expanded'}`}
            contentEditable={false}
        >
            {/* Header — always visible, click/keyboard to toggle */}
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
                    className={`chevron-icon ${collapsed ? '' : 'rotate-90'}`}
                />
                {IconComponent}
                <span className="header-label">{label}: {metadata}</span>
            </span>

            {/* Content — only visible when expanded */}
            {!collapsed && (
                <span
                    className="collapsible-inline-content"
                    onClick={(e: React.MouseEvent) => e.stopPropagation()}
                >
                    {isFolder ? (
                        // Folder mode: each child section rendered recursively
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
                        // File mode: nested Lexical editor for the fenced content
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

// ── Helper: toggle at path ────────────────────────────────────────────────────

/**
 * Immutably toggles the collapsed state of a ChildSection at the given path.
 * Path [0, 1] → first section's second child.
 */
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

// ── ChildSectionRenderer ──────────────────────────────────────────────────────

interface ChildSectionRendererProps {
    child: ChildSection;
    parentContent: string;
    path: number[];
    onToggle: (path: number[]) => void;
    /** Called on blur when a file child's content has changed. */
    onContentChange: (path: number[], newContent: string) => void;
}

/**
 * Renders a single child section within a folder CollapsibleNode.
 *
 * Content is extracted as: parentContent.substring(child.start, child.end)
 * For sub-folders, children's offsets are relative to the extracted childContent.
 *
 * File children display the fenced markdown in an editable nested Lexical editor.
 * Folder children recursively render their own children.
 *
 * Sync strategy (file children): same blur-only approach as the top-level node.
 * On blur, onContentChange is called with the updated text so the parent node
 * can rewrite its __content and recalculate all sibling offsets.
 */
function ChildSectionRenderer({
    child,
    parentContent,
    path,
    onToggle,
    onContentChange
}: ChildSectionRendererProps) {
    const IconComponent = getIconComponent(child.icon);
    const isFolder = child.children.length > 0;

    // Extract this child's portion of the parent's content
    const childContent = parentContent.substring(child.start, child.end);

    // Track edited content in a ref (no re-renders during typing)
    const contentRef = useRef<string>(childContent);

    // Ref to the ContentEditable for blur detection (file children only)
    const contentEditableRef = useRef<HTMLDivElement | null>(null);

    // Keep the ref in sync when the child's content changes externally
    // (e.g. after a sibling edit propagates a new parentContent down)
    useEffect(() => {
        contentRef.current = childContent;
    }, [childContent]);

    // ── Sync on blur (file children) ─────────────────────────────────────────

    useEffect(() => {
        const el = contentEditableRef.current;
        if (!el || isFolder) return;

        const handleBlur = () => {
            onContentChange(path, contentRef.current);
        };

        el.addEventListener('blur', handleBlur);
        return () => el.removeEventListener('blur', handleBlur);
    }, [isFolder, onContentChange, path]);

    // ── Track content changes in the nested editor ────────────────────────────

    const handleEditorChange = useCallback((editorState: EditorState) => {
        editorState.read(() => {
            const root = $getRoot();
            contentRef.current = root
                .getChildren()
                .map(child => child.getTextContent())
                .join('\n');
        });
    }, []);

    // ── Toggle  ───────────────────────────────────────────────────────────────

    const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle(path);
    };

    return (
        <span className={`collapsible-child-section ${child.collapsed ? '' : 'is-expanded'}`}>
            {/* Child header */}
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

            {/* Child content — only when expanded */}
            {!child.collapsed && (
                <span className="collapsible-inline-content">
                    {isFolder ? (
                        // Sub-folder: recurse with childContent as the new parentContent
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
                        // File child: editable nested Lexical editor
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