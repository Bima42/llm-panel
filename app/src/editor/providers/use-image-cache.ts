import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatImage } from '@/types/TChat';
import { extensionToMime } from '@/editor/utils/image-utils';

interface UseImageCacheResult {
    imageBlobUrls: Map<string, string>;
    imageLoadErrors: Set<string>;
    addImageToCache: (uuid: string, blob: Blob, extension: string) => string;
}

export function useImageCache(
    chatId: string | null,
    chatImages: ChatImage[]
): UseImageCacheResult {
    const blobUrlsRef = useRef<Map<string, string>>(new Map());
    const imageExtensionsRef = useRef<Map<string, string>>(new Map());

    const [imageBlobUrls, setImageBlobUrls] = useState<Map<string, string>>(() => new Map());
    const [imageLoadErrors, setImageLoadErrors] = useState<Set<string>>(() => new Set());

    const latestImagesRef = useRef<ChatImage[]>(chatImages);
    useEffect(() => {
        latestImagesRef.current = chatImages;
    });

    const addImageToCache = useCallback((uuid: string, blob: Blob, extension: string): string => {
        const url = URL.createObjectURL(blob);
        blobUrlsRef.current.set(uuid, url);
        imageExtensionsRef.current.set(uuid, extension);
        setImageBlobUrls(new Map(blobUrlsRef.current));
        return url;
    }, []);

    useEffect(() => {
        let cancelled = false;
        const loadedUrls = new Map<string, string>();
        const failedIds = new Set<string>();

        if (chatImages?.length) {
            (async () => {
                for (const img of chatImages) {
                    if (cancelled) break;
                    try {
                        const buffer = await window.electronAPI.images.read(img.id, img.extension);
                        const blob = new Blob([new Uint8Array(buffer)], {
                            type: extensionToMime(img.extension)
                        });
                        loadedUrls.set(img.id, URL.createObjectURL(blob));
                        imageExtensionsRef.current.set(img.id, img.extension);
                    } catch (err) {
                        console.error(`Failed to load image ${img.id}`, err);
                        failedIds.add(img.id);
                    }
                }

                if (cancelled) {
                    loadedUrls.forEach((url) => URL.revokeObjectURL(url));
                    return;
                }

                loadedUrls.forEach((url, id) => blobUrlsRef.current.set(id, url));
                setImageBlobUrls(new Map(blobUrlsRef.current));
                if (failedIds.size > 0) {
                    setImageLoadErrors(new Set(failedIds));
                }
            })();
        }

        return () => {
            cancelled = true;

            const currentImageIds = new Set(latestImagesRef.current.map((img) => img.id));
            const orphans: Array<{ id: string; extension: string }> = [];

            for (const [uuid, ext] of imageExtensionsRef.current) {
                if (!currentImageIds.has(uuid)) {
                    orphans.push({ id: uuid, extension: ext });
                }
            }

            if (orphans.length > 0) {
                window.electronAPI.images.delete(orphans).catch((err) =>
                    console.warn('Failed to delete orphaned images:', err)
                );
            }

            blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
            blobUrlsRef.current = new Map();
            imageExtensionsRef.current = new Map();

            setImageBlobUrls(new Map());
            setImageLoadErrors(new Set());
        };
    }, [chatId]);

    return { imageBlobUrls, imageLoadErrors, addImageToCache };
}