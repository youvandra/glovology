// A photo of a printed protocol, from the Even app's camera or the browser's file picker, shrunk
// to a JPEG data URL the server's image model can read. Text stays sharp at 1600 px on the long side.

import { getBridge } from "../glasses/lens";

const LONG_SIDE = 1600;
const QUALITY = 0.85;

/** Opens the Even app camera. null outside the Even app or when the scientist cancels. */
export async function photoFromEvenApp(): Promise<string | null> {
  const bridge = await getBridge();
  if (!bridge) return null;
  const asset = await bridge.captureImageFromCamera().catch(() => null);
  if (!asset?.base64) return null;
  const base64 = asset.base64.replace(/^data:[^,]*,/, "");
  return shrink(`data:${asset.mimeType || "image/jpeg"};base64,${base64}`);
}

export function shrinkFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => shrink(String(reader.result)).then(resolve, reject);
    reader.onerror = () => reject(new Error("That photo could not be read."));
    reader.readAsDataURL(file);
  });
}

function shrink(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, LONG_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("This phone cannot prepare the photo."));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", QUALITY));
    };
    img.onerror = () => reject(new Error("That file is not a photo this phone can open."));
    img.src = src;
  });
}
