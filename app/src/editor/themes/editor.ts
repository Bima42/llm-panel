import { EditorThemeClasses } from 'lexical';

export const markdownColors = {
    heading: 'var(--md-heading)',
    list: 'var(--md-list)',
    code: 'var(--md-code)',
    reset: ''
};

const theme: EditorThemeClasses = {
    paragraph: 'mb-1 last:mb-0',
    text: {
        bold: 'font-bold',
        italic: 'italic',
        underline: 'underline',
        strikethrough: 'line-through',
        underlineStrikethrough: 'underline line-through',
        code: 'bg-secondary text-secondary-foreground px-1 py-0.5 rounded-sm font-mono text-[0.85em]'
    },
    codeHighlight: {
        keyword: 'text-[var(--code-keyword)]',
        boolean: 'text-[var(--code-keyword)]',
        constant: 'text-[var(--code-keyword)]',
        important: 'text-[var(--code-keyword)]',
        atrule: 'text-[var(--code-keyword)]',
        regex: 'text-[var(--code-keyword)]',
        symbol: 'text-[var(--code-keyword)]',
        string: 'text-[var(--code-string)]',
        char: 'text-[var(--code-string)]',
        inserted: 'text-[var(--code-string)]',
        selector: 'text-[var(--code-string)]',
        'attr-value': 'text-[var(--code-string)]',
        function: 'text-[var(--code-function)]',
        'attr-name': 'text-[var(--code-function)]',
        builtin: 'text-[var(--code-function)]',
        number: 'text-[var(--code-constant)]',
        comment: 'text-[var(--code-comment)]',
        prolog: 'text-[var(--code-comment)]',
        doctype: 'text-[var(--code-comment)]',
        cdata: 'text-[var(--code-comment)]',
        tag: 'text-[var(--code-tag)]',
        deleted: 'text-[var(--code-tag)]',
        'class-name': 'text-[var(--code-tag)]',
        property: 'text-[var(--code-tag)]',
        variable: 'text-[var(--code-variable)]'
    }
};

export default theme;