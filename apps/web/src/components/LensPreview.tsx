import type { LensView } from "../glasses/view";

// The phone's copy of the 576×288 lens, at the lens aspect ratio.
export function LensPreview({ view, live }: { view: LensView; live: boolean }) {
  return (
    <figure className="w-full">
      <div
        className="flex aspect-[2/1] w-full flex-col justify-between overflow-hidden rounded-card bg-lens p-4 font-mono text-lens-ink"
        role="img"
        aria-label={`Lens: ${view.header}. ${view.body}. ${view.next} ${view.footer}`}
      >
        <p className="truncate text-app-label uppercase tracking-wider text-lens-dim">{view.header}</p>
        <p className="line-clamp-4 whitespace-pre-line text-app-title leading-snug">{view.body}</p>
        {view.next !== "" && <p className="truncate text-app-label text-lens-dim">{view.next}</p>}
        <p className="truncate text-app-body text-lens-dim">{view.footer}</p>
      </div>
      <figcaption className="mt-2 text-app-label text-ink-3">
        {live ? "Mirroring the glasses" : "Glasses not connected: this preview is the lens"}
      </figcaption>
    </figure>
  );
}
