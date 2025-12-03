import { renderToStaticMarkup } from 'react-dom/server';
import { ChevronRight } from 'lucide-react';
import * as React from 'react';

interface CollapsibleHeaderConfig {
    icon: React.ReactNode;
    label: string;
    collapsed: boolean;
    onToggle: () => void;
    containerClass?: string;
}

/**
 * Creates the DOM structure for a collapsible node header (used by File, Folder, etc.)
 */
export function createCollapsibleHeader({
    icon,
    label,
    collapsed,
    onToggle,
    containerClass = ''
}: CollapsibleHeaderConfig): { container: HTMLElement; placeholder: HTMLElement; toggleBtn: HTMLElement } {
    const container = document.createElement('div');
    // We keep 'file-content-node' for backward compatibility with existing CSS for now
    container.className = `file-content-node slash-command-node relative my-2 border-l-2 border-transparent transition-colors ${containerClass}`;

    if (collapsed) {
        container.classList.add('is-collapsed');
    }

    // 1. Toggle Button
    const toggleBtn = document.createElement('div');
    toggleBtn.contentEditable = 'false';
    toggleBtn.className =
        'absolute -left-5 top-0.5 w-5 h-5 flex items-center justify-center cursor-pointer text-muted-foreground hover:text-foreground transition-colors select-none z-10 chevron-wrapper';

    const rotateClass = collapsed ? '' : 'rotate-90';

    toggleBtn.innerHTML = renderToStaticMarkup(
        <ChevronRight
            size={14}
            className={`chevron-icon transition-transform duration-200 text-blue-500 ${rotateClass}`}
        />
    );

    toggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        onToggle();
    });
    container.appendChild(toggleBtn);

    // 2. Collapsed Placeholder
    const placeholder = document.createElement('div');
    const initialDisplay = collapsed ? 'flex' : 'hidden';
    placeholder.className = `collapsed-placeholder ${initialDisplay} items-center gap-2 px-2 py-0.5 bg-muted/50 hover:bg-muted/80 rounded-sm text-xs font-mono text-muted-foreground select-none cursor-pointer`;

    const iconHtml = renderToStaticMarkup(icon);

    placeholder.innerHTML = `
    <span class="flex items-center text-muted-foreground">${iconHtml}</span>
    <span class="node-label truncate">${label}</span>
    `;

    placeholder.addEventListener('click', (e) => {
        e.preventDefault();
        onToggle();
    });
    container.appendChild(placeholder);

    return { container, placeholder, toggleBtn };
}

/**
 * Updates the DOM state of a collapsible header
 */
export function updateCollapsibleHeader(dom: HTMLElement, collapsed: boolean): void {
    const placeholder = dom.querySelector('.collapsed-placeholder') as HTMLElement;
    const chevron = dom.querySelector('.chevron-icon');

    if (collapsed) {
        dom.classList.add('is-collapsed');
        chevron?.classList.remove('rotate-90');
        chevron?.classList.add('text-blue-500');

        if (placeholder) {
            placeholder.classList.remove('hidden');
            placeholder.classList.add('flex');
        }
    } else {
        dom.classList.remove('is-collapsed');
        chevron?.classList.add('rotate-90');
        chevron?.classList.remove('text-blue-500');

        if (placeholder) {
            placeholder.classList.add('hidden');
            placeholder.classList.remove('flex');
        }
    }
}
