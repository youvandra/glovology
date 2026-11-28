// Glasses input to run actions. Event shapes as observed on evenhub-simulator 0.9.5:
// a tap is a sysEvent with no eventType (protobuf drops CLICK_EVENT = 0), swipes arrive as
// textEvent 1/2, double tap is 3, long press 9 and release 10.

import { type EvenHubEvent, OsEventTypeList } from "@evenrealities/even_hub_sdk";

export type LensAction =
  | { type: "next" }
  | { type: "back" }
  | { type: "timers" }
  | { type: "source" }
  | { type: "hold" }
  | { type: "release" }
  | { type: "menu"; id: number };

export const MENU = { startTimers: 1, undoNote: 2, endRun: 3 } as const;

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
    case OsEventTypeList.SCROLL_BOTTOM_EVENT:
      return { type: "timers" };
    case OsEventTypeList.SCROLL_TOP_EVENT:
      return { type: "source" };
    // Hold flags a deviation, hands still gloved, and records a voice note until release.
    case OsEventTypeList.LONG_PRESS_EVENT:
      return { type: "hold" };
    case OsEventTypeList.LONG_PRESS_RELEASE_EVENT:
      return { type: "release" };
    default:
      return null;
  }
}
