export const GAMEPLAY_EVENT_TYPES = Object.freeze([
  "move",
  "finish",
  "win",
  "capture",
  "power-boost",
  "power-swap"
]);

const eventTypeSet = new Set(GAMEPLAY_EVENT_TYPES);

export function isGameplayEventType(type) {
  return eventTypeSet.has(type);
}
