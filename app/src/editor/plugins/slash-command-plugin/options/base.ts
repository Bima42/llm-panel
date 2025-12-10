import { MenuOption } from '@lexical/react/LexicalTypeaheadMenuPlugin';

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
