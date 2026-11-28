// Draws a LensView on the glasses through the Even Hub bridge and forwards glasses input.
// Outside the Even app (a plain browser) there is no bridge, and the phone preview is the lens.

import {
  AudioInputSource,
  CreateStartUpPageContainer,
  type EvenAppBridge,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ImuReportPace,
  MenuContainerProperty,
  MenuItemProperty,
  OsEventTypeList,
  RebuildPageContainer,
  StartUpPageCreateResult,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
} from "@evenrealities/even_hub_sdk";
import { type LensAction, MENU, toAction } from "./input";
import { PLATE_HEIGHT, PLATE_WIDTH, type Plate, plateImage } from "./plate";
import type { Vec } from "./tilt";
import type { LensView } from "./view";
import { pcmBytes } from "./voice";

const BRIDGE_WAIT_MS = 2_500;
/** About four lens lines of ~65 characters fit the step slot; half that beside the plate. */
const MAX_BODY_CHARS = 260;
const MAX_BODY_CHARS_BESIDE_PLATE = 120;

type TextSlot = "header" | "body" | "next" | "footer";
type Slot = { id: number; name: TextSlot; y: number; height: number; capture: 0 | 1 };
type Layout = "text" | "plate";

const PLATE_ID = 5;
const PLATE_NAME = "plate";

// 576×288 lens: a header line, the step, a dim next-step line, and a timer line.
const SLOTS: Slot[] = [
  { id: 1, name: "header", y: 0, height: 36, capture: 0 },
  { id: 2, name: "body", y: 40, height: 148, capture: 1 },
  { id: 3, name: "next", y: 190, height: 38, capture: 0 },
  { id: 4, name: "footer", y: 232, height: 56, capture: 0 },
];

/** Brightness 0 to 4 (device default 4): the step brightest, the next step dimmest. */
const BRIGHTNESS: Record<TextSlot, number> = { header: 3, body: 4, next: 2, footer: 3 };

async function connectBridge(): Promise<EvenAppBridge | null> {
  // The SDK hands out a bridge object even in a plain browser; only the Even host injects this.
  if (!("flutter_inappwebview" in window)) return null;
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), BRIDGE_WAIT_MS));
  try {
    return await Promise.race([waitForEvenAppBridge(), timeout]);
  } catch {
    return null;
  }
}

let bridgeOnce: Promise<EvenAppBridge | null> | null = null;
let lensOnce: Promise<Lens | null> | null = null;

/** The Even host bridge, or null in a plain browser. Asked for once per page. */
export function getBridge(): Promise<EvenAppBridge | null> {
  bridgeOnce ??= connectBridge();
  return bridgeOnce;
}

/** The one lens for this page: setup, review and the run all draw on the same startup page. */
export function getLens(): Promise<Lens | null> {
  lensOnce ??= getBridge().then((bridge) => (bridge ? new Lens(bridge) : null));
  return lensOnce;
}

