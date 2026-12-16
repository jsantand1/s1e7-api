/**
 * Tabla oficial del reto: sistema de la nave -> código único de reparación.
 * Los sistemas son DATOS: añadir uno nuevo es una línea aquí, sin tocar la lógica.
 */
export const SYSTEM_CODES = {
  navigation: "NAV-01",
  communications: "COM-02",
  life_support: "LIFE-03",
  engines: "ENG-04",
  deflector_shield: "SHLD-05",
} as const;

export type ShipSystem = keyof typeof SYSTEM_CODES;

export const SHIP_SYSTEMS = Object.keys(SYSTEM_CODES) as ShipSystem[];

export const isShipSystem = (value: string): value is ShipSystem => Object.hasOwn(SYSTEM_CODES, value);
