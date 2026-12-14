const RETRYABLE_MYSQL_ERRORS = new Set([1205, 1213]);

function mysqlErrorNumber(error: unknown) {
  if (!error || typeof error !== "object") return undefined;
  const candidate = error as { errno?: unknown; cause?: { errno?: unknown } };
  const value = candidate.errno ?? candidate.cause?.errno;
  return typeof value === "number" ? value : undefined;
}

export async function withDeadlockRetry<T>(operation: () => Promise<T>, maxAttempts = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const retryable = RETRYABLE_MYSQL_ERRORS.has(mysqlErrorNumber(error) ?? -1);
      if (!retryable || attempt === maxAttempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * 2 ** (attempt - 1) + Math.random() * 25));
    }
  }
  throw lastError;
}
