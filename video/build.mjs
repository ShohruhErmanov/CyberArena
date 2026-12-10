// Yozilgan sahnalarni yakuniy videoga yig'adi: 1080p, o'zbekcha subtitr, ElevenLabs ovozi.
// Foydalanish: node build.mjs            — subtitrlar videoga yoziladi
//              node build.mjs --no-subs  — subtitrsiz (SRT alohida fayl bo'lib qoladi)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DIR, audioDuration } from './lib.mjs';

const SC = path.join(DIR, 'out', 'scenes');
const OUT = path.join(DIR, 'out');
const burn = !process.argv.includes('--no-subs');
const ids = fs.readdirSync(SC).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, 2)).sort();
if (!ids.length) throw new Error('Avval: node record.mjs');

const ts = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

/** Gapni subtitr uchun qisqa bo'laklarga ajratadi (har biri ~12 so'zgacha). */
function chunks(text) {
  const out = [];
  for (const sentence of text.match(/[^.!?]+[.!?]*/g) ?? [text]) {
    const w = sentence.trim().split(/\s+/);
    for (let i = 0; i < w.length; i += 12) {
      const part = w.slice(i, i + 12);
      if (w.length - (i + 12) > 0 && w.length - (i + 12) < 4) {
        part.push(...w.slice(i + 12));
        i = w.length;
      }
      out.push(part.join(' '));
    }
  }
  return out.filter(Boolean);
}

function srtFor(meta, offset = 0) {
  const lines = [];
  let n = 0;
  for (const b of meta.timings) {
    const parts = chunks(b.say);
    const total = parts.reduce((a, p) => a + p.split(' ').length, 0);
    let t = b.start;
    const span = Math.max(0.5, b.end - b.start - 0.2);
    for (const p of parts) {
      const d = (p.split(' ').length / total) * span;
      lines.push(`${++n}\n${ts(offset + t)} --> ${ts(offset + t + d)}\n${p}\n`);
      t += d;
    }
  }
  return lines;
}

const ff = (args, cwd) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { cwd, stdio: 'inherit' });
const probe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim());

const style = "FontName=Arial,FontSize=13,PrimaryColour=&H00FFFFFF,BackColour=&HA0101020,BorderStyle=4,Outline=6,Shadow=0,MarginV=22";
let offset = 0;
const allSrt = [];
const list = [];
for (const id of ids) {
  const meta = JSON.parse(fs.readFileSync(path.join(SC, `${id}.json`), 'utf8'));
  const srt = srtFor(meta);
  fs.writeFileSync(path.join(SC, `${id}.srt`), srt.join('\n'));
  const audioFile = path.join(DIR, 'audio', `${id}.mp3`);
  const aDur = audioDuration(audioFile);
  let dur = meta.duration;
  const extra = aDur ? Math.max(0, meta.audioStart + aDur + 0.6 - dur) : 0;
  dur += extra;
  const vf = [`tpad=stop_mode=clone:stop_duration=${extra.toFixed(2)}`, 'fps=30', 'scale=1920:1080:flags=lanczos'];
  if (burn) vf.push(`subtitles=${id}.srt:force_style='${style}'`);
  const args = ['-i', `${id}.webm`];
  let amap;
  if (aDur) {
    const ms = Math.round(meta.audioStart * 1000);
    args.push('-i', audioFile);
    args.push('-filter_complex', `[0:v]${vf.join(',')}[v];[1:a]adelay=${ms}|${ms},apad,aformat=sample_rates=48000:channel_layouts=stereo[a]`);
    amap = ['-map', '[v]', '-map', '[a]'];
  } else {
    args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
    args.push('-filter_complex', `[0:v]${vf.join(',')}[v]`);
    amap = ['-map', '[v]', '-map', '1:a'];
  }
  ff([...args, ...amap, '-t', dur.toFixed(2), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', `${id}.mp4`], SC);
  const real = probe(path.join(SC, `${id}.mp4`));
  allSrt.push(...srtFor(meta, offset));
  offset += real;
  list.push(`file '${id}.mp4'`);
  console.log(`${id} ${meta.title}: ${real.toFixed(1)} s ${aDur ? '(ovoz bilan)' : '(ovozsiz)'}`);
}
fs.writeFileSync(path.join(SC, 'list.txt'), list.join('\n'));
const final = path.join(OUT, 'CyberArena_talabalar_uchun_qollanma.mp4');
ff(['-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', final], SC);
fs.writeFileSync(path.join(OUT, 'CyberArena_talabalar_uchun_qollanma.srt'), allSrt.map((l, i) => l.replace(/^\d+/, String(i + 1))).join('\n'));
console.log(`\nTayyor: ${final}\nUmumiy davomiylik: ${(offset / 60).toFixed(1)} daqiqa`);
