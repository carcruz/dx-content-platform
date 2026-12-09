// File type detection from content (magic bytes), never from the name or the declared
// type (S08). Also reads image dimensions from the headers, so no image library is needed.

export interface ImageInfo {
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
  width: number;
  height: number;
}

const ascii = (b: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...b.subarray(start, end));

/** The image type and size, or null if `b` is not a PNG, JPEG or WebP. */
export function sniffImage(b: Uint8Array): ImageInfo | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // PNG: 8-byte signature, then the IHDR chunk with width and height.
  if (b.length >= 24 && ascii(b, 1, 4) === 'PNG' && b[0] === 0x89 && ascii(b, 12, 16) === 'IHDR') {
    return { mime: 'image/png', ext: 'png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  // JPEG: SOI marker, then segments until a start-of-frame (SOFn) segment.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xff) {
        i++;
        continue;
      }
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) {
        return {
          mime: 'image/jpeg',
          ext: 'jpg',
          height: view.getUint16(i + 5),
          width: view.getUint16(i + 7),
        };
      }
      i += 2 + view.getUint16(i + 2);
    }
    return null;
  }
  // WebP: RIFF container with a VP8, VP8L or VP8X chunk.
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') {
    const chunk = ascii(b, 12, 16);
    const webp = (width: number, height: number): ImageInfo => ({
      mime: 'image/webp',
      ext: 'webp',
      width,
      height,
    });
    if (chunk === 'VP8 ') {
      return webp(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    }
    if (chunk === 'VP8L') {
      const bits = view.getUint32(21, true);
      return webp((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    if (chunk === 'VP8X') {
      const w = 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16));
      const h = 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16));
      return webp(w, h);
    }
  }
  return null;
}

/** True if `b` starts with the PDF signature. */
export const isPdf = (b: Uint8Array): boolean => b.length >= 5 && ascii(b, 0, 5) === '%PDF-';
