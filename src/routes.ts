import type { FastifyPluginAsync } from "fastify";
import { SYSTEM_CODES, type ShipSystem } from "./systems.ts";

export const repairBayHtml = (code: string) => `<!DOCTYPE html>
<html>
<head>
    <title>Repair</title>
</head>
<body>
<div class="anchor-point">${code}</div>
</body>
</html>`;

/** GET /status y GET /repair-bay: ambos usan el mismo sistema averiado. */
export const shipRoutes =
  (damaged: ShipSystem): FastifyPluginAsync =>
  async (app) => {
    app.get("/status", async () => ({ damaged_system: damaged }));

    app.get("/repair-bay", async (_req, reply) =>
      reply.type("text/html; charset=utf-8").send(repairBayHtml(SYSTEM_CODES[damaged])),
    );
  };

/**
 * POST /teapot -> HTTP 418, sin importar el cuerpo ni el Content-Type.
 *
 * Por defecto Fastify respondería 415 a un Content-Type desconocido (ej. form-urlencoded)
 * y 400 a un "application/json" vacío o inválido. Aquí se reemplazan los parsers por uno
 * que acepta todo y lo ignora. Al ser un plugin aparte, el cambio no afecta a otras rutas.
 */
export const teapotRoutes: FastifyPluginAsync = async (app) => {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, _body, done) => done(null, undefined));

  app.post("/teapot", async (_req, reply) => reply.code(418).send({ message: "I'm a teapot" }));
};
