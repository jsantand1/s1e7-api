import { buildApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const config = loadConfig();
const app = buildApp(config.damagedSystem, { logger: true });

try {
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`damaged_system = ${config.damagedSystem}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

// Cierre ordenado (Ctrl+C o señal de la plataforma de despliegue).
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
