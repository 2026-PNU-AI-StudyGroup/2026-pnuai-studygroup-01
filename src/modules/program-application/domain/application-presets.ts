import presets from "@/modules/program-application/domain/application-presets.json";
import { parseApplicationDefinition, type ApplicationDefinition } from "@/modules/program-application/domain/application-definition";

// 동의 문구 원문은 화면 문구가 아니라 내용이라 JSON 에 둔다(번역 대상이 아니다).
export const APPLICATION_PRESETS: { key: "startup" | "hackathon"; label: string; definition: ApplicationDefinition }[] = presets.map((preset) => ({
  key: preset.key as "startup" | "hackathon",
  label: preset.label,
  definition: parseApplicationDefinition(preset.definition),
}));
