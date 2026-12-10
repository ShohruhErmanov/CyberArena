import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { notify } from '../services/rewards.js';
import { emitAll } from '../lib/realtime.js';
import { REPORT_SLUG } from '../stego/content.js';

export const evidenceRouter = Router();
evidenceRouter.use(requireAuth);

const UPLOAD_DIR = path.resolve('uploads', 'evidence');

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

function validateMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 8) return false;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  // JPEG: FF D8 FF
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  // WEBP: RIFF....WEBP
  if (mime === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const submitSchema = z.object({
  projectId: z.string().min(1),
  challengeId: z.string().optional().nullable(),
  title: z.string().min(3).max(150),
  explanation: z.string().min(10).max(10000),
  file: z
    .object({
      name: z.string().min(1).max(255),
      type: z.string().min(1).max(100),
      data: z.string().min(1),
    })
    .optional()
    .nullable(),
});

const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'REVIEWED']),
  reviewNotes: z.string().max(2000).optional(),
  feedback: z.string().max(2000).optional(),
});

evidenceRouter.post(
  '/',
  rateLimit('evidence-submit', 20, 3600),
  ah(async (req, res) => {
    const b = submitSchema.parse(req.body);
    const userId = req.user!.id;

    const project = await prisma.labProject.findUnique({ where: { id: b.projectId } });
    if (!project) throw new HttpError(404, 'Lab topilmadi');

    if (b.challengeId) {
      const c = await prisma.labChallenge.findUnique({ where: { id: b.challengeId } });
      if (!c) throw new HttpError(404, 'Topshiriq topilmadi');
      // Bu topshiriq hisoboti faqat lab ichidagi baholanadigan shakl orqali yaratiladi.
      if (c.slug === REPORT_SLUG) throw new HttpError(400, 'Yakuniy hisobotni Steganography Lab ichidagi shakl orqali yuboring');
    }

    let fileName: string | null = null;
    let filePath: string | null = null;
    let fileType: string | null = null;
    let fileSize: number | null = null;

    if (b.file) {
      const mime = b.file.type.toLowerCase();
      if (!ALLOWED_MIME.has(mime)) {
        throw new HttpError(400, "Faqat PNG, JPG yoki WEBP rasmlar qabul qilinadi");
      }

      let rawBase64 = b.file.data;
      const commaIdx = rawBase64.indexOf(',');
      if (commaIdx !== -1) {
        rawBase64 = rawBase64.slice(commaIdx + 1);
      }

      const buf = Buffer.from(rawBase64, 'base64');
      if (buf.length > 5 * 1024 * 1024) {
        throw new HttpError(400, "Fayl hajmi 5MB dan oshmasligi kerak");
      }

      if (!validateMagicBytes(buf, mime)) {
        throw new HttpError(400, "Fayl formati noto'g'ri yoki buzilgan rasm");
      }

      ensureUploadDir();
      const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
      const safeId = crypto.randomUUID();
      const storedName = `${safeId}${ext}`;
      const dest = path.join(UPLOAD_DIR, storedName);

      fs.writeFileSync(dest, buf);

      fileName = path.basename(b.file.name).replace(/[^a-zA-Z0-9._-]/g, '_');
      filePath = dest;
      fileType = mime;
      fileSize = buf.length;
    }

    const evidence = await prisma.labEvidence.create({
      data: {
        userId,
        projectId: project.id,
        challengeId: b.challengeId || null,
        title: b.title,
        explanation: b.explanation,
        fileName,
        filePath,
        fileType,
        fileSize,
        status: 'SUBMITTED',
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        project: { select: { id: true, slug: true, name: true } },
        challenge: { select: { id: true, title: true, slug: true } },
      },
    });

    // Update LabProgress
    const prog = await prisma.labProgress.findUnique({
      where: { userId_projectId: { userId, projectId: project.id } },
    });
    const completed = new Set(prog?.completedStages || ['INTRODUCTION']);
    completed.add('EVIDENCE');
    await prisma.labProgress.upsert({
      where: { userId_projectId: { userId, projectId: project.id } },
      create: {
        userId,
        projectId: project.id,
        currentStage: 'EVIDENCE',
        completedStages: Array.from(completed),
      },
      update: {
        completedStages: Array.from(completed),
        lastActiveAt: new Date(),
      },
    });

    await audit(req, 'evidence.submit', evidence.id, { lab: project.slug });
    emitAll('evidence:new', { id: evidence.id, title: evidence.title, lab: project.name });

    res.status(201).json(evidence);
  }),
);

evidenceRouter.get(
  '/',
  ah(async (req, res) => {
    const isStaff = req.user!.role !== 'STUDENT';
    const where: any = {};

    if (!isStaff) {
      where.userId = req.user!.id;
    } else {
      if (typeof req.query.userId === 'string') where.userId = req.query.userId;
      if (typeof req.query.projectId === 'string') where.projectId = req.query.projectId;
      if (typeof req.query.status === 'string') where.status = req.query.status;
    }

    if (typeof req.query.projectSlug === 'string') {
      const p = await prisma.labProject.findUnique({ where: { slug: req.query.projectSlug } });
      if (p) where.projectId = p.id;
    }

    const list = await prisma.labEvidence.findMany({
      where,
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        project: { select: { id: true, slug: true, name: true } },
        challenge: { select: { id: true, title: true, slug: true } },
        reviewer: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(list);
  }),
);

evidenceRouter.get(
  '/:id',
  ah(async (req, res) => {
    const ev = await prisma.labEvidence.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        project: { select: { id: true, slug: true, name: true } },
        challenge: { select: { id: true, title: true, slug: true } },
        reviewer: { select: { id: true, username: true } },
      },
    });

    if (!ev) throw new HttpError(404, 'Isbot topilmadi');
    if (req.user!.role === 'STUDENT' && ev.userId !== req.user!.id) {
      throw new HttpError(403, "Bu isbotni ko'rishga ruxsat yo'q");
    }

    res.json(ev);
  }),
);

evidenceRouter.get(
  '/:id/file',
  ah(async (req, res) => {
    const ev = await prisma.labEvidence.findUnique({ where: { id: req.params.id } });
    if (!ev || !ev.filePath) throw new HttpError(404, 'Fayl topilmadi');

    if (req.user!.role === 'STUDENT' && ev.userId !== req.user!.id) {
      throw new HttpError(403, "Faylga kirish huquqi yo'q");
    }

    if (!fs.existsSync(ev.filePath)) {
      throw new HttpError(404, 'Fayl serverda topilmadi');
    }

    res.setHeader('Content-Type', ev.fileType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(ev.fileName || 'evidence')}"`,
    );

    const stream = fs.createReadStream(ev.filePath);
    stream.pipe(res);
  }),
);

evidenceRouter.post(
  '/:id/review',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    const b = reviewSchema.parse(req.body);
    const existing = await prisma.labEvidence.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Isbot topilmadi');

    const updated = await prisma.labEvidence.update({
      where: { id: req.params.id },
      data: {
        status: b.status,
        reviewerId: req.user!.id,
        reviewNotes: b.reviewNotes || null,
        feedback: b.feedback || null,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        project: { select: { id: true, slug: true, name: true } },
        reviewer: { select: { id: true, username: true } },
      },
    });

    await audit(req, 'evidence.review', updated.id, { status: b.status });
    await notify(
      updated.userId,
      'EVIDENCE_REVIEW',
      `Isbot ko'rib chiqildi: ${updated.title}`,
      `Holat: ${b.status}.${b.feedback ? ` Mentor fikri: ${b.feedback}` : ''}`,
    );

    res.json(updated);
  }),
);
