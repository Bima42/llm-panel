import * as React from 'react';
import { useRef, useCallback, useEffect, ReactNode } from 'react';
import { LexicalEditor, $getRoot, $getNodeByKey, EditorState } from 'lexical';
import { ChevronRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLexicalNodeSelection } from '@lexical/react/useLexicalNodeSelection';
import { $isCollapsibleNode, ChildSection, CollapsibleNodeStatus } from '@/editor/nodes/collapsible/collapsible-node';
import { CollapsibleNodeEditor } from '@/editor/nodes/collapsible/collapsible-node-editor';
import { CollapsibleFolderEditor } from '@/editor/nodes/collapsible/collapsible-folder-editor';
import { extractFolderEditorState } from '@/editor/nodes/collapsible/collapsible-folder-serialize';
import { applyContentChange, toggleAtPath } from '@/editor/nodes/collapsible/collapsible-streaming-utils';
import { useDeferredSync, useCleanupPendingSync } from '@/editor/nodes/collapsible/collapsible-sync';
import { getIconComponent } from '@/components/ui/icon-mapper';

function CollapsibleWrapper({ isExpanded, isSelected, children }: {
    isExpanded: boolean;
    isSelected: boolean;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                "font-mono text-xs select-all",
                isExpanded
                    ? "block my-1"
                    : "inline-flex items-center align-middle leading-none",
                isSelected && "bg-blue-400/20 dark:bg-blue-500/25 rounded-sm"
            )}
            contentEditable={false}
        >
            {children}
        </span>
    );
}

interface CollapsibleHeaderProps {
    isExpanded: boolean;
    isActive?: boolean;
    icon: ReactNode;
    label: string;
    metadata: string;
    streamingCount?: number;
    onToggle: () => void;
}

function CollapsibleHeader({
    isExpanded,
    isActive = false,
    icon,
    label,
    metadata,
    streamingCount,
    onToggle
}: CollapsibleHeaderProps) {
    const handleClick = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onToggle();
        }
    };

    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 pr-1.5 py-0.5 rounded-sm",
                "cursor-pointer select-none transition-colors duration-150 leading-snug",
                "bg-black/[0.03] hover:bg-black/[0.06]",
                "dark:bg-white/[0.05] dark:hover:bg-white/[0.08]"
            )}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            role="button"
            tabIndex={0}
        >
            {isActive ? (
                <Loader2 size={14} className="shrink-0 text-zinc-500 animate-spin" />
            ) : (
                <ChevronRight
                    size={14}
                    className={cn(
                        "shrink-0 transition-transform duration-200",
                        isExpanded
                            ? "rotate-90 text-zinc-800 dark:text-zinc-200"
                            : "text-zinc-400 dark:text-zinc-500"
                    )}
                />
            )}
            {icon}
            <span className="text-xs text-zinc-600 dark:text-zinc-300 font-medium whitespace-nowrap">
                {label}: {metadata}
            </span>
            {streamingCount !== undefined && (
                <span className="text-[0.65rem] font-normal text-zinc-500 dark:text-zinc-400 ml-0.5">
                    {streamingCount} file{streamingCount !== 1 ? 's' : ''}
                </span>
            )}
        </span>
    );
}

function CollapsibleContent({ children }: { children: ReactNode }) {
    return (
        <span
            className="block mt-0.5"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
        >
            {children}
        </span>
    );
}

