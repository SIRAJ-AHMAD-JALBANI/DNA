const express = require('express');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const path = require('path');
const { bufferToBinary } = require('./binary');
const { encodeDNA, decodeDNA } = require('./dna');
const { calculateSha256, verifyRecovery } = require('./integrity');
const { validateUpload } = require('./fileValidation');
const { LocalFileStorage } = require('./storage');

const originalStorage = new LocalFileStorage(path.resolve(__dirname, '../../storage/originals'));
const recoveredStorage = new LocalFileStorage(path.resolve(__dirname, '../../storage/recovered'));

function createResearchRouter(prisma) {
  const router = express.Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });

  function getUserId(req) {
    const cookieHeader = req.headers.cookie || '';
    const tokenCookie = cookieHeader.split(';').map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith('dna_token='));
    if (!tokenCookie) return null;
    const token = tokenCookie.slice('dna_token='.length);
    try {
      return jwt.verify(token, process.env.JWT_SECRET).sub;
    } catch {
      return null;
    }
  }

  function requireResearchAuth(req, res, next) {
    const userId = getUserId(req);
    if (!process.env.JWT_SECRET) return res.status(500).json({ error: 'JWT_SECRET is not configured.' });
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    req.researchUserId = Number(userId);
    next();
  }

  async function findOwnedExperiment(req, res) {
    const publicId = req.params.publicId;
    const experiment = await prisma.researchExperiment.findFirst({
      where: { publicId, ownerId: req.researchUserId },
      include: {
        uploadedFile: true,
        encodingJob: { include: { chunks: { orderBy: { chunkIndex: 'asc' } } } },
        recoveryResult: true,
      },
    });
    if (!experiment) {
      res.status(404).json({ error: 'Research experiment not found.' });
      return null;
    }
    return experiment;
  }

  router.use(requireResearchAuth);

  router.post('/experiments', upload.single('file'), async (req, res, next) => {
    let storageKey = null;
    try {
      const validation = validateUpload(req.file);
      const originalBuffer = req.file.buffer;
      const sha256 = calculateSha256(originalBuffer);
      const extension = validation.extension.replace('.', '');
      storageKey = originalStorage.createKey(extension);

      await originalStorage.write(storageKey, originalBuffer);

      const experiment = await prisma.researchExperiment.create({
        data: {
          name: path.basename(req.file.originalname, validation.extension),
          ownerId: req.researchUserId,
          status: 'PENDING',
          algorithmName: 'BASIC_DNA',
          uploadedFile: {
            create: {
              ownerId: req.researchUserId,
              originalName: req.file.originalname,
              mimeType: req.file.mimetype,
              detectedMimeType: validation.detectedMimeType,
              sizeBytes: originalBuffer.length,
              sha256,
              storageKey,
              uploadStatus: 'UPLOADED',
            },
          },
          encodingJob: {
            create: {
              status: 'PENDING',
              mappingJson: {
                '00': 'A',
                '01': 'C',
                '10': 'G',
                '11': 'T',
              },
              chunkSize: 120,
              originalByteLength: originalBuffer.length,
              originalBitLength: originalBuffer.length * 8,
              paddingLength: 0,
              sequenceCount: 0,
            },
          },
        },
        include: {
          uploadedFile: true,
          encodingJob: true,
        },
      });

      res.status(201).json({
        experiment: {
          publicId: experiment.publicId,
          name: experiment.name,
          status: experiment.status,
          originalFile: {
            name: experiment.uploadedFile.originalName,
            sizeBytes: Number(experiment.uploadedFile.sizeBytes),
            sha256: experiment.uploadedFile.sha256,
            mimeType: experiment.uploadedFile.mimeType,
          },
          encoding: {
            status: experiment.encodingJob.status,
          },
        },
      });
    } catch (error) {
      if (storageKey) await originalStorage.remove(storageKey).catch(() => {});
      next(error);
    }
  });

  router.post('/experiments/:publicId/encode', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.uploadedFile || !experiment.encodingJob) {
        return res.status(409).json({ error: 'Experiment has no upload or encoding job.' });
      }
      if (experiment.encodingJob.status === 'COMPLETED') {
        return res.status(200).json({ experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId) });
      }

      await prisma.encodingJob.update({
        where: { id: experiment.encodingJob.id },
        data: { status: 'RUNNING', startedAt: new Date(), errorCode: null, errorMessage: null },
      });
      await prisma.researchExperiment.update({
        where: { id: experiment.id },
        data: { status: 'RUNNING', startedAt: new Date(), errorCode: null, errorMessage: null },
      });

      const originalBuffer = await originalStorage.read(experiment.uploadedFile.storageKey);
      const sha256 = calculateSha256(originalBuffer);
      if (sha256 !== experiment.uploadedFile.sha256) {
        throw new Error('Stored original file SHA-256 does not match upload metadata.');
      }

      const binary = bufferToBinary(originalBuffer);
      const encoded = encodeDNA(binary.binary, { chunkSize: experiment.encodingJob.chunkSize });

      await prisma.$transaction([
        prisma.dNAChunk.deleteMany({ where: { encodingJobId: experiment.encodingJob.id } }),
        prisma.dNAChunk.createMany({
          data: encoded.chunks.map((chunk) => ({
            encodingJobId: experiment.encodingJob.id,
            chunkIndex: chunk.chunkIndex,
            sequenceId: chunk.sequenceId,
            sequence: chunk.sequence,
            nucleotideOffset: chunk.nucleotideOffset,
            nucleotideLength: chunk.nucleotideLength,
            originalByteOffset: chunk.originalByteOffset,
            originalByteLength: chunk.originalByteLength,
            paddingLength: chunk.paddingLength,
          })),
        }),
        prisma.encodingJob.update({
          where: { id: experiment.encodingJob.id },
          data: {
            status: 'COMPLETED',
            paddingLength: encoded.paddingLength,
            sequenceCount: encoded.chunks.length,
            encodingTimeMs: Math.max(0, Math.round(encoded.encodingTimeMs)),
            completedAt: new Date(),
          },
        }),
      ]);

      res.json({ experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId) });
    } catch (error) {
      await markEncodingFailed(prisma, req, res, error).catch(() => {});
      next(error);
    }
  });

  router.post('/experiments/:publicId/decode', async (req, res, next) => {
    let experiment = null;
    try {
      experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.uploadedFile || !experiment.encodingJob) {
        return res.status(409).json({ error: 'Experiment has no upload or encoding job.' });
      }
      if (experiment.encodingJob.status !== 'COMPLETED') {
        return res.status(409).json({ error: 'DNA encoding must complete before decoding.' });
      }

      const originalBuffer = await originalStorage.read(experiment.uploadedFile.storageKey);
      const decoded = decodeDNA(
        experiment.encodingJob.chunks.map((chunk) => ({
          chunkIndex: chunk.chunkIndex,
          sequence: chunk.sequence,
        })),
        {
          paddingLength: experiment.encodingJob.paddingLength,
          originalBitLength: Number(experiment.encodingJob.originalBitLength),
          originalByteLength: Number(experiment.encodingJob.originalByteLength),
        },
      );
      const verification = verifyRecovery(originalBuffer, decoded.buffer);
      let recoveryKey = null;

      if (verification.success) {
        recoveryKey = recoveredStorage.createKey(path.extname(experiment.uploadedFile.originalName).replace('.', '') || 'bin');
        await recoveredStorage.write(recoveryKey, decoded.buffer);
      }

      await prisma.$transaction(async (tx) => {
        await tx.recoveryResult.upsert({
          where: { experimentId: experiment.id },
          update: {
            success: verification.success,
            reasonCode: verification.success ? 'HASH_VERIFIED' : 'HASH_MISMATCH',
            reasonMessage: verification.success
              ? 'Recovered file size and SHA-256 match the original.'
              : 'Recovered file size or SHA-256 differs from the original.',
            originalSizeBytes: verification.originalSize,
            recoveredSizeBytes: verification.recoveredSize,
            originalSha256: verification.originalSha256,
            recoveredSha256: verification.recoveredSha256,
            recoveredStorageKey: recoveryKey,
            decodingTimeMs: Math.max(0, Math.round(decoded.decodingTimeMs)),
          },
          create: {
            experimentId: experiment.id,
            success: verification.success,
            reasonCode: verification.success ? 'HASH_VERIFIED' : 'HASH_MISMATCH',
            reasonMessage: verification.success
              ? 'Recovered file size and SHA-256 match the original.'
              : 'Recovered file size or SHA-256 differs from the original.',
            originalSizeBytes: verification.originalSize,
            recoveredSizeBytes: verification.recoveredSize,
            originalSha256: verification.originalSha256,
            recoveredSha256: verification.recoveredSha256,
            recoveredStorageKey: recoveryKey,
            decodingTimeMs: Math.max(0, Math.round(decoded.decodingTimeMs)),
          },
        });
        await tx.researchExperiment.update({
          where: { id: experiment.id },
          data: {
            status: verification.success ? 'COMPLETED' : 'FAILED',
            completedAt: new Date(),
            errorCode: verification.success ? null : 'HASH_MISMATCH',
            errorMessage: verification.success ? null : 'Recovered file integrity verification failed.',
          },
        });
      });

      res.json({ experiment: await publicExperiment(prisma, experiment.publicId, req.researchUserId) });
    } catch (error) {
      if (experiment?.uploadedFile) {
        try {
          await prisma.$transaction(async (tx) => {
            await tx.recoveryResult.upsert({
              where: { experimentId: experiment.id },
              update: {
                success: false,
                reasonCode: 'DECODING_FAILED',
                reasonMessage: error.message,
                originalSizeBytes: experiment.uploadedFile.sizeBytes,
                recoveredSizeBytes: null,
                originalSha256: experiment.uploadedFile.sha256,
                recoveredSha256: null,
                recoveredStorageKey: null,
                decodingTimeMs: null,
              },
              create: {
                experimentId: experiment.id,
                success: false,
                reasonCode: 'DECODING_FAILED',
                reasonMessage: error.message,
                originalSizeBytes: experiment.uploadedFile.sizeBytes,
                originalSha256: experiment.uploadedFile.sha256,
                recoveredSizeBytes: null,
                recoveredSha256: null,
                recoveredStorageKey: null,
                decodingTimeMs: null,
              },
            });
            await tx.researchExperiment.update({
              where: { id: experiment.id },
              data: {
                status: 'FAILED',
                errorCode: 'DECODING_FAILED',
                errorMessage: error.message,
                completedAt: new Date(),
              },
            });
          });
        } catch (persistenceError) {
          console.error(persistenceError);
        }
      }
      next(error);
    }
  });

  router.get('/experiments/:publicId', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      res.json({ experiment: serializeExperiment(experiment) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/experiments/:publicId/download', async (req, res, next) => {
    try {
      const experiment = await findOwnedExperiment(req, res);
      if (!experiment) return;
      if (!experiment.recoveryResult?.success || !experiment.recoveryResult.recoveredStorageKey) {
        return res.status(409).json({ error: 'A verified recovered file is not available.' });
      }
      const buffer = await recoveredStorage.read(experiment.recoveryResult.recoveredStorageKey);
      const safeName = path.basename(experiment.uploadedFile.originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', experiment.uploadedFile.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="recovered-${safeName}"`);
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function serializeExperiment(experiment) {
  return {
    publicId: experiment.publicId,
    name: experiment.name,
    status: experiment.status,
    algorithmName: experiment.algorithmName,
    originalFile: experiment.uploadedFile ? {
      name: experiment.uploadedFile.originalName,
      sizeBytes: Number(experiment.uploadedFile.sizeBytes),
      sha256: experiment.uploadedFile.sha256,
      mimeType: experiment.uploadedFile.mimeType,
    } : null,
    encoding: experiment.encodingJob ? {
      status: experiment.encodingJob.status,
      chunkSize: experiment.encodingJob.chunkSize,
      paddingLength: experiment.encodingJob.paddingLength,
      sequenceCount: experiment.encodingJob.sequenceCount,
      originalByteLength: Number(experiment.encodingJob.originalByteLength),
      originalBitLength: Number(experiment.encodingJob.originalBitLength),
      encodingTimeMs: experiment.encodingJob.encodingTimeMs,
      chunks: experiment.encodingJob.chunks.map((chunk) => ({
        chunkIndex: chunk.chunkIndex,
        sequenceId: chunk.sequenceId,
        sequence: chunk.sequence,
        nucleotideLength: chunk.nucleotideLength,
        nucleotideOffset: chunk.nucleotideOffset,
        originalByteOffset: Number(chunk.originalByteOffset),
        originalByteLength: chunk.originalByteLength,
        paddingLength: chunk.paddingLength,
      })),
    } : null,
    recovery: experiment.recoveryResult ? {
      success: experiment.recoveryResult.success,
      reasonCode: experiment.recoveryResult.reasonCode,
      reasonMessage: experiment.recoveryResult.reasonMessage,
      originalSizeBytes: Number(experiment.recoveryResult.originalSizeBytes),
      recoveredSizeBytes: experiment.recoveryResult.recoveredSizeBytes === null
        ? null
        : Number(experiment.recoveryResult.recoveredSizeBytes),
      originalSha256: experiment.recoveryResult.originalSha256,
      recoveredSha256: experiment.recoveryResult.recoveredSha256,
      decodingTimeMs: experiment.recoveryResult.decodingTimeMs,
    } : null,
  };
}

async function publicExperiment(prisma, publicId, ownerId) {
  const experiment = await prisma.researchExperiment.findFirst({
    where: { publicId, ownerId },
    include: {
      uploadedFile: true,
      encodingJob: { include: { chunks: { orderBy: { chunkIndex: 'asc' } } } },
      recoveryResult: true,
    },
  });
  return serializeExperiment(experiment);
}

async function markEncodingFailed(prisma, req, res, error) {
  const publicId = req.params.publicId;
  const experiment = await prisma.researchExperiment.findFirst({ where: { publicId, ownerId: req.researchUserId }, include: { encodingJob: true } });
  if (!experiment) return;
  await prisma.$transaction([
    prisma.encodingJob.update({
      where: { id: experiment.encodingJob.id },
      data: { status: 'FAILED', errorCode: 'ENCODING_FAILED', errorMessage: error.message },
    }),
    prisma.researchExperiment.update({
      where: { id: experiment.id },
      data: { status: 'FAILED', errorCode: 'ENCODING_FAILED', errorMessage: error.message, completedAt: new Date() },
    }),
  ]);
}

module.exports = { createResearchRouter, serializeExperiment };
