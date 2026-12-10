declare module 'potrace' {
  const potrace: {
    trace(
      file: Buffer | string,
      options: Record<string, unknown>,
      callback: (err: Error | null, svg: string) => void
    ): void;
    Potrace: new (options?: Record<string, unknown>) => unknown;
    Posterizer: unknown;
  };
  export = potrace;
}
