let pendingScrollReset = false;

/**
 * Ask Home to jump back to the top the next time it becomes visible again,
 * e.g. right after a new product is added (new items are prepended to the grid).
 */
export const requestHomeScrollReset = () => {
  pendingScrollReset = true;
};

export const consumeHomeScrollReset = () => {
  if (!pendingScrollReset) return false;
  pendingScrollReset = false;
  return true;
};
