/**
 * @file rateLimiter.ts
 * @description Rate limiting utilities for managing API request throttling with atomic slot reservation.
 * @author tkozzer
 * @module rateLimiter
 */

/**
 * Rate limit profile configurations for the setlist.fm API.
 */
export enum RateLimitProfile {
  /** Standard profile: 2 requests/second, 1,440 requests/day */
  STANDARD = "standard",
  /** Premium profile: 16 requests/second, 50,000 requests/day */
  PREMIUM = "premium",
  /** No rate limiting (advanced users) */
  DISABLED = "disabled",
}

/**
 * Rate limit configuration.
 */
export type RateLimitConfig = {
  /** Rate limit profile to use */
  profile: RateLimitProfile;
  /** Requests per second (overrides profile if specified) */
  requestsPerSecond?: number;
  /** Requests per day (overrides profile if specified) */
  requestsPerDay?: number;
  /** Whether to queue requests when rate limited */
  queueRequests?: boolean;
  /** Maximum queue size for requests */
  maxQueueSize?: number;
  /** Callback for when rate limit is approached */
  onRateLimitApproached?: (remaining: number, resetTime: number) => void;
  /** Callback for when rate limit is exceeded */
  onRateLimitExceeded?: (retryAfter: number) => void;
};

/**
 * Queued request entry awaiting a rate-limit slot.
 */
type QueuedRequest = {
  /** Releases the caller once a slot is reserved */
  resolve: () => void;
  /** Settles the caller if slot acquisition or callbacks throw */
  reject: (error: Error) => void;
  /** Detaches any abort listener registered for this entry */
  cleanup: () => void;
};

/**
 * Rate limit state tracking.
 */
type RateLimitState = {
  /** Requests made in current second */
  requestsThisSecond: number;
  /** Timestamp index of current second window */
  currentSecondWindow: number;
  /** Requests made in current day */
  requestsThisDay: number;
  /** Timestamp index of current day window */
  currentDayWindow: number;
  /** Queue of pending requests */
  requestQueue: Array<QueuedRequest>;
  /** Whether currently processing queue */
  processingQueue: boolean;
};

/**
 * Rate limit status information.
 */
export type RateLimitStatus = {
  /** Current rate limit profile */
  profile: RateLimitProfile;
  /** Whether a request can be made immediately */
  canMakeRequest: boolean;
  /** Requests made in current second */
  requestsThisSecond: number;
  /** Maximum requests per second */
  secondLimit?: number;
  /** Requests made in current day */
  requestsThisDay: number;
  /** Maximum requests per day */
  dayLimit?: number;
  /** Current queue size */
  queueSize: number;
  /** Milliseconds until next request can be made */
  retryAfter?: number;
};

const MS_PER_SECOND = 1000;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Normalizes an aborted `AbortSignal` reason into an `Error` instance.
 *
 * @param {AbortSignal} signal - Aborted signal.
 * @returns {Error} Abort error instance.
 */
function createAbortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) {
    return signal.reason;
  }

  return new DOMException(
    typeof signal.reason === "string" && signal.reason.length > 0
      ? signal.reason
      : "The operation was aborted",
    "AbortError",
  );
}

/**
 * Gets the predefined rate limit settings for a profile.
 *
 * @param {RateLimitProfile} profile - The rate limit profile.
 * @returns {Pick<RateLimitConfig, "requestsPerSecond" | "requestsPerDay">} Rate limit settings.
 */
export function getProfileSettings(
  profile: RateLimitProfile,
): Pick<RateLimitConfig, "requestsPerSecond" | "requestsPerDay"> {
  switch (profile) {
    case RateLimitProfile.STANDARD:
      return {
        requestsPerSecond: 2,
        requestsPerDay: 1440,
      };
    case RateLimitProfile.PREMIUM:
      return {
        requestsPerSecond: 16,
        requestsPerDay: 50000,
      };
    case RateLimitProfile.DISABLED:
      return {
        requestsPerSecond: undefined,
        requestsPerDay: undefined,
      };
    default:
      throw new Error(`Unknown rate limit profile: ${String(profile)}`);
  }
}

/**
 * Rate limiter for managing API request throttling.
 *
 * `waitForNextSlot()` atomically reserves a request slot upon acquisition so
 * concurrent callers (`Promise.all`) and queued bursts never exceed configured limits.
 */
export class RateLimiter {
  private readonly config: Required<
    Omit<
      RateLimitConfig,
      "requestsPerSecond" | "requestsPerDay" | "onRateLimitApproached" | "onRateLimitExceeded"
    >
  > &
    Pick<
      RateLimitConfig,
      "requestsPerSecond" | "requestsPerDay" | "onRateLimitApproached" | "onRateLimitExceeded"
    >;

