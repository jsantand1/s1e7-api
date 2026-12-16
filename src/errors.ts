import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { STATUS_CODES } from "node:http";

/**
 * Respuestas de error con el formato estándar RFC 9457 ("Problem Details for HTTP APIs").
 * https://www.rfc-editor.org/rfc/rfc9457
 *
 * Todas las respuestas de error tienen la misma forma: { type, title, status, detail, instance }
 */
export interface ErrorResponse {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
}

/** Content-Type definido por el RFC 9457: no se renombra para seguir el estándar. */
export const ERROR_CONTENT_TYPE = "application/problem+json; charset=utf-8";

export function httpError(status: number, detail?: string, instance?: string): ErrorResponse {
  return {
    // "about:blank": el significado es el del propio código HTTP (RFC 9457, sección 4.2.1).
    type: "about:blank",
    title: STATUS_CODES[status] ?? "Error",
    status,
    ...(detail && { detail }),
    ...(instance && { instance }),
  };
}

export function sendError(reply: FastifyReply, error: ErrorResponse) {
  return reply.code(error.status).type(ERROR_CONTENT_TYPE).send(error);
}

const pathOf = (req: FastifyRequest) => req.url.split("?")[0];

/**
 * Registra los manejadores de error globales:
 *  - 404 para rutas inexistentes.
 *  - 405 (con cabecera Allow) si la ruta existe pero con otro método, ej. GET /teapot.
 *  - Errores lanzados por Fastify o por las rutas (400, 415…), con su código.
 *  - 500 para errores inesperados, sin exponer detalles internos.
 */
export function registerErrorHandlers(app: FastifyInstance) {
  // Rutas registradas -> métodos permitidos, para poder responder 405.
  const allowed = new Map<string, Set<string>>();
  app.addHook("onRoute", (route) => {
    const path = route.url.replace(/\/+$/, "") || "/";
    const methods = allowed.get(path) ?? new Set<string>();
    for (const m of [route.method].flat()) methods.add(m);
    allowed.set(path, methods);
  });

  app.setNotFoundHandler((req, reply) => {
    const path = pathOf(req).replace(/\/+$/, "") || "/";
    const methods = allowed.get(path);
    if (methods && !methods.has(req.method)) {
      reply.header("Allow", [...methods].join(", "));
      return sendError(reply, httpError(405, `El método ${req.method} no está permitido en ${path}`, pathOf(req)));
    }
    return sendError(reply, httpError(404, `La ruta ${req.method} ${pathOf(req)} no existe`, pathOf(req)));
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status >= 500) {
      // El detalle completo va al log, nunca al cliente.
      req.log.error(err);
      return sendError(reply, httpError(500, "Error interno del servidor", pathOf(req)));
    }
    return sendError(reply, httpError(status, err.message, pathOf(req)));
  });
}
