import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRecordingsService } from './server-recordings.mjs';
import { resolveApiUrlPath } from './api/index.mjs';

function invokeApi(handler, { method = 'GET', url = '/', body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = headers;
    req.destroy = () => {};

    let statusCode = 200;
    let resHeaders = {};
    const chunks = [];
    const res = {
      writeHead(code, hdrs) {
        statusCode = code;
        resHeaders = hdrs || {};
      },
      end(data) {
        if (data) chunks.push(Buffer.from(data));
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = raw ? JSON.parse(raw) : null;
        } catch (_e) {
          json = null;
        }
        resolve({ status: statusCode, headers: resHeaders, body: json, raw });
      }
    };

    handler(req, res, url).catch(reject);

    queueMicrotask(() => {
      if (body !== null && body !== undefined) {
        req.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)));
      }
      req.emit('end');
    });
  });
}

test('teacher can claim passcode and log in via Teacher Admin tab OR official teacher phone', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-test-'));
  const prevEnv = process.env.ECON_ADMIN_PASSCODE;
  delete process.env.ECON_ADMIN_PASSCODE;

  try {
    const handler = createRecordingsService(tmpDir);

    const statusBefore = await invokeApi(handler, { method: 'GET', url: '/api/recordings/status' });
    assert.equal(statusBefore.status, 200);
    assert.equal(statusBefore.body.adminConfigured, false);

    const blockedReg = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Fake', phone: '0729429295', batch: '2027', password: 'password123' }
    });
    assert.equal(blockedReg.status, 409);

    const claimRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/claim',
      body: { password: 'TeacherSecret99!' }
    });
    assert.equal(claimRes.status, 201);
    assert.equal(claimRes.body.user.role, 'admin');

    const adminLoginRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: '  TeacherSecret99!  ' }
    });
    assert.equal(adminLoginRes.status, 200);
    assert.equal(adminLoginRes.body.user.role, 'admin');

    const phoneLoginRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '072 942 9295', password: 'TeacherSecret99!' }
    });
    assert.equal(phoneLoginRes.status, 200);
    assert.equal(phoneLoginRes.body.user.role, 'admin');
    assert.ok(phoneLoginRes.body.token);

    const catalogRes = await invokeApi(handler, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${phoneLoginRes.body.token}` }
    });
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.body.user.role, 'admin');
    assert.ok(catalogRes.body.recordings.every((r) => r.unlocked === true));
  } finally {
    if (prevEnv !== undefined) {
      process.env.ECON_ADMIN_PASSCODE = prevEnv;
    } else {
      delete process.env.ECON_ADMIN_PASSCODE;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ECON_ADMIN_PASSCODE authenticates teacher via both /api/admin/login and teacher phone login', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-env-test-'));
  const prevEnv = process.env.ECON_ADMIN_PASSCODE;
  process.env.ECON_ADMIN_PASSCODE = 'EnvPasscode2026!';

  try {
    const handler = createRecordingsService(tmpDir);

    const statusRes = await invokeApi(handler, { method: 'GET', url: '/api/recordings/status' });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.adminConfigured, true);
    assert.equal(statusRes.body.usingEnvPasscode, true);

    const adminRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'EnvPasscode2026! ' }
    });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.user.role, 'admin');

    const teacherPhoneRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '+94713429295', password: 'EnvPasscode2026!' }
    });
    assert.equal(teacherPhoneRes.status, 200);
    assert.equal(teacherPhoneRes.body.user.role, 'admin');

    const badRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '0713429295', password: 'wrong' }
    });
    assert.equal(badRes.status, 401);
  } finally {
    if (prevEnv !== undefined) {
      process.env.ECON_ADMIN_PASSCODE = prevEnv;
    } else {
      delete process.env.ECON_ADMIN_PASSCODE;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('resolveApiUrlPath resolves Vercel rewrite query params and direct paths', () => {
  assert.equal(resolveApiUrlPath('/api/index.mjs?__api_path=/api/recordings/login'), '/api/recordings/login');
  assert.equal(resolveApiUrlPath('/api/index.mjs?__api_path=admin/recordings/rec-1'), '/api/admin/recordings/rec-1');
  assert.equal(resolveApiUrlPath('/api/recordings/status?foo=1'), '/api/recordings/status');
});

test('Vercel KV / Upstash REST storage persists students and handles pre-parsed req.body', async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevPass = process.env.ECON_ADMIN_PASSCODE;
  process.env.UPSTASH_REDIS_REST_URL = 'https://mock-upstash.example.com';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
  process.env.ECON_ADMIN_PASSCODE = 'VercelAdmin2026!';

  const store = new Map();
  const mockFetch = async (_url, init) => {
    const cmd = JSON.parse(init.body);
    if (cmd[0] === 'GET') {
      return { ok: true, json: async () => ({ result: store.get(cmd[1]) ?? null }) };
    }
    if (cmd[0] === 'SET') {
      store.set(cmd[1], cmd[2]);
      return { ok: true, json: async () => ({ result: 'OK' }) };
    }
    return { ok: false, status: 400, json: async () => ({ error: 'Unsupported' }) };
  };

  try {
    const handlerA = createRecordingsService('/nonexistent-vercel-ro-dir', { fetchImpl: mockFetch });

    // Simulate pre-parsed req.body as sent by Vercel Node runtime
    const regReq = new EventEmitter();
    regReq.method = 'POST';
    regReq.url = '/api/recordings/register';
    regReq.headers = {};
    regReq.body = { name: 'Nimali Silva', phone: '0771234567', batch: '2027', password: 'StudentPass1!' };
    const regChunks = [];
    let regStatus = 200;
    await handlerA(regReq, {
      writeHead(code) { regStatus = code; },
      end(data) { if (data) regChunks.push(Buffer.from(data)); }
    }, '/api/recordings/register');
    const regJson = JSON.parse(Buffer.concat(regChunks).toString('utf8'));
    assert.equal(regStatus, 201);
    assert.equal(regJson.user.phone, '0771234567');

    // Second cold-started service instance reads same student from KV REST store
    const handlerB = createRecordingsService('/nonexistent-vercel-ro-dir', { fetchImpl: mockFetch });
    const loginRes = await invokeApi(handlerB, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '0771234567', password: 'StudentPass1!' }
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.name, 'Nimali Silva');

    // Verify token issued by instance B works cleanly on instance A
    const catalogRes = await invokeApi(handlerA, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${loginRes.body.token}` }
    });
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.body.user.phone, '0771234567');
  } finally {
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl; else delete process.env.UPSTASH_REDIS_REST_URL;
    if (prevToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevToken; else delete process.env.UPSTASH_REDIS_REST_TOKEN;
    if (prevPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevPass; else delete process.env.ECON_ADMIN_PASSCODE;
  }
});

