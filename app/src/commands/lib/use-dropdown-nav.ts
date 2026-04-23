import { useState, useEffect, useRef, RefObject, Dispatch, SetStateAction } from 'react';
import { LexicalEditor, KEY_DOWN_COMMAND, COMMAND_PRIORITY_HIGH } from 'lexical';

export function useDropdownNav<T>(
    editor: LexicalEditor,
    items: T[],
    onSelect: (item: T) => void,
    query: string
): {
    selectedIndex: number;
    setSelectedIndex: Dispatch<SetStateAction<number>>;
    selectedItemRef: RefObject<HTMLDivElement | null>;
} {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const selectedItemRef = useRef<HTMLDivElement | null>(null);

    const itemsRef = useRef(items);
    itemsRef.current = items;
    const selectedIndexRef = useRef(selectedIndex);
    selectedIndexRef.current = selectedIndex;
    const onSelectRef = useRef(onSelect);
    onSelectRef.current = onSelect;

    useEffect(() => {
        setSelectedIndex(0);
    }, [query]);

    useEffect(() => {
        selectedItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, [selectedIndex]);

    useEffect(() => {
        const unregister = editor.registerCommand(
            KEY_DOWN_COMMAND,
            (event: KeyboardEvent) => {
                if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setSelectedIndex((i) => Math.min(i + 1, itemsRef.current.length - 1));
                    return true;
                }
                if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setSelectedIndex((i) => Math.max(i - 1, 0));
                    return true;
                }
                if (event.key === 'Enter') {
                    event.preventDefault();
                    const item = itemsRef.current[selectedIndexRef.current];
                    if (item) onSelectRef.current(item);
                    return true;
                }
                return false;
            },
            COMMAND_PRIORITY_HIGH
        );

        return () => { unregister(); };
    }, [editor]);

    return { selectedIndex, setSelectedIndex, selectedItemRef };
}