// Draws a LensView on the glasses through the Even Hub bridge and forwards glasses input.
// Outside the Even app (a plain browser) there is no bridge, and the phone preview is the lens.

import {
  CreateStartUpPageContainer,
  type EvenAppBridge,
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
import type { Vec } from "./tilt";
import type { LensView } from "./view";

const BRIDGE_WAIT_MS = 2_500;
/** About four lens lines of ~65 characters fit the step slot. */
const MAX_BODY_CHARS = 260;

type Slot = { id: number; name: keyof LensView; y: number; height: number; capture: 0 | 1 };

// 576×288 lens: a header line, the step, a dim next-step line, and a timer line.
const SLOTS: Slot[] = [
  { id: 1, name: "header", y: 0, height: 36, capture: 0 },
  { id: 2, name: "body", y: 40, height: 148, capture: 1 },
  { id: 3, name: "next", y: 190, height: 38, capture: 0 },
  { id: 4, name: "footer", y: 232, height: 56, capture: 0 },
];

/** Brightness 0 to 4 (device default 4): the step brightest, the next step dimmest. */
const BRIGHTNESS: Record<keyof LensView, number> = { header: 3, body: 4, next: 2, footer: 3 };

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

function clip(name: keyof LensView, text: string): string {
  return name === "body" && text.length > MAX_BODY_CHARS ? `${text.slice(0, MAX_BODY_CHARS - 1)}…` : text;
}

export class Lens {
  private shown: LensView | null = null;
  private ready = false;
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

  /** Forgets what is on the lens, so the next draw sends every line again. */
  invalidate(): void {
    this.shown = null;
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
    if (!this.ready) {
      const textObject = SLOTS.map(
        (s) =>
          new TextContainerProperty({
            xPosition: 0,
            yPosition: s.y,
            width: 576,
            height: s.height,
            containerID: s.id,
            containerName: s.name,
            zOrderIndex: s.id,
            content: clip(s.name, view[s.name]),
            textColor: BRIGHTNESS[s.name],
            isEventCapture: s.capture,
          }),
      );
      const page = {
        containerTotalNum: SLOTS.length,
        textObject,
        menuObject: new MenuContainerProperty({
          menuItems: [
            new MenuItemProperty({ itemName: "Start timers", itemID: MENU.startTimers }),
            new MenuItemProperty({ itemName: "Undo last note", itemID: MENU.undoNote }),
            new MenuItemProperty({ itemName: "End run", itemID: MENU.endRun }),
          ],
        }),
      };
      const created = await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
      // After a page reload the startup page already exists, so rebuild it instead.
      if (created !== StartUpPageCreateResult.success) {
        await this.bridge.rebuildPageContainer(new RebuildPageContainer(page));
      }
      this.ready = true;
      this.shown = view;
      return;
    }
    for (const slot of SLOTS) {
      const next = view[slot.name];
      if (this.shown?.[slot.name] === next) continue;
      await this.bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: slot.id,
          containerName: slot.name,
          content: clip(slot.name, next),
        }),
      );
    }
    this.shown = view;
  }
}
