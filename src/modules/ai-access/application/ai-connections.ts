export type AiConnection = { clientId: string; clientName: string | null; connectedAt: Date };

export interface AiConnectionStore {
  list(userId: string): Promise<AiConnection[]>;
  /** 허용 기록과 그 앱에 내준 토큰을 지운다. 지운 게 있으면 true. */
  disconnect(userId: string, clientId: string): Promise<boolean>;
  isConnected(userId: string, clientId: string): Promise<boolean>;
}

export class AiConnectionService {
  constructor(private readonly store: AiConnectionStore) {}

  list(userId: string) {
    return this.store.list(userId);
  }

  disconnect(userId: string, clientId: string) {
    return this.store.disconnect(userId, clientId);
  }

  /** 토큰은 서명만으로 1시간 유효하다. 끊은 즉시 막으려고 요청마다 허용 기록이 남아 있는지 본다. */
  isConnected(userId: string, clientId: string) {
    return clientId ? this.store.isConnected(userId, clientId) : Promise.resolve(false);
  }
}
