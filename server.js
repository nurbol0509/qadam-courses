const { createApp } = require('./src/app');
const { loadConfig } = require('./src/config');
const { connectLab } = require('./src/lab');

async function start() {
  const config = loadConfig();
  let lab;
  let context;
  try {
    if (config.labEnabled) lab = await connectLab(process.env, config.labDemo);
    context = createApp(config, { lab });
    if (config.admin) await context.account.seedAdmin(config.admin);
    const server = context.app.listen(config.port, '0.0.0.0');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    console.log(`Qadam Courses дайын · 0.0.0.0:${config.port} · Lab №7: ${Boolean(lab)}`);

    function stop() {
      server.close(async () => {
        context.db.close();
        await lab?.close();
      });
    }
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch (error) {
    context?.db.close();
    await lab?.close();
    throw error;
  }
}

start().catch(error => {
  console.error(`Qadam іске қосылмады (${error.name}${error.code ? ': ' + error.code : ''}).`);
  if (error.name === 'AppError' || !error.code && error.name === 'Error') console.error(error.name === 'AppError' ? error.message : error.message.split('\n')[0].replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[Mongo URI]'));
  process.exitCode = 1;
});
