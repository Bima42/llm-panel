import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { INSERT_HORIZONTAL_RULE_COMMAND } from '@lexical/react/LexicalHorizontalRuleNode';
import {
    LexicalTypeaheadMenuPlugin,
    MenuOption,
    useBasicTypeaheadTriggerMatch
} from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { $createHeadingNode } from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import { INSERT_TABLE_COMMAND } from '@lexical/table';
import { $createParagraphNode, $getSelection, $isRangeSelection, LexicalEditor, TextNode } from 'lexical';
import { useCallback, useMemo, useState } from 'react';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Pilcrow } from 'lucide-react';

import { Heading1, Heading2, Heading3, Minus, Table } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
    Command,
    CommandItem,
    CommandList,
    CommandInput,
    CommandEmpty,
    CommandShortcut
} from '@/components/ui/command';
import useModal from '../../hooks/use-model';

class ComponentPickerOption extends MenuOption {
    // What shows up in the editor
    title: string;
    // Icon for display
    icon?: React.JSX.Element;
    // For extra searching.
    keywords: Array<string>;
    // TBD
    keyboardShortcut?: string;
    // What happens when you select this option?
    onSelect: (queryString: string) => void;
    desc?: string;
    constructor(
        title: string,
        options: {
            icon?: React.JSX.Element;
            keywords?: Array<string>;
            keyboardShortcut?: string;
            onSelect: (queryString: string) => void;
            desc?: string;
        }
    ) {
        super(title);
        this.title = title;
        this.keywords = options.keywords || [];
        this.icon = options.icon;
        this.keyboardShortcut = options.keyboardShortcut;
        this.onSelect = options.onSelect.bind(this);
        this.desc = options.desc; // Add this line
    }
}

function getDynamicOptions(editor: LexicalEditor, queryString: string) {
    const options: Array<ComponentPickerOption> = [];

    if (queryString == null) {
        return options;
    }

    const tableMatch = queryString.match(/^([1-9]\d?)(?:x([1-9]\d?)?)?$/);

    if (tableMatch !== null) {
        const rows = tableMatch[1];
        const colOptions = tableMatch[2] ? [tableMatch[2]] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(String);

        options.push(
            ...colOptions.map(
                (columns) =>
                    new ComponentPickerOption(`${rows}x${columns} Table`, {
                        icon: <i className="icon table" />,
                        keywords: ['table'],
                        onSelect: () => editor.dispatchCommand(INSERT_TABLE_COMMAND, { columns, rows })
                    })
            )
        );
    }

    return options;
}

function getBaseOptions(editor: LexicalEditor) {
    return [
        new ComponentPickerOption('Paragraph', {
            icon: <Pilcrow className="w-9 h-9 max-sm:h-5 max-sm:w-5" />,
            keywords: ['normal', 'paragraph', 'p', 'text'],
            onSelect: () =>
                editor.update(() => {
                    const selection = $getSelection();
                    if ($isRangeSelection(selection)) {
                        $setBlocksType(selection, () => $createParagraphNode());
                    }
                }),
            desc: 'Just start writing with plain text'
        }),
        ...([1, 2, 3] as const).map(
            (n) =>
                new ComponentPickerOption(`Heading ${n}`, {
                    icon:
                        n === 1 ? (
                            <Heading1 className="w-9 h-9 max-sm:h-5 max-sm:w-5" />
                        ) : n === 2 ? (
                            <Heading2 className="w-9 h-9 max-sm:h-5 max-sm:w-5" />
                        ) : (
                            <Heading3 className="w-9 h-9 max-sm:h-5 max-sm:w-5" />
                        ),
                    keywords: ['heading', 'header', `h${n}`],
                    // keyboardShortcut:
                    //     n === 1
                    //         ? SHORTCUTS.HEADING1
                    //         : n === 2
                    //           ? SHORTCUTS.HEADING2
                    //           : SHORTCUTS.HEADING3,
                    onSelect: () =>
                        editor.update(() => {
                            const selection = $getSelection();
                            if ($isRangeSelection(selection)) {
                                $setBlocksType(selection, () => $createHeadingNode(`h${n}`));
                            }
                        }),
                    desc: `${
                        n == 1 ? 'Big section heading' : n == 2 ? 'Meduim section heading.' : 'Small section heading'
                    }`
                })
        ),
        new ComponentPickerOption('Table', {
            icon: <Table className="w-9 h-9 max-sm:h-5 max-sm:w-5" />,
            keywords: ['table', 'grid', 'spreadsheet', 'rows', 'columns'],
            desc: 'Add simple table content to your blog.',
            onSelect: () =>
                editor.dispatchCommand(INSERT_TABLE_COMMAND, {
                    rows: '4',
                    columns: '4'
                })
        }),
        new ComponentPickerOption('Divider', {
            icon: <Minus className="w-9 h-9 max-sm:h-5 max-sm:w-5" />,
            keywords: ['horizontal rule', 'divider', 'hr'],
            desc: 'Visually divide blocks',

            onSelect: () => editor.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, undefined)
        })
    ];
}

