// Loads and fully decodes a hero photo so the GPU upload doesn't stall a frame later.
export function loadPhoto(src, i) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = async () => {
      try {
        await img.decode();
      } catch {
        /* decode() can reject for already-decoded images */
      }
      resolve({ id: `photo-${i}`, image: img, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = reject;
    img.src = src;
  });
}
