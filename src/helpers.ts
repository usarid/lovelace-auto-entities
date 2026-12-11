export const loadHaForm = async () => {
  if (customElements.get("ha-form")) return;

  const helpers = await (window as any).loadCardHelpers?.();
  if (!helpers) return;
  const card = await helpers.createCardElement({ type: "entity" });
  if (!card) return;
  await card.getConfigElement();
};

export const compare_deep = (a: any, b: any) => {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (!(a instanceof Object && b instanceof Object)) return false;
  for (const x in a) {
    if (!a.hasOwnProperty(x)) continue;
    if (!b.hasOwnProperty(x)) return false;
    if (a[x] === b[x]) continue;
    if (typeof a[x] !== "object") return false;
    if (!compare_deep(a[x], b[x])) return false;
  }
  for (const x in b) {
    if (!b.hasOwnProperty(x)) continue;
    if (!a.hasOwnProperty(x)) return false;
  }
  return true;
};

(window as any).autoEntities_cache = (window as any).autoEntities_cache ?? {};
const cache = (window as any).autoEntities_cache;

// Each registry is fetched once per page and shared by every card. A fetch can
// fail, e.g. with "Connection lost" when the websocket drops while it is in
// flight. A failed fetch is kept only until a retry time (5 s, doubling up to
// 60 s while fetches keep failing), so the cards recover once the connection
// is back, without a page reload and without more than one fetch per registry
// at a time.
const RETRY_MIN_MS = 5000;
const RETRY_MAX_MS = 60000;
const watched = new WeakSet<Promise<any>>();
const retryAt: Record<string, number> = {};
const retryDelay: Record<string, number> = {};

function watch(key: string, promise: Promise<any>) {
  if (watched.has(promise)) return;
  watched.add(promise);
  promise.then(
    () => {
      if (cache[key] === promise) retryDelay[key] = 0;
    },
    () => {
      if (cache[key] !== promise) return;
      const delay = retryDelay[key]
        ? Math.min(retryDelay[key] * 2, RETRY_MAX_MS)
        : RETRY_MIN_MS;
      retryDelay[key] = delay;
      retryAt[key] = Date.now() + delay;
    }
  );
}

function getRegistry(hass, key: string, type: string) {
  if (cache[key] && retryAt[key] && Date.now() >= retryAt[key]) {
    cache[key] = undefined;
    retryAt[key] = 0;
  }
  cache[key] = cache[key] ?? hass.callWS({ type });
  watch(key, cache[key]);
  return cache[key];
}

export function getAreas(hass) {
  return getRegistry(hass, "areas", "config/area_registry/list");
}
export function getFloors(hass) {
  return getRegistry(hass, "floors", "config/floor_registry/list");
}
export function getDevices(hass) {
  return getRegistry(hass, "devices", "config/device_registry/list");
}
export function getEntities(hass) {
  return getRegistry(hass, "entities", "config/entity_registry/list");
}
export function getLabels(hass) {
  return getRegistry(hass, "labels", "config/label_registry/list");
}

// Debugging helper
// (window as any).AutoEntities = {
//   getAreas,
//   getDevices,
//   getEntities,
//   getLabels,
//   getFloors,
// };
