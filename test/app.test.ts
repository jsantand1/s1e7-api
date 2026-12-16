import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { SHIP_SYSTEMS, SYSTEM_CODES } from "../src/systems.ts";

const anchor = (html: string) => html.match(/<div class="anchor-point">([^<]*)<\/div>/)?.[1];

describe("flujo del robot para cada sistema", () => {
  for (const system of SHIP_SYSTEMS) {
    test(`${system}: /status y /repair-bay coinciden`, async () => {
      const app = buildApp(system);

      const status = await app.inject({ method: "GET", url: "/status" });
      assert.equal(status.statusCode, 200);
      assert.match(String(status.headers["content-type"]), /^application\/json/);
      assert.deepEqual(status.json(), { damaged_system: system });

      const bay = await app.inject({ method: "GET", url: "/repair-bay" });
      assert.equal(bay.statusCode, 200);
      assert.match(String(bay.headers["content-type"]), /^text\/html/);
      assert.ok(bay.body.startsWith("<!DOCTYPE html>"));
      assert.equal(anchor(bay.body), SYSTEM_CODES[system]);
    });
  }

  test("el ejemplo del enunciado: engines -> ENG-04", async () => {
    const bay = await buildApp("engines").inject({ method: "GET", url: "/repair-bay" });
    assert.equal(anchor(bay.body), "ENG-04");
  });
});

describe("POST /teapot", () => {
  test("responde 418", async () => {
    const res = await buildApp("engines").inject({ method: "POST", url: "/teapot" });
    assert.equal(res.statusCode, 418);
  });

  const bodies: [string, Record<string, string>, string | undefined][] = [
    ["JSON con cuerpo", { "content-type": "application/json" }, '{"a":1}'],
    ["JSON vacío", { "content-type": "application/json" }, ""],
    ["JSON inválido", { "content-type": "application/json" }, "{no es json"],
    ["form-urlencoded", { "content-type": "application/x-www-form-urlencoded" }, "a=1"],
    ["texto plano", { "content-type": "text/plain" }, "hola"],
    ["tipo desconocido", { "content-type": "application/octet-stream" }, "\x00\x01"],
    ["sin Content-Type", {}, undefined],
  ];
  for (const [name, headers, payload] of bodies) {
    test(`responde 418 con ${name}`, async () => {
      const res = await buildApp("engines").inject({ method: "POST", url: "/teapot", headers, payload });
      assert.equal(res.statusCode, 418);
    });
  }

  test("GET /teapot no existe", async () => {
    const res = await buildApp("engines").inject({ method: "GET", url: "/teapot" });
    assert.equal(res.statusCode, 404);
  });
});

describe("robustez", () => {
  test("tolera la barra final", async () => {
    const res = await buildApp("engines").inject({ method: "GET", url: "/status/" });
    assert.equal(res.statusCode, 200);
  });

  test("ruta inexistente -> 404", async () => {
    const res = await buildApp("engines").inject({ method: "GET", url: "/nope" });
    assert.equal(res.statusCode, 404);
  });

  test("respuestas estables entre llamadas", async () => {
    const app = buildApp("navigation");
    const a = await app.inject({ method: "GET", url: "/status" });
    const b = await app.inject({ method: "GET", url: "/status" });
    assert.equal(a.body, b.body);
  });
});

describe("config", () => {
  test("valores por defecto", () => {
    assert.deepEqual(loadConfig({}), { port: 3000, host: "0.0.0.0", damagedSystem: "engines" });
  });

  test("rechaza un sistema inválido", () => {
    assert.throws(() => loadConfig({ DAMAGED_SYSTEM: "warp_drive" }), /DAMAGED_SYSTEM inválido/);
  });

  test("rechaza un puerto inválido", () => {
    assert.throws(() => loadConfig({ PORT: "abc" }), /PORT inválido/);
  });
});
