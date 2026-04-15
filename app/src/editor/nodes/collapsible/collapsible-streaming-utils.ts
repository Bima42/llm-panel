import { ChildSection } from '@/editor/nodes/collapsible/collapsible-node';

export function resolvePathInSections(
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

export function shiftSection(section: ChildSection, delta: number): ChildSection {
    return {
        ...section,
        start: section.start + delta,
        end: section.end + delta,
    };
}

export function applyContentChange(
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
            if (i < head) return sec;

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

export function toggleAtPath(sections: ChildSection[], path: number[]): ChildSection[] {
    const [head, ...tail] = path;
    return sections.map((section, i) => {
        if (i !== head) return section;
        if (tail.length === 0) {
            return { ...section, collapsed: !section.collapsed };
        }
        return { ...section, children: toggleAtPath(section.children, tail) };
    });
}