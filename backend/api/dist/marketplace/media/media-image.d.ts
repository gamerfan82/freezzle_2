export type SupportedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';
export type SupportedImageExtension = 'jpg' | 'png' | 'webp';
export interface DetectedImageType {
    mimeType: SupportedImageMimeType;
    extension: SupportedImageExtension;
}
export interface ValidatedImage extends DetectedImageType {
    byteSize: number;
    width: number;
    height: number;
}
export declare function extensionForMimeType(mimeType: string): SupportedImageExtension | null;
export declare function mimeTypeForExtension(extension: string): SupportedImageMimeType | null;
export declare function detectImageType(buffer: Buffer): DetectedImageType | null;
export declare function validateImageBuffer(buffer: Buffer): ValidatedImage;
