const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

class LocalFileStorage {
  constructor(rootDirectory) {
    this.rootDirectory = path.resolve(rootDirectory);
  }

  async initialize() {
    await fs.mkdir(this.rootDirectory, { recursive: true });
  }

  createKey(extension = '') {
    return `${crypto.randomUUID()}${extension ? `.${extension.replace(/^\./, '')}` : ''}`;
  }

  async write(storageKey, buffer) {
    if (!/^[a-zA-Z0-9.-]+$/.test(storageKey) || storageKey.includes('..')) {
      throw new Error('Invalid private storage key.');
    }
    await this.initialize();
    const storagePath = path.join(this.rootDirectory, storageKey);
    await fs.writeFile(storagePath, buffer, { flag: 'wx' });
    return storageKey;
  }

  async read(storageKey) {
    if (!/^[a-zA-Z0-9.-]+$/.test(storageKey) || storageKey.includes('..')) {
      throw new Error('Invalid private storage key.');
    }
    return fs.readFile(path.join(this.rootDirectory, storageKey));
  }

  async remove(storageKey) {
    if (!/^[a-zA-Z0-9.-]+$/.test(storageKey) || storageKey.includes('..')) {
      throw new Error('Invalid private storage key.');
    }
    await fs.unlink(path.join(this.rootDirectory, storageKey)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

module.exports = { LocalFileStorage };
