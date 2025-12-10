import { CAN_USE_DOM } from './can-use-dom';

declare global {
    interface Window {
        env?: {
            isMac: boolean;
        };
    }
}

export const IS_APPLE: boolean = CAN_USE_DOM && (window.env?.isMac ?? /Mac|iPod|iPhone|iPad/.test(navigator.userAgent));
