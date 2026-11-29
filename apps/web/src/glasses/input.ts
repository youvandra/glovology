// Glasses input to run actions. Event shapes as observed on evenhub-simulator 0.9.5:
// a tap is a sysEvent with no eventType (protobuf drops CLICK_EVENT = 0), double tap is 3, long
// press 9 and release 10. Three gestures only: tap, double tap, hold. Swipes are ignored.

import { type EvenHubEvent, OsEventTypeList } from "@evenrealities/even_hub_sdk";

export type LensAction =
  | { type: "next" }
  | { type: "back" }
  | { type: "hold" }
  | { type: "release" }
  | { type: "menu"; id: number };

export const MENU = { endRun: 1 } as const;

export function toAction(event: EvenHubEvent): LensAction | null {
  if (event.menuItemClickEvent?.itemID) return { type: "menu", id: event.menuItemClickEvent.itemID };
  const source = event.sysEvent ?? event.textEvent ?? event.listEvent;
  if (!source) return null;
  if (event.sysEvent?.imuData) return null;
  switch (source.eventType) {
    case undefined:
    case OsEventTypeList.CLICK_EVENT:
      return { type: "next" };
    case OsEventTypeList.DOUBLE_CLICK_EVENT:
      return { type: "back" };
    // Hold records a voice note until release, hands still gloved; no words still flags the step.
    case OsEventTypeList.LONG_PRESS_EVENT:
      return { type: "hold" };
    case OsEventTypeList.LONG_PRESS_RELEASE_EVENT:
      return { type: "release" };
    default:
      return null;
  }
}