  private readonly state: RateLimitState;
  private queueTimer?: ReturnType<typeof setTimeout>;
  private wakeQueue?: () => void;

  constructor(config: RateLimitConfig) {
    const profileSettings = getProfileSettings(config.profile);

    this.config = {
      profile: config.profile,
      requestsPerSecond: config.requestsPerSecond ?? profileSettings.requestsPerSecond,
      requestsPerDay: config.requestsPerDay ?? profileSettings.requestsPerDay,
      queueRequests: config.queueRequests ?? true,
      maxQueueSize: config.maxQueueSize ?? 100,
      onRateLimitApproached: config.onRateLimitApproached,
      onRateLimitExceeded: config.onRateLimitExceeded,
    };

    const now = Date.now();
    this.state = {
      requestsThisSecond: 0,
      currentSecondWindow: Math.floor(now / MS_PER_SECOND),
      requestsThisDay: 0,
      currentDayWindow: Math.floor(now / MS_PER_DAY),
      requestQueue: [],
      processingQueue: false,
    };
  }

  /**
   * Checks if a request can be made immediately.
   *
   * @returns {boolean} True if request can be made immediately.
   */
  canMakeRequest(): boolean {
    if (this.config.profile === RateLimitProfile.DISABLED) {
      return true;
    }

    this.updateWindows();

    const withinSecondLimit =
      this.config.requestsPerSecond === undefined ||
      this.state.requestsThisSecond < this.config.requestsPerSecond;
    const withinDayLimit =
      this.config.requestsPerDay === undefined ||
      this.state.requestsThisDay < this.config.requestsPerDay;

    return withinSecondLimit && withinDayLimit;
  }

  /**
   * Records a request being made in the current second and day windows.
   */
  recordRequest(): void {
    if (this.config.profile === RateLimitProfile.DISABLED) {
      return;
    }

    this.updateWindows();
    this.state.requestsThisSecond++;
    this.state.requestsThisDay++;

    if (this.config.onRateLimitApproached) {
      const secondsRemaining =
        this.config.requestsPerSecond !== undefined
          ? this.config.requestsPerSecond - this.state.requestsThisSecond
          : Number.POSITIVE_INFINITY;
      const dayRemaining =
        this.config.requestsPerDay !== undefined
          ? this.config.requestsPerDay - this.state.requestsThisDay
          : Number.POSITIVE_INFINITY;
      const remaining = Math.min(secondsRemaining, dayRemaining);

      if (remaining <= 2) {
        const resetTime = this.getNextResetTime();
        this.config.onRateLimitApproached(remaining, resetTime);
      }
    }
  }

  /**
   * Waits for the next available request slot and atomically reserves it.
   *
   * When an optional `AbortSignal` is provided, pre-aborted callers reject
   * immediately without reserving a slot, and queued callers are removed
   * promptly on abort without consuming a slot or delaying later requests.
   *
   * @param {AbortSignal} [signal] - Optional signal to cancel waiting for a slot.
   * @returns {Promise<void>} Promise that resolves once a slot has been reserved.
   */
  async waitForNextSlot(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      throw createAbortError(signal);
    }

    if (this.config.profile === RateLimitProfile.DISABLED) {
      return;
    }

    if (this.state.requestQueue.length === 0 && this.canMakeRequest()) {
      this.recordRequest();
      return;
    }

    if (!this.config.queueRequests) {
      const retryAfter = this.getRetryAfter();
      if (this.config.onRateLimitExceeded) {
        this.config.onRateLimitExceeded(retryAfter);
      }
      throw new Error(`Rate limit exceeded. Retry after ${retryAfter}ms`);
    }

