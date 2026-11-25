// Match the Web Locks guarantee each isolated fixture needs: requests for one
// name run sequentially, while a nested lock on another name can proceed.
export function installFixtureLocks() {
  const tails = new Map();
  const manager = {
    request(name, callback) {
      const next = (tails.get(name) ?? Promise.resolve()).then(callback);
      tails.set(
        name,
        next.catch(() => {})
      );
      return next;
    },
  };
  Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, writable: true, value: manager });
  return manager;
}
