/** CSV 한 칸. =, +, -, @ 로 시작하면 엑셀이 수식으로 실행하므로 ' 를 앞에 붙인다. 쉼표나 줄바꿈이 있으면 따옴표로 감싼다. */
export function csvCell(value: string | number): string {
  const raw = String(value);
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
