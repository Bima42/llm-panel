interface StateWithLoading {
    isLoading: boolean;
  }
  
  /**
   * Executes an async action and handles loading state automatically
   *
   * @param set - Store set function
   * @param action - Async action to execute
   */
  export const asyncAction = async <T extends StateWithLoading, R = void>(
    set: (state: Partial<T>) => void,
    action: () => Promise<R>
  ): Promise<R> => {
    // Set loading to true
    set({ isLoading: true } as Partial<T>);
  
    try {
      const result = await action();
      return result;
    } finally {
      // Always set loading to false
      set({ isLoading: false } as Partial<T>);
    }
  };