test('Vercel without KV storage allows ECON_ADMIN_PASSCODE login and returns 503 on writes', async () => {
  const prevVercel = process.env.VERCEL;
  const prevPass = process.env.ECON_ADMIN_PASSCODE;
  const prevKvUrl = process.env.KV_REST_API_URL;
  const prevUpstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  process.env.VERCEL = '1';
  process.env.ECON_ADMIN_PASSCODE = 'TeacherPass123';
  delete process.env.KV_REST_API_URL;
  delete process.env.UPSTASH_REDIS_REST_URL;

  try {
    const handler = createRecordingsService('/nonexistent-vercel-ro-dir');

    const statusRes = await invokeApi(handler, { method: 'GET', url: '/api/recordings/status' });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.storageMode, 'ephemeral');
    assert.equal(statusRes.body.adminConfigured, true);

    const adminLoginRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'TeacherPass123' }
    });
    assert.equal(adminLoginRes.status, 200);

    const regRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Kasun Perera', phone: '0719998888', batch: '2027', password: 'password123' }
    });
    assert.equal(regRes.status, 503);
    assert.match(regRes.body.error, /Upstash Redis/i);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevPass; else delete process.env.ECON_ADMIN_PASSCODE;
    if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
    if (prevUpstashUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUpstashUrl;
  }
});

