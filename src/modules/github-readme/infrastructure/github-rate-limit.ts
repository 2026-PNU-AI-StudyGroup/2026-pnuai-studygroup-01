/**
 * GitHub 호출에 사용자별 속도 제한을 둔다.
 *
 * 운영에는 GITHUB_TOKEN 이 없어 서버 IP 하나가 시간당 60회를 모두가 나눠 쓴다. 한 사람이
 * 버튼을 연타하면 다른 팀의 가져오기가 모두 막힌다.
 */
import { createUserQuota } from "@/shared/infrastructure/rate-limit/user-quota";

/** 10분에 10번. */
export const takeGithubQuota = createUserQuota(10 * 60_000, 10);
