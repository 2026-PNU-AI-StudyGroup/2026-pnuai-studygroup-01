/**
 * 화면 입력 참가 신청서의 항목과 동의 문구. 관리자가 프로그램마다 만들고, 대표가 서명하는 순간 사본이 신청서에 남는다.
 * 인적 사항(이름, 학과, 학번, 학년, 연락처, 메일)은 항목이 아니라 고정 칸이다.
 */
/** 답을 받는 질문 유형(구글 폼 이름: 단답형, 장문형, 객관식 질문, 체크박스, 드롭다운, 날짜)과 답이 없는 블록(섹션, 제목 및 설명, 이미지). */
export type ApplicationQuestionType = "SHORT_TEXT" | "LONG_TEXT" | "SINGLE_CHOICE" | "MULTI_CHOICE" | "DROPDOWN" | "DATE";
export type ApplicationBlockType = "SECTION" | "TEXT" | "IMAGE";
export type ApplicationFieldType = ApplicationQuestionType | ApplicationBlockType;
export type ApplicationFieldScope = "TEAM" | "PERSON";

export type ApplicationField = {
  id: string;
  label: string;
  type: ApplicationFieldType;
  /** TEAM 은 대표가 팀에 한 번, PERSON 은 사람마다 쓴다. 개인 신청은 둘 다 본인이 쓴다. */
  scope: ApplicationFieldScope;
  required: boolean;
  help?: string;
  maxLength?: number;
  options?: string[];
  /** 고르기에 "기타" 직접 입력을 허용. 답은 "기타:내용" 으로 저장한다. */
  allowOther?: boolean;
  /** 질문이나 이미지 블록에 붙인 이미지(program_application_image). */
  imageId?: string;
};

export type ApplicationConsent = { id: string; title: string; body: string; required: boolean };
export type ApplicationDefinition = {
  fields: ApplicationField[];
  consents: ApplicationConsent[];
  /** 신청서 제목. 비우면 "{프로그램명} 참가 신청서". */
  title?: string;
  description?: string;
  /** 제출 뒤 보여 주는 확인 메시지. */
  confirmationMessage?: string;
  /** 인쇄용 신청서 맨 아래 수신처. */
  recipient?: string;
};
export type AnswerValue = string | string[];
export type Answers = Record<string, AnswerValue>;

export const APPLICATION_QUESTION_TYPES: ApplicationQuestionType[] = ["SHORT_TEXT", "LONG_TEXT", "SINGLE_CHOICE", "MULTI_CHOICE", "DROPDOWN", "DATE"];
export const APPLICATION_FIELD_TYPES: ApplicationFieldType[] = [...APPLICATION_QUESTION_TYPES, "SECTION", "TEXT", "IMAGE"];
export const DEFAULT_RECIPIENT = "부산대학교 AI융합교육원장 귀중";

/** 답을 받는 질문인지. 섹션, 제목 및 설명, 이미지는 답이 없다. */
export function isAnswerField(field: Pick<ApplicationField, "type">): boolean {
  return (APPLICATION_QUESTION_TYPES as string[]).includes(field.type);
}

/** 답을 받는 질문이 하나라도 있는지. 없으면 신청서를 받을 수 없다. */
export function hasQuestions(fields: unknown): boolean {
  return Array.isArray(fields) && fields.some((field) => field && typeof field === "object" && isAnswerField(field as ApplicationField));
}

const isChoice = (type: ApplicationFieldType) => type === "SINGLE_CHOICE" || type === "MULTI_CHOICE" || type === "DROPDOWN";
const SHORT_TEXT_MAX = 200;
const LONG_TEXT_MAX = 20000;
export const OTHER_PREFIX = "기타:";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

function parseField(value: unknown): ApplicationField | null {
  if (!isRecord(value)) return null;
  const { id, label, type, scope, required, help, maxLength, options, allowOther, imageId } = value;
  if (typeof id !== "string" || typeof label !== "string") return null;
  if (!APPLICATION_FIELD_TYPES.includes(type as ApplicationFieldType)) return null;
  if (scope !== "TEAM" && scope !== "PERSON") return null;
  return {
    id,
    label,
    type: type as ApplicationFieldType,
    scope,
    required: required === true,
    ...(typeof help === "string" && help ? { help } : {}),
    ...(typeof maxLength === "number" ? { maxLength } : {}),
    ...(isStringArray(options) ? { options } : {}),
    ...(allowOther === true ? { allowOther: true } : {}),
    ...(typeof imageId === "string" && imageId ? { imageId } : {}),
  };
}

