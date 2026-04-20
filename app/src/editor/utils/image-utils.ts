export type ImageExtension = 'png' | 'jpg' | 'webp' | 'gif';

export const MIME_TO_EXT: Record<string, ImageExtension> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif'
};

export const EXT_TO_MIME: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif'
};

export function mimeToExtension(mime: string): ImageExtension | null {
    return MIME_TO_EXT[mime] ?? null;
}

export function extensionToMime(extension: string): string {
    return EXT_TO_MIME[extension] ?? 'application/octet-stream';
}

export function loadImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Cannot read image dimensions'));
        };
        img.src = url;
    });
}