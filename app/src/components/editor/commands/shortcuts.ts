import { IS_APPLE } from '@/components/editor/utils/environment';

export function controlOrMeta(metaKey: boolean, ctrlKey: boolean): boolean {
    return IS_APPLE ? metaKey : ctrlKey;
}

export function isSendMessage(event: KeyboardEvent): boolean {
    const { metaKey, ctrlKey, shiftKey, altKey } = event;
    // Cmd/Ctrl + Enter, no Shift, no Alt
    return controlOrMeta(metaKey, ctrlKey) && !shiftKey && !altKey;
}