function parseConsent(value: unknown): ApplicationConsent | null {
  if (!isRecord(value)) return null;
  const { id, title, body, required } = value;
  if (typeof id !== "string" || typeof title !== "string" || typeof body !== "string") return null;
  return { id, title, body, required: required !== false };
}

/** DB 의 JSON 을 믿지 않고 읽는다. 모양이 틀린 항목은 버린다. */
export function parseApplicationDefinition(input: unknown): ApplicationDefinition {
  const record = isRecord(input) ? input : {};
  const text = (value: unknown) => typeof value === "string" && value.trim() ? { value } : null;
  return {
    ...(text(record.title) ? { title: record.title as string } : {}),
    ...(text(record.description) ? { description: record.description as string } : {}),
    ...(text(record.confirmationMessage) ? { confirmationMessage: record.confirmationMessage as string } : {}),
    ...(text(record.recipient) ? { recipient: record.recipient as string } : {}),
    fields: Array.isArray(record.fields) ? record.fields.map(parseField).filter((item): item is ApplicationField => item !== null) : [],
    consents: Array.isArray(record.consents) ? record.consents.map(parseConsent).filter((item): item is ApplicationConsent => item !== null) : [],
  };
}

export function parseAnswers(input: unknown): Answers {
  if (!isRecord(input)) return {};
  return Object.fromEntries(Object.entries(input).filter(([, value]) => typeof value === "string" || isStringArray(value))) as Answers;
}

export function validateDefinition(definition: ApplicationDefinition): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const item of [...definition.fields, ...definition.consents]) {
    if (ids.has(item.id)) errors.push("항목 번호가 겹칩니다. 다시 저장해 주세요.");
    ids.add(item.id);
  }
  for (const field of definition.fields) {
    if (!field.label.trim()) errors.push("이름이 빈 항목이 있습니다.");
    if (field.type === "SECTION" || field.type === "TEXT") continue;
    if (field.type === "IMAGE") {
      if (!field.imageId) errors.push("이미지가 없는 이미지 블록이 있습니다.");
      continue;
    }
    if (isChoice(field.type) && !field.options?.filter((option) => option.trim()).length) {
      errors.push(`보기가 없는 고르기 항목이 있습니다: ${field.label}`);
    }
    if (field.type === "LONG_TEXT" && (!field.maxLength || field.maxLength < 1 || field.maxLength > LONG_TEXT_MAX)) {
      errors.push(`글자 수 제한을 1~20000 으로 정해 주세요: ${field.label}`);
    }
  }
  for (const consent of definition.consents) {
    if (!consent.title.trim() || !consent.body.trim()) errors.push("제목이나 내용이 빈 동의 항목이 있습니다.");
  }
  return errors;
}

const isEmpty = (value: AnswerValue | undefined) => value === undefined || (Array.isArray(value) ? value.length === 0 : !value.trim());

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function choiceAllowed(field: ApplicationField, value: string): boolean {
  if (field.options?.includes(value)) return true;
  return Boolean(field.allowOther && value.startsWith(OTHER_PREFIX) && value.slice(OTHER_PREFIX.length).trim());
}

