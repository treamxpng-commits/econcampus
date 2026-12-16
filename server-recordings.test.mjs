import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRecordingsService } from './server-recordings.mjs';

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
