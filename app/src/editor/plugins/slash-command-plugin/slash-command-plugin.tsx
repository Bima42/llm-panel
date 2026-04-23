import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalTypeaheadMenuPlugin } from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { TextNode } from 'lexical';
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

function useCommandTriggerMatch(dropdownCommandNames: string[]) {
    return useCallback(
        (text: string): MenuTextMatch | null => {
            let regex: RegExp;
            if (dropdownCommandNames.length > 0) {
                const names = dropdownCommandNames.join('|');
                regex = new RegExp(
                    `(^|\\s|\\()(\\/(((?:${names})\\s.{0,70})|([^\\s\\/]{0,75})))$`
                );
            } else {
                regex = new RegExp(`(^|\\s|\\()(\\/([^\\s\\/]{0,75}))$`);
            }
            const match = text.match(regex);
            if (!match) return null;
            return {
                leadOffset: match.index! + match[1].length,
                matchingString: match[3],
                replaceableString: match[2],
            };
        },
        [dropdownCommandNames]
    );
}

export default function SlashCommandPlugin(): React.JSX.Element {
    const [editor] = useLexicalComposerContext();
    const [queryString, setQueryString] = useState<string | null>(null);

    const { chat } = useChatEditor();
    const worktree = chat.worktree;
    const fileExclusions = useMemo(
        () => chat.fileExclusions || [],
        [chat.fileExclusions]
    );

    const commands = useCommands();
    const [registry, setRegistry] = useState<Command[]>([]);

    const anchorRef = useRef<HTMLElement | null>(null);
    const selectAndCleanUpRef = useRef<((opt: ComponentPickerOption) => void) | null>(null);
    const submitCallbackRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        loadCommandsRegistry()
            .then((loaded) => setRegistry(loaded))
            .catch((err: unknown) => console.error('Failed to load commands registry:', err));
    }, []);

    const dropdownCommands = useMemo(
        () => registry.filter((c) => c.DropdownComponent),
        [registry]
    );

    const dropdownCommandNames = useMemo(
        () => dropdownCommands.map((c) => c.name),
        [dropdownCommands]
    );

    const checkForTriggerMatch = useCommandTriggerMatch(dropdownCommandNames);

    const activeCommand = useMemo(() => {
        if (!queryString) return null;
        return (
            dropdownCommands.find(
                (c) => queryString === c.name || queryString.startsWith(c.name + ' ')
            ) ?? null
        );
    }, [queryString, dropdownCommands]);

    const subQuery = activeCommand
        ? (queryString?.slice(activeCommand.name.length + 1) ?? '')
        : '';

    const options = useMemo(() => {
        if (activeCommand) {
            return [
                new ComponentPickerOption('__dropdown__', {
                    onSelect: () => {},
                    optionType: 'dropdown',
                }),
            ];
        }

        const cmdOpts = registry.map(
            (cmd) =>
                new ComponentPickerOption(cmd.name, {
                    keywords: [cmd.name, cmd.description],
                    desc: cmd.description,
                    onSelect: () => {},
                })
        );

        if (!queryString) return cmdOpts;

        try {
            const regex = new RegExp(queryString, 'i');
            return cmdOpts.filter(
                (opt) => regex.test(opt.title) || opt.keywords.some((k) => regex.test(k))
            );
        } catch {
            return cmdOpts;
        }
    }, [activeCommand, registry, queryString]);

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

            const command = registry.find((c) => c.name === selectedOption.title);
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
                const context = commands.createContext(editor, worktree, fileExclusions, rect);
                Promise.resolve(command.execute(context)).catch((err: unknown) => {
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
                            {options.map((option, i) => {
                                const isSelected = selectedIndex === i;
                                return (
                                    <CommandItem
                                        key={option.key}
                                        ref={option.ref as React.Ref<HTMLDivElement>}
                                        isSelected={isSelected}
                                        label={highlightMatch(option.title, queryString ?? '')}
                                        description={option.desc}
                                        onClick={() => {
                                            setHighlightedIndex(i);
                                            selectOptionAndCleanUp(option);
                                        }}
                                        onMouseEnter={() => setHighlightedIndex(i)}
                                    />
                                );
                            })}
                        </CommandList>
                    </CommandMenu>,
                    anchorElementRef.current
                );
            }}
        />
    );
}