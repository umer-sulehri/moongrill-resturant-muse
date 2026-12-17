/**
 * Upload content sniffing (Phase 12). The browser-supplied MIME type is
 * attacker-controlled, so verify the file's magic bytes match an allowed
 * image/PDF type before anything is written to disk.
 */
export type SniffedType = 'jpg' | 'png' | 'webp' | 'gif' | 'pdf';

export function sniffFileType(buf: Buffer): SniffedType | null {
  if (buf.length < 5) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  const gif = buf.subarray(0, 6).toString('ascii');
  if (gif === 'GIF87a' || gif === 'GIF89a') return 'gif';
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf';
  return null;
}
