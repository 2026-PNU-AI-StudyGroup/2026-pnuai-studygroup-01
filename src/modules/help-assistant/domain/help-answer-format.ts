const CAUTION_PREFIX = /^주의\s*:\s*/;
const STEP_SEPARATOR = " > ";

const cautionLine = (text: string) => `> **주의** ${text}`;

/**
 * 도움말 답을 점검표 모양 마크다운으로 바꾼다. 모델은 표의 버튼 순서를 " > " 로 이은 평범한 글을 주고,
 * 모양은 여기서 정해 늘 같게 보이게 한다. 버튼 순서는 번호 목록, "주의:" 줄은 주의 상자가 된다.
 */
export function helpAnswerMarkdown(answer: string): string {
  return answer
    .split(/\r?\n/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((line) => {
      const caution = CAUTION_PREFIX.exec(line);
      if (caution) return cautionLine(line.slice(caution[0].length));
      // "관리자: 가 > 나" 처럼 앞에 붙은 짧은 이름표는 굵게 따로 둔다.
      const [, label, path] = /^(?:([^>:]{1,12}):\s+)?(.*)$/.exec(line) as RegExpExecArray;
      const steps = path.split(STEP_SEPARATOR).map((step) => step.trim()).filter(Boolean);
      if (steps.length < 2) return line;
      return [label ? `**${label}**` : null, ...steps.map((step, index) => `${index + 1}. ${step}`)].filter(Boolean).join("\n");
    })
    .join("\n\n");
}
