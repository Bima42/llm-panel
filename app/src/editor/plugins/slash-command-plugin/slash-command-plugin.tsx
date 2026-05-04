import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalTypeaheadMenuPlugin } from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { LexicalEditor, TextNode, KEY_DOWN_COMMAND, COMMAND_PRIORITY_HIGH } from 'lexical';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { highlightMatch } from '@/commands/components/highlight-match';
import { CommandItem } from '@/commands/components/command-item';
import { CommandList } from '@/commands/components/command-list';
import { CommandMenu } from '@/commands/components/command-menu';
import { loadCommandsRegistry } from '@/commands/commands-registry';
import { Command } from '@/commands/types';
import { useCommands } from '@/commands/commands-provider';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { ComponentPickerOption } from './base';

type MenuTextMatch = {
    leadOffset: number;
    matchingString: string;
    replaceableString: string;
};

function buildTriggerMatcher(dropdownCommandNames: string[]) {
    const pattern = dropdownCommandNames.length > 0
        ? `(^|\\s|\\()(\\/(((?:${dropdownCommandNames.join('|')})\\s.{0,70})|([^\\s\\/]{0,75})))$`
        : `(^|\\s|\\()(\\/([^\\s\\/]{0,75}))$`;
    const regex = new RegExp(pattern);

    return (text: string): MenuTextMatch | null => {
        const match = text.match(regex);
        if (!match) return null;
        return {
            leadOffset: match.index! + match[1].length,
            matchingString: match[3],
            replaceableString: match[2],
        };
    };
}

function buildOptions(
    registry: Command[],
    activeCommand: Command | null,
    queryString: string | null
): ComponentPickerOption[] {
    if (activeCommand) {
        return [new ComponentPickerOption('__dropdown__', {
            onSelect: () => {},
            optionType: 'dropdown',
        })];
    }

    const all = registry.map(cmd =>
        new ComponentPickerOption(cmd.name, {
            keywords: [cmd.name, cmd.description],
            desc: cmd.description,
            onSelect: () => {},
        })
    );

    if (!queryString) return all;

    try {
        const regex = new RegExp(queryString, 'i');
        const lower = queryString.toLowerCase();

        return all
            .filter(opt => regex.test(opt.title) || opt.keywords.some(k => regex.test(k)))
            .sort((a, b) => {
                const ap = a.title.toLowerCase().startsWith(lower);
                const bp = b.title.toLowerCase().startsWith(lower);
                if (ap !== bp) return ap ? -1 : 1;

                const at = regex.test(a.title);
                const bt = regex.test(b.title);
                if (at !== bt) return at ? -1 : 1;

                return 0;
            });
    } catch {
        return all;
    }
}

function useRegistry() {
    const [registry, setRegistry] = useState<Command[]>([]);

    useEffect(() => {
        loadCommandsRegistry()
            .then(setRegistry)
            .catch((err: unknown) => console.error('Failed to load commands registry:', err));
    }, []);

    const dropdownCommands = useMemo(() => registry.filter(c => c.DropdownComponent), [registry]);
    const dropdownCommandNames = useMemo(() => dropdownCommands.map(c => c.name), [dropdownCommands]);

    return { registry, dropdownCommands, dropdownCommandNames };
}

function usePhase1Tab(
    editor: LexicalEditor,
    selectRef: React.RefObject<((opt: ComponentPickerOption) => void) | null>
) {
    const indexRef = useRef<number | null>(0);
    const openRef = useRef(false);
    const itemsRef = useRef<ComponentPickerOption[]>([]);

    useEffect(() => {
        return editor.registerCommand(
            KEY_DOWN_COMMAND,
            (event: KeyboardEvent) => {
                if (event.key !== 'Tab' || !openRef.current) return false;
                event.preventDefault();
                const opt = itemsRef.current[indexRef.current ?? 0];
                if (opt && selectRef.current) selectRef.current(opt);
                return true;
            },
            COMMAND_PRIORITY_HIGH
        );
    }, [editor, selectRef]);

    return useCallback((
        selectedIndex: number | null,
        isOpen: boolean,
        options: ComponentPickerOption[]
    ) => {
        indexRef.current = selectedIndex;
        openRef.current = isOpen;
        itemsRef.current = options;
    }, []);
}

