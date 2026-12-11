/**
 * ຫຍໍ້ພາບກ່ອນອັບໂຫຼດ ເພື່ອປະຢັດພື້ນທີ່ Storage (Free Tier ~1 GB)
 * - ສະເພາະ PNG / JPG / WEBP ທີ່ໃຫຍ່ກວ່າ MIN_BYTES
 * - ຫຍໍ້ດ້ານຍາວສຸດບໍ່ໃຫ້ເກີນ MAX_DIMENSION ແລ້ວແປງເປັນ WebP (ບໍ່ຮອງຮັບ → JPEG)
 * - ຖ້າຫຍໍ້ແລ້ວບໍ່ເລັກລົງ ຫຼື ເກີດຂໍ້ຜິດພາດ ຈະໃຊ້ໄຟລ໌ເດີມ (ບໍ່ຂັດການອັບໂຫຼດ)
 */
export const MAX_DIMENSION = 1920;
export const MIN_BYTES = 200 * 1024;
const QUALITY = 0.85;
const COMPRESSIBLE = new Set(['image/png', 'image/jpeg', 'image/webp']);

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

/** ຂະໜາດໃໝ່ທີ່ຮັກສາອັດຕາສ່ວນ ດ້ານຍາວສຸດບໍ່ເກີນ max */
export function fitWithin(width: number, height: number, max = MAX_DIMENSION): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function renameExt(name: string, ext: string): string {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}.${ext}`;
}

export async function compressImage(file: File, type: string): Promise<File> {
  if (!COMPRESSIBLE.has(type) || file.size < MIN_BYTES || typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file);
    const { width, height } = fitWithin(bmp.width, bmp.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) { bmp.close(); return file; }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, width, height);

    let blob = await toBlob(canvas, 'image/webp');
    let outType = 'image/webp';
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') {
      // ເບົາເຊີທີ່ບໍ່ຮອງຮັບ WebP: ໃຊ້ JPEG (ບໍ່ມີພື້ນໂປ່ງໃສ ຈຶ່ງຕື່ມພື້ນຂາວ)
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      blob = await toBlob(canvas, 'image/jpeg');
      outType = 'image/jpeg';
      ext = 'jpg';
    }
    bmp.close();
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], renameExt(file.name, ext), { type: outType, lastModified: file.lastModified });
  } catch {
    return file;
  }
}
