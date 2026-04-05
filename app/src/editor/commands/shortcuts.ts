import { IS_APPLE } from '@/editor/utils/environment';

export function controlOrMeta(metaKey: boolean, ctrlKey: boolean): boolean {
    return IS_APPLE ? metaKey : ctrlKey;
}

export function isSendMessage(event: KeyboardEvent): boolean {
    const { metaKey, ctrlKey, shiftKey, altKey } = event;
    return controlOrMeta(metaKey, ctrlKey) && !shiftKey && !altKey;
}

export function isInsertMessageBadge(event: KeyboardEvent): boolean {
    const { metaKey, ctrlKey, shiftKey, altKey } = event;
    return shiftKey && !altKey && !controlOrMeta(metaKey, ctrlKey);
}