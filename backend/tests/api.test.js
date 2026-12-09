const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const createApp = require('../src/app');

let mongod;
let server;
let baseUrl;
let authToken;

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, headers: res.headers, data };
}

describe('Money Transaction Manager REST API (4-Status Two-Flow)', () => {
  before(async () => {
    process.env.JWT_SECRET = 'test_secret_key_for_unit_tests';
    process.env.NODE_ENV = 'test';
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();
    await mongoose.connect(uri);

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  });

  it('registers, logs in, and fetches current user profile', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
      }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.success, true);
    assert.ok(reg.data.token);

    const login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'password123',
      }),
    });
    assert.equal(login.status, 200);
    authToken = login.data.token;

    const me = await api('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, 'test@example.com');
  });

  it('prevents duplicate people across case and whitespace ("Ram" vs "ram ") and tracks both flows', async () => {
    const tx1 = await api('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ram',
        amount: 5000,
        remark: 'Lent for travel',
        status: 'To Be Received',
        date: '2026-01-10',
      }),
    });
    assert.equal(tx1.status, 201);
    assert.equal(tx1.data.personCreated, true);
    const ramId = tx1.data.person._id;

    const tx2 = await api('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        name: '  ram   ',
        amount: 2000,
        remark: 'Borrowed cash',
        status: 'Borrow',
        date: '2026-01-15',
      }),
    });
    assert.equal(tx2.status, 201);
    assert.equal(tx2.data.personCreated, false);
    assert.equal(tx2.data.person._id, ramId);
    assert.equal(tx2.data.person.pendingToReceive, 5000);
    assert.equal(tx2.data.person.pendingToPay, 2000);
    assert.equal(tx2.data.person.netPosition, 3000);
  });

  it('supports partial and full settlement with separate settlementDate for both flows', async () => {
    const tbrList = await api('/api/transactions?status=To%20Be%20Received');
    const tbrTx = tbrList.data.transactions[0];

    // Partial receive 2000 on 2026-02-01
    const partialRec = await api(`/api/transactions/${tbrTx._id}/settle`, {
      method: 'POST',
      body: JSON.stringify({
        amount: 2000,
        settlementDate: '2026-02-01',
        remark: 'Partial received',
      }),
    });
    assert.equal(partialRec.status, 201);
    assert.equal(partialRec.data.settlement.status, 'Received');
    assert.equal(partialRec.data.parentTransaction.remainingAmount, 3000);
    assert.equal(partialRec.data.parentTransaction.settlementState, 'Partial');

    // Over-settlement rejected
    const overSettle = await api(`/api/transactions/${tbrTx._id}/settle`, {
      method: 'POST',
      body: JSON.stringify({ amount: 3500 }),
    });
    assert.equal(overSettle.status, 400);

    // Borrow -> Paid partial settlement
    const borrowList = await api('/api/transactions?status=Borrow');
    const borrowTx = borrowList.data.transactions[0];

    const partialPaid = await api(`/api/transactions/${borrowTx._id}/settle`, {
      method: 'POST',
      body: JSON.stringify({
        amount: 500,
        settlementDate: '2026-02-05',
      }),
    });
    assert.equal(partialPaid.status, 201);
    assert.equal(partialPaid.data.settlement.status, 'Paid');
    assert.equal(partialPaid.data.parentTransaction.remainingAmount, 1500);
  });

  it('computes dashboard totals, monthly charts, and CSV export', async () => {
    const dash = await api('/api/dashboard?overdueDays=30');
    assert.equal(dash.status, 200);
    assert.equal(dash.data.summary.totalToReceive, 3000);
    assert.equal(dash.data.summary.totalReceived, 2000);
    assert.equal(dash.data.summary.totalToPay, 1500);
    assert.equal(dash.data.summary.totalPaid, 500);
    assert.equal(dash.data.summary.netPosition, 1500);

    const charts = await api('/api/dashboard/monthly?year=2026');
    assert.equal(charts.status, 200);
    assert.equal(charts.data.months.length, 12);
    assert.equal(charts.data.months[0].toBeReceived, 5000);
    assert.equal(charts.data.months[0].borrow, 2000);
    assert.equal(charts.data.months[1].received, 2000);
    assert.equal(charts.data.months[1].paid, 500);
    assert.equal(charts.data.months[1].netPositionEndOfMonth, 1500);

    const csv = await api('/api/transactions/export');
    assert.equal(csv.status, 200);
    assert.match(csv.data, /Original Date,Settlement Date,Person,Phone,Status/);
  });

  it('rejects invalid statuses and invalid amounts', async () => {
    const badStatus = await api('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Sita',
        amount: 500,
        status: 'Lend',
        date: '2026-03-01',
      }),
    });
    assert.equal(badStatus.status, 400);

    const badAmount = await api('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Sita',
        amount: -10,
        status: 'Borrow',
        date: '2026-03-01',
      }),
    });
    assert.equal(badAmount.status, 400);
  });
});
