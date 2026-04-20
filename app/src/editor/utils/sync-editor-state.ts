import {
    $createParagraphNode,
    $createTextNode,
    $getRoot,
    LexicalEditor,
    RootNode
} from 'lexical';
import { $createMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { $createCollapsibleNode, ChildSection } from '@/editor/nodes/collapsible/collapsible-node';
import { $createImageNode } from '@/editor/nodes/image-node';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { MessageMetadata, MessageRole } from '@/types/TMessage';
import { BaseChat, ChatImage } from '@/types/TChat';

interface SectionNode {
    section: CollapsibleBlockSection;
    children: SectionNode[];
}

function buildSectionHierarchy(sections: CollapsibleBlockSection[]): SectionNode[] {
    if (sections.length === 0) return [];

    const sorted = [...sections].sort((a, b) => {
        if (a.range.start !== b.range.start) return a.range.start - b.range.start;
        return b.range.end - b.range.start - (a.range.end - a.range.start);
    });

    const roots: SectionNode[] = [];
    const stack: SectionNode[] = [];

    for (const section of sorted) {
        const node: SectionNode = { section, children: [] };

        while (
            stack.length > 0 &&
            stack[stack.length - 1].section.range.end < section.range.end
        ) {
            stack.pop();
        }

        if (stack.length === 0) {
            roots.push(node);
        } else {
            stack[stack.length - 1].children.push(node);
        }

        stack.push(node);
    }

    return roots;
}

type TextZone = { type: 'text'; start: number; end: number };
type NodeZone = { type: 'node'; start: number; end: number; sectionNode: SectionNode };
type Zone = TextZone | NodeZone;

function buildContentZones(textLength: number, roots: SectionNode[]): Zone[] {
    const zones: Zone[] = [];
    let cursor = 0;

    for (const rootNode of roots) {
        const { start, end } = rootNode.section.range;

        if (start > cursor) {
            zones.push({ type: 'text', start: cursor, end: start });
        }

        zones.push({ type: 'node', start, end, sectionNode: rootNode });
        cursor = end;
    }

    if (cursor < textLength) {
        zones.push({ type: 'text', start: cursor, end: textLength });
    }

    return zones;
}

function splitZonesAtPositions(zones: Zone[], positions: number[]): Zone[] {
    if (positions.length === 0) return zones;

    const cuts = new Set(positions);
    const result: Zone[] = [];

    for (const zone of zones) {
        if (zone.type !== 'text') {
            result.push(zone);
            continue;
        }

        const innerCuts = [...cuts]
            .filter((pos) => pos > zone.start && pos < zone.end)
            .sort((a, b) => a - b);

        if (innerCuts.length === 0) {
            result.push(zone);
            continue;
        }

        let from = zone.start;
        for (const cut of innerCuts) {
            if (cut > from) result.push({ type: 'text', start: from, end: cut });
            from = cut;
        }
        if (from < zone.end) result.push({ type: 'text', start: from, end: zone.end });
    }

    return result;
}

type DocItem =
    | { kind: 'message'; position: number; msg: MessageMetadata }
    | { kind: 'image'; position: number; image: ChatImage }
    | { kind: 'zone'; position: number; zone: Zone };

function priorityOf(item: DocItem): number {
    switch (item.kind) {
        case 'message':
            return 0;
        case 'image':
            return 1;
        case 'zone':
            return 2;
    }
}

function mergeIntoTimeline(
    zones: Zone[],
    messages: MessageMetadata[],
    images: ChatImage[]
): DocItem[] {
    const items: DocItem[] = [
        ...messages.map((msg) => ({ kind: 'message' as const, position: msg.start, msg })),
        ...images.map((image) => ({ kind: 'image' as const, position: image.start, image })),
        ...zones.map((zone) => ({ kind: 'zone' as const, position: zone.start, zone }))
    ];

    return items.sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return priorityOf(a) - priorityOf(b);
    });
}

function buildCollapsibleNodeFromSectionNode(sectionNode: SectionNode, text: string) {
    const { section, children } = sectionNode;
    const content = text.substring(section.range.start, section.range.end);

    function buildChildSections(nodes: SectionNode[], parentAbsStart: number): ChildSection[] {
        return nodes.map((child) => ({
            icon: child.section.icon,
            label: child.section.label,
            metadata: child.section.metadata,
            start: child.section.range.start - parentAbsStart,
            end: child.section.range.end - parentAbsStart,
            collapsed: true,
            children: buildChildSections(child.children, child.section.range.start)
        }));
    }

    return $createCollapsibleNode(
        section.icon,
        section.label,
        section.metadata,
        content,
        true,
        buildChildSections(children, section.range.start)
    );
}

function reconstructDocument(root: RootNode, text: string, items: DocItem[]) {
    let paragraph = $createParagraphNode();
    let hasContent = false;

    const flush = () => {
        if (hasContent) {
            root.append(paragraph);
            paragraph = $createParagraphNode();
            hasContent = false;
        }
    };

    for (const item of items) {
        if (item.kind === 'message') {
            flush();
            const id = `${item.msg.id.replica_id}-${item.msg.id.value}`;
            root.append($createMessageBadgeNode(item.msg.metadata.role as MessageRole, id));
            continue;
        }

        if (item.kind === 'image') {
            flush();
            root.append(
                $createImageNode(
                    item.image.id,
                    item.image.extension,
                    item.image.width,
                    item.image.height
                )
            );
            continue;
        }

        const { zone } = item;

        if (zone.type === 'node') {
            paragraph.append(buildCollapsibleNodeFromSectionNode(zone.sectionNode, text));
            hasContent = true;
            continue;
        }

        const lines = text.substring(zone.start, zone.end).split('\n');
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].length > 0) {
                paragraph.append($createTextNode(lines[i]));
                hasContent = true;
            }
            if (i < lines.length - 1) {
                root.append(paragraph);
                paragraph = $createParagraphNode();
                hasContent = false;
            }
        }
    }

    flush();

    const last = root.getLastChild();
    const lastType = last?.getType();
    const needsTrailing =
        root.getChildrenSize() === 0 ||
        lastType === 'message-badge' ||
        lastType === 'image';

    if (needsTrailing) {
        root.append($createParagraphNode());
    }
}

export function syncEditorFromDB(editor: LexicalEditor, chat: BaseChat) {
    editor.update(() => {
        const root = $getRoot();
        root.clear();

        const sections = [...(chat.collapsible_blocks || [])].sort(
            (a, b) => a.range.start - b.range.start
        );
        const messages = [...(chat.messages || [])].sort((a, b) => a.start - b.start);
        const images = [...(chat.images || [])].sort((a, b) => a.start - b.start);

        const roots = buildSectionHierarchy(sections);
        const zones = buildContentZones(chat.text.length, roots);

        const cutPositions = [
            ...messages.map((m) => m.start),
            ...images.map((img) => img.start)
        ];
        const splitZones = splitZonesAtPositions(zones, cutPositions);

        const timeline = mergeIntoTimeline(splitZones, messages, images);

        reconstructDocument(root, chat.text, timeline);
    });
}