function ChildSectionWrapper({ children }: { children: ReactNode }) {
    return <span className="block">{children}</span>;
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

    const [isSelected] = useLexicalNodeSelection(nodeKey);

    const contentRef = useRef<string>(content);
    const contentEditableRef = useRef<HTMLDivElement | null>(null);
    const folderEditorRef = useRef<LexicalEditor | null>(null);
    const pendingSyncRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        contentRef.current = content;
    }, [content]);

    useCleanupPendingSync(pendingSyncRef);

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

    const handleToggle = useCallback(() => {
        if (isActive) return;

        if (pendingSyncRef.current) {
            clearTimeout(pendingSyncRef.current);
            pendingSyncRef.current = null;
        }

        parentEditor.update(() => {
            const node = $getNodeByKey(nodeKey);
            if (!$isCollapsibleNode(node)) return;

            const isCurrentlyCollapsed = node.__collapsed;

            if (!isCurrentlyCollapsed) {
                if (isFolder && folderEditorRef.current) {
                    const extracted = extractFolderEditorState(folderEditorRef.current);
                    node.setContent(extracted.content);
                    node.setChildSections(extracted.childSections);
                } else if (!isFolder) {
                    node.setContent(contentRef.current);
                }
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

    useDeferredSync(contentEditableRef, pendingSyncRef, syncToParent);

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
        <CollapsibleWrapper isExpanded={showContent} isSelected={isSelected}>
            <CollapsibleHeader
                isExpanded={showContent}
                isActive={isActive}
                icon={IconComponent}
                label={label}
                metadata={metadata}
                streamingCount={status === 'streaming' && childSections.length > 0 ? childSections.length : undefined}
                onToggle={handleToggle}
            />
            {showContent && (
                <CollapsibleContent>
                    {isFolder ? (
                        status === 'streaming' ? (
                            childSections.map((child, i) => (
                                <CollapsibleChildSection
                                    key={`${nodeKey}-child-${i}`}
                                    child={child}
                                    parentContent={content}
                                    path={[i]}
                                    onToggle={handleToggleChild}
                                    onContentChange={handleChildContentChange}
                                />
                            ))
                        ) : (
                            <CollapsibleFolderEditor
                                nodeKey={nodeKey}
                                content={content}
                                childSections={childSections}
                                parentEditor={parentEditor}
                                folderEditorRef={folderEditorRef}
                                pendingSyncRef={pendingSyncRef}
                            />
                        )
                    ) : (
                        <CollapsibleNodeEditor
                            namespace={`CollapsibleEditor-${nodeKey}`}
                            content={content}
                            onChange={handleContentChange}
                            contentEditableRef={contentEditableRef}
                        />
                    )}
                </CollapsibleContent>
            )}
        </CollapsibleWrapper>
    );
}

interface CollapsibleChildSectionProps {
    child: ChildSection;
    parentContent: string;
    path: number[];
    onToggle: (path: number[]) => void;
    onContentChange: (path: number[], newContent: string) => void;
}

function CollapsibleChildSection({
    child,
    parentContent,
    path,
    onToggle,
    onContentChange
}: CollapsibleChildSectionProps) {
    const IconComponent = getIconComponent(child.icon);
    const isFolder = child.children.length > 0;
    const childContent = parentContent.substring(child.start, child.end);

    const contentRef = useRef<string>(childContent);
    const contentEditableRef = useRef<HTMLDivElement | null>(null);
    const nullRef = useRef<HTMLDivElement | null>(null);
    const pendingSyncRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        contentRef.current = childContent;
    }, [childContent]);

    useCleanupPendingSync(pendingSyncRef);

    const syncChildContent = useCallback(() => {
        onContentChange(path, contentRef.current);
    }, [onContentChange, path]);

    useDeferredSync(
        isFolder ? nullRef : contentEditableRef,
        pendingSyncRef,
        syncChildContent
    );

    const handleEditorChange = useCallback((editorState: EditorState) => {
        editorState.read(() => {
            const root = $getRoot();
            contentRef.current = root
                .getChildren()
                .map(child => child.getTextContent())
                .join('\n');
        });
    }, []);

    const handleToggle = useCallback(() => {
        if (pendingSyncRef.current) {
            clearTimeout(pendingSyncRef.current);
            pendingSyncRef.current = null;
        }

        if (!child.collapsed && !isFolder) {
            onContentChange(path, contentRef.current);
        }

        onToggle(path);
    }, [onToggle, onContentChange, path, child.collapsed, isFolder]);

    return (
        <ChildSectionWrapper>
            <CollapsibleHeader
                isExpanded={!child.collapsed}
                icon={IconComponent}
                label={child.label}
                metadata={child.metadata}
                onToggle={handleToggle}
            />
            {!child.collapsed && (
                <CollapsibleContent>
                    {isFolder ? (
                        child.children.map((subChild, i) => (
                            <CollapsibleChildSection
                                key={`child-${path.join('-')}-${i}`}
                                child={subChild}
                                parentContent={childContent}
                                path={[...path, i]}
                                onToggle={onToggle}
                                onContentChange={onContentChange}
                            />
                        ))
                    ) : (
                        <CollapsibleNodeEditor
                            namespace={`ChildEditor-${path.join('-')}`}
                            content={childContent}
                            onChange={handleEditorChange}
                            contentEditableRef={contentEditableRef}
                        />
                    )}
                </CollapsibleContent>
            )}
        </ChildSectionWrapper>
    );
}