    return new Promise<void>((resolve, reject) => {
      if (this.state.requestQueue.length >= this.config.maxQueueSize) {
        reject(new Error("Request queue is full"));
        return;
      }

      let settled = false;
      const entry: QueuedRequest = {
        resolve: () => {
          settled = true;
          resolve();
        },
        reject: (error: Error) => {
          settled = true;
          reject(error);
        },
        cleanup: () => {
          if (signal) {
            signal.removeEventListener("abort", onAbort);
          }
        },
      };

      const onAbort = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        entry.cleanup();

        const index = this.state.requestQueue.indexOf(entry);
        if (index !== -1) {
          this.state.requestQueue.splice(index, 1);
        }

        if (this.state.requestQueue.length === 0) {
          this.cancelQueueSleep();
        }

        reject(createAbortError(signal!));
      };

      if (signal) {
        signal.addEventListener("abort", onAbort, { once: true });
      }

      this.state.requestQueue.push(entry);
      void this.processQueue();
    });
  }

  /**
   * Gets the time in milliseconds until the next request slot becomes available.
   *
   * @returns {number} Milliseconds until next request slot (always >= 0).
   */
  getRetryAfter(): number {
    if (this.config.profile === RateLimitProfile.DISABLED) {
      return 0;
    }

    this.updateWindows();

    const now = Date.now();
    const secondLimitHit =
      this.config.requestsPerSecond !== undefined &&
      this.state.requestsThisSecond >= this.config.requestsPerSecond;
    const dayLimitHit =
      this.config.requestsPerDay !== undefined &&
      this.state.requestsThisDay >= this.config.requestsPerDay;

    if (dayLimitHit) {
      const nextDay = (this.state.currentDayWindow + 1) * MS_PER_DAY;
      return Math.max(0, nextDay - now);
    }

    if (secondLimitHit) {
      const nextSecond = (this.state.currentSecondWindow + 1) * MS_PER_SECOND;
      return Math.max(0, nextSecond - now);
    }

    return 0;
  }

  /**
   * Gets the next reset timestamp (epoch milliseconds) for active rate limits.
   *
   * @returns {number} Timestamp when the earliest rate limit window resets, or `0` if disabled.
   */
  getNextResetTime(): number {
    if (this.config.profile === RateLimitProfile.DISABLED) {
      return 0;
    }

    const nextSecond = (this.state.currentSecondWindow + 1) * MS_PER_SECOND;
    const nextDay = (this.state.currentDayWindow + 1) * MS_PER_DAY;

    return Math.min(nextSecond, nextDay);
  }

  /**
   * Gets the current rate limit status snapshot.
   *
   * @returns {RateLimitStatus} Current rate limit status.
   */
  getStatus(): RateLimitStatus {
    if (this.config.profile === RateLimitProfile.DISABLED) {
      return {
        profile: this.config.profile,
        canMakeRequest: true,
        requestsThisSecond: 0,
        requestsThisDay: 0,
        queueSize: 0,
      };
    }

    this.updateWindows();

    return {
      profile: this.config.profile,
      canMakeRequest: this.canMakeRequest(),
      requestsThisSecond: this.state.requestsThisSecond,
      secondLimit: this.config.requestsPerSecond,
      requestsThisDay: this.state.requestsThisDay,
      dayLimit: this.config.requestsPerDay,
      queueSize: this.state.requestQueue.length,
      retryAfter: this.getRetryAfter(),
    };
  }

  /**
   * Updates the current second and day windows, resetting counters when windows roll over.
   */
  private updateWindows(): void {
    const now = Date.now();
    const currentSecond = Math.floor(now / MS_PER_SECOND);
    const currentDay = Math.floor(now / MS_PER_DAY);

    if (currentSecond > this.state.currentSecondWindow) {
      this.state.requestsThisSecond = 0;
      this.state.currentSecondWindow = currentSecond;
    }

    if (currentDay > this.state.currentDayWindow) {
      this.state.requestsThisDay = 0;
      this.state.currentDayWindow = currentDay;
    }
  }

  /**
   * Cancels any pending queue sleep timer so an emptied queue releases timers immediately.
   */
  private cancelQueueSleep(): void {
    if (this.queueTimer !== undefined) {
      clearTimeout(this.queueTimer);
      this.queueTimer = undefined;
    }
    if (this.wakeQueue) {
      const wake = this.wakeQueue;
      this.wakeQueue = undefined;
      wake();
    }
  }

  /**
   * Sleeps until the next rate-limit window or until woken early when the queue empties.
   *
   * @param {number} waitMs - Milliseconds to wait.
   * @returns {Promise<void>} Resolves when the timer elapses or is canceled.
   */
  private sleepForQueue(waitMs: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const wake = (): void => {
        if (this.queueTimer !== undefined) {
          clearTimeout(this.queueTimer);
          this.queueTimer = undefined;
        }
        this.wakeQueue = undefined;
        resolve();
      };

      this.wakeQueue = wake;
      this.queueTimer = setTimeout(wake, waitMs);
    });
  }

  /**
   * Processes queued callers FIFO, atomically reserving a slot before releasing each caller.
   */
  private async processQueue(): Promise<void> {
    if (this.state.processingQueue || this.state.requestQueue.length === 0) {
      return;
    }

    this.state.processingQueue = true;

    try {
      while (this.state.requestQueue.length > 0) {
        if (this.canMakeRequest()) {
          const entry = this.state.requestQueue.shift();
          if (entry) {
            entry.cleanup();
            try {
              this.recordRequest();
              entry.resolve();
            } catch (error) {
              entry.reject(error instanceof Error ? error : new Error(String(error)));
            }
          }
        } else {
          const waitMs = Math.max(1, this.getRetryAfter());
          await this.sleepForQueue(waitMs);
        }
      }
    } finally {
      this.cancelQueueSleep();
      this.state.processingQueue = false;
    }
  }
}
