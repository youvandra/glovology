import { useEffect, useRef } from "react";
import { PLATE_HEIGHT, PLATE_WIDTH, type Plate, plateImage } from "../glasses/plate";

// The phone's copy of the lens plate map: the same Gray8 pixels the glasses get, drawn as the
// brightness of the lens ink colour.
export function LensPlate({ plate }: { plate: Plate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const [r = 0, g = 255, b = 0] = (getComputedStyle(canvas).color.match(/\d+/g) ?? []).map(Number);
    const gray = plateImage(plate);
    const image = ctx.createImageData(PLATE_WIDTH, PLATE_HEIGHT);
    gray.forEach((v, i) => {
      image.data.set([r, g, b, v], i * 4);
    });
    ctx.putImageData(image, 0, 0);
  }, [plate]);
  return (
    <canvas
      ref={ref}
      width={PLATE_WIDTH}
      height={PLATE_HEIGHT}
      className="aspect-[2/1] w-1/2 shrink-0 text-lens-ink"
      aria-label={`${plate.done} of ${plate.total} done`}
    />
  );
}
