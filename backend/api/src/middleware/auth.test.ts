import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../lib/http.js';
import { requireRole, type AuthContext } from './auth.js';

// Jalankan middleware dan kembalikan error yang diteruskan ke next() (undefined = lolos).
function run(auth: AuthContext | undefined): unknown {
  let result: unknown = 'not-called';
  const next: NextFunction = (err?: unknown) => {
    result = err;
  };
  requireRole('owner')({ auth } as Request, {} as Response, next);
  return result;
}

const base = {
  userId: 'u1',
  businessId: 'b1',
  fullName: 'Tes',
  business: { id: 'b1', name: 'Usaha Tes', city: 'Bontang' },
};

test('owner lolos approval gate', () => {
  assert.equal(run({ ...base, role: 'owner' }), undefined);
});

test('staff ditolak approval gate dengan 403', () => {
  const err = run({ ...base, role: 'staff' });
  assert.ok(err instanceof HttpError);
  assert.equal(err.status, 403);
});

test('tanpa login ditolak dengan 401', () => {
  const err = run(undefined);
  assert.ok(err instanceof HttpError);
  assert.equal(err.status, 401);
});
