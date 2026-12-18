export type RequestOptions = { method?: string; body?: unknown; signal?: AbortSignal };
export type Transport = (path: string, options: RequestOptions) => Promise<unknown>;

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function problem(status: number, message: string): never {
  throw new ApiError(status, message);
}
