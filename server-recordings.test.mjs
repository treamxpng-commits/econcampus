import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { EventEmitter } from 'node:events';
import { createRecordingsService } from './server-recordings.mjs';
import { buildStudentsWorkbookSheets, buildXlsxBuffer, sanitizeSheetName } from './server-excel.mjs';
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
        const buffer = Buffer.concat(chunks);
        const raw = buffer.toString('utf8');
        let json = null;
        try {
          json = raw ? JSON.parse(raw) : null;
        } catch (_e) {
          json = null;
        }
        resolve({ status: statusCode, headers: resHeaders, body: json, raw, buffer });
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
    assert.equal(statusRes.body.storageMode, undefined);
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
    assert.match(regRes.body.error, /Cloud database storage/i);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevPass; else delete process.env.ECON_ADMIN_PASSCODE;
    if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
    if (prevUpstashUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUpstashUrl;
  }
});

test('student forgot password reset code lifecycle: issuance, attempt lockout, single-use redemption, and teacher phone block', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-stu-reset-'));
  const prevEnv = process.env.ECON_ADMIN_PASSCODE;
  process.env.ECON_ADMIN_PASSCODE = 'AdminPass2026!';

  try {
    const handler = createRecordingsService(tmpDir);

    // Register student
    const regRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Sithum Jayawardena', phone: '0775551234', batch: '2027', password: 'OldPassword1!' }
    });
    assert.equal(regRes.status, 201);

    // Unauthenticated user cannot issue reset code
    const unauthIssue = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/reset-code',
      body: { phone: '0775551234' }
    });
    assert.equal(unauthIssue.status, 401);

    // Student cannot issue reset code
    const stuIssue = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/reset-code',
      headers: { authorization: `Bearer ${regRes.body.token}` },
      body: { phone: '0775551234' }
    });
    assert.equal(stuIssue.status, 403);

    // Admin logs in and issues reset code
    const adminLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'AdminPass2026!' }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    const codeRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/reset-code',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { phone: '0775551234' }
    });
    assert.equal(codeRes.status, 200);
    assert.ok(codeRes.body.resetCode);
    assert.equal(codeRes.body.expiresInMinutes, 15);

    // Official teacher phone blocked from student reset
    const teacherBlocked = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/reset-password',
      body: { phone: '0729429295', resetCode: codeRes.body.resetCode, newPassword: 'NewPassword2!' }
    });
    assert.equal(teacherBlocked.status, 403);

    // Missing phone returns generic 401
    const missingPhone = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/reset-password',
      body: { phone: '0770000000', resetCode: 'ABCD-EFGH', newPassword: 'NewPassword2!' }
    });
    assert.equal(missingPhone.status, 401);

    // 5 failed attempts cancel the reset code
    for (let i = 0; i < 5; i++) {
      const badTry = await invokeApi(handler, {
        method: 'POST',
        url: '/api/recordings/reset-password',
        body: { phone: '0775551234', resetCode: 'WRONG-CODE', newPassword: 'NewPassword2!' }
      });
      assert.equal(badTry.status, 401);
    }

    // Even the real previous code is now rejected because 5 failed attempts cancelled it
    const cancelledTry = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/reset-password',
      body: { phone: '0775551234', resetCode: codeRes.body.resetCode, newPassword: 'NewPassword2!' }
    });
    assert.equal(cancelledTry.status, 401);

    // Issue fresh reset code and verify formatted or lowercase without hyphen works
    const codeRes2 = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/reset-code',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { phone: '+94775551234' }
    });
    assert.equal(codeRes2.status, 200);
    const compactLower = codeRes2.body.resetCode.replace('-', '').toLowerCase();

    const resetOk = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/reset-password',
      body: { phone: '077 555 1234', resetCode: compactLower, newPassword: 'BrandNewPass9!' }
    });
    assert.equal(resetOk.status, 200);
    assert.ok(resetOk.body.token);
    assert.equal(resetOk.body.user.phone, '0775551234');

    // Code cannot be reused
    const reuseRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/reset-password',
      body: { phone: '0775551234', resetCode: codeRes2.body.resetCode, newPassword: 'AnotherPass9!' }
    });
    assert.equal(reuseRes.status, 401);

    // Old password fails, new password succeeds
    const oldLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '0775551234', password: 'OldPassword1!' }
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '0775551234', password: 'BrandNewPass9!' }
    });
    assert.equal(newLogin.status, 200);

    // Verify stored DB never contains plaintext reset code
    const savedDb = JSON.parse(fs.readFileSync(path.join(tmpDir, 'server-data', 'recordings-db.json'), 'utf8'));
    const rawDbStr = JSON.stringify(savedDb);
    assert.equal(rawDbStr.includes(codeRes2.body.resetCode), false);
    assert.equal(savedDb.students[0].resetCodeHash, null);
  } finally {
    if (prevEnv !== undefined) process.env.ECON_ADMIN_PASSCODE = prevEnv; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('teacher admin claim recovery key, forgot passcode reset + key rotation, lockout, change-passcode, and env guard', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-adm-reset-'));
  const prevEnvPass = process.env.ECON_ADMIN_PASSCODE;
  const prevEnvRec = process.env.ECON_ADMIN_RECOVERY_KEY;
  delete process.env.ECON_ADMIN_PASSCODE;
  delete process.env.ECON_ADMIN_RECOVERY_KEY;

  try {
    const handler = createRecordingsService(tmpDir);

    // First-run claim generates a recovery key
    const claimRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/claim',
      body: { password: 'InitialAdmin1!' }
    });
    assert.equal(claimRes.status, 201);
    assert.match(claimRes.body.recoveryKey, /^ECON-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const recoveryKey1 = claimRes.body.recoveryKey;

    // Signed-in teacher can change passcode using currentPassword
    const badChange = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/change-passcode',
      headers: { authorization: `Bearer ${claimRes.body.token}` },
      body: { currentPassword: 'WrongCurrent', newPassword: 'ChangedAdmin2!' }
    });
    assert.equal(badChange.status, 401);

    const goodChange = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/change-passcode',
      headers: { authorization: `Bearer ${claimRes.body.token}` },
      body: { currentPassword: 'InitialAdmin1!', newPassword: 'ChangedAdmin2!' }
    });
    assert.equal(goodChange.status, 200);
    assert.equal(goodChange.body.updated, true);
    assert.ok(goodChange.body.token);

    // Teacher can also regenerate recovery key using the rotated session token
    const regenRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/recovery-key',
      headers: { authorization: `Bearer ${goodChange.body.token}` },
      body: {}
    });
    assert.equal(regenRes.status, 200);
    const recoveryKey2 = regenRes.body.recoveryKey;
    assert.notEqual(recoveryKey2, recoveryKey1);

    // Old recoveryKey1 should fail; new recoveryKey2 succeeds and rotates to recoveryKey3
    const oldKeyTry = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/reset-passcode',
      body: { recoveryKey: recoveryKey1, newPassword: 'RecoveredAdmin3!' }
    });
    assert.equal(oldKeyTry.status, 401);

    const resetOk = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/reset-passcode',
      body: { recoveryKey: recoveryKey2.toLowerCase().replaceAll('-', ''), newPassword: 'RecoveredAdmin3!' }
    });
    assert.equal(resetOk.status, 200);
    assert.ok(resetOk.body.token);
    assert.ok(resetOk.body.recoveryKey);
    assert.notEqual(resetOk.body.recoveryKey, recoveryKey2);

    // New passcode works
    const loginNew = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'RecoveredAdmin3!' }
    });
    assert.equal(loginNew.status, 200);

    // 5 failed recovery attempts trigger 429 lockout
    for (let i = 0; i < 4; i++) {
      const failRes = await invokeApi(handler, {
        method: 'POST',
        url: '/api/admin/reset-passcode',
        body: { recoveryKey: 'ECON-BAD0-BAD0-BAD0', newPassword: 'HackPassword1!' }
      });
      assert.equal(failRes.status, 401);
    }
    const lockRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/reset-passcode',
      body: { recoveryKey: 'ECON-BAD0-BAD0-BAD0', newPassword: 'HackPassword1!' }
    });
    assert.equal(lockRes.status, 429);

    // Blocked while locked out even with valid key
    const blockedWhileLocked = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/reset-passcode',
      body: { recoveryKey: resetOk.body.recoveryKey, newPassword: 'RecoveredAdmin4!' }
    });
    assert.equal(blockedWhileLocked.status, 429);

    // Env recovery key works when not locked out (simulate fresh DB without stored recovery)
    const tmpDir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-adm-envrec-'));
    try {
      process.env.ECON_ADMIN_RECOVERY_KEY = 'MasterTeacherEnvKey2026';
      const handler2 = createRecordingsService(tmpDir2);
      const envReset = await invokeApi(handler2, {
        method: 'POST',
        url: '/api/admin/reset-passcode',
        body: { recoveryKey: 'MasterTeacherEnvKey2026', newPassword: 'ViaEnvRecovery1!' }
      });
      assert.equal(envReset.status, 200);

      // When ECON_ADMIN_PASSCODE is active, reset-passcode & change-passcode return 409
      process.env.ECON_ADMIN_PASSCODE = 'FixedEnvSecret!';
      const guardReset = await invokeApi(handler2, {
        method: 'POST',
        url: '/api/admin/reset-passcode',
        body: { recoveryKey: 'MasterTeacherEnvKey2026', newPassword: 'ShouldNotWork1!' }
      });
      assert.equal(guardReset.status, 409);
    } finally {
      fs.rmSync(tmpDir2, { recursive: true, force: true });
    }
  } finally {
    if (prevEnvPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevEnvPass; else delete process.env.ECON_ADMIN_PASSCODE;
    if (prevEnvRec !== undefined) process.env.ECON_ADMIN_RECOVERY_KEY = prevEnvRec; else delete process.env.ECON_ADMIN_RECOVERY_KEY;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('persistent HttpOnly cookie auth survives local restarts, handles /api/recordings/session and /api/recordings/logout', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-cookie-'));
  const prevSecret = process.env.SESSION_SECRET;
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  const prevVercel = process.env.VERCEL;
  delete process.env.SESSION_SECRET;
  delete process.env.ECON_ADMIN_PASSCODE;
  delete process.env.VERCEL;

  try {
    const handler1 = createRecordingsService(tmpDir);

    // Register student with persistent staySignedIn (default true -> 30-day Max-Age cookie)
    const regRes = await invokeApi(handler1, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Kavindu Perera', phone: '0778889999', batch: '2028', password: 'StudentPass9!', staySignedIn: true }
    });
    assert.equal(regRes.status, 201);
    const setCookieHeader = regRes.headers['Set-Cookie'];
    assert.ok(setCookieHeader && setCookieHeader.includes('econ_session='));
    assert.ok(setCookieHeader.includes('HttpOnly'));
    assert.ok(setCookieHeader.includes('Max-Age=2592000'));

    const cookiePair = setCookieHeader.split(';')[0];

    // Confirm no plaintext session-secret.txt is written to disk
    assert.equal(fs.existsSync(path.join(tmpDir, 'server-data', 'session-secret.txt')), false);

    // Fresh service instance validates cookie in same process memory fallback
    const handler2 = createRecordingsService(tmpDir);
    const sessionRes = await invokeApi(handler2, {
      method: 'GET',
      url: '/api/recordings/session',
      headers: { cookie: cookiePair }
    });
    assert.equal(sessionRes.status, 200);
    assert.equal(sessionRes.body.authenticated, true);
    assert.equal(sessionRes.body.user.phone, '0778889999');

    // Catalog authenticates cleanly via HttpOnly cookie alone (even if __cookie__ placeholder sent)
    const catalogRes = await invokeApi(handler2, {
      method: 'GET',
      url: '/api/recordings',
      headers: { cookie: cookiePair, authorization: 'Bearer __cookie__' }
    });
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.body.user.phone, '0778889999');

    // Short session (staySignedIn: false) omits Max-Age for browser-session cookie
    const shortLogin = await invokeApi(handler2, {
      method: 'POST',
      url: '/api/recordings/login',
      body: { phone: '0778889999', password: 'StudentPass9!', staySignedIn: false }
    });
    assert.equal(shortLogin.status, 200);
    assert.equal(shortLogin.headers['Set-Cookie'].includes('Max-Age='), false);

    // Logout clears cookie with Max-Age=0
    const logoutRes = await invokeApi(handler2, {
      method: 'POST',
      url: '/api/recordings/logout',
      body: {}
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.ok, true);
    assert.ok(logoutRes.headers['Set-Cookie'].includes('Max-Age=0'));

    const sessionEmpty = await invokeApi(handler2, { method: 'GET', url: '/api/recordings/session' });
    assert.equal(sessionEmpty.status, 200);
    assert.equal(sessionEmpty.body.authenticated, false);
  } finally {
    if (prevSecret !== undefined) process.env.SESSION_SECRET = prevSecret; else delete process.env.SESSION_SECRET;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('2027 December Lesson 08 YouTube recordings seed cleanly and migrate once into legacy DBs', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-2027dec-'));
  const prevVercel = process.env.VERCEL;
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  delete process.env.VERCEL;
  process.env.ECON_ADMIN_PASSCODE = 'TestAdmin2027!';

  try {
    const dataDir = path.join(tmpDir, 'server-data');
    fs.mkdirSync(dataDir, { recursive: true });
    // Legacy DB without appliedSeeds
    fs.writeFileSync(
      path.join(dataDir, 'recordings-db.json'),
      JSON.stringify({
        adminAuth: null,
        students: [],
        recordings: [
          {
            id: 'rec-2026-12-2027-l07',
            title: 'Legacy placeholder',
            batch: '2027',
            month: '2026-12',
            recordedDate: '2026-12-13',
            duration: '2h 05m',
            relatedLessonId: 7,
            isFreePreview: false,
            description: 'Legacy',
            videoUrl: null
          }
        ]
      }),
      'utf8'
    );

    const handler = createRecordingsService(tmpDir);
    const loginRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'TestAdmin2027!' }
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.token;

    const listRes = await invokeApi(handler, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(listRes.status, 200);
    const dec2027 = listRes.body.recordings.filter((r) => r.id.startsWith('rec-2027-dec-l08-'));
    assert.equal(dec2027.length, 15);
    assert.ok(dec2027.every((r) => r.batch === 'all' && r.isFreePreview === true && r.month === '2026-12' && r.relatedLessonId === 8));
    assert.ok(dec2027.every((r) => /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(r.videoUrl)));

    // Newly registered student with ZERO paid months sees all 15 unlocked with YouTube URLs
    const regStudent = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Free Preview Student', phone: '0771112233', batch: '2028', password: 'StudentPass1!' }
    });
    assert.equal(regStudent.status, 201);
    const studentList = await invokeApi(handler, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${regStudent.body.token}` }
    });
    assert.equal(studentList.status, 200);
    const studentDec = studentList.body.recordings.filter((r) => r.id.startsWith('rec-2027-dec-l08-'));
    assert.equal(studentDec.length, 15);
    assert.ok(studentDec.every((r) => r.unlocked === true && r.isFreePreview === true && Boolean(r.videoUrl)));

    // Verify upgrading an earlier v1 DB (where batch was '2027' and isFreePreview was false)
    const legacyV1Dir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-v1-'));
    try {
      fs.mkdirSync(path.join(legacyV1Dir, 'server-data'), { recursive: true });
      fs.writeFileSync(
        path.join(legacyV1Dir, 'server-data', 'recordings-db.json'),
        JSON.stringify({
          adminAuth: null,
          students: [],
          appliedSeeds: ['2027-dec-lesson08-v1'],
          recordings: [
            {
              id: 'rec-2027-dec-l08-d01',
              title: '2027 December — LESSON 08 | Day 01',
              batch: '2027',
              month: '2026-12',
              recordedDate: '2026-12-01',
              duration: 'YouTube Video',
              relatedLessonId: 8,
              isFreePreview: false,
              description: 'Old',
              videoUrl: 'https://www.youtube.com/watch?v=tvndnKgK0Bk'
            }
          ]
        }),
        'utf8'
      );
      const v1Handler = createRecordingsService(legacyV1Dir);
      const v1Login = await invokeApi(v1Handler, {
        method: 'POST',
        url: '/api/admin/login',
        body: { password: 'TestAdmin2027!' }
      });
      const v1List = await invokeApi(v1Handler, {
        method: 'GET',
        url: '/api/recordings',
        headers: { authorization: `Bearer ${v1Login.body.token}` }
      });
      const upgraded = v1List.body.recordings.find((r) => r.id === 'rec-2027-dec-l08-d01');
      assert.equal(upgraded.batch, 'all');
      assert.equal(upgraded.isFreePreview, true);
    } finally {
      fs.rmSync(legacyV1Dir, { recursive: true, force: true });
    }

    // Verify deleting one recording does NOT resurrect it on next load
    const delRes = await invokeApi(handler, {
      method: 'DELETE',
      url: '/api/admin/recordings/rec-2027-dec-l08-d01',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(delRes.status, 200);

    const listAfterDel = await invokeApi(handler, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(listAfterDel.body.recordings.filter((r) => r.id.startsWith('rec-2027-dec-l08-')).length, 14);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function readZipEntries(zipBuf) {
  const entries = new Map();
  let offset = 0;
  while (offset + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const method = zipBuf.readUInt16LE(offset + 8);
    const compSize = zipBuf.readUInt32LE(offset + 18);
    const nameLen = zipBuf.readUInt16LE(offset + 26);
    const extraLen = zipBuf.readUInt16LE(offset + 28);
    const name = zipBuf.slice(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    const compData = zipBuf.slice(dataStart, dataStart + compSize);
    const rawData = method === 8 ? zlib.inflateRawSync(compData) : compData;
    entries.set(name, rawData.toString('utf8'));
    offset = dataStart + compSize;
  }
  return entries;
}

test('month-wise Excel workbook builder and GET /api/admin/students/export enforce admin auth and output valid .xlsx', async () => {
  // sanitizeSheetName handles illegal Excel characters, 31-char limit, and duplicates
  const used = new Set();
  assert.equal(sanitizeSheetName('2026/12: Dec* [A?]', used), '2026 12 Dec A');
  assert.equal(sanitizeSheetName('2026/12: Dec* [A?]', used), '2026 12 Dec A (2)');
  const longName = sanitizeSheetName('A'.repeat(40), used);
  assert.equal(longName.length, 31);

  // Empty student list yields valid summary + all-students workbook
  const emptySheets = buildStudentsWorkbookSheets([]);
  assert.equal(emptySheets.length, 2);
  assert.equal(emptySheets[0].name, 'Monthly Summary');
  assert.equal(emptySheets[1].name, 'All Students');
  const emptyBuf = buildXlsxBuffer(emptySheets);
  assert.equal(emptyBuf.readUInt32LE(0), 0x04034b50);

  // Full integration check against /api/admin/students/export
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-excel-'));
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  const prevVercel = process.env.VERCEL;
  process.env.ECON_ADMIN_PASSCODE = 'ExcelAdmin2027!';
  delete process.env.VERCEL;

  try {
    const handler = createRecordingsService(tmpDir);

    // Unauthenticated -> 401
    const unauthRes = await invokeApi(handler, { method: 'GET', url: '/api/admin/students/export' });
    assert.equal(unauthRes.status, 401);

    // Register student -> student cannot export (403)
    const stuReg = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'සඳුන් පෙරේරා', phone: '0771234567', batch: '2027', password: 'Password123!' }
    });
    assert.equal(stuReg.status, 201);
    const stuExport = await invokeApi(handler, {
      method: 'GET',
      url: '/api/admin/students/export',
      headers: { authorization: `Bearer ${stuReg.body.token}` }
    });
    assert.equal(stuExport.status, 403);

    // Admin login + seed students spanning two months (including formula-like name)
    const adminLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'ExcelAdmin2027!' }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    const dbPath = path.join(tmpDir, 'server-data', 'recordings-db.json');
    const dbJson = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    dbJson.students[0].createdAt = '2026-11-15T08:00:00.000Z';
    dbJson.students[0].paidMonths = ['2026-12'];
    dbJson.students.push({
      phone: '0719876543',
      name: '=SUM(A1:A2) Test',
      batch: '2028',
      passwordSalt: 's',
      passwordHash: 'h',
      paidMonths: [],
      createdAt: '2026-12-03T10:30:00.000Z'
    });
    fs.writeFileSync(dbPath, JSON.stringify(dbJson, null, 2), 'utf8');

    // Admin export -> 200 .xlsx
    const expRes = await invokeApi(handler, {
      method: 'GET',
      url: '/api/admin/students/export',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(expRes.status, 200);
    assert.equal(
      expRes.headers['Content-Type'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    assert.match(expRes.headers['Content-Disposition'], /^attachment; filename="econ-campus-students-\d{4}-\d{2}-\d{2}\.xlsx"$/);
    assert.equal(expRes.buffer.readUInt32LE(0), 0x04034b50);

    const zipEntries = readZipEntries(expRes.buffer);
    assert.ok(zipEntries.has('[Content_Types].xml'));
    assert.ok(zipEntries.has('xl/workbook.xml'));
    assert.ok(zipEntries.has('xl/styles.xml'));

    const workbookXml = zipEntries.get('xl/workbook.xml');
    assert.ok(workbookXml.includes('name="Monthly Summary"'));
    assert.ok(workbookXml.includes('name="All Students"'));
    assert.ok(workbookXml.includes('name="December 2026"'));
    assert.ok(workbookXml.includes('name="November 2026"'));

    // sheet3 = December 2026 (newest month first)
    const decXml = zipEntries.get('xl/worksheets/sheet3.xml');
    assert.ok(decXml.includes('සඳුන් පෙරේරා'));
    assert.ok(decXml.includes('0771234567'));
    assert.ok(decXml.includes('Paid'));
    assert.ok(decXml.includes('Registered (Unpaid)'));
    assert.ok(decXml.includes('t="inlineStr"'));
    assert.ok(decXml.includes('=SUM(A1:A2) Test'));
    assert.equal(decXml.includes('<f>'), false);

    // sheet4 = November 2026 (student registered in Nov, not paid for Nov)
    const novXml = zipEntries.get('xl/worksheets/sheet4.xml');
    assert.ok(novXml.includes('0771234567'));
    assert.ok(novXml.includes('Registered (Unpaid)'));
    assert.equal(novXml.includes('0719876543'), false);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GET /api/ads/settings and PUT /api/admin/ads/settings enforce admin auth, sanitize values, and persist', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-rec-ads-'));
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  const prevVercel = process.env.VERCEL;
  process.env.ECON_ADMIN_PASSCODE = 'AdsAdmin2027!';
  delete process.env.VERCEL;

  try {
    const handler = createRecordingsService(tmpDir);

    // Public GET returns default settings with all placements on and recording excluded
    const pubRes = await invokeApi(handler, { method: 'GET', url: '/api/ads/settings' });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.settings.enabled, true);
    assert.equal(pubRes.body.settings.formats.banner728x90, true);
    assert.equal(pubRes.body.settings.pages.recording, undefined);

    // Unauthenticated PUT -> 401
    const unauthPut = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/ads/settings',
      body: { enabled: false }
    });
    assert.equal(unauthPut.status, 401);

    // Student PUT -> 403
    const stuReg = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Ad Test Student', phone: '0772223344', batch: '2027', password: 'Password123!' }
    });
    assert.equal(stuReg.status, 201);
    const stuPut = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/ads/settings',
      headers: { authorization: `Bearer ${stuReg.body.token}` },
      body: { enabled: false }
    });
    assert.equal(stuPut.status, 403);

    // Admin PUT -> 200, sanitizes unknown/blocked keys, persists to disk
    const adminLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'AdsAdmin2027!' }
    });
    assert.equal(adminLogin.status, 200);

    const saveRes = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/ads/settings',
      headers: { authorization: `Bearer ${adminLogin.body.token}` },
      body: {
        settings: {
          enabled: true,
          formats: { native: true, banner300x250: false, banner320x50: true, banner728x90: true },
          devices: { desktop: true, tablet: false, mobile: true },
          placements: { sidebar300: false, homeTop: true },
          pages: { syllabus: false, recording: true, rogue: true },
          injected: 'drop-me'
        }
      }
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.settings.formats.banner300x250, false);
    assert.equal(saveRes.body.settings.devices.tablet, false);
    assert.equal(saveRes.body.settings.placements.sidebar300, false);
    assert.equal(saveRes.body.settings.pages.syllabus, false);
    assert.equal(saveRes.body.settings.pages.recording, undefined);
    assert.equal(saveRes.body.settings.pages.rogue, undefined);
    assert.equal(saveRes.body.settings.injected, undefined);

    // Fresh service instance reads persisted settings from disk
    const handlerReloaded = createRecordingsService(tmpDir);
    const afterRes = await invokeApi(handlerReloaded, { method: 'GET', url: '/api/ads/settings' });
    assert.equal(afterRes.status, 200);
    assert.equal(afterRes.body.settings.formats.banner300x250, false);
    assert.equal(afterRes.body.settings.devices.tablet, false);
    assert.equal(afterRes.body.settings.pages.syllabus, false);
    assert.equal(afterRes.body.settings.pages.recording, undefined);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('payment slip workflow enforces auth, validates image MIME, and unlocks paid month on approve', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-slips-test-'));
  const prevVercel = process.env.VERCEL;
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  delete process.env.VERCEL;
  process.env.ECON_ADMIN_PASSCODE = 'SlipAdmin2027!';

  try {
    const handler = createRecordingsService(tmpDir);

    // Register student
    const stuRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Kasun Perera', phone: '0771234567', batch: '2027', password: 'Password123!' }
    });
    assert.equal(stuRes.status, 201);
    const stuToken = stuRes.body.token;

    // Login admin
    const adminRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'SlipAdmin2027!' }
    });
    assert.equal(adminRes.status, 200);
    const adminToken = adminRes.body.token;

    // Unauthenticated blocked
    const unauth = await invokeApi(handler, { method: 'GET', url: '/api/student/slips' });
    assert.equal(unauth.status, 401);

    // Student cannot access admin slips list
    const stuAdmin = await invokeApi(handler, {
      method: 'GET',
      url: '/api/admin/slips',
      headers: { authorization: `Bearer ${stuToken}` }
    });
    assert.equal(stuAdmin.status, 403);

    // Reject non-image data URL
    const badMime = await invokeApi(handler, {
      method: 'POST',
      url: '/api/student/slips',
      headers: { authorization: `Bearer ${stuToken}` },
      body: { month: '2026-12', amount: '2500', note: 'Ref 1', slipDataUrl: 'data:text/html;base64,PGgxPkhpPC9oMT4=' }
    });
    assert.equal(badMime.status, 400);

    // Valid JPEG data URL submission
    const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
    const submitRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/student/slips',
      headers: { authorization: `Bearer ${stuToken}` },
      body: { month: '2026-11', amount: '2500', note: 'BOC transfer #881', slipDataUrl: tinyJpeg }
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.body.slip.status, 'pending');
    const slipId = submitRes.body.slip.id;

    // Student sees their own slip
    const mySlips = await invokeApi(handler, {
      method: 'GET',
      url: '/api/student/slips',
      headers: { authorization: `Bearer ${stuToken}` }
    });
    assert.equal(mySlips.status, 200);
    assert.equal(mySlips.body.slips.length, 1);

    // Admin sees pending slip and approves it
    const adminList = await invokeApi(handler, {
      method: 'GET',
      url: '/api/admin/slips?status=pending',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.slips.length, 1);

    const approveRes = await invokeApi(handler, {
      method: 'POST',
      url: `/api/admin/slips/${slipId}/review`,
      headers: { authorization: `Bearer ${adminToken}` },
      body: { action: 'approve', adminNote: 'Verified in BOC' }
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.slip.status, 'approved');
    assert.ok(approveRes.body.student.paidMonths.includes('2026-11'));

    // Reject flow leaves paidMonths untouched
    const submit2 = await invokeApi(handler, {
      method: 'POST',
      url: '/api/student/slips',
      headers: { authorization: `Bearer ${stuToken}` },
      body: { month: '2026-10', amount: '2500', note: 'Bad ref #000' }
    });
    assert.equal(submit2.status, 201);
    const rejectRes = await invokeApi(handler, {
      method: 'POST',
      url: `/api/admin/slips/${submit2.body.slip.id}/review`,
      headers: { authorization: `Bearer ${adminToken}` },
      body: { action: 'reject', adminNote: 'Slip unreadable' }
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.slip.status, 'rejected');
    assert.equal(rejectRes.body.student.paidMonths.includes('2026-10'), false);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('library PDF links editor enforces admin auth and HTTPS URLs and persists across reload', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-lib-links-'));
  const prevVercel = process.env.VERCEL;
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  delete process.env.VERCEL;
  process.env.ECON_ADMIN_PASSCODE = 'LibAdmin2027!';

  try {
    const handler = createRecordingsService(tmpDir);
    const adminLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'LibAdmin2027!' }
    });
    const adminToken = adminLogin.body.token;

    // Unauth PUT -> 401
    const unauthPut = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/library/links',
      body: { overrides: { syllabusUrl: 'https://drive.google.com/file/d/x/view' } }
    });
    assert.equal(unauthPut.status, 401);

    // Reject non-HTTPS / javascript URL
    const badUrl = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/library/links',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { overrides: { syllabusUrl: 'javascript:alert(1)' } }
    });
    assert.equal(badUrl.status, 400);

    // Save valid HTTPS override
    const saveRes = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/library/links',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        overrides: {
          syllabusUrl: 'https://drive.google.com/file/d/newSyl/view',
          lessons: {
            '5': {
              readingBook: { url: 'https://drive.google.com/file/d/l5book/view', status: 'available' }
            }
          },
          archives: {
            pastPapers: [{ id: 'pp-2024', title: '2024 A/L Past Paper', year: '2024', url: 'https://drive.google.com/file/d/pp24/view' }]
          }
        }
      }
    });
    assert.equal(saveRes.status, 200);

    // Fresh handler reads persisted overrides publicly
    const reloaded = createRecordingsService(tmpDir);
    const pubGet = await invokeApi(reloaded, { method: 'GET', url: '/api/library/links' });
    assert.equal(pubGet.status, 200);
    assert.equal(pubGet.body.overrides.syllabusUrl, 'https://drive.google.com/file/d/newSyl/view');
    assert.equal(pubGet.body.overrides.lessons['5'].readingBook.url, 'https://drive.google.com/file/d/l5book/view');
    assert.equal(pubGet.body.overrides.archives.pastPapers.length, 1);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('student progress sync sanitizes lesson IDs and persists MCQ attempts across reload', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-progress-test-'));
  const prevVercel = process.env.VERCEL;
  delete process.env.VERCEL;

  try {
    const handler = createRecordingsService(tmpDir);
    const reg = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Nimal Silva', phone: '0712345678', batch: '2028', password: 'Password123!' }
    });
    assert.equal(reg.status, 201);
    const token = reg.body.token;

    const putRes = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/student/progress',
      headers: { authorization: `Bearer ${token}` },
      body: {
        completedIds: [1, 5, 5, 99, -2],
        recent: [
          { lessonId: 1, lessonCode: 'LESSON 01', titleSi: 'ආර්ථික විද්‍යාව', resourceLabel: 'Reading Book', url: 'https://drive.google.com/file/d/a/view' }
        ],
        mcqAttempts: [
          { id: 'att-1', mode: 'full-50', title: 'Full 50-MCQ', score: 42, total: 50, durationSec: 1800, completedAt: '2026-12-15T10:00:00Z' }
        ]
      }
    });
    assert.equal(putRes.status, 200);
    assert.deepEqual(putRes.body.progress.completedIds, [1, 5]);
    assert.equal(putRes.body.progress.mcqAttempts[0].gradeBand, 'A');

    const reloaded = createRecordingsService(tmpDir);
    const getRes = await invokeApi(reloaded, {
      method: 'GET',
      url: '/api/student/progress',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(getRes.status, 200);
    assert.deepEqual(getRes.body.progress.completedIds, [1, 5]);
    assert.equal(getRes.body.progress.mcqAttempts.length, 1);
    assert.equal(getRes.body.progress.mcqAttempts[0].percentage, 84);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('security hardening: rate limiting, honeypot, CSRF, token revocation, magic bytes, malformed path params, and daily backups', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-sec-test-'));
  const prevVercel = process.env.VERCEL;
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  const prevCronSecret = process.env.CRON_SECRET;
  delete process.env.VERCEL;
  delete process.env.ECON_ADMIN_PASSCODE;
  process.env.CRON_SECRET = 'TestCronSecret2026!';

  try {
    const handler = createRecordingsService(tmpDir);

    // 1. Registration honeypot blocks automated bot signups
    const botRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Bot User', phone: '0779990001', batch: '2027', password: 'Password123!', website: 'https://spam.example' }
    });
    assert.equal(botRes.status, 400);

    // 2. Claim Teacher Admin & verify session
    const claimRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/claim',
      body: { password: 'AdminSecure1!' }
    });
    assert.equal(claimRes.status, 201);
    const oldAdminToken = claimRes.body.token;

    // 3. Register student and verify cookie CSRF guard
    const stuRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Safe Student', phone: '0774445566', batch: '2027', password: 'StudentSecure1!' }
    });
    assert.equal(stuRes.status, 201);
    const stuCookie = stuRes.headers['Set-Cookie'].split(';')[0];

    const csrfBlocked = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/student/progress',
      headers: { cookie: stuCookie, origin: 'https://evil.example', host: 'econcampus.site' },
      body: { completedIds: [1] }
    });
    assert.equal(csrfBlocked.status, 403);

    const csrfAllowed = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/student/progress',
      headers: { cookie: stuCookie, 'x-requested-with': 'EconCampus' },
      body: { completedIds: [1, 2] }
    });
    assert.equal(csrfAllowed.status, 200);

    // 4. Slip image magic-byte check rejects disguised non-image base64
    const fakePng = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');
    const badSlipRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/student/slips',
      headers: { cookie: stuCookie, 'x-requested-with': 'EconCampus' },
      body: { month: '2026-12', slipDataUrl: fakePng }
    });
    assert.equal(badSlipRes.status, 400);

    // 5. Malformed percent-encoding returns 400 instead of 500
    const badPathRes = await invokeApi(handler, {
      method: 'DELETE',
      url: '/api/admin/recordings/%E0%A4%A',
      headers: { authorization: `Bearer ${oldAdminToken}` }
    });
    assert.equal(badPathRes.status, 400);

    // 6. Changing Teacher Admin passcode immediately revokes old token
    const changeRes = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/change-passcode',
      headers: { authorization: `Bearer ${oldAdminToken}` },
      body: { currentPassword: 'AdminSecure1!', newPassword: 'AdminSecure2!' }
    });
    assert.equal(changeRes.status, 200);
    assert.ok(changeRes.body.token);

    const oldTokenCheck = await invokeApi(handler, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${oldAdminToken}` }
    });
    assert.equal(oldTokenCheck.status, 401);

    const newTokenCheck = await invokeApi(handler, {
      method: 'GET',
      url: '/api/recordings',
      headers: { authorization: `Bearer ${changeRes.body.token}` }
    });
    assert.equal(newTokenCheck.status, 200);

    // 7. Daily backup endpoint & cron secret protection
    const cronUnauth = await invokeApi(handler, {
      method: 'GET',
      url: '/api/cron/backup'
    });
    assert.equal(cronUnauth.status, 401);

    const cronOk = await invokeApi(handler, {
      method: 'GET',
      url: '/api/cron/backup',
      headers: { authorization: 'Bearer TestCronSecret2026!' }
    });
    assert.equal(cronOk.status, 200);
    assert.equal(cronOk.body.ok, true);

    const backupsDir = path.join(tmpDir, 'server-data', 'backups');
    assert.ok(fs.existsSync(backupsDir));
    const backupFiles = fs.readdirSync(backupsDir).filter((f) => f.endsWith('.json'));
    assert.ok(backupFiles.length >= 1);

    const adminBackup = await invokeApi(handler, {
      method: 'GET',
      url: '/api/admin/backup',
      headers: { authorization: `Bearer ${changeRes.body.token}` }
    });
    assert.equal(adminBackup.status, 200);
    assert.equal(adminBackup.headers['X-Content-Type-Options'], 'nosniff');

    const studentBackupBlocked = await invokeApi(handler, {
      method: 'GET',
      url: '/api/admin/backup',
      headers: { cookie: stuCookie }
    });
    assert.equal(studentBackupBlocked.status, 403);

    // 8. Excel export neutralizes formula injection payloads
    const xlsxBuf = buildXlsxBuffer(buildStudentsWorkbookSheets([
      { name: '=CMD|\'/C calc\'!A0', phone: '0771112223', batch: '2027', paidMonths: ['2026-12'], createdAt: '2026-12-01T00:00:00Z' }
    ]));
    assert.ok(Buffer.isBuffer(xlsxBuf) && xlsxBuf.length > 0);
    const inflatedRaw = xlsxBuf.toString('latin1');
    assert.equal(inflatedRaw.includes('=CMD'), false);

    // 9. Rate limiter stops brute-force login spam with 429
    let hit429 = false;
    for (let i = 0; i < 14; i++) {
      const attempt = await invokeApi(handler, {
        method: 'POST',
        url: '/api/admin/login',
        headers: { 'x-forwarded-for': '203.0.113.55' },
        body: { password: 'WrongPassword!' }
      });
      if (attempt.status === 429) {
        hit429 = true;
        assert.ok(attempt.headers['Retry-After']);
        break;
      }
    }
    assert.equal(hit429, true);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    if (prevCronSecret !== undefined) process.env.CRON_SECRET = prevCronSecret; else delete process.env.CRON_SECRET;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('site settings, bulk student month management, and planner sync enforce auth and validation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-campus-admin-upgrade-'));
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  process.env.ECON_ADMIN_PASSCODE = 'AdminUpgrade2027!';
  try {
    const handler = createRecordingsService(tmpDir);

    // Public read returns empty defaults
    const pubBefore = await invokeApi(handler, { method: 'GET', url: '/api/site/settings' });
    assert.equal(pubBefore.status, 200);
    assert.equal(pubBefore.body.settings.notice.enabled, false);

    // Admin login
    const adminLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'AdminUpgrade2027!' }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    // Register two students
    const s1 = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Bulk Student One', phone: '0771110001', batch: '2027', password: 'Password1!' }
    });
    const s2 = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Bulk Student Two', phone: '0771110002', batch: '2028', password: 'Password1!' }
    });
    assert.equal(s1.status, 201);
    assert.equal(s2.status, 201);
    const stuToken = s1.body.token;

    // Student cannot edit site settings or run bulk actions
    const stuSitePut = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/site/settings',
      headers: { authorization: `Bearer ${stuToken}` },
      body: { settings: { notice: { enabled: true, title: 'Hack' } } }
    });
    assert.equal(stuSitePut.status, 403);

    const stuBulk = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/bulk',
      headers: { authorization: `Bearer ${stuToken}` },
      body: { phones: ['0771110001'], month: '2026-12', action: 'unlock_month' }
    });
    assert.equal(stuBulk.status, 403);

    // Reject non-HTTPS notice actionUrl
    const badSite = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/site/settings',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        settings: {
          notice: { enabled: true, title: 'Zoom Class', message: 'Tonight 7 PM', actionUrl: 'javascript:alert(1)' }
        }
      }
    });
    assert.equal(badSite.status, 400);

    // Reject enabling notice without title
    const noTitle = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/site/settings',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        settings: { notice: { enabled: true, title: '   ' } }
      }
    });
    assert.equal(noTitle.status, 400);

    // Save valid live notice & bank details
    const goodSite = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/site/settings',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        settings: {
          notice: {
            enabled: true,
            title: '2027 Theory Live Class',
            message: 'Saturday 7:00 PM on Zoom',
            tone: 'info',
            actionLabel: 'View Timetable',
            actionUrl: 'https://econcampus.site/#class-details'
          },
          bankDetails: {
            bankName: 'Bank of Ceylon',
            branch: 'Kandy',
            accountName: 'Econ Campus',
            accountNumber: '0012345678',
            feeNote: 'Rs. 3,000 / month',
            instructions: 'Write your phone number on the slip.'
          }
        }
      }
    });
    assert.equal(goodSite.status, 200);
    const pubAfter = await invokeApi(handler, { method: 'GET', url: '/api/site/settings' });
    assert.equal(pubAfter.body.settings.notice.enabled, true);
    assert.equal(pubAfter.body.settings.notice.title, '2027 Theory Live Class');
    assert.equal(pubAfter.body.settings.bankDetails.accountNumber, '0012345678');

    // Bulk unlock month for both students (and ignore teacher phone)
    const bulkUnlock = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/bulk',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { phones: ['0771110001', '0771110002', '0706444353'], month: '2026-12', action: 'unlock_month' }
    });
    assert.equal(bulkUnlock.status, 200);
    assert.equal(bulkUnlock.body.updatedCount, 2);
    assert.equal(bulkUnlock.body.selectedCount, 2);

    // Bulk remove month from one student
    const bulkRemove = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/students/bulk',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { phones: ['0771110002'], month: '2026-12', action: 'remove_month' }
    });
    assert.equal(bulkRemove.status, 200);
    assert.equal(bulkRemove.body.updatedCount, 1);
    const stu2After = bulkRemove.body.students.find((s) => s.phone === '0771110002');
    assert.deepEqual(stu2After.paidMonths, []);

    // Student study planner sync & sanitization
    const saveProg = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/student/progress',
      headers: { authorization: `Bearer ${stuToken}` },
      body: {
        completedIds: [1, 2],
        recent: [],
        mcqAttempts: [],
        planner: {
          weeklyHours: 140, // clamped to 80
          unitStatuses: { '1': 'mastered', '2': 'bogus_status', '3': 'revised' },
          notes: 'Finish Demand & Supply past paper MCQs',
          tasks: [{ id: 't1', text: 'Revise Unit 02 graphs', done: true }]
        }
      }
    });
    assert.equal(saveProg.status, 200);
    assert.equal(saveProg.body.progress.planner.weeklyHours, 80);
    assert.equal(saveProg.body.progress.planner.unitStatuses['1'], 'mastered');
    assert.equal(saveProg.body.progress.planner.unitStatuses['2'], 'not_started');
    assert.equal(saveProg.body.progress.planner.unitStatuses['3'], 'revised');
    assert.equal(saveProg.body.progress.planner.tasks.length, 1);

    const getProg = await invokeApi(handler, {
      method: 'GET',
      url: '/api/student/progress',
      headers: { authorization: `Bearer ${stuToken}` }
    });
    assert.equal(getProg.status, 200);
    assert.equal(getProg.body.progress.planner.notes, 'Finish Demand & Supply past paper MCQs');
  } finally {
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('timetable API enforces admin auth and HTTPS zoom URLs, persists overrides, and syncs masteredFlashcards', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-timetable-test-'));
  const prevAdminPass = process.env.ECON_ADMIN_PASSCODE;
  process.env.ECON_ADMIN_PASSCODE = 'TimetableAdmin2027!';
  try {
    const handler = createRecordingsService(tmpDir);

    const pubEmpty = await invokeApi(handler, { method: 'GET', url: '/api/timetable' });
    assert.equal(pubEmpty.status, 200);
    assert.deepEqual(pubEmpty.body.overrides.batches, []);

    const stuReg = await invokeApi(handler, {
      method: 'POST',
      url: '/api/recordings/register',
      body: { name: 'Flashcard Student', phone: '0775559999', batch: '2028', password: 'Password1!' }
    });
    assert.equal(stuReg.status, 201);
    const stuToken = stuReg.body.token;

    const unauthPut = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/timetable',
      body: { overrides: { batches: [] } }
    });
    assert.equal(unauthPut.status, 401);

    const stuPut = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/timetable',
      headers: { authorization: `Bearer ${stuToken}` },
      body: { overrides: { batches: [] } }
    });
    assert.equal(stuPut.status, 403);

    const adminLogin = await invokeApi(handler, {
      method: 'POST',
      url: '/api/admin/login',
      body: { password: 'TimetableAdmin2027!' }
    });
    const adminToken = adminLogin.body.token;

    // Reject javascript: zoom URL
    const badZoom = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/timetable',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        overrides: {
          batches: [
            { id: '2028', batchTitle: '2028 Batch', zoomUrl: 'javascript:alert(1)', sections: [] }
          ]
        }
      }
    });
    assert.equal(badZoom.status, 400);

    // Reject invalid batch ID
    const badBatch = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/timetable',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        overrides: {
          batches: [
            { id: '2030', batchTitle: 'Future Batch', zoomUrl: '', sections: [] }
          ]
        }
      }
    });
    assert.equal(badBatch.status, 400);

    // Save valid timetable override with HTTPS Zoom link
    const saveRes = await invokeApi(handler, {
      method: 'PUT',
      url: '/api/admin/timetable',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        overrides: {
          batches: [
            {
              id: '2028',
              batchTitle: '2028 Live Theory',
              zoomUrl: 'https://zoom.us/j/1234567890',
              sections: [
                {
                  title: 'Weekly Classes',
                  bulleted: true,
                  items: ['Saturday 8.00 AM - 10.30 AM', 'Wednesday 6.30 PM - 8.30 PM']
                }
              ]
            }
          ]
        }
      }
    });
    assert.equal(saveRes.status, 200);

    // Reload fresh service instance to verify disk persistence
    const reloaded = createRecordingsService(tmpDir);
    const pubAfter = await invokeApi(reloaded, { method: 'GET', url: '/api/timetable' });
    assert.equal(pubAfter.status, 200);
    assert.equal(pubAfter.body.overrides.batches.length, 1);
    assert.equal(pubAfter.body.overrides.batches[0].batchTitle, '2028 Live Theory');
    assert.equal(pubAfter.body.overrides.batches[0].zoomUrl, 'https://zoom.us/j/1234567890');
    assert.equal(pubAfter.body.overrides.batches[0].sections[0].items.length, 2);

    // Mastered flashcards, study streak days, missed MCQs & video bookmarks sync & sanitization
    const saveProg = await invokeApi(reloaded, {
      method: 'PUT',
      url: '/api/student/progress',
      headers: { authorization: `Bearer ${stuToken}` },
      body: {
        completedIds: [1],
        masteredFlashcards: ['fc-1-1', 'fc-2-2', 'fc-1-1', 'bad card!'],
        studyDays: ['2026-12-30', '2026-12-31', 'invalid'],
        missedQuestionIds: [5, 12, 5, 9999],
        recordingBookmarks: {
          'rec-1': [
            { id: 'bm2', seconds: 320, label: 'Tax graph' },
            { id: 'bm1', seconds: 60, label: 'Intro' },
            { id: 'bm-bad', seconds: -5, label: 'Ignored' }
          ],
          'bad key!': [{ id: 'x', seconds: 10, label: 'Ignored' }]
        }
      }
    });
    assert.equal(saveProg.status, 200);
    assert.deepEqual(saveProg.body.progress.masteredFlashcards, ['fc-1-1', 'fc-2-2']);
    assert.deepEqual(saveProg.body.progress.studyDays, ['2026-12-31', '2026-12-30']);
    assert.deepEqual(saveProg.body.progress.missedQuestionIds, [5, 12]);
    assert.deepEqual(saveProg.body.progress.recordingBookmarks['rec-1'].map((b) => b.id), ['bm1', 'bm2']);
    assert.equal(saveProg.body.progress.recordingBookmarks['bad key!'], undefined);

    const getProg = await invokeApi(reloaded, {
      method: 'GET',
      url: '/api/student/progress',
      headers: { authorization: `Bearer ${stuToken}` }
    });
    assert.equal(getProg.status, 200);
    assert.deepEqual(getProg.body.progress.masteredFlashcards, ['fc-1-1', 'fc-2-2']);
    assert.deepEqual(getProg.body.progress.studyDays, ['2026-12-31', '2026-12-30']);
    assert.deepEqual(getProg.body.progress.missedQuestionIds, [5, 12]);
    assert.equal(getProg.body.progress.recordingBookmarks['rec-1'].length, 2);
  } finally {
    if (prevAdminPass !== undefined) process.env.ECON_ADMIN_PASSCODE = prevAdminPass; else delete process.env.ECON_ADMIN_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


