/**
 * 사용자별 호출 몫. 창 안에서 max 번까지만 허용한다.
 *
 * ponytail: 인스턴스 메모리에 담는다. 운영이 컨테이너 한 대라 충분하다. 서버를 여러 대로
 * 늘리면 대수만큼 한도가 늘어나므로 그때 공용 저장소로 옮긴다.
 */
export function createUserQuota(windowMs: number, max: number) {
  const hits = new Map<string, number[]>();
  /** 한 번 쓸 몫이 남았으면 쓰고 true, 다 썼으면 false. */
  return function take(userId: string, now = Date.now()): boolean {
    const mine = (hits.get(userId) ?? []).filter((time) => now - time < windowMs);
    if (mine.length >= max) {
      hits.set(userId, mine);
      return false;
    }
    mine.push(now);
    hits.set(userId, mine);
    // 창을 벗어난 항목만 남은 키는 지워 메모리가 사용자 수만큼 늘지 않게 한다.
    if (hits.size > 1_000) {
      for (const [key, times] of hits) {
        if (times.every((time) => now - time >= windowMs)) hits.delete(key);
      }
    }
    return true;
  };
}
