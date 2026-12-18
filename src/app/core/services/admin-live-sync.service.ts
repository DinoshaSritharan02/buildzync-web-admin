import { DestroyRef, Injectable, inject } from '@angular/core';
import { ADMIN_API_BASE_PATH } from '../config/api-endpoints';
import { AdminSessionService } from './admin-session.service';

interface AdminWatcherEntry {
  topics: Set<string> | null;
  callback: () => void;
}

/**
 * State-managed real-time sync coordinator for the Admin Portal.
 * - Maintains a shared Server-Sent Events (SSE) stream to /v1/realtime/events
 * - Immediately dispatches silent targeted refreshes when server mutations occur
 * - Falls back to gentle polling only if SSE is temporarily disconnected
 * - Sets isSilentActive so the HTTP interceptor skips the global loading bar
 */
@Injectable({ providedIn: 'root' })
export class AdminLiveSyncService {
  private readonly sessionService = inject(AdminSessionService);
  private readonly watchers = new Set<AdminWatcherEntry>();
  private eventSource: EventSource | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private sseConnected = false;
  private connectedToken: string | null = null;
  private silentDepth = 0;

  get isSilentActive(): boolean {
    return this.silentDepth > 0;
  }

  runSilent(fn: () => void): void {
    this.silentDepth++;
    try {
      fn();
    } finally {
      setTimeout(() => {
        this.silentDepth = Math.max(0, this.silentDepth - 1);
      }, 0);
    }
  }

  watch(
    callback: () => void,
    fallbackIntervalMs = 20000,
    destroyRef?: DestroyRef,
    topics?: readonly string[],
  ): () => void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return () => {};
    }

    let lastTriggeredAt = Date.now();
    const safeTrigger = (minGapMs = 500): void => {
      if (document.hidden || !this.sessionService.isAuthenticated()) return;
      const now = Date.now();
      if (now - lastTriggeredAt < minGapMs) return;
      lastTriggeredAt = now;
      this.runSilent(callback);
    };

    const entry: AdminWatcherEntry = {
      topics: topics && topics.length > 0 ? new Set(topics.map((t) => t.toLowerCase())) : null,
      callback: () => safeTrigger(400),
    };
    this.watchers.add(entry);
    this.ensureSseConnection();

    const fallbackMs = Math.max(fallbackIntervalMs, 15000);
    const timer = setInterval(() => {
      this.ensureSseConnection();
      if (!this.sseConnected) {
        safeTrigger(2000);
      }
    }, fallbackMs);

    const onVisibility = (): void => {
      if (!document.hidden) {
        this.ensureSseConnection();
        safeTrigger(1500);
      }
    };
    const onFocus = (): void => {
      this.ensureSseConnection();
      safeTrigger(1500);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    const stop = (): void => {
      this.watchers.delete(entry);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      if (this.watchers.size === 0) {
        this.closeSse();
      }
    };

    destroyRef?.onDestroy(stop);
    return stop;
  }

  private ensureSseConnection(): void {
    if (typeof EventSource === 'undefined' || this.watchers.size === 0) return;
    const token = this.sessionService.session()?.accessToken;
    if (!token) {
      this.closeSse();
      return;
    }

    if (this.eventSource && this.connectedToken === token && this.eventSource.readyState !== EventSource.CLOSED) {
      return;
    }

    this.closeSse();
    const trimmedBase = ADMIN_API_BASE_PATH.replace(/\/+$/, '');
    const url = `${trimmedBase}/realtime/events?access_token=${encodeURIComponent(token)}`;
    this.connectedToken = token;

    try {
      const es = new EventSource(url);
      this.eventSource = es;

      es.onopen = () => {
        this.sseConnected = true;
      };

      es.addEventListener('sync', (ev: MessageEvent) => {
        this.sseConnected = true;
        let topic = '';
        try {
          const parsed = JSON.parse(String(ev.data || '{}')) as { topic?: string };
          topic = (parsed.topic || '').toLowerCase();
        } catch {
          // Ignore malformed payload
        }
        for (const watcher of this.watchers) {
          if (!watcher.topics || !topic || watcher.topics.has(topic)) {
            watcher.callback();
          }
        }
      });

      es.onerror = () => {
        this.sseConnected = false;
        this.closeSse();
        if (this.watchers.size > 0 && !this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.ensureSseConnection();
          }, 5000);
        }
      };
    } catch {
      this.sseConnected = false;
    }
  }

  private closeSse(): void {
    this.sseConnected = false;
    this.connectedToken = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.eventSource) {
      try {
        this.eventSource.close();
      } catch {
        // Ignore close errors
      }
      this.eventSource = null;
    }
  }
}
