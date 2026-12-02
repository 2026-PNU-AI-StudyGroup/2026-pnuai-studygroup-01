-- 결과물을 처음 올릴 때 "레포가 없어요" 탈출구를 숨길지. 화면 안내만 바꾼다.
ALTER TABLE "project_program" ADD COLUMN "requireGithubRepo" BOOLEAN NOT NULL DEFAULT false;
