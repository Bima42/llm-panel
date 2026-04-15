import {
    $getRoot,
    $createParagraphNode,
    $createTextNode,
    $isParagraphNode,
    LexicalEditor
} from 'lexical';
import {
    ChildSection,
    $createCollapsibleNode,
    $isCollapsibleNode
} from '@/editor/nodes/collapsible/collapsible-node';

export function buildFolderEditorState(content: string, childSections: ChildSection[]): void {
    const root = $getRoot();
    root.clear();

    const sorted = [...childSections].sort((a, b) => a.start - b.start);

    let cursor = 0;
    let currentParagraph = $createParagraphNode();
    root.append(currentParagraph);

    for (const section of sorted) {
        if (cursor < section.start) {
            const gap = content.substring(cursor, section.start);
            const lines = gap.split('\n');

            for (let i = 0; i < lines.length; i++) {
                if (i > 0) {
                    currentParagraph = $createParagraphNode();
                    root.append(currentParagraph);
                }
                if (lines[i].length > 0) {
                    currentParagraph.append($createTextNode(lines[i]));
                }
            }
        }

        const sectionContent = content.substring(section.start, section.end);
        const node = $createCollapsibleNode(
            section.icon,
            section.label,
            section.metadata,
            sectionContent,
            section.collapsed,
            section.children,
            'ready'
        );
        currentParagraph.append(node);

        cursor = section.end;
    }

    if (cursor < content.length) {
        const remaining = content.substring(cursor);
        const lines = remaining.split('\n');

        for (let i = 0; i < lines.length; i++) {
            if (i > 0) {
                currentParagraph = $createParagraphNode();
                root.append(currentParagraph);
            }
            if (lines[i].length > 0) {
                currentParagraph.append($createTextNode(lines[i]));
            }
        }
    }

    if (root.getChildrenSize() === 0) {
        root.append($createParagraphNode());
    }
}

export function extractFolderEditorState(
    folderEditor: LexicalEditor
): { content: string; childSections: ChildSection[] } {
    let content = '';
    const childSections: ChildSection[] = [];

    folderEditor.getEditorState().read(() => {
        const root = $getRoot();
        const children = root.getChildren();

        for (let idx = 0; idx < children.length; idx++) {
            if (idx > 0) {
                content += '\n';
            }

            const node = children[idx];

            if (!$isParagraphNode(node)) {
                content += node.getTextContent();
                continue;
            }

            const inlineChildren = node.getChildren();
            for (const child of inlineChildren) {
                if ($isCollapsibleNode(child)) {
                    const start = content.length;
                    content += child.__content;
                    const end = content.length;

                    childSections.push({
                        icon: child.__icon,
                        label: child.__label,
                        metadata: child.__metadata,
                        start,
                        end,
                        collapsed: child.__collapsed,
                        children: [...child.__childSections]
                    });
                } else {
                    content += child.getTextContent();
                }
            }
        }
    });

    return { content, childSections };
}