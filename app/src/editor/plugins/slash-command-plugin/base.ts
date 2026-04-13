import { MenuOption } from '@lexical/react/LexicalTypeaheadMenuPlugin';

export type PickerOptionType = 'command' | 'dropdown';

export class ComponentPickerOption extends MenuOption {
    title: string;
    keywords: Array<string>;
    keyboardShortcut?: string;
    onSelect: (queryString: string) => void | Promise<void>;
    desc?: string;
    optionType: PickerOptionType;

    constructor(
        title: string,
        options: {
            keywords?: Array<string>;
            keyboardShortcut?: string;
            onSelect: (queryString: string) => void | Promise<void>;
            desc?: string;
            optionType?: PickerOptionType;
        }
    ) {
        super(title);
        this.title = title;
        this.keywords = options.keywords || [];
        this.keyboardShortcut = options.keyboardShortcut;
        this.onSelect = options.onSelect.bind(this);
        this.desc = options.desc;
        this.optionType = options.optionType || 'command';
    }
}