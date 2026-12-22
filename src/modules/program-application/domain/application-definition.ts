/**
 * 화면 입력 참가 신청서의 항목과 동의 문구. 관리자가 프로그램마다 만들고, 대표가 서명하는 순간 사본이 신청서에 남는다.
 * 인적 사항(이름, 학과, 학번, 학년, 연락처, 메일)은 항목이 아니라 고정 칸이다.
 */
export type ApplicationFieldType = "SHORT_TEXT" | "LONG_TEXT" | "SINGLE_CHOICE" | "MULTI_CHOICE" | "DATE";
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
};

export type ApplicationConsent = { id: string; title: string; body: string; required: boolean };
export type ApplicationDefinition = { fields: ApplicationField[]; consents: ApplicationConsent[] };
export type AnswerValue = string | string[];
export type Answers = Record<string, AnswerValue>;

export const APPLICATION_FIELD_TYPES: ApplicationFieldType[] = ["SHORT_TEXT", "LONG_TEXT", "SINGLE_CHOICE", "MULTI_CHOICE", "DATE"];
const SHORT_TEXT_MAX = 200;
const LONG_TEXT_MAX = 20000;
export const OTHER_PREFIX = "기타:";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

function parseField(value: unknown): ApplicationField | null {
  if (!isRecord(value)) return null;
  const { id, label, type, scope, required, help, maxLength, options, allowOther } = value;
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
  return {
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
    if ((field.type === "SINGLE_CHOICE" || field.type === "MULTI_CHOICE") && !field.options?.filter((option) => option.trim()).length) {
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
  for (const field of fields.filter((item) => item.scope === scope)) {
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
    if (field.type === "SINGLE_CHOICE" && !choiceAllowed(field, value)) errors.push(invalid);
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
