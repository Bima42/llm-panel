import type { EditorThemeClasses } from 'lexical';

const editorTheme: EditorThemeClasses = {
    paragraph: 'text-zinc-700 dark:text-zinc-100 leading-5',
    text: {
        bold: 'font-bold text-zinc-800 dark:text-zinc-100',
        italic: 'italic',
        capitalize: 'capitalize',
        code: 'inline-flex items-center rounded-sm border border-zinc-200 px-0.1 py-0 h-fit min-h-[20px] transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:ring-offset-2 dark:border-zinc-800 dark:focus:ring-zinc-300 border-transparent bg-zinc-100 text-zinc-900 hover:bg-zinc-100/80 dark:bg-zinc-800 dark:text-zinc-50 dark:hover:bg-zinc-800/80',
        lowercase: 'lowercase',
        strikethrough: 'line-through',
        underline: 'underline',
        underlineStrikethrough: 'underline line-through',
        uppercase: 'uppercase'
    },
    // Configuration pour notre SimpleCodeHighlightNode (Prism)
    codeHighlight: {
        atrule: 'text-orange-500',
        attr: 'text-blue-400',
        boolean: 'text-orange-500',
        builtin: 'text-green-500',
        cdata: 'text-gray-500',
        char: 'text-green-500',
        class: 'text-yellow-500',
        'class-name': 'text-yellow-500',
        comment: 'text-gray-500 italic',
        constant: 'text-orange-500',
        deleted: 'text-red-500',
        doctype: 'text-gray-500',
        entity: 'text-yellow-500',
        function: 'text-blue-400',
        important: 'text-orange-500',
        inserted: 'text-green-500',
        keyword: 'text-orange-500',
        namespace: 'text-yellow-500',
        number: 'text-orange-500',
        operator: 'text-gray-400',
        prolog: 'text-gray-500',
        property: 'text-blue-400',
        punctuation: 'text-gray-400',
        regex: 'text-orange-500',
        selector: 'text-green-500',
        string: 'text-green-500',
        symbol: 'text-orange-500',
        tag: 'text-red-500',
        url: 'text-blue-400 underline',
        variable: 'text-blue-400'
    }
};

export default editorTheme;
