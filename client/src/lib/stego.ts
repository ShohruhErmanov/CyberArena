// Steganography Lab: API turlari va vizualizator uchun sof bit funksiyalari.
// To'g'ri javoblar bu yerda yo'q — tekshiruv faqat serverda.
export type SampleSet = 'gallery' | 'cover' | 'meta' | 'struct' | 'extract' | 'pair' | 'detect' | 'case';
export type StegoTool = 'inspector' | 'compare' | 'visualizer' | 'simulator' | 'analysis';
export type Pixel = [number, number, number];

export interface Sample {
  id: string;
  name: string;
  caption: string;
  image: string;
  width: number;
  height: number;
  sizeBytes: number;
}
export interface FileReport {
  fileName: string;
  extension: string;
  extensionMime: string;
  signature: string;
  format: string;
  mime: string;
  sizeBytes: number;
  width: number;
  height: number;
  colorMode: string;
  bitsPerPixel: number;
  rawBytes: number;
  chunks: { type: string; length: number }[];
  text: Record<string, string>;
  exif: Record<string, string>;
  trailingBytes: number;
  sha256: string;
}
export interface Analysis {
  plane: string;
  stats: {
    onesRatio: number;
    transitionRate: number;
    pairImbalance: number;
    uniqueColors: number;
    bands: { fromRow: number; toRow: number; transitionRate: number }[];
  };
}
export interface EncodeResult {
  image: string;
  fileName: string;
  sizeBytes: number;
  originalSizeBytes: number;
  messageBytes: number;
  bitsWritten: number;
  capacityBytes: number;
  diff: { changedChannels: number; changedPixels: number; totalPixels: number; maxDelta: number; psnr: number | null };
  before: Pixel[];
  after: Pixel[];
}
export interface ExtractResult {
  found: boolean;
  message: string | null;
  width: number;
  height: number;
}

export type Field =
  | { id: string; kind: 'choice'; label: string; options: string[] }
  | { id: string; kind: 'multi'; label: string; options: string[] }
  | { id: string; kind: 'match'; label: string; left: string[]; right: string[] }
  | { id: string; kind: 'text'; label: string; placeholder?: string; maxLength: number }
  | { id: string; kind: 'image'; label: string };
export type Answer = number | number[] | string;
export type Answers = Record<string, Answer>;

export interface ActivityView {
  key: string;
  title: string;
  intro: string;
  instructions: string[];
  samples?: SampleSet;
  tools: StegoTool[];
  fields: Field[];
}
export interface TaskView extends ActivityView {
  done: boolean;
  report: string[] | null;
}
export interface ModuleState {
  key: string;
  quizPassed: boolean;
  tasksDone: number;
  tasksTotal: number;
  completed: boolean;
}
export interface TasksResponse {
  state: ModuleState;
  tasks: TaskView[];
}
export interface TaskResult {
  correct: boolean;
  fields: Record<string, boolean>;
  report: string[] | null;
  bonusXp: number;
}
export interface ChallengeView extends ActivityView {
  pixels: Pixel[] | null;
  phrase: string | null;
}
export interface CheckResult {
  correct: boolean;
  message?: string;
  explanation?: string;
  remediation?: string;
  flag?: string;
}
export interface Overview {
  lab: { id: string; name: string; tagline: string; description: string; isActive: boolean; hints: string[] };
  modules: { key: string; order: number; title: string; summary: string; quizTotal: number; bestScore: number; passed: boolean }[];
  moduleStates: (ModuleState & { difficulty: string; durationMin: number })[];
  exercises: { slug: string; title: string; difficulty: string; moduleKey: string; timeLimitMin: number; xpReward: number; challengeId: string | null; solved: boolean }[];
  progress: { modulesPassed: number; modulesTotal: number; exercisesSolved: number; exercisesTotal: number };
  rewards: { bonusXp: number; bonusAwarded: boolean; badgeKey: string; badgeEarned: boolean };
}
export interface ModuleResponse {
  module: {
    key: string;
    order: number;
    title: string;
    summary: string;
    difficulty: string;
    durationMin: number;
    objectives: string[];
    theory: string[];
    flow: string[];
    remediation: string[];
    tools: StegoTool[];
    samples: SampleSet;
    quiz: { q: string; options: string[] }[];
  };
  prev: { key: string; title: string } | null;
  next: { key: string; title: string } | null;
  exercises: { slug: string; title: string; difficulty: string }[];
}
export interface ExerciseResponse {
  exercise: { slug: string; title: string; difficulty: string; timeLimitMin: number; description: string; objective: string; criteria: string };
  challengeId: string;
  xpReward: number;
  potentialXp: number;
  hintsUnlocked: number;
  hintsTotal: number;
  solved: boolean;
  module: { key: string; title: string };
  review: { explanation: string; remediation: string } | null;
}
export interface ReportForm {
  files: string[];
  evidence: string[];
  verdicts: string[];
  measures: string[];
}
export interface ReportState {
  unlocked: boolean;
  form: ReportForm | null;
  passScore: number;
  submitted: { id: string; status: string; feedback: string | null; explanation: string; updatedAt: string } | null;
}
export interface ReportResult extends CheckResult {
  passed: boolean;
  total: number;
  rubric: { label: string; max: number; score: number }[];
  passScore: number;
}

export const FINAL_REPORT_SLUG = 'stego-final-report';
export const MAX_MESSAGE = 200;
export const MAX_UPLOAD_BYTES = 512 * 1024;

export const bin = (n: number) => n.toString(2).padStart(8, '0');
export const textToBits = (s: string) => [...new TextEncoder().encode(s)].map(bin).join('');
export const bitsToText = (bits: string) =>
  (bits.match(/.{8}/g) ?? [])
    .map((b) => parseInt(b, 2))
    .map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : '·'))
    .join('');
/** Bitlarni kanallarning LSB'siga R, G, B tartibida yozadi (sarlavhasiz, faqat ko'rgazma uchun). */
export const embedBits = (pixels: Pixel[], bits: string): Pixel[] =>
  pixels.map((p, i) => p.map((v, k) => (bits[i * 3 + k] === undefined ? v : (v & 0xfe) | Number(bits[i * 3 + k]))) as Pixel);
export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
