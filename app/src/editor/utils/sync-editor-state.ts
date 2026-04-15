import {
    $createParagraphNode,
    $createTextNode,
    $getRoot,
    LexicalEditor,
    RootNode
} from 'lexical';
import { $createMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { $createCollapsibleNode, ChildSection } from '@/editor/nodes/collapsible/collapsible-node';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { MessageMetadata, MessageRole } from '@/types/TMessage';
import { BaseChat } from '@/types/TChat';

// ── Section hierarchy ─────────────────────────────────────────────────────

/**
 * A section enriched with its direct children, forming a tree.
 * Root sections have no parent; folder sections have file children.
 */
interface SectionNode {
    section: CollapsibleBlockSection;
    children: SectionNode[];
}

/**
 * Converts a flat list of CollapsibleBlockSection into a hierarchy tree.
 *
 * Algorithm:
 * 1. Sort by start asc, then size desc (larger sections = parents come first
 *    when they share the same start offset).
 * 2. Walk the sorted list with a stack. For each section:
 *    - Pop the stack until the top contains the current section.
 *    - The remaining top is the direct parent (or the section is a root).
 *
 * This matches the sort order used by the sync plugin when saving to DB
 * (primary: start asc, secondary: size desc).
 */
function buildSectionHierarchy(sections: CollapsibleBlockSection[]): SectionNode[] {
    if (sections.length === 0) return [];

    const sorted = [...sections].sort((a, b) => {
        if (a.range.start !== b.range.start) return a.range.start - b.range.start;
        // Larger range first → parents before children at the same start offset
        return (b.range.end - b.range.start) - (a.range.end - a.range.start);
    });

    const roots: SectionNode[] = [];
    const stack: SectionNode[] = [];

    for (const section of sorted) {
        const node: SectionNode = { section, children: [] };

        // Pop stack entries that don't contain this section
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

// ── Zone building ─────────────────────────────────────────────────────────

type TextZone = { type: 'text'; start: number; end: number };
type NodeZone = { type: 'node'; start: number; end: number; sectionNode: SectionNode };
type Zone = TextZone | NodeZone;

/**
 * Splits the document text into alternating text gaps and node zones.
 * Only ROOT-level sections are used here — nested children are handled
 * recursively by buildCollapsibleNodeFromSectionNode().
 */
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

/**
 * Splits text zones at message boundary positions so messages can be
 * interleaved with content. Node zones are never split (they're atomic).
 */
function splitZonesAtMessages(zones: Zone[], messages: MessageMetadata[]): Zone[] {
    const cuts = new Set(messages.map(m => m.start));
    const result: Zone[] = [];

    for (const zone of zones) {
        // Node zones are atomic — never split
        if (zone.type !== 'text') {
            result.push(zone);
            continue;
        }

        const innerCuts = [...cuts]
            .filter(pos => pos > zone.start && pos < zone.end)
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

// ── Timeline ──────────────────────────────────────────────────────────────

type DocItem =
    | { kind: 'message'; position: number; msg: MessageMetadata }
    | { kind: 'zone'; position: number; zone: Zone };

/**
 * Merges zones and messages into a single sorted timeline.
 * When two items share the same position, messages come first (they act
 * as headers placed before the content that follows them).
 */
function mergeIntoTimeline(zones: Zone[], messages: MessageMetadata[]): DocItem[] {
    const items: DocItem[] = [
        ...messages.map(msg => ({ kind: 'message' as const, position: msg.start, msg })),
        ...zones.map(zone => ({ kind: 'zone' as const, position: zone.start, zone })),
    ];

    return items.sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return a.kind === 'message' ? -1 : 1;
    });
}

// ── CollapsibleNode builder ───────────────────────────────────────────────

/**
 * Builds an inline CollapsibleNode (DecoratorNode) from a SectionNode.
 * Extracts the fenced Markdown substring and recalculates relative offsets.
 */
function buildCollapsibleNodeFromSectionNode(sectionNode: SectionNode, text: string) {
    const { section, children } = sectionNode;
    const content = text.substring(section.range.start, section.range.end);

    // Build childSections with RELATIVE offsets (relative to this node's content)
    function buildChildSections(nodes: SectionNode[], parentAbsStart: number): ChildSection[] {
        return nodes.map(child => ({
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

// ── Document reconstruction ───────────────────────────────────────────────

/**
 * Rebuilds the full Lexical tree from the sorted timeline.
 *
 * Three kinds of items:
 * - Messages    → MessageBadgeNode, block-level, appended directly to root
 * - Node zones  → CollapsibleNode,  INLINE, appended to the current ParagraphNode
 * - Text zones  → ParagraphNodes,   one per line, accumulated until flush
 */
function reconstructDocument(root: RootNode, text: string, items: DocItem[]) {
    let paragraph = $createParagraphNode();
    let hasContent = false;

    // Flush the current paragraph to root if it has content
    const flush = () => {
        if (hasContent) {
            root.append(paragraph);
            paragraph = $createParagraphNode();
            hasContent = false;
        }
    };

    for (const item of items) {
        // ── Message badge ─────────────────────────────────────────────────
        if (item.kind === 'message') {
            flush();
            const id = `${item.msg.id.replica_id}-${item.msg.id.value}`;
            root.append(
                $createMessageBadgeNode(item.msg.metadata.role as MessageRole, id)
            );
            continue;
        }

        const { zone } = item;

        // ── Node zone → CollapsibleNode (inline, goes into current paragraph)
        if (zone.type === 'node') {
            paragraph.append(buildCollapsibleNodeFromSectionNode(zone.sectionNode, text));
            hasContent = true;
            continue;
        }

        // ── Text zone → ParagraphNodes, one per line ──────────────────────
        const lines = text.substring(zone.start, zone.end).split('\n');
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].length > 0) {
                paragraph.append($createTextNode(lines[i]));
                hasContent = true;
            }
            // Create a new paragraph for each line break, even empty lines
            if (i < lines.length - 1) {
                root.append(paragraph);
                paragraph = $createParagraphNode();
                hasContent = false;
            }
        }
    }

    flush();

    // Always ensure there's a trailing writable paragraph after the last block.
    const last = root.getLastChild();
    const needsTrailing =
        root.getChildrenSize() === 0 ||
        last?.getType() === 'message-badge';

    if (needsTrailing) {
        root.append($createParagraphNode());
    }
}

// ── Entry point ───────────────────────────────────────────────────────────

export function syncEditorFromDB(editor: LexicalEditor, chat: BaseChat) {
    editor.update(() => {
        const root = $getRoot();
        root.clear();

        const sections = [...(chat.collapsible_blocks || [])].sort(
            (a, b) => a.range.start - b.range.start
        );
        const messages = [...(chat.messages || [])].sort((a, b) => a.start - b.start);

        // 1. Resolve flat sections into a parent/child hierarchy
        const roots = buildSectionHierarchy(sections);

        // 2. Build content zones from root-level sections only
        const zones = buildContentZones(chat.text.length, roots);

        // 3. Split text zones at message boundary positions
        const splitZones = splitZonesAtMessages(zones, messages);

        // 4. Merge zones and messages into one sorted timeline
        const timeline = mergeIntoTimeline(splitZones, messages);

        // 5. Reconstruct the Lexical tree
        reconstructDocument(root, chat.text, timeline);
    });
}