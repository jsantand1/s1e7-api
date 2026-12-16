import Fastify, { type FastifyInstance } from "fastify";
import { registerErrorHandlers } from "./errors.ts";
import { phaseChangeRoutes } from "./phase-change.ts";
import { shipRoutes, teapotRoutes } from "./routes.ts";
import type { ShipSystem } from "./systems.ts";

/**
 * Arma la aplicación. Recibe el sistema averiado como parámetro (no lo lee del entorno),
 * así las pruebas pueden pasar el que quieran.
 *
 * El sistema es FIJO durante toda la vida del proceso: el robot llama a /status y a
 * /repair-bay en peticiones separadas, y ambas respuestas deben coincidir.
 */
export function buildApp(damaged: ShipSystem, opts: { logger?: boolean } = {}): FastifyInstance {
  // ignoreTrailingSlash: "/status/" también responde, por si el robot añade la barra final.
  const app = Fastify({ logger: opts.logger ?? false, routerOptions: { ignoreTrailingSlash: true } });

  // Antes de las rutas: el hook onRoute debe ver cada ruta que se registre.
  registerErrorHandlers(app);

  app.register(shipRoutes(damaged));
  app.register(teapotRoutes);
  app.register(phaseChangeRoutes); // reto s1e9

  return app;
}
