# s1e7 — Nave a la deriva

API de auxilio para el robot de reparación del reto [s1e7 de Alt Score](https://makers-challenge.altscore.ai/s1e7), hecha con **Node.js + Fastify + TypeScript**.

**En línea:** https://s1e7-api.onrender.com · **✅ Reto superado:** el robot completó las tres verificaciones.

| Endpoint | Respuesta |
|---|---|
| `GET /status` | `200` · `{ "damaged_system": "engines" }` |
| `GET /repair-bay` | `200` · HTML con `<div class="anchor-point">ENG-04</div>` |
| `POST /teapot` | `418` I'm a teapot |

## Uso

```bash
npm install
npm test           # 26 pruebas con fastify.inject (sin abrir puertos)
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
├── systems.ts   # Tabla sistema → código, tipos y validación
├── routes.ts    # Las rutas: /status y /repair-bay (shipRoutes), /teapot (teapotRoutes)
├── errors.ts    # Formato estándar de errores (RFC 9457) y manejadores globales
├── app.ts       # buildApp(damagedSystem): arma Fastify y registra todo
├── config.ts    # Lee y valida las variables de entorno
└── server.ts    # Arranque y cierre ordenado
test/
└── app.test.ts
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

## TypeScript sin paso de compilación en desarrollo

Node ≥ 22.18 ejecuta archivos `.ts` directamente, eliminando los tipos. Para que el mismo código funcione así y también compilado con `tsc`, se usan dos opciones del `tsconfig.json`:

- **`rewriteRelativeImportExtensions`:** los imports usan la extensión `.ts`, y `tsc` la cambia a `.js` al compilar.
- **`erasableSyntaxOnly`:** prohíbe la sintaxis que Node no puede ejecutar solo quitando tipos, como las *parameter properties* (`constructor(private x)`), los `enum` o los `namespace`.

## Despliegue

En [Render](https://render.com), plan gratis, con el blueprint [`render.yaml`](render.yaml). Cada push a `main` vuelve a desplegar.

El plan gratis **duerme el servicio tras 15 minutos sin tráfico**, y la primera petición después tarda entre 10 y 50 s. Antes de registrar la URL en el reto, se despertó el servicio y se mantuvo activo con una llamada a `/status` cada 30 segundos.
