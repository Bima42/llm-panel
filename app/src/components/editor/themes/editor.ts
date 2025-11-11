import type { EditorThemeClasses } from 'lexical';
import './theme.css';

const editorTheme: EditorThemeClasses = {
    code: `
  bg-[#e1e1e1] dark:bg-[#1a1a1a] m-0  text-sm  
  overflow-auto relative pl-[52px]  p-3 font-mono group 
  rounded-sm  w-full h-fit block  line-code
  `,
    embedBlock: {
        base: 'PanelEditorTheme__embedBlock',
        focus: 'PanelEditorTheme__embedBlockFocus'
    },
    list: {
        checklist: 'PanelEditorTheme__checklist',
        listitem: 'my-1',
        listitemChecked: 'PanelEditorTheme__listItemChecked',
        listitemUnchecked: 'PanelEditorTheme__listItemUnchecked',
        nested: {
            listitem: 'PanelEditorTheme__nestedListItem'
        },
        olDepth: [
            'PanelEditorTheme__ol1 ',
            'PanelEditorTheme__ol2',
            'PanelEditorTheme__ol3',
            'PanelEditorTheme__ol4',
            'PanelEditorTheme__ol5'
        ],
        ulDepth: [
            'PanelEditorTheme__ul1',
            'PanelEditorTheme__ul2',
            'PanelEditorTheme__ul3',
            'PanelEditorTheme__ul4',
            'PanelEditorTheme__ul5'
        ],
        ul: 'my-2 ml-6 list-disc [&>li]:mt-1',
        ol: 'my-2 ml-6 list-decimal [&>li]:mt-1'
    },
    paragraph: 'leading-7 [&:not(:first-child)]:mt-3',
    link: `font-medium text-primary underline underline-offset-4 hover:text-blue`,
    hr: 'w-full h-1  border-input',
    layoutContainer: 'grid gap-[10px] my-[10px] ',
    layoutItem:
        'px-2 py-[16px] border dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 border border-zinc-200 bg-white/90 shadow-md  rounded-sm',
    table: 'PanelEditorTheme__table',
    tableCell: 'PanelEditorTheme__tableCell',
    tableScrollableWrapper: 'PanelEditorTheme__tableScrollableWrapper',
    tableSelected: 'PanelEditorTheme__tableSelected',
    tableSelection: 'PanelEditorTheme__tableSelection',
    heading: {
        h1: 'scroll-m-20 text-2xl font-bold tracking-tight text-neutral-800 mt-4 mb-4',
        h2: 'text-xl font-bold mt-4 mb-4 text-neutral-800',
        h3: 'text-lg font-semibold mt-4 mb-3 text-neutral-800',
        h4: 'text-lg font-semibold mt-4 mb-2 text-neutral-800',
        h5: 'text-md font-bold mt-3 mb-2 text-neutral-800',
        h6: 'text-md font-bold mt-3 mb-2 text-neutral-800'
    },
    quote: 'mt-6 border-l-[4px] pl-6 italic',
    text: {
        bold: 'font-bold text-neutral-800',
        capitalize: 'capitalize',
        code: 'inline-flex items-center rounded-sm border border-zinc-200 px-0.1 py-0  h-fit min-h-[20px] transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:ring-offset-2 dark:border-zinc-800 dark:focus:ring-zinc-300 border-transparent bg-zinc-100 text-zinc-900 hover:bg-zinc-100/80 dark:bg-zinc-800 dark:text-zinc-50 dark:hover:bg-zinc-800/80',
        italic: 'italic',
        lowercase: 'lowercase',
        strikethrough: 'line-through',
        underline: 'underline',
        underlineStrikethrough: 'underline line-through',
        uppercase: 'uppercase'
    },
    diffAdded: 'PanelEditorTheme__diffAdded',
    diffRemoved: 'PanelEditorTheme__diffRemoved',
    diffSelection: 'PanelEditorTheme__diffSelection'
};

export default editorTheme;
