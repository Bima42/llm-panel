import fs from 'node:fs/promises';
import path from 'node:path';

export const IMAGES_FOLDER = path.join(__dirname, '../../../database/images');

export async function saveImage(
    uuid: string,
    extension: string,
    buffer: Uint8Array,
    maxSizeMB: number
): Promise<void> {
    const maxBytes = maxSizeMB * 1024 * 1024;
    if (buffer.byteLength > maxBytes) {
        throw new Error(`Image size exceeds the maximum allowed size of ${maxSizeMB}MB`);
    }
    const filePath = path.join(IMAGES_FOLDER, `${uuid}.${extension}`);
    await fs.writeFile(filePath, Buffer.from(buffer));
}

export async function readImage(uuid: string, extension: string): Promise<Buffer> {
    const filePath = path.join(IMAGES_FOLDER, `${uuid}.${extension}`);
    return fs.readFile(filePath);
}

export async function deleteImages(
    entries: Array<{ id: string; extension: string }>
): Promise<void> {
    await Promise.all(
        entries.map(async ({ id, extension }) => {
            const filePath = path.join(IMAGES_FOLDER, `${id}.${extension}`);
            try {
                await fs.unlink(filePath);
            } catch (error: any) {
                if (error.code !== 'ENOENT') throw error;
            }
        })
    );
}