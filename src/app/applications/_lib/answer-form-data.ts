import { OTHER_PREFIX, type Answers, type ApplicationField } from "@/modules/program-application/domain/application-definition";
import type { PersonalInfo } from "@/modules/program-application/domain/application-entry";

export const OTHER_CHOICE = "__other__";
export const answerName = (id: string) => `a:${id}`;
export const otherName = (id: string) => `o:${id}`;
export const PERSONAL_KEYS: Array<keyof PersonalInfo> = ["name", "department", "studentNumber", "grade", "phone", "email"];

/** 폼에서 답을 꺼낸다. "기타" 를 고르면 "기타:직접 쓴 말" 로 바꾼다. */
export function readAnswers(formData: FormData, fields: ApplicationField[]): Answers {
  const answers: Answers = {};
  for (const field of fields) {
    const other = String(formData.get(otherName(field.id)) ?? "").trim();
    const withOther = (value: string) => value === OTHER_CHOICE ? (other ? `${OTHER_PREFIX}${other}` : "") : value;
    if (field.type === "MULTI_CHOICE") {
      answers[field.id] = formData.getAll(answerName(field.id)).map(String).map(withOther).filter(Boolean);
    } else {
      answers[field.id] = withOther(String(formData.get(answerName(field.id)) ?? "").trim());
    }
  }
  return answers;
}

export function readPersonal(formData: FormData): PersonalInfo {
  return Object.fromEntries(PERSONAL_KEYS.map((key) => [key, String(formData.get(`p:${key}`) ?? "")])) as PersonalInfo;
}
