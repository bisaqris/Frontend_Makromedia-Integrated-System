type Listener = () => void;

let pendingCount = 0;
const listeners = new Set<Listener>();

const emit = () => {
  listeners.forEach((listener) => listener());
};

export const startApiLoading = () => {
  pendingCount += 1;
  emit();
};

export const endApiLoading = () => {
  pendingCount = Math.max(0, pendingCount - 1);
  emit();
};

export const subscribeApiLoading = (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getApiLoadingSnapshot = () => pendingCount;
