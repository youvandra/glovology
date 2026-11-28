import type { LensView } from "../glasses/view";
import { LensPlate } from "./LensPlate";

// The phone's copy of the 576×288 lens, at the lens aspect ratio.
export function LensPreview({ view, live }: { view: LensView; live: boolean }) {
  return (
    <figure className="app-lens-frame w-full">
      <div
        className="flex aspect-[2/1] w-full flex-col justify-between app-lens overflow-hidden bg-lens p-4 app-lens-text font-mono text-lens-ink"
        role="img"
        aria-label={`Lens: ${view.header}. ${view.body}. ${view.next} ${view.footer}`}
      >
        <p className="truncate uppercase text-lens-dim">{view.header}</p>
        {view.plate ? (
          <div className="flex items-center gap-[2%]">
            <p className="line-clamp-4 w-1/2 whitespace-pre-line leading-snug">{view.body}</p>
            <LensPlate plate={view.plate} />
          </div>
        ) : (
          <p className="line-clamp-4 whitespace-pre-line leading-snug">{view.body}</p>
        )}
        {view.next !== "" && <p className="truncate text-lens-dim">{view.next}</p>}
        <p className="truncate text-lens-dim">{view.footer}</p>
      </div>
      <figcaption className="mt-3 font-mono text-site-tag uppercase text-ink-3">
        {live ? "Mirroring the glasses" : "Glasses not connected: this preview is the lens"}
      </figcaption>
    </figure>
  );
}
