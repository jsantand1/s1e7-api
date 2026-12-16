# s1e7 / s1e9 — Nave a la deriva

API para el robot de reparación de los retos [s1e7](https://makers-challenge.altscore.ai/s1e7) y [s1e9](https://makers-challenge.altscore.ai/s1e9) de Alt Score (*Año 2315*, partes 1 y 2), hecha con **Node.js + Fastify + TypeScript**.

**En línea:** https://s1e7-api.onrender.com

| Reto | Endpoint | Respuesta |
|---|---|---|
| s1e7 | `GET /status` | `200` · `{ "damaged_system": "engines" }` |
| s1e7 | `GET /repair-bay` | `200` · HTML con `<div class="anchor-point">ENG-04</div>` |
| s1e7 | `POST /teapot` | `418` I'm a teapot |
| s1e9 | `GET /phase-change-diagram?pressure=<MPa>` | `200` · `{ "specific_volume_liquid": …, "specific_volume_vapor": … }` |

**✅ s1e7 superado:** el robot completó las tres verificaciones.
**✅ s1e9 superado:** `{"checks_made": 10, "success_checks": 10}`.

## Uso

```bash
npm install
npm test           # 42 pruebas con fastify.inject (sin abrir puertos)
npm run dev        # desarrollo: ejecuta src/ directamente (Node ≥ 22.18), recarga al guardar
npm run build      # compila a dist/
npm start          # producción: ejecuta dist/
```

### Configuración

| Variable | Por defecto | Descripción |
|---|---|---|
| `DAMAGED_SYSTEM` | `engines` | `navigation`, `communications`, `life_support`, `engines` o `deflector_shield` |
| `PORT` | `3000` | Puerto |
| `HOST` | `0.0.0.0` | `0.0.0.0` acepta conexiones de fuera (necesario en plataformas y túneles) |

Si un valor es inválido, la app **no arranca**. Así se evita que responda mal al robot.

## Estructura

```
src/
├── systems.ts        # Tabla sistema → código, tipos y validación
├── routes.ts         # s1e7: /status y /repair-bay (shipRoutes), /teapot (teapotRoutes)
├── phase-change.ts   # s1e9: fórmula de la curva de saturación y /phase-change-diagram
├── errors.ts         # Formato estándar de errores (RFC 9457) y manejadores globales
├── app.ts            # buildApp(damagedSystem): arma Fastify y registra todo
├── config.ts         # Lee y valida las variables de entorno
└── server.ts         # Arranque y cierre ordenado
test/
├── app.test.ts
└── phase-change.test.ts
```

Para algo de este tamaño se usa una separación simple, sin capas ni interfaces de más. Aun así se mantienen estos principios:

- **Responsabilidad única:** cada archivo tiene un propósito (datos, HTTP, errores, armado, configuración, arranque).
- **Abierto/cerrado:** los sistemas son **datos**. Añadir uno es una línea en `systems.ts`.
- **Inversión de dependencias:** `buildApp` **recibe** el sistema averiado en vez de leerlo del entorno. Las pruebas pasan el que quieran, sin tocar `process.env`.

## Decisiones de diseño

### El sistema averiado es fijo

El robot llama a `/status` y luego a `/repair-bay` en **peticiones separadas**, y las dos deben coincidir. Si el sistema se eligiera al azar en cada llamada, o en cada instancia en una plataforma con varias réplicas, las respuestas podrían no corresponderse. Por eso se fija al arrancar.

### `POST /teapot` responde 418 con cualquier cuerpo

Fastify, por defecto, responde **415** a un `Content-Type` desconocido (por ejemplo `application/x-www-form-urlencoded`) y **400** a un JSON vacío o inválido. Como no sabemos qué envía el robot, `teapotRoutes` reemplaza los parsers por uno que acepta todo y lo ignora.

Por eso `shipRoutes` y `teapotRoutes` son **plugins separados**. En Fastify, cada plugin registrado tiene su propio contexto, así que el cambio de parsers queda aislado en `/teapot` y no afecta a otras rutas.

El 418 es la **respuesta esperada** de esa ruta, no un error de la API. Por eso no usa el formato de errores.

### Errores con formato estándar (RFC 9457)

Todos los errores reales usan [RFC 9457 "Problem Details for HTTP APIs"](https://www.rfc-editor.org/rfc/rfc9457), con `Content-Type: application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Method Not Allowed",
  "status": 405,
  "detail": "El método GET no está permitido en /teapot",
  "instance": "/teapot"
}
```

| Caso | Respuesta |
|---|---|
| Ruta inexistente | `404` |
| Ruta existente con otro método (ej. `GET /teapot`) | `405` y cabecera `Allow` con los métodos válidos |
| Error 4xx lanzado por una ruta | Su código y su mensaje en `detail` |
| Error inesperado | `500` con un mensaje genérico. El error real va **al log, nunca al cliente** |

### Otros detalles

- **Barra final tolerada:** `/status/` responde igual que `/status`.
- **`Content-Type` correcto:** `application/json` en `/status`, `text/html` en `/repair-bay`.
- **Escucha en `0.0.0.0`:** con `localhost`, la app no sería accesible desde fuera del contenedor.

## s1e9: curva de saturación P-v

El robot hace 10 llamadas a `GET /phase-change-diagram?pressure=<MPa>` y espera los volúmenes específicos del líquido y del vapor saturados a esa presión.

### El modelo

El diagrama del reto dibuja las líneas de líquido y de vapor saturado como **rectas** entre dos puntos anotados:

| Punto | P (MPa) | v líquido (m³/kg) | v vapor (m³/kg) |
|---|---|---|---|
| T = 30 °C | 0.05 | 0.00105 | 30.00 |
| Punto crítico (T = 500 °C) | 10 | 0.0035 | 0.0035 |

Por eso la respuesta es una **interpolación lineal** entre esos dos puntos:

```
t = (P − 0.05) / (10 − 0.05)
v = (1 − t) · v(0.05) + t · v(10)
```

Se escribe como `(1 − t)·a + t·b` y no como `a + t·(b − a)`. En los extremos la primera forma da **exactamente** los valores del diagrama. Con la segunda, `P = 10` daría `0.0035000000000000005` en vez del `0.0035` del ejemplo del reto.

Los valores se devuelven **sin redondear**, y el robot los aceptó así.

### Rango válido: `0.05 < P ≤ 10`

| Rango | Respuesta | Motivo |
|---|---|---|
| `P ≤ 0.05` | `400` | El reto dice *"Repair robot will probe only T > 30°C"*. La desigualdad es **estricta**, así que 30 °C (0.05 MPa) no está incluido. Además, no hay datos por debajo |
| `0.05 < P ≤ 10` | `200` | Interpolación |
| `P > 10` | `400` | Por encima del punto crítico **no existe saturación** (el fluido es supercrítico): no hay "líquido" ni "vapor" que distinguir |

Si `pressure` falta o no es un número, Fastify lo rechaza con `400` gracias al schema de la ruta. Todos los `400` usan el formato estándar de errores.

### Limitación conocida

Las curvas de saturación reales **no son rectas**. Para un fluido real se usarían tablas termodinámicas o una ecuación de estado. Aquí se sigue el modelo simplificado del reto: el dibujo no está a escala, así que solo sirven los valores anotados.

## TypeScript sin paso de compilación en desarrollo

Node ≥ 22.18 ejecuta archivos `.ts` directamente, eliminando los tipos. Para que el mismo código funcione así y también compilado con `tsc`, se usan dos opciones del `tsconfig.json`:

- **`rewriteRelativeImportExtensions`:** los imports usan la extensión `.ts`, y `tsc` la cambia a `.js` al compilar.
- **`erasableSyntaxOnly`:** prohíbe la sintaxis que Node no puede ejecutar solo quitando tipos, como las *parameter properties* (`constructor(private x)`), los `enum` o los `namespace`.

## Despliegue

En [Render](https://render.com), plan gratis, con el blueprint [`render.yaml`](render.yaml). Cada push a `main` vuelve a desplegar.

El plan gratis **duerme el servicio tras 15 minutos sin tráfico**, y la primera petición después tarda entre 10 y 50 s. Antes de registrar la URL en el reto, se despertó el servicio y se mantuvo activo con una llamada a `/status` cada 30 segundos.
