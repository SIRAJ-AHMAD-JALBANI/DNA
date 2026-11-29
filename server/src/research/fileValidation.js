const path = require('path');

const allowedFormats = {
  '.txt': { mimeTypes: ['text/plain'], label: 'TXT' },
  '.pdf': { mimeTypes: ['application/pdf'], label: 'PDF' },
  '.png': { mimeTypes: ['image/png'], label: 'PNG' },
  '.jpg': { mimeTypes: ['image/jpeg'], label: 'JPG' },
  '.jpeg': { mimeTypes: ['image/jpeg'], label: 'JPG' },
  '.csv': { mimeTypes: ['text/csv', 'application/vnd.ms-excel', 'text/plain'], label: 'CSV' },
  '.zip': { mimeTypes: ['application/zip', 'application/x-zip-compressed'], label: 'ZIP' },
};

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function detectMagicType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return '.pdf';
  if (buffer.length >= 4 && buffer.subarray(0, 2).equals(Buffer.from([0x50, 0x4b])) &&
      [0x03, 0x05, 0x07].includes(buffer[2])) return '.zip';
  return null;
}

function validateTextContent(buffer) {
  if (buffer.length === 0) return true;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    for (const character of text) {
      const code = character.charCodeAt(0);
      if (code === 0 || (code < 32 && code !== 9 && code !== 10 && code !== 13)) {
        throw badRequest('The text file contains invalid control characters.');
      }
    }
    return true;
  } catch (error) {
    if (error.status === 400) throw error;
    throw badRequest('The text file is not valid UTF-8.');
  }
}

function validateUpload(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) throw badRequest('A file is required.');
  if (file.buffer.length > 10 * 1024 * 1024) throw badRequest('The maximum supported upload size is 10 MB.');

  const extension = path.extname(file.originalname || '').toLowerCase();
  const format = allowedFormats[extension];
  if (!format) throw badRequest('Unsupported file extension.');

  const mimeType = String(file.mimetype || '').toLowerCase();
  if (!format.mimeTypes.includes(mimeType)) throw badRequest('Uploaded MIME type is not valid for the file extension.');

  const magicType = detectMagicType(file.buffer);
  if (['.pdf', '.png', '.jpg', '.jpeg', '.zip'].includes(extension)) {
    if (!magicType || (extension === '.jpg' || extension === '.jpeg' ? magicType !== '.jpg' : magicType !== extension)) {
      throw badRequest('File signature does not match the declared file type.');
    }
  } else {
    validateTextContent(file.buffer);
  }

  return { extension, mimeType, detectedMimeType: magicType || mimeType };
}

module.exports = { validateUpload, allowedFormats, detectMagicType, validateTextContent };