/** final 이 거짓이면(중간 저장) 형식만, 참이면 필수까지 본다. 고른 범위(scope)의 항목만 본다. */
export function validateAnswers(fields: ApplicationField[], scope: ApplicationFieldScope, answers: Answers, { final }: { final: boolean }): string[] {
  const errors: string[] = [];
  for (const field of fields.filter((item) => item.scope === scope && isAnswerField(item))) {
    const value = answers[field.id];
    if (isEmpty(value)) {
      if (final && field.required) errors.push(`필수 항목을 입력해 주세요: ${field.label}`);
      continue;
    }
    const invalid = `입력 형식을 확인해 주세요: ${field.label}`;
    if (field.type === "MULTI_CHOICE") {
      if (!Array.isArray(value) || !value.every((item) => choiceAllowed(field, item))) errors.push(invalid);
      continue;
    }
    if (typeof value !== "string") { errors.push(invalid); continue; }
    if (field.type === "SHORT_TEXT" && value.length > SHORT_TEXT_MAX) errors.push(invalid);
    if (field.type === "LONG_TEXT" && value.length > (field.maxLength ?? LONG_TEXT_MAX)) errors.push(`글자 수를 넘었습니다: ${field.label}`);
    if ((field.type === "SINGLE_CHOICE" || field.type === "DROPDOWN") && !choiceAllowed(field, value)) errors.push(invalid);
    if (field.type === "DATE" && !isValidDate(value)) errors.push(invalid);
  }
  return errors;
}

/** 양식에서 지운 항목의 답은 버린다. */
export function pruneAnswers(fields: ApplicationField[], answers: Answers): Answers {
  const ids = new Set(fields.map(({ id }) => id));
  return Object.fromEntries(Object.entries(answers).filter(([id]) => ids.has(id)));
}

export function renderProgramName(text: string, programName: string): string {
  return text.replaceAll("{프로그램명}", programName);
}

export type ApplicationSection = { section: ApplicationField | null; items: ApplicationField[] };

/** 섹션 블록으로 나눈다. 첫 섹션 블록 앞의 것은 이름 없는 첫 섹션에 든다. 학생 화면은 섹션마다 한 페이지. */
export function splitSections(fields: ApplicationField[]): ApplicationSection[] {
  const sections: ApplicationSection[] = [];
  let current: ApplicationSection = { section: null, items: [] };
  for (const field of fields) {
    if (field.type === "SECTION") {
      if (current.section || current.items.length) sections.push(current);
      current = { section: field, items: [] };
    } else {
      current.items.push(field);
    }
  }
  if (current.section || current.items.length || !sections.length) sections.push(current);
  return sections;
}

/** 섹션 하나를 저장할 때 그 섹션 질문(fieldIds)만 새 답으로 바꾸고 나머지 답은 둔다. 빈 답은 지운다. */
export function mergeAnswers(existing: Answers, incoming: Answers, fieldIds: string[]): Answers {
  const merged: Answers = { ...existing };
  for (const id of fieldIds) {
    const value = incoming[id];
    const empty = value === undefined || (Array.isArray(value) ? value.length === 0 : !value.trim());
    if (empty) delete merged[id];
    else merged[id] = value;
  }
  return merged;
}

/**
 * 양식 글자 속 {프로그램명} 을 지금 프로그램 이름으로 바꾼 정의. 화면에 보여 줄 때만 쓰고 저장은 원문 그대로 한다.
 * 그래서 프로그램 이름을 바꾸면 신청서도 따라 바뀐다(서명한 사본은 서명 당시 이름). 옵션은 바꾸지 않는다.
 */
export function withProgramName(definition: ApplicationDefinition, programName: string): ApplicationDefinition {
  const text = (value: string | undefined) => value === undefined ? undefined : renderProgramName(value, programName);
  return {
    ...definition,
    ...(definition.title !== undefined ? { title: text(definition.title) } : {}),
    ...(definition.description !== undefined ? { description: text(definition.description) } : {}),
    ...(definition.confirmationMessage !== undefined ? { confirmationMessage: text(definition.confirmationMessage) } : {}),
    ...(definition.recipient !== undefined ? { recipient: text(definition.recipient) } : {}),
    fields: definition.fields.map((field) => ({
      ...field,
      label: renderProgramName(field.label, programName),
      ...(field.help !== undefined ? { help: text(field.help) } : {}),
      // 옵션은 학생 답으로 그대로 저장되고 서버가 원문 옵션과 맞춰 보므로 바꾸지 않는다.
    })),
    consents: definition.consents.map((consent) => ({ ...consent, title: renderProgramName(consent.title, programName), body: renderProgramName(consent.body, programName) })),
  };
}
