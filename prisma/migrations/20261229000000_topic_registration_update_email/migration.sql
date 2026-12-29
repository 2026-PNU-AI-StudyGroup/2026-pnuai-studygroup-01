-- 본인 프로젝트 등록 접수·승인·반려·취소 메일을 담당자용 운영 알림(TOPIC_APPROVAL)과 나눈다.
ALTER TYPE "EmailDeliveryKind" ADD VALUE 'TOPIC_REGISTRATION_UPDATE';

-- 기존 저장 설정에도 기본값(켜짐)이 들어간다.
ALTER TABLE "email_preference" ADD COLUMN "registrationUpdateEnabled" BOOLEAN NOT NULL DEFAULT true;
