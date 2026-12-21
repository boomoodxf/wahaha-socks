type CloseFn = () => void;

const stack: CloseFn[] = [];

export const pushOverlay = (close: CloseFn) => {
  stack.push(close);
  return () => {
    const index = stack.lastIndexOf(close);
    if (index >= 0) stack.splice(index, 1);
  };
};

export const closeTopOverlay = () => {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top();
  return true;
};
