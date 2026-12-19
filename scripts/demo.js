import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLumenServer } from '../src/app.js';
import { ensureHome, loadConfig, normalizePath, samePath, saveConfig } from '../src/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DEMO_HOME = path.join(ROOT_DIR, '.demo-home');
const DEMO_NOTES = path.join(ROOT_DIR, 'examples', 'notes');

async function main() {
  ensureHome(DEMO_HOME);
  const config = loadConfig(DEMO_HOME);
  const resolvedNotes = normalizePath(DEMO_NOTES);

  if (!config.folders.some((f) => samePath(f, resolvedNotes))) {
    config.folders.push(resolvedNotes);
    saveConfig(config, DEMO_HOME);
  }

  const app = await startLumenServer({
    customHome: DEMO_HOME,
    port: config.port,
    openBrowser: true,
    autoIndex: true,
    watch: true,
  });

  console.log(`\n✨ Lumen demo is running at ${app.url}`);
  console.log(`Demo home: ${app.home}`);
  console.log(`Indexed sample notes: ${resolvedNotes}`);
  console.log(`Semantic mode: ${app.embedderRef.current.state} (${app.config.model})\n`);
  console.log('Try searching:');
  console.log('  • 怎么保护个人数据不被上传   (cross-lingual semantic hit)');
  console.log('  • how to make react faster');
  console.log('  • 向量数据库');
  console.log('  • 咖啡冲煮参数\n');
  console.log('Press Ctrl+C to stop.');

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(`Demo failed: ${err?.message || err}`);
  process.exit(1);
});
