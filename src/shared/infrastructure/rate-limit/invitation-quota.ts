import { createUserQuota } from "@/shared/infrastructure/rate-limit/user-quota";

/** 팀 초대는 학교 메일로 나간다. 한 사람이 하루 30번까지만 보내 메일 일일 한도를 지킨다. */
export const takeInvitationQuota = createUserQuota(24 * 60 * 60_000, 30);
