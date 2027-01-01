import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createApp } from '../app.js';
import { supabaseAdmin } from '../lib/supabase.js';

const PO = '00000000-0000-4000-8000-0000000000e1';
const calls: { rpc: unknown[]; audit: Record<string, unknown>[] } = { rpc: [], audit: [] };
let rpcResult: { data: unknown; error: unknown } = { data: 2, error: null };
let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

before(async () => {
  mock.method(supabaseAdmin.auth, 'getClaims', async (token: string) => ({
    data: { claims: { sub: token } },
    error: null,
  }));
  mock.method(supabaseAdmin, 'from', (table: string) => {
    if (table === 'audit_logs')
      return {
        insert: async (row: Record<string, unknown>) => {
          calls.audit.push(row);
          return { error: null };
        },
      };
    let user = '';
    const query = {
      select: () => query,
      eq: (_column: string, value: string) => ((user = value), query),
      maybeSingle: async () => ({
        data: {
          business_id: 'biz-1',
          role: user.startsWith('staff') ? 'staff' : 'owner',
          full_name: 'Tes',
          business: { id: 'biz-1', name: 'Usaha', city: 'Bontang' },
        },
        error: null,
      }),
    };
    return query;
  });
  mock.method(supabaseAdmin, 'rpc', async (...args: unknown[]) => {
    calls.rpc.push(args);
    return rpcResult;
  });
  server = createApp().listen(0);
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  calls.rpc = [];
  calls.audit = [];
  rpcResult = { data: 2, error: null };
});

const receive = (token?: string, id = PO) =>
  fetch(`${base}/api/purchase-orders/${id}/receive`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

for (const user of ['owner-1', 'staff-1']) {
  test(`${user.split('-')[0]} dapat menerima barang dan tercatat di audit log`, async () => {
    const res = await receive(user);
    assert.equal(res.status, 200);
    assert.deepEqual(calls.rpc, [
      ['receive_purchase_order', { p_business_id: 'biz-1', p_user_id: user, p_po_id: PO }],
    ]);
    assert.equal(calls.audit[0]?.action, 'po.received');
    assert.equal(calls.audit[0]?.business_id, 'biz-1');
  });
}

test('penerimaan ganda ditolak dengan pesan dari database dan tidak diaudit', async () => {
  rpcResult = { data: null, error: { code: 'P0001', message: 'Barang untuk PO ini sudah diterima.' } };
  const res = await receive('owner-1');
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Barang untuk PO ini sudah diterima.' });
  assert.equal(calls.audit.length, 0);
});

test('tanpa login tidak dapat menerima barang', async () => {
  const res = await receive();
  assert.equal(res.status, 401);
  assert.equal(calls.rpc.length, 0);
});
