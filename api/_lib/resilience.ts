import { createHash, randomUUID } from "node:crypto";

type CacheEntry<T> = {
  value: T;
  freshUntil: number;
  staleUntil: number;
};

type IdempotentResult = {
  status: number;
  body: unknown;
  headers: Record<string, string>;
};

type IdempotencyEntry = {
  fingerprint: string;
  expiresAt: number;
  promise: Promise<IdempotentResult>;
};

type QueueRecord = {
  id: string;
  type: string;
  occurredAt: string;
  payload: Record<string, unknown>;
  attempts: number;
  error?: string;
};

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
const idempotency = new Map<string, IdempotencyEntry>();
const outbox: QueueRecord[] = [];
const deadLetterQueue: QueueRecord[] = [];
const MAX_QUEUE_SIZE = 500;

const prune = () => {
  const now = Date.now();
  for (const [key, entry] of cache) if (entry.staleUntil <= now) cache.delete(key);
  for (const [key, entry] of idempotency) if (entry.expiresAt <= now) idempotency.delete(key);
};

const boundedPush = (queue: QueueRecord[], record: QueueRecord) => {
  queue.push(record);
  if (queue.length > MAX_QUEUE_SIZE) queue.splice(0, queue.length - MAX_QUEUE_SIZE);
};

export const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex");

export const enqueueOutbox = (type: string, payload: Record<string, unknown>) => {
  boundedPush(outbox, {
    id: randomUUID(),
    type,
    occurredAt: new Date().toISOString(),
    payload,
    attempts: 0,
  });
};

export const enqueueDeadLetter = (type: string, payload: Record<string, unknown>, error: unknown) => {
  boundedPush(deadLetterQueue, {
    id: randomUUID(),
    type,
    occurredAt: new Date().toISOString(),
    payload,
    attempts: 1,
    error: String(error instanceof Error ? error.message : error).slice(0, 300),
  });
};

export const cachedQuery = async <T>(
  key: string,
  loader: () => Promise<T>,
  options: { freshMs: number; staleMs: number },
): Promise<T> => {
  prune();
  const now = Date.now();
  const existing = cache.get(key) as CacheEntry<T> | undefined;
  if (existing?.freshUntil && existing.freshUntil > now) return existing.value;

  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return existing && existing.staleUntil > now ? existing.value : running;

  const refresh = loader()
    .then((value) => {
      cache.set(key, {
        value,
        freshUntil: Date.now() + options.freshMs,
        staleUntil: Date.now() + options.freshMs + options.staleMs,
      });
      return value;
    })
    .catch((error) => {
      enqueueDeadLetter("query.refresh.failed", { cacheKey: key }, error);
      if (existing && existing.staleUntil > Date.now()) return existing.value;
      throw error;
    })
    .finally(() => inFlight.delete(key));

  inFlight.set(key, refresh);
  return existing && existing.staleUntil > now ? existing.value : refresh;
};

export class IdempotencyConflictError extends Error {}

export const executeIdempotent = async (
  key: string,
  requestFingerprint: string,
  operation: () => Promise<IdempotentResult>,
  ttlMs = 10 * 60_000,
) => {
  prune();
  const existing = idempotency.get(key);
  if (existing) {
    if (existing.fingerprint !== requestFingerprint) {
      throw new IdempotencyConflictError("A chave de idempotência já foi usada com outro payload");
    }
    return { result: await existing.promise, replayed: true };
  }

  const promise = operation().catch((error) => {
    idempotency.delete(key);
    enqueueDeadLetter("command.failed", { idempotencyKeyHash: fingerprint(key) }, error);
    throw error;
  });
  idempotency.set(key, {
    fingerprint: requestFingerprint,
    expiresAt: Date.now() + ttlMs,
    promise,
  });
  return { result: await promise, replayed: false };
};

export const resilienceSnapshot = () => ({
  cacheEntries: cache.size,
  inFlightQueries: inFlight.size,
  idempotencyEntries: idempotency.size,
  outboxPending: outbox.length,
  deadLetters: deadLetterQueue.length,
});
