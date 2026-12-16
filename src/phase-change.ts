import type { FastifyPluginAsync } from "fastify";
import { httpError, sendError } from "./errors.ts";

/**
 * Curva de saturación P-v del fluido hidráulico (reto s1e9), según el diagrama del cuaderno:
 * las líneas de líquido y de vapor saturado son RECTAS entre dos puntos conocidos.
 *
 *              P (MPa)   v líquido (m³/kg)   v vapor (m³/kg)
 *   T = 30 °C    0.05        0.00105             30.00
 *   Crítico     10           0.0035               0.0035
 *
 * El robot solo consulta T > 30 °C (estricto), es decir, presiones 0.05 < P ≤ 10 MPa:
 *  - P = 0.05 corresponde a T = 30 °C, que NO está incluido.
 *  - P = 10 es el punto crítico (T = 500 °C), donde termina la curva de saturación;
 *    por encima no hay saturación (fluido supercrítico).
 */
export const SATURATION = {
  low: { pressure: 0.05, liquid: 0.00105, vapor: 30.0 },
  critical: { pressure: 10, liquid: 0.0035, vapor: 0.0035 },
} as const;

export interface SpecificVolumes {
  specific_volume_liquid: number;
  specific_volume_vapor: number;
}

/** 0.05 < P ≤ 10: el límite inferior es exclusivo porque el reto dice T > 30 °C. */
export const inSaturationRange = (pressure: number) =>
  pressure > SATURATION.low.pressure && pressure <= SATURATION.critical.pressure;

/**
 * Interpolación lineal entre el punto a 30 °C y el punto crítico.
 *
 * Se escribe como (1 − t)·a + t·b en vez de a + t·(b − a): en los extremos (t = 0 y t = 1)
 * da EXACTAMENTE los valores del diagrama, sin errores de punto flotante.
 * Con la otra forma, P = 10 daría 0.0035000000000000005 en vez de 0.0035.
 */
export function specificVolumes(pressure: number): SpecificVolumes {
  const { low, critical } = SATURATION;
  const t = (pressure - low.pressure) / (critical.pressure - low.pressure);
  const lerp = (a: number, b: number) => (1 - t) * a + t * b;
  return {
    specific_volume_liquid: lerp(low.liquid, critical.liquid),
    specific_volume_vapor: lerp(low.vapor, critical.vapor),
  };
}

/** GET /phase-change-diagram?pressure=<MPa> */
export const phaseChangeRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Querystring: { pressure: number } }>(
    "/phase-change-diagram",
    {
      // Fastify valida y convierte el parámetro a número. Si falta o no es un número,
      // responde 400 con el formato estándar de errores (errors.ts).
      schema: {
        querystring: {
          type: "object",
          required: ["pressure"],
          properties: { pressure: { type: "number" } },
        },
      },
    },
    async (req, reply) => {
      const { pressure } = req.query;
      if (!Number.isFinite(pressure) || !inSaturationRange(pressure)) {
        return sendError(
          reply,
          httpError(
            400,
            `pressure debe cumplir ${SATURATION.low.pressure} < pressure ≤ ${SATURATION.critical.pressure} MPa (recibido: ${pressure})`,
            "/phase-change-diagram",
          ),
        );
      }
      return specificVolumes(pressure);
    },
  );
};
