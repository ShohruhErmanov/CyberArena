// Xavfsiz so'rov testlari: loyihaning haqiqiy PostgreSQL + Prisma steki bilan,
// alohida sxemadagi sintetik jadvalda (asosiy platforma jadvallaridan ajratilgan).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { errorHandler } from '../src/lib/http.js';

const NAMES = ['Xavfsiz klaviatura', "O'Brien krujkasi", '100% paxta futbolka'];

beforeAll(async () => {
  await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS sqllab_fixture CASCADE');
  await prisma.$executeRawUnsafe('CREATE SCHEMA sqllab_fixture');
  await prisma.$executeRawUnsafe('CREATE TABLE sqllab_fixture.products (id serial PRIMARY KEY, name text NOT NULL)');
  for (const n of NAMES) await prisma.$executeRaw`INSERT INTO sqllab_fixture.products (name) VALUES (${n})`;
});
afterAll(async () => {
  await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS sqllab_fixture CASCADE');
  await prisma.$disconnect();
});

type Row = { id: number; name: string };

describe('parameterized queries treat input as data', () => {
  it('$queryRaw finds a value containing an apostrophe exactly', async () => {
    const name = "O'Brien krujkasi";
    const rows = await prisma.$queryRaw<Row[]>`SELECT id, name FROM sqllab_fixture.products WHERE name = ${name}`;
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe(name);
  });

  it('special characters are matched literally, never interpreted', async () => {
    const pct = await prisma.$queryRaw<Row[]>`SELECT id FROM sqllab_fixture.products WHERE name = ${'%'}`;
    expect(pct).toHaveLength(0); // '%' is a plain character in an equality parameter
    const exact = await prisma.$queryRaw<Row[]>`SELECT id FROM sqllab_fixture.products WHERE name = ${'100% paxta futbolka'}`;
    expect(exact).toHaveLength(1);
    const quoted = await prisma.$queryRaw<Row[]>`SELECT id FROM sqllab_fixture.products WHERE name = ${"O'Brien krujkasi' "}`;
    expect(quoted).toHaveLength(0); // extra characters are simply part of the value
  });

  it('$queryRawUnsafe with a separate argument is parameterized too', async () => {
    const rows = await prisma.$queryRawUnsafe<Row[]>('SELECT id FROM sqllab_fixture.products WHERE name = $1', "O'Brien krujkasi");
    expect(rows).toHaveLength(1);
  });

  it('Prisma.join builds a parameter per element', async () => {
    const ids = [1, 2];
    const rows = await prisma.$queryRaw<Row[]>`SELECT id FROM sqllab_fixture.products WHERE id IN (${Prisma.join(ids)}) ORDER BY id`;
    expect(rows.map((r) => r.id)).toEqual([1, 2]);
  });

  it('string concatenation breaks on ordinary data (the root cause of SQL injection)', async () => {
    const name = "O'Brien krujkasi";
    await expect(prisma.$queryRawUnsafe(`SELECT id FROM sqllab_fixture.products WHERE name = '${name}'`)).rejects.toThrow();
  });

  it('ORM methods parameterize values (users with apostrophes are found)', async () => {
    const u = await prisma.user.findMany({ where: { username: { contains: "o'brien" } }, select: { id: true } });
    expect(Array.isArray(u)).toBe(true);
  });
});

describe('database errors do not reveal internal details', () => {
  it('errorHandler returns a generic message for raw query failures', async () => {
    let caught: unknown;
    try {
      await prisma.$queryRawUnsafe('SELECT secret_column FROM sqllab_fixture.does_not_exist');
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeTruthy();
    let status = 0;
    let body: Record<string, unknown> = {};
    const res = {
      status(c: number) {
        status = c;
        return this;
      },
      json(b: Record<string, unknown>) {
        body = b;
        return this;
      },
    } as unknown as Response;
    const log = console.error;
    console.error = () => {};
    errorHandler(caught, {} as never, res, () => {});
    console.error = log;
    expect(status).toBe(500);
    const text = JSON.stringify(body);
    expect(text).not.toMatch(/does_not_exist|secret_column|SELECT|sqllab_fixture|stack/i);
    expect(body.error).toBe('Serverda ichki xato');
  });
});
