import { IS_APPLE } from '@/components/editor/utils/environment';

export function controlOrMeta(metaKey: boolean, ctrlKey: boolean): boolean {
    return IS_APPLE ? metaKey : ctrlKey;
}
