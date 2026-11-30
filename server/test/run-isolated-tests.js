const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const dotenv = require('dotenv');

const serverDirectory = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(serverDirectory, '.env') });

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      resolve({ code: code ?? (signal ? 1 : 0), signal });
    });
  });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be configured to run the isolated server tests.');
  }

  const baseUrl = new URL(process.env.DATABASE_URL);
  const schemaName = `dna_test_${process.pid}_${randomBytes(5).toString('hex')}`;
  const adminUrl = new URL(baseUrl);
  adminUrl.searchParams.delete('schema');
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();

  let schemaCreated = false;
  let exitCode = 1;
  try {
    await client.query(`CREATE SCHEMA "${schemaName}"`);
    schemaCreated = true;

    const isolatedUrl = new URL(baseUrl);
    isolatedUrl.searchParams.set('schema', schemaName);
    const env = { ...process.env, DATABASE_URL: isolatedUrl.toString() };
    const prismaCli = require.resolve('prisma/build/index.js');
    const schemaPath = path.join(serverDirectory, 'prisma', 'schema.prisma');
    const testFiles = fs.readdirSync(__dirname)
      .filter((file) => file.endsWith('.test.js'))
      .sort()
      .map((file) => path.join(__dirname, file));

    const schemaResult = await run(
      process.execPath,
      [prismaCli, 'db', 'push', '--skip-generate', '--schema', schemaPath],
      { cwd: serverDirectory, env },
    );
    if (schemaResult.code !== 0) {
      exitCode = schemaResult.code;
    } else {
      const testResult = await run(
        process.execPath,
        ['--test', ...testFiles],
        { cwd: serverDirectory, env },
      );
      exitCode = testResult.code;
    }
  } finally {
    try {
      if (schemaCreated) {
        await client.query(`DROP SCHEMA "${schemaName}" CASCADE`);
      }
    } finally {
      await client.end();
    }
  }

  process.exitCode = exitCode;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
