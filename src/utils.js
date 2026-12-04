// Meet-style meeting codes: abc-defg-hij
export function makeCode() {
  const L = 'abcdefghijklmnopqrstuvwxyz';
  const part = (n) => Array.from({ length: n }, () => L[Math.floor(Math.random() * 26)]).join('');
  return `${part(3)}-${part(4)}-${part(3)}`;
}
// Accepts a code ("abc-defg-hij", "abcdefghij") or a full invite link
export function parseCode(input) {
  let s = (input || '').trim();
  try {
    const r = new URL(s).searchParams.get('room');
    if (r) s = r;
  } catch {}
  const letters = s.toLowerCase().replace(/[^a-z]/g, '');
  if (letters.length !== 10) return '';
  return `${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7)}`;
}
export const peerIdFor = (code) => 'meetly-' + code.replace(/[^a-z]/g, '');
export const inviteLink = (code) => `${location.origin}/?room=${code}`;
