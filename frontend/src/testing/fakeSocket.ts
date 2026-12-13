/** WebSocket, которым управляет тест: открытие и закрытие происходят по команде. */
export class FakeSocket {
  static instances: FakeSocket[] = [];
  binaryType = 'blob';
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  static last(): FakeSocket {
    const socket = FakeSocket.instances.at(-1);
    if (!socket) throw new Error('No socket was opened');
    return socket;
  }

  send(): void {
    // Сообщения серверу в тестах не проверяются.
  }

  close(): void {
    // Закрытие со стороны клиента y-websocket обрабатывает сам.
  }

  open(): void {
    this.onopen?.();
  }

  sync(): void {
    // Yjs sync step 2, пустой документ.
    this.receive(new Uint8Array([0, 1, 2, 0, 0]));
  }

  closeByServer(code: number): void {
    this.onclose?.({ code, reason: '' });
  }

  /** Сообщение от сервера. */
  receive(data: Uint8Array): void {
    this.onmessage?.({ data: data.slice().buffer });
  }
}

/** Локальная копия доски для jsdom, где нет IndexedDB. Загружается, когда скажет тест. */
class FakePersistence {
  static cleared: string[] = [];
  static last: FakePersistence | null = null;
  private readonly onSynced: (() => void)[] = [];

  constructor(readonly name: string) {
    FakePersistence.last = this;
  }

  once(_event: 'synced', listener: () => void): void {
    this.onSynced.push(listener);
  }

  /** Копия «загрузилась»: срабатывают подписки на synced. */
  load(): void {
    for (const listener of this.onSynced.splice(0)) listener();
  }

  destroy(): Promise<void> {
    return Promise.resolve();
  }
}

/** Замена y-indexeddb для jsdom. Подключается через vi.mock. */
export const indexeddbStub = {
  IndexeddbPersistence: FakePersistence,
  clearDocument: (name: string) => {
    FakePersistence.cleared.push(name);
    return Promise.resolve();
  },
};