export default function SlashCommand(): React.JSX.Element {
    const [editor] = useLexicalComposerContext();
    const [Modal, showModal] = useModal();
    const [queryString, setQueryString] = useState<string | null>(null);

    const checkForTriggerMatch = useBasicTypeaheadTriggerMatch('/', {
        minLength: 0
    });

    const options = useMemo(() => {
        const baseOptions = getBaseOptions(editor);

        if (!queryString) {
            return baseOptions;
        }

        const regex = new RegExp(queryString, 'i');

        return [
            ...getDynamicOptions(editor, queryString),
            ...baseOptions.filter(
                (option) => regex.test(option.title) || option.keywords.some((keyword) => regex.test(keyword))
            )
        ];
    }, [editor, queryString]);

    const onSelectOption = useCallback(
        (
            selectedOption: ComponentPickerOption,
            nodeToRemove: TextNode | null,
            closeMenu: () => void,
            matchingString: string
        ) => {
            editor.update(() => {
                nodeToRemove?.remove();
                selectedOption.onSelect(matchingString);
                closeMenu();
            });
        },
        [editor, showModal]
    );

    return (
        <>
            <LexicalTypeaheadMenuPlugin<ComponentPickerOption>
                onQueryChange={setQueryString}
                onSelectOption={onSelectOption}
                triggerFn={checkForTriggerMatch}
                options={options}
                menuRenderFn={(anchorElementRef, { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex }) =>
                    anchorElementRef.current && options.length
                        ? ReactDOM.createPortal(
                              <div
                                  id={'toolbar'}
                                  className={`
                   overflow-x-hidden  z-[100]  relative  max-w-[300px] max-sm:w-[200px] w-[300px] max-h-[300px] h-fit   border rounded-sm  bg-background shadow-sm shadow-muted-foreground/20
                   
                   `}
                              >
                                  <Command>
                                      <CommandInput placeholder="Type a command" />
                                      <CommandList>
                                          <CommandEmpty>No results found.</CommandEmpty>

                                          {options.map((option, i: number) => (
                                              <CommandItem
                                                  ref={option.ref as React.Ref<HTMLDivElement>}
                                                  className={cn(
                                                      selectedIndex == i && 'dark:bg-gray-300/10 bg-gray-400/60',
                                                      'gap-x-2 h-full items-start hover:bg-transparent border-0 bg-transparent  transition-colors  cursor-pointer rounded-sm relative'
                                                  )}
                                                  onSelect={() => {
                                                      setHighlightedIndex(i);
                                                      selectOptionAndCleanUp(option);
                                                  }}
                                                  onMouseEnter={() => {
                                                      setHighlightedIndex(i);
                                                  }}
                                                  key={option.key}
                                              >
                                                  <div className="p-4 h-full  bg-gray-400/60  dark:bg-gray-300/10 rounded-sm">
                                                      {option.icon}
                                                  </div>
                                                  <div className="flex flex-row justify-between items-center">
                                                      <div className="flex justify-center items-start flex-col">
                                                          <div>{option.title}</div>
                                                          <span className="text-sm text-muted-foreground break-words">
                                                              {option.desc}
                                                          </span>
                                                      </div>
                                                      {option.keyboardShortcut && (
                                                          <CommandShortcut className=" absolute top-1 right-2">
                                                              {option.keyboardShortcut}
                                                          </CommandShortcut>
                                                      )}
                                                  </div>
                                              </CommandItem>
                                          ))}
                                      </CommandList>
                                  </Command>
                              </div>,
                              anchorElementRef.current
                          )
                        : null
                }
            />
            {Modal}
        </>
    );
}
