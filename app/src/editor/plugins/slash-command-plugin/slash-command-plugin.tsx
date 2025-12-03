import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    LexicalTypeaheadMenuPlugin,
    MenuOption,
    useBasicTypeaheadTriggerMatch
} from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { TextNode, LexicalEditor } from 'lexical';
import { useCallback, useMemo, useState } from 'react';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { cn } from '@/lib/utils';
import { useChatEditor } from '@/editor/providers/chat-editor-context';
import {
    FilePickerModal,
    FileTreeItem,
    slashFilePickerOption
} from '@/editor/plugins/slash-command-plugin/options/file-option';
import { slashTreeOption } from '@/editor/plugins/slash-command-plugin/options/tree-option';

export class ComponentPickerOption extends MenuOption {
    title: string;
    keywords: Array<string>;
    keyboardShortcut?: string;
    onSelect: (queryString: string) => void | Promise<void>;
    desc?: string;

    constructor(
        title: string,
        options: {
            keywords?: Array<string>;
            keyboardShortcut?: string;
            onSelect: (queryString: string) => void | Promise<void>;
            desc?: string;
        }
    ) {
        super(title);
        this.title = title;
        this.keywords = options.keywords || [];
        this.keyboardShortcut = options.keyboardShortcut;
        this.onSelect = options.onSelect.bind(this);
        this.desc = options.desc;
    }
}

function getBaseOptions(worktree: string | undefined, fileExclusions: string[], editor: LexicalEditor) {
    return [slashFilePickerOption(), slashTreeOption(worktree, fileExclusions, editor)];
}

export default function SlashCommandPlugin(): React.JSX.Element {
    const { chat, worktree } = useChatEditor();
    const [editor] = useLexicalComposerContext();
    const [queryString, setQueryString] = useState<string | null>(null);
    const [showFilePicker, setShowFilePicker] = useState(false);
    const [fileTree, setFileTree] = useState<FileTreeItem[]>([]);

    const checkForTriggerMatch = useBasicTypeaheadTriggerMatch('/', { minLength: 0 });

    const options = useMemo(() => {
        const baseOptions = getBaseOptions(worktree, chat.fileExclusions, editor);
        if (!queryString) return baseOptions;

        const regex = new RegExp(queryString, 'i');
        return baseOptions.filter(
            (option) => regex.test(option.title) || option.keywords.some((keyword: string) => regex.test(keyword))
        );
    }, [editor, queryString, worktree]);

    const onSelectOption = useCallback(
        (
            selectedOption: ComponentPickerOption,
            nodeToRemove: TextNode | null,
            closeMenu: () => void,
            matchingString: string
        ) => {
            if (selectedOption.title === 'file') {
                if (!worktree) {
                    console.error('No worktree defined');
                    closeMenu();
                    return;
                }

                nodeToRemove?.remove();
                window.electronAPI.system.readFileTree(worktree, chat.fileExclusions).then((tree) => {
                    setFileTree(tree);
                    setShowFilePicker(true);
                });
                closeMenu();
            } else {
                // For other commands like /tree that execute immediately or handle their own logic
                nodeToRemove?.remove();
                // We don't wrap in editor.update here because the option's onSelect might be async
                // or need to handle its own updates (like insertSlashCommandOutput does)
                selectedOption.onSelect(matchingString);
                closeMenu();
            }
        },
        [editor, worktree, chat.fileExclusions]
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
                                  role="listbox"
                                  className={cn(
                                      'z-[100] w-[480px] max-h-[320px] overflow-y-auto p-1',
                                      'bg-neutral-50 rounded-sm font-mono text-neutral-700'
                                  )}
                              >
                                  {options.map((option, i: number) => {
                                      const isSelected = selectedIndex === i;

                                      return (
                                          <div
                                              key={option.key}
                                              ref={option.ref as React.Ref<HTMLDivElement>}
                                              role="option"
                                              aria-selected={isSelected}
                                              className={cn(
                                                  'flex items-center justify-between gap-4 px-1 rounded-sm',
                                                  'cursor-pointer transition-colors',
                                                  'text-foreground',
                                                  !isSelected && 'hover:bg-accent dark:hover:bg-neutral-800',
                                                  isSelected && 'bg-blue-600/80 text-white hover:bg-blue-600'
                                              )}
                                              onClick={() => {
                                                  setHighlightedIndex(i);
                                                  selectOptionAndCleanUp(option);
                                              }}
                                              onMouseEnter={() => setHighlightedIndex(i)}
                                          >
                                              <span
                                                  className={cn(
                                                      'font-medium text-sm whitespace-nowrap text-foreground'
                                                  )}
                                              >
                                                  {option.title.toLowerCase()}
                                              </span>
                                              {option.desc && (
                                                  <span
                                                      className={cn(
                                                          'text-xs truncate text-right ml-auto',
                                                          isSelected
                                                              ? 'text-blue-100'
                                                              : 'text-muted-foreground dark:text-neutral-400'
                                                      )}
                                                  >
                                                      {option.desc.toLowerCase()}
                                                  </span>
                                              )}
                                          </div>
                                      );
                                  })}
                              </div>,
                              anchorElementRef.current
                          )
                        : null
                }
            />

            {showFilePicker && (
                <FilePickerModal editor={editor} fileTree={fileTree} onClose={() => setShowFilePicker(false)} />
            )}
        </>
    );
}
