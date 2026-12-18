import "dotenv/config";

import { PutObjectCommand } from "@aws-sdk/client-s3";
import { PrismaPg } from "@prisma/adapter-pg";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { type ArtifactType, PrismaClient } from "../src/generated/prisma/client";
import { objectStorageBucket, s3 } from "../src/shared/infrastructure/object-storage/s3";

// 파일 묶음(bundle.json 과 그 옆의 파일들)을 지난 프로그램과 프로젝트로 넣는다.
// 묶음은 저장소에 커밋하지 않는다. 학생 이메일과 큰 파일(보고서, 발표자료, 영상)이 들어 있어서다.
// 서버에 묶음 폴더를 올리고 /bundle 로 붙여 돌린다.
// 운영 실행: docker compose -f compose.production.yaml --env-file .env.production run --rm --build -v ~/pbl-bundle:/bundle:ro import-bundle
// GitHub 이관(import-github-archive.ts)과 같이 ID 를 묶음 키에서 유도해 몇 번을 돌려도 행이 늘지 않고,
// 이미 있는 행은 건드리지 않아 운영자가 화면에서 고친 것이 살아남는다.

const bundleDir = process.env.BUNDLE_DIR ?? "/bundle";
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL 환경변수가 필요합니다.");
if (!process.argv.includes("--confirm")) {
  throw new Error("실제 데이터를 씁니다. --confirm 을 붙여 실행하세요.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const IMPORTER_ID = "file-bundle-importer";

type BundleFile = { type: ArtifactType; title: string; file: string; contentType: string };

type BundleTeam = {
  key: string;
  number: number;
  teamName: string;
  title: string;
  summary: string;
  intro: string;
  award: string | null;
  /** 팀원. 운영에 가입한 이메일이면 계정으로 잇고, 아니면 이름만 남는다. 첫 사람이 팀장. */
  members: { name: string; email: string }[];
  githubUrl: string | null;
  serviceUrl: string | null;
  /** 묶음 폴더 안 webp. 발표자료 첫 장. */
  thumbnail: string | null;
  files: BundleFile[];
};

type Bundle = {
  program: { key: string; name: string; category: string; startsAt: string; endsAt: string };
  teams: BundleTeam[];
};

/** 묶음 키에서 항상 같은 UUID 를 만든다. */
function stableId(...parts: (string | number)[]): string {
  const hex = createHash("sha256").update(`bundle:${parts.join(":")}`).digest("hex");
  const variant = ((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return [hex.slice(0, 8), hex.slice(8, 12), `4${hex.slice(13, 16)}`, `${variant}${hex.slice(17, 20)}`, hex.slice(20, 32)].join("-");
}

async function sha256Of(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest();
}

/** 객체를 올리고 파일 행을 만든다. 행만 남고 객체가 없는 중단 상태도 다시 돌리면 복구된다. */
async function storeFile(input: { fileId: string; projectTeamId: string; name: string; contentType: string; status: "READY" | "ATTACHED"; at: Date }) {
  const path = join(bundleDir, input.name);
  const objectKey = `teams/${input.projectTeamId}/files/${input.fileId}`;
  const [{ size }, digest] = await Promise.all([stat(path), sha256Of(path)]);
  // 영상은 수백 MB 라 메모리에 올리지 않고 흘려 보낸다.
  await s3.send(new PutObjectCommand({
    Bucket: objectStorageBucket,
    Key: objectKey,
    Body: createReadStream(path),
    ContentLength: size,
    ContentType: input.contentType,
    ChecksumSHA256: digest.toString("base64"),
  }));
  if (await prisma.storedFile.findUnique({ where: { id: input.fileId }, select: { id: true } })) return;
  await prisma.storedFile.create({
    data: {
      id: input.fileId,
      objectKey,
      uploadObjectKey: `staging/${objectKey}`,
      projectTeamId: input.projectTeamId,
      ownerId: IMPORTER_ID,
      purpose: "ARTIFACT",
      consumer: "ARTIFACT",
      status: input.status,
      originalName: input.name.split("/").pop()!,
      contentType: input.contentType,
      size,
      sha256: digest.toString("hex"),
      expiresAt: input.at,
      cleanupAfter: new Date(input.at.getTime() + 2 * 86_400_000),
      readyAt: input.at,
    },
  });
}

async function ensureTeamContent(team: BundleTeam, at: Date) {
  const topicId = stableId("topic", team.key);
  const projectTeamId = stableId("team", team.key);
  let added = 0;

  if (team.thumbnail) {
    const topic = await prisma.topic.findUnique({ where: { id: topicId }, select: { thumbnailPath: true } });
    if (topic && !topic.thumbnailPath) {
      const fileId = stableId("file", team.key, "thumbnail");
      // 대표 이미지는 아티팩트 행이 없어 처음부터 ATTACHED 다.
      await storeFile({ fileId, projectTeamId, name: team.thumbnail, contentType: "image/webp", status: "ATTACHED", at });
      await prisma.topic.update({ where: { id: topicId }, data: { thumbnailPath: `/api/files/${fileId}` } });
      added += 1;
    }
  }

  const links: [ArtifactType, string, string | null, number][] = [
    ["SOURCE_CODE", "GitHub 저장소", team.githubUrl, 1],
    ["OTHER", "서비스 바로가기", team.serviceUrl, 2],
  ];
  for (const [type, title, url, position] of links) {
    const id = stableId("artifact", team.key, type, title);
    if (!url || await prisma.artifact.findUnique({ where: { id }, select: { id: true } })) continue;
    await prisma.artifact.create({ data: { id, projectTeamId, registeredById: IMPORTER_ID, type, title, externalUrl: url, position } });
    added += 1;
  }

  for (const [index, file] of team.files.entries()) {
    const id = stableId("artifact", team.key, "file", file.file);
    if (await prisma.artifact.findUnique({ where: { id }, select: { id: true } })) continue;
    const fileId = stableId("file", team.key, file.file);
    // 결과물 파일은 아티팩트 트리거가 READY 에서 ATTACHED 로 올린다.
    await storeFile({ fileId, projectTeamId, name: file.file, contentType: file.contentType, status: "READY", at });
    await prisma.artifact.create({
      data: { id, projectTeamId, registeredById: IMPORTER_ID, type: file.type, title: file.title, fileId, position: 10 + index },
    });
    added += 1;
  }
  return added;
}

/** 운영에 가입한 학생은 팀원으로 잇는다. 이미 이은 사람과 다른 팀에 든 사람은 건너뛴다. */
async function linkMembers(team: BundleTeam, at: Date) {
  const projectTeamId = stableId("team", team.key);
  let linked = 0;
  for (const [index, member] of team.members.entries()) {
    const user = await prisma.user.findFirst({
      where: { email: { equals: member.email, mode: "insensitive" }, role: "STUDENT", accountStatus: "ACTIVE" },
      select: { id: true },
    });
    if (!user) continue;
    const id = stableId("membership", team.key, member.email.toLowerCase());
    if (await prisma.projectTeamMembership.findUnique({ where: { id }, select: { id: true } })) continue;
    await prisma.projectTeamMembership.create({
      data: { id, projectTeamId, userId: user.id, role: index === 0 ? "LEADER" : "MEMBER", joinedAt: at },
    });
    linked += 1;
  }
  return linked;
}

async function main() {
  const bundle = JSON.parse(await readFile(join(bundleDir, "bundle.json"), "utf8")) as Bundle;
  const { program: source } = bundle;
  const startsAt = new Date(`${source.startsAt}T00:00:00+09:00`);
  const endsAt = new Date(`${source.endsAt}T23:59:59+09:00`);
  const programId = stableId("program", source.key);

  await prisma.user.upsert({
    where: { id: IMPORTER_ID },
    create: {
      id: IMPORTER_ID,
      name: "자료 이관",
      email: "file-bundle@aipms.pusan.ac.kr",
      role: "ADMIN",
      // 로그인 수단이 없는 기록용 계정이다.
      accountStatus: "DISABLED",
      emailVerified: false,
    },
    update: {},
  });

  // 처음 만들 때만 값을 넣는다. 화면에서 바꾼 이름, 기간, 공개 여부는 되돌리지 않는다.
  await prisma.projectProgram.upsert({
    where: { id: programId },
    create: {
      id: programId,
      name: source.name,
      category: source.category,
      startsAt,
      endsAt,
      projectRegistrationStartsAt: startsAt,
      projectRegistrationEndsAt: endsAt,
      recruitmentStartsAt: startsAt,
      recruitmentEndsAt: endsAt,
      studentProjectCreationEnabled: false,
      executionStartsAt: startsAt,
      executionEndsAt: endsAt,
      advisorEnabled: false,
      isPublic: true,
      firstPublishedAt: startsAt,
      endProcessedAt: endsAt,
      icon: "TROPHY",
    },
    update: {},
  });

  let created = 0;
  let added = 0;
  let linked = 0;
  for (const team of bundle.teams) {
    const topicId = stableId("topic", team.key);
    const projectTeamId = stableId("team", team.key);
    if (!await prisma.topic.findUnique({ where: { id: topicId }, select: { id: true } })) {
      // 주제와 팀을 함께 넣는다. 주제만 남으면 다음 실행이 건너뛰어 팀 없는 주제가 남는다.
      await prisma.$transaction(async (tx) => {
        await tx.topic.create({
          data: {
            id: topicId,
            programId,
            authorId: IMPORTER_ID,
            managerId: IMPORTER_ID,
            title: team.title,
            description: team.summary,
            capacity: Math.max(1, team.members.length), // 명단 없는 팀도 있다. 0 이면 topic_capacity_positive 에 걸린다
            status: "ACTIVE",
            publishedAt: startsAt,
            recruitmentEnabled: false,
            sourceUrl: team.githubUrl,
          },
        });
        await tx.projectTeam.create({
          data: {
            id: projectTeamId,
            projectId: topicId,
            name: team.teamName,
            number: team.number,
            award: team.award,
            confirmedAt: startsAt,
            showcaseIntro: team.intro,
            archivedMemberNames: team.members.map(({ name }) => name),
          },
        });
      });
      created += 1;
    }
    added += await ensureTeamContent(team, startsAt);
    linked += await linkMembers(team, startsAt);
    console.log(`  ${team.number}조 ${team.teamName}: 끝`);
  }
  console.log(`${source.name}: 프로젝트 새로 ${created}개, 파일과 링크 새로 ${added}개, 계정 연결 ${linked}명`);
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
