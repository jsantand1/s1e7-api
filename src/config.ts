import { isShipSystem, SHIP_SYSTEMS, type ShipSystem } from "./systems.ts";

export interface Config {
  port: number;
  host: string;
  damagedSystem: ShipSystem;
}

/** Lee y valida la configuración desde variables de entorno. Falla pronto si algo es inválido. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const damagedSystem = env.DAMAGED_SYSTEM ?? "engines";
  if (!isShipSystem(damagedSystem)) {
    throw new Error(`DAMAGED_SYSTEM inválido: "${damagedSystem}". Opciones: ${SHIP_SYSTEMS.join(", ")}`);
  }

  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválido: "${env.PORT}"`);
  }

  // 0.0.0.0 para aceptar conexiones de fuera (túnel o plataforma de despliegue), no solo localhost.
  return { port, host: env.HOST ?? "0.0.0.0", damagedSystem };
}