function clip(name: TextSlot, text: string, layout: Layout): string {
  const max = layout === "plate" ? MAX_BODY_CHARS_BESIDE_PLATE : MAX_BODY_CHARS;
  return name === "body" && text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const layoutOf = (view: LensView): Layout => (view.plate ? "plate" : "text");
const plateKey = (plate?: Plate) => (plate ? `${plate.done}/${plate.total}` : "");

/**
 * The page for a layout. Beside the plate the step text takes the left half and the map the right
 * half of the step slot; the SDK caps an image container at 288×144.
 */
function pageFor(view: LensView, layout: Layout) {
  const textObject = SLOTS.map(
    (s) =>
      new TextContainerProperty({
        xPosition: 0,
        yPosition: s.y,
        width: layout === "plate" && s.name === "body" ? 576 - PLATE_WIDTH : 576,
        height: s.height,
        containerID: s.id,
        containerName: s.name,
        zOrderIndex: s.id,
        content: clip(s.name, view[s.name], layout),
        textColor: BRIGHTNESS[s.name],
        isEventCapture: s.capture,
      }),
  );
  const imageObject =
    layout === "plate"
      ? [
          new ImageContainerProperty({
            xPosition: 576 - PLATE_WIDTH,
            yPosition: 40,
            width: PLATE_WIDTH,
            height: PLATE_HEIGHT,
            containerID: PLATE_ID,
            containerName: PLATE_NAME,
            zOrderIndex: PLATE_ID,
          }),
        ]
      : [];
  return {
    containerTotalNum: textObject.length + imageObject.length,
    textObject,
    ...(imageObject.length > 0 ? { imageObject } : {}),
    menuObject: new MenuContainerProperty({
      menuItems: [
        new MenuItemProperty({ itemName: "Start timers", itemID: MENU.startTimers }),
        new MenuItemProperty({ itemName: "Undo last note", itemID: MENU.undoNote }),
        new MenuItemProperty({ itemName: "End run", itemID: MENU.endRun }),
      ],
    }),
  };
}

export class Lens {
  private shown: LensView | null = null;
  private ready = false;
  private layout: Layout = "text";
  private plateShown = "";
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly bridge: EvenAppBridge) {}

  onAction(handler: (action: LensAction) => void): () => void {
    return this.bridge.onEvenHubEvent((event) => {
      const action = toAction(event);
      if (action) handler(action);
    });
  }

  /** Reports when the glasses go on or come off the head. */
  onWear(handler: (wearing: boolean) => void): () => void {
    return this.bridge.onDeviceStatusChanged((status) => {
      if (status.isWearing !== undefined) handler(status.isWearing);
    });
  }

  /** Glasses microphone on or off. Resolves false when the host refuses. */
  mic(open: boolean): Promise<boolean> {
    return this.bridge.audioControl(open, AudioInputSource.Glasses).catch(() => false);
  }

  /** Forwards each chunk of glasses microphone PCM while the mic is on. */
  onAudio(handler: (pcm: Uint8Array) => void): () => void {
    return this.bridge.onEvenHubEvent((event) => {
      const pcm = event.audioEvent ? pcmBytes(event.audioEvent.audioPcm) : null;
      if (pcm && pcm.length > 0) handler(pcm);
    });
  }

  /** Forgets what is on the lens, so the next draw sends every line again. */
  invalidate(): void {
    this.shown = null;
    this.plateShown = "";
  }

  /** Turns on IMU reports and forwards each sample. Returns a function that turns them off. */
  onImu(handler: (sample: Vec) => void): () => void {
    const off = this.bridge.onEvenHubEvent((event) => {
      const sys = event.sysEvent;
      if (sys?.eventType !== OsEventTypeList.IMU_DATA_REPORT || !sys.imuData) return;
      const { x, y, z } = sys.imuData;
      if (x === undefined || y === undefined || z === undefined) return;
      handler({ x, y, z });
    });
    this.bridge.imuControl(true, ImuReportPace.P500).catch(() => undefined);
    return () => {
      off();
      this.bridge.imuControl(false).catch(() => undefined);
    };
  }

  /** Draws in call order, so a slow bridge call never lets an older view land after a newer one. */
  draw(view: LensView): Promise<void> {
    this.queue = this.queue.catch(() => undefined).then(() => this.drawNow(view));
    return this.queue;
  }

  private async drawNow(view: LensView): Promise<void> {
    const layout = layoutOf(view);
    if (!this.ready || layout !== this.layout) {
      const page = pageFor(view, layout);
      // After a page reload the startup page already exists, and a layout change needs a new page.
      const created = this.ready
        ? null
        : await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
      if (created !== StartUpPageCreateResult.success) {
        await this.bridge.rebuildPageContainer(new RebuildPageContainer(page));
      }
      this.ready = true;
      this.layout = layout;
      this.shown = view;
      this.plateShown = "";
      await this.drawPlate(view.plate);
      return;
    }
    for (const slot of SLOTS) {
      const next = view[slot.name];
      if (this.shown?.[slot.name] === next) continue;
      await this.bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: slot.id,
          containerName: slot.name,
          content: clip(slot.name, next, layout),
        }),
      );
    }
    this.shown = view;
    await this.drawPlate(view.plate);
  }

  /** Sends the map only when a tap changed it: an image update takes most of a second. */
  private async drawPlate(plate?: Plate): Promise<void> {
    const key = plateKey(plate);
    if (!plate || key === this.plateShown) return;
    await this.bridge.updateImageRawData(
      new ImageRawDataUpdate({
        containerID: PLATE_ID,
        containerName: PLATE_NAME,
        imageData: Array.from(plateImage(plate)),
      }),
    );
    this.plateShown = key;
  }
}
