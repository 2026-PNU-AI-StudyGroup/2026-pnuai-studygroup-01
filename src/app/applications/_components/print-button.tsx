"use client";

import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton } from "@/modules/translation/ui/localized-elements";

export function PrintButton() {
  return <UiButton type="button" className="button-secondary button-compact min-h-9 px-3 print:hidden" onClick={() => window.print()}><UiText>{"인쇄 · PDF 저장"}</UiText></UiButton>;
}
