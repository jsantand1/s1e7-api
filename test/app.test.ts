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

});

describe("errores (RFC 9457)", () => {
  const isStandardError = (res: { headers: Record<string, unknown>; json: () => any }, status: number) => {
    assert.match(String(res.headers["content-type"]), /^application\/problem\+json/);
    const body = res.json();
    assert.equal(body.type, "about:blank");
    assert.equal(body.status, status);
    assert.equal(typeof body.title, "string");
    return body;
  };

  test("ruta inexistente -> 404", async () => {
    const res = await buildApp("engines").inject({ method: "GET", url: "/nope?x=1" });
    assert.equal(res.statusCode, 404);
    const body = isStandardError(res, 404);
    assert.equal(body.title, "Not Found");
    assert.equal(body.instance, "/nope");
  });

  test("método no permitido -> 405 con Allow", async () => {
    const res = await buildApp("engines").inject({ method: "GET", url: "/teapot" });
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers.allow, "POST");
    isStandardError(res, 405);
  });

  test("POST /status -> 405 con Allow GET, HEAD", async () => {
    const res = await buildApp("engines").inject({ method: "POST", url: "/status" });
    assert.equal(res.statusCode, 405);
    assert.match(String(res.headers.allow), /GET/);
  });

  test("405 también con barra final", async () => {
    const res = await buildApp("engines").inject({ method: "DELETE", url: "/repair-bay/" });
    assert.equal(res.statusCode, 405);
  });

  test("error inesperado -> 500 sin exponer detalles", async () => {
    const app = buildApp("engines");
    app.get("/boom", async () => {
      throw new Error("secreto interno");
    });
    const res = await app.inject({ method: "GET", url: "/boom" });
    assert.equal(res.statusCode, 500);
    const body = isStandardError(res, 500);
    assert.doesNotMatch(JSON.stringify(body), /secreto interno/);
  });

  test("error 4xx lanzado por una ruta conserva su código y mensaje", async () => {
    const app = buildApp("engines");
    app.get("/bad", async () => {
      throw Object.assign(new Error("dato inválido"), { statusCode: 400 });
    });
    const res = await app.inject({ method: "GET", url: "/bad" });
    assert.equal(res.statusCode, 400);
    assert.equal(isStandardError(res, 400).detail, "dato inválido");
  });

  test("el 418 de /teapot NO usa el formato de error", async () => {
    const res = await buildApp("engines").inject({ method: "POST", url: "/teapot" });
    assert.equal(res.statusCode, 418);
    assert.match(String(res.headers["content-type"]), /^application\/json/);
  });
});

describe("robustez", () => {
  test("tolera la barra final", async () => {
    const res = await buildApp("engines").inject({ method: "GET", url: "/status/" });
    assert.equal(res.statusCode, 200);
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
