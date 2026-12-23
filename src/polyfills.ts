const rethrowLater = (error: unknown) => {
  setTimeout(() => {
    throw error;
  }, 0);
};

const runMicrotask = async (task: () => void) => {
  await Promise.resolve();
  task();
};

if (typeof globalThis.queueMicrotask !== "function") {
  globalThis.queueMicrotask = (task) => {
    const handleFailure = async () => {
      try {
        await runMicrotask(task);
      } catch (error) {
        rethrowLater(error);
      }
    };

    void handleFailure();
  };
}
