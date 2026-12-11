/**
 * WHAT   `FakeRealtimeClient`: an in-memory RealtimeClient for tests.
 * WHY    Component tests should not open sockets. Because features depend on the
 *        `RealtimeClient` interface, a fake can be injected and driven by the test.
 * TOPIC  Testing with test doubles; dependency inversion pays off (Liskov substitution).
 * HOW    `emit(topic, payload)` delivers an event to subscribers with the next seq;
 *        `emitSnapshot` and `setStatus` simulate the server and the connection.
 * SEE    apps/portal/src/shared/realtime/realtime-client.ts
 * TRADE-OFF  A fake can drift from the real client; the real client has its own tests to cover that.
 * SAY IT "Depend on an interface, and tests can substitute a fake without mocking modules."
 */
import type { ConnectionStatus } from '../realtime/connection-machine.ts';
import type { RealtimeClient, RealtimeStats, TopicListener, Unsubscribe } from '../realtime/realtime-client.ts';

export class FakeRealtimeClient implements RealtimeClient {
  private status: ConnectionStatus = 'idle';
  private readonly statusListeners = new Set<(s: ConnectionStatus) => void>();
  readonly listeners = new Map<string, Set<TopicListener>>();
  private readonly seqs = new Map<string, number>();
  readonly snapshotRequests: string[] = [];

  connect(): void {
    this.setStatus('open');
  }
  disconnect(): void {
    this.setStatus('closed');
  }
  getStatus(): ConnectionStatus {
    return this.status;
  }
  getStats(): RealtimeStats {
    return { messages: 0, gaps: 0, reconnects: 0 };
  }
  onStatusChange(listener: (s: ConnectionStatus) => void): Unsubscribe {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }
  subscribe(topic: string, listener: TopicListener): Unsubscribe {
    const set = this.listeners.get(topic) ?? new Set<TopicListener>();
    set.add(listener);
    this.listeners.set(topic, set);
    return () => {
      set.delete(listener);
    };
  }
  requestSnapshot(topic: string): void {
    this.snapshotRequests.push(topic);
  }

  /** Test helper: change the status. @example fake.setStatus('reconnecting') */
  setStatus(status: ConnectionStatus): void {
    this.status = status;
    for (const listener of this.statusListeners) listener(status);
  }
  /** Test helper: deliver an event. @example fake.emit('events', { type: 'purchase' }) */
  emit(topic: string, payload: unknown): void {
    const seq = (this.seqs.get(topic) ?? 0) + 1;
    this.seqs.set(topic, seq);
    for (const listener of this.listeners.get(topic) ?? [])
      listener.onEvent({ topic, seq, sentAt: Date.now(), payload });
  }
  /** Test helper: deliver a snapshot. @example fake.emitSnapshot('events', { total: 3 }) */
  emitSnapshot(topic: string, data: unknown): void {
    for (const listener of this.listeners.get(topic) ?? [])
      listener.onSnapshot?.({ topic, seq: this.seqs.get(topic) ?? 0, data });
  }
}
