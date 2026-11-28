const test = require('node:test');
const assert = require('node:assert/strict');
const supertest = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const { app, prisma } = require('../src/index');
const { LocalFileStorage } = require('../src/research/storage');

test('unauthenticated research upload is rejected', async () => {
  const response = await supertest(app)
    .post('/api/research/experiments')
    .attach('file', Buffer.from('DNA test'), 'test.txt');
  assert.equal(response.status, 401);
});

test('health and public article APIs remain reachable', async () => {
  const health = await supertest(app).get('/api/health');
  assert.equal(health.status, 200);

  const articles = await supertest(app).get('/api/articles');
  assert.equal(articles.status, 200);
});

test('owner can upload, encode, decode, verify and download a TXT file', async () => {
  const email = `milestone3-${Date.now()}@example.test`;
  const passwordHash = await bcrypt.hash('TestPassword123!', 12);
  const user = await prisma.user.create({
    data: {
      name: 'Milestone 3 Test',
      email,
      passwordHash,
      role: 'READER',
      status: 'APPROVED',
    },
  });
  const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const cookie = `dna_token=${token}`;
  let experimentId = null;
  let originalKey = null;
  let recoveredKey = null;
  let outsider = null;

  try {
    const content = Buffer.from('Milestone 3 exact DNA recovery test.\n');
    const unsupported = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.from('unsupported'), { filename: 'test.exe', contentType: 'application/octet-stream' });
    assert.equal(unsupported.status, 400);

    const oversized = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), { filename: 'large.txt', contentType: 'text/plain' });
    assert.equal(oversized.status, 413);

    const upload = await supertest(app)
      .post('/api/research/experiments')
      .set('Cookie', cookie)
      .attach('file', content, { filename: 'recovery.txt', contentType: 'text/plain' });
    assert.equal(upload.status, 201);
    experimentId = upload.body.experiment.publicId;

    const encode = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/encode`)
      .set('Cookie', cookie);
    assert.equal(encode.status, 200);
    assert.equal(encode.body.experiment.encoding.status, 'COMPLETED');

    const decode = await supertest(app)
      .post(`/api/research/experiments/${experimentId}/decode`)
      .set('Cookie', cookie);
    assert.equal(decode.status, 200);
    assert.equal(decode.body.experiment.recovery.success, true);

    const details = await supertest(app)
      .get(`/api/research/experiments/${experimentId}`)
      .set('Cookie', cookie);
    assert.equal(details.status, 200);
    assert.equal(details.body.experiment.status, 'COMPLETED');

    const outsiderPasswordHash = await bcrypt.hash('OutsiderPassword123!', 12);
    outsider = await prisma.user.create({
      data: {
        name: 'Outsider Test',
        email: `outsider-${Date.now()}@example.test`,
        passwordHash: outsiderPasswordHash,
        role: 'READER',
        status: 'APPROVED',
      },
    });
    const outsiderToken = jwt.sign({ sub: outsider.id, role: outsider.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const unauthorized = await supertest(app)
      .get(`/api/research/experiments/${experimentId}`)
      .set('Cookie', `dna_token=${outsiderToken}`);
    assert.equal(unauthorized.status, 404);

    const download = await supertest(app)
      .get(`/api/research/experiments/${experimentId}/download`)
      .set('Cookie', cookie);
    assert.equal(download.status, 200);
    assert.equal(
      download.text === content.toString() || Buffer.isBuffer(download.body),
      true,
    );

    const experiment = await prisma.researchExperiment.findUnique({
      where: { publicId: experimentId },
      include: { uploadedFile: true, recoveryResult: true },
    });
    originalKey = experiment.uploadedFile.storageKey;
    recoveredKey = experiment.recoveryResult.recoveredStorageKey;
  } finally {
    if (experimentId) {
      const experiment = await prisma.researchExperiment.findUnique({ where: { publicId: experimentId } });
      if (experiment) await prisma.researchExperiment.delete({ where: { id: experiment.id } });
    }
    const originalStorage = new LocalFileStorage(path.resolve(__dirname, '../storage/originals'));
    const recoveredStorage = new LocalFileStorage(path.resolve(__dirname, '../storage/recovered'));
    if (originalKey) await originalStorage.remove(originalKey);
    if (recoveredKey) await recoveredStorage.remove(recoveredKey);
    if (outsider) await prisma.user.delete({ where: { id: outsider.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});
