// 터치/좁은 화면(모바일)에서는 키보드 키 안내를 지워요: "(E)", "E 로 ..." 같은 문구
export const noKeys = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || innerWidth <= 900;
export function stripKeys(t) {
  t = String(t);
  if (!noKeys()) return t;
  return t.replace(/\s*[(\[]\s*(E|Q|X|Z|V|C|Space|Shift)\s*[)\]]/g, '')
    .replace(/\b(Space|E)\s*\/\s*(E\s*\/\s*)?/g, '').replace(/\s*·\s*Esc 그만두기/, '')
    .replace(/\b[EQ]\s*(로|키로)\s*/g, '').replace(/\s{2,}/g, ' ').trim();
}