export default function SlashCommandPlugin(): React.JSX.Element {
    const [editor] = useLexicalComposerContext();
    const [queryString, setQueryString] = useState<string | null>(null);

    const { chat } = useChatEditor();
    const worktree = chat.worktree;
    const fileExclusions = useMemo(() => chat.fileExclusions || [], [chat.fileExclusions]);

    const commands = useCommands();
    const { registry, dropdownCommands, dropdownCommandNames } = useRegistry();

    const anchorRef = useRef<HTMLElement | null>(null);
    const selectAndCleanUpRef = useRef<((opt: ComponentPickerOption) => void) | null>(null);
    const submitCallbackRef = useRef<(() => void) | null>(null);

    const syncPhase1Tab = usePhase1Tab(editor, selectAndCleanUpRef);

    const checkForTriggerMatch = useMemo(
        () => buildTriggerMatcher(dropdownCommandNames),
        [dropdownCommandNames]
    );

    const activeCommand = useMemo(() => {
        if (!queryString) return null;
        return dropdownCommands.find(c => queryString.startsWith(c.name + ' ')) ?? null;
    }, [queryString, dropdownCommands]);

    const subQuery = activeCommand
        ? (queryString?.slice(activeCommand.name.length + 1) ?? '')
        : '';

    const options = useMemo(
        () => buildOptions(registry, activeCommand, queryString),
        [registry, activeCommand, queryString]
    );

    const handleDropdownSubmit = useCallback(
        (insertFn: () => void) => {
            submitCallbackRef.current = insertFn;
            if (selectAndCleanUpRef.current && options[0]) {
                selectAndCleanUpRef.current(options[0]);
            }
        },
        [options]
    );

    const onSelectOption = useCallback(
        (
            selectedOption: ComponentPickerOption,
            nodeToRemove: TextNode | null,
            closeMenu: () => void
        ) => {
            if (selectedOption.optionType === 'dropdown') {
                nodeToRemove?.remove();
                submitCallbackRef.current?.();
                submitCallbackRef.current = null;
                closeMenu();
                return;
            }

            const command = registry.find(c => c.name === selectedOption.title);
            if (!command) {
                closeMenu();
                return;
            }

            if (command.DropdownComponent) {
                if (nodeToRemove) {
                    nodeToRemove.setTextContent(`/${command.name} `);
                    nodeToRemove.selectEnd();
                }
                return;
            }

            if (command.execute) {
                const rect = anchorRef.current?.getBoundingClientRect() ?? null;
                nodeToRemove?.remove();
                closeMenu();
                const ctx = commands.createContext(editor, worktree, fileExclusions, rect);
                Promise.resolve(command.execute(ctx)).catch((err: unknown) => {
                    console.error(`Failed to execute /${command.name}:`, err);
                });
            }
        },
        [registry, editor, commands, worktree, fileExclusions]
    );

    return (
        <LexicalTypeaheadMenuPlugin<ComponentPickerOption>
            onQueryChange={setQueryString}
            onSelectOption={onSelectOption}
            triggerFn={checkForTriggerMatch}
            options={options}
            menuRenderFn={(
                anchorElementRef,
                { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex }
            ) => {
                anchorRef.current = anchorElementRef.current;
                selectAndCleanUpRef.current = selectOptionAndCleanUp;
                syncPhase1Tab(
                    selectedIndex,
                    !activeCommand && options.length > 0 && !!anchorElementRef.current,
                    options
                );

                if (!anchorElementRef.current || !options.length) return null;

                if (activeCommand?.DropdownComponent) {
                    const DP = activeCommand.DropdownComponent;
                    return ReactDOM.createPortal(
                        <CommandMenu>
                            <DP
                                query={subQuery}
                                editor={editor}
                                worktree={worktree}
                                fileExclusions={fileExclusions}
                                onSubmit={handleDropdownSubmit}
                            />
                        </CommandMenu>,
                        anchorElementRef.current
                    );
                }

                return ReactDOM.createPortal(
                    <CommandMenu>
                        <CommandList maxHeight={280}>
                            {options.map((option, i) => (
                                <CommandItem
                                    key={option.key}
                                    ref={option.ref as React.Ref<HTMLDivElement>}
                                    isSelected={selectedIndex === i}
                                    label={highlightMatch(option.title, queryString ?? '')}
                                    description={option.desc}
                                    onClick={() => {
                                        setHighlightedIndex(i);
                                        selectOptionAndCleanUp(option);
                                    }}
                                    onMouseEnter={() => setHighlightedIndex(i)}
                                />
                            ))}
                        </CommandList>
                    </CommandMenu>,
                    anchorElementRef.current
                );
            }}
        />
    );
}