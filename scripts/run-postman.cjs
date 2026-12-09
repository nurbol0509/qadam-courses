const newman = require('newman');
const { writeFileSync } = require('node:fs');
const { startFixture } = require('../tests/fixture.cjs');
const collection = require('../postman/Qadam.postman_collection.json');
const environment = require('../postman/Qadam.local.postman_environment.json');

async function main() {
  if (!process.env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD қажет.');
  const fixture = await startFixture();
  const values = {
    baseUrl: process.env.BASE_URL || 'http://127.0.0.1:3000',
    fixtureUrl: fixture.url,
    adminEmail: process.env.ADMIN_EMAIL || 'admin@qadam.test',
    adminPassword: process.env.ADMIN_PASSWORD,
  };
  try {
    const result = await new Promise((resolve, reject) => {
      newman.run({
        collection, environment, reporters: ['cli'], color: 'off',
        envVar: Object.entries(values).map(([key, value]) => ({ key, value })),
      }, (error, summary) => error ? reject(error) : resolve(summary));
    });
    const safe = {
      requests: result.run.stats.requests,
      assertions: result.run.stats.assertions,
      executions: result.run.executions.map(({ item, response, assertions }) => ({
        name: item.name, status: response?.code ?? null,
        assertions: (assertions ?? []).map(assertion => ({ name: assertion.assertion, pass: !assertion.error })),
      })),
    };
    if (process.env.SAFE_RESULTS_PATH) writeFileSync(process.env.SAFE_RESULTS_PATH, JSON.stringify(safe, null, 2) + '\n');
    if (result.run.failures.length) process.exitCode = 1;
  } finally {
    await fixture.close();
  }
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
