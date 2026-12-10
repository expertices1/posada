/**
 * Fuente única de verdad del estado de la aplicación.
 * Store mínimo: get / set (parche superficial) / subscribe.
 */
export function createStore(initial) {
  let state = { ...initial };
  const listeners = new Set();

  return {
    get: () => state,
    set(patch) {
      const prev = state;
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      listeners.forEach((fn) => fn(state, prev));
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** Pantallas válidas */
export const SCREENS = Object.freeze(['welcome', 'camera', 'editor', 'result']);

/**
 * Estado inicial.
 * - camera.status: idle | starting | live | error
 * - capture: idle | counting | capturing   (bloquea dobles disparos)
 */
export const initialState = {
  screen: 'welcome',
  frame: { status: 'loading', width: 0, height: 0, image: null },
  camera: { status: 'idle', facing: 'user', mirrored: false, canSwitch: false, error: null },
  timer: 0,
  capture: 'idle',
  source: null,            // 'camera' | 'gallery' — de dónde salió el resultado
  result: null,            // { canvas, blob, url, file, format, fileName }
  format: 'jpeg',
};

export const store = createStore(initialState);
