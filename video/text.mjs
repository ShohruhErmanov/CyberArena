// ElevenLabs uchun ovoz matnini chiqaradi: audio/ovoz-matni.md va har sahna uchun audio/NN.txt
import fs from 'node:fs';
import path from 'node:path';
import { DIR, WPS, words } from './lib.mjs';
import { SCENES } from './scenes.mjs';

const A = path.join(DIR, 'audio');
fs.mkdirSync(A, { recursive: true });
let md = `# CyberArena video darsligi — ovoz matni (ElevenLabs uchun)

Har bir sahna uchun **alohida** audio yarating va shu nom bilan \`video/audio/\` papkasiga saqlang:
\`01.mp3\`, \`02.mp3\` … \`10.mp3\`. Matnni o'zgartirmang — video aynan shu matnga moslab yoziladi.

Har sahna matni \`audio/NN.txt\` faylida ham bor (nusxalash oson bo'lishi uchun).

`;
let totalWords = 0;
for (const s of SCENES) {
  const text = s.beats.map((b) => b.say).join('\n\n');
  const w = words(text);
  totalWords += w;
  fs.writeFileSync(path.join(A, `${s.id}.txt`), text + '\n');
  md += `---\n\n## ${s.id}.mp3 — ${s.title}\n*≈ ${Math.round(w / WPS)} soniya, ${w} so'z*\n\n${text}\n\n`;
}
md += `---\n\nJami: ${totalWords} so'z, taxminan ${Math.round(totalWords / WPS / 60)} daqiqa.\n`;
fs.writeFileSync(path.join(A, 'ovoz-matni.md'), md);
console.log(`audio/ovoz-matni.md yozildi (${totalWords} so'z, ~${Math.round(totalWords / WPS / 60)} daqiqa)`);
