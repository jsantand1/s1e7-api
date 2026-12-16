import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildApp } from "../src/app.ts";
import { SATURATION, specificVolumes } from "../src/phase-change.ts";

const close = (a: number, b: number, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

describe("specificVolumes (interpolación lineal)", () => {
  test("punto crítico (ejemplo del enunciado): P = 10 -> 0.0035 exactos", () => {
    assert.deepEqual(specificVolumes(10), { specific_volume_liquid: 0.0035, specific_volume_vapor: 0.0035 });
  });

  test("P = 0.05 (30 °C) -> 0.00105 y 30 exactos", () => {
    assert.deepEqual(specificVolumes(0.05), { specific_volume_liquid: 0.00105, specific_volume_vapor: 30 });
  });

  test("punto medio: promedio de los extremos", () => {
    const mid = (SATURATION.low.pressure + SATURATION.critical.pressure) / 2;
    const v = specificVolumes(mid);
    close(v.specific_volume_liquid, (0.00105 + 0.0035) / 2);
    close(v.specific_volume_vapor, (30 + 0.0035) / 2);
  });

  test("valor intermedio contra la fórmula de la recta", () => {
    const p = 3.7;
    const v = specificVolumes(p);
    close(v.specific_volume_liquid, 0.00105 + ((p - 0.05) * (0.0035 - 0.00105)) / 9.95);
    close(v.specific_volume_vapor, 30 + ((p - 0.05) * (0.0035 - 30)) / 9.95);
  });

  test("el líquido crece y el vapor decrece con la presión", () => {
    let prev = specificVolumes(0.05);
    for (let p = 0.5; p <= 10; p += 0.5) {
      const v = specificVolumes(p);
      assert.ok(v.specific_volume_liquid > prev.specific_volume_liquid);
      assert.ok(v.specific_volume_vapor < prev.specific_volume_vapor);
      assert.ok(v.specific_volume_liquid <= v.specific_volume_vapor);
      prev = v;
    }
  });
});

describe("GET /phase-change-diagram", () => {
  const app = () => buildApp("engines");

  test("ejemplo del enunciado: pressure=10", async () => {
    const res = await app().inject({ method: "GET", url: "/phase-change-diagram?pressure=10" });
    assert.equal(res.statusCode, 200);
    assert.match(String(res.headers["content-type"]), /^application\/json/);
    assert.deepEqual(res.json(), { specific_volume_liquid: 0.0035, specific_volume_vapor: 0.0035 });
  });

  test("acepta decimales: pressure=2.5", async () => {
    const res = await app().inject({ method: "GET", url: "/phase-change-diagram?pressure=2.5" });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), specificVolumes(2.5));
  });

  test("tolera la barra final", async () => {
    const res = await app().inject({ method: "GET", url: "/phase-change-diagram/?pressure=10" });
    assert.equal(res.statusCode, 200);
  });

  for (const [name, qs] of [["sin pressure", ""], ["pressure no numérico", "?pressure=abc"]] as const) {
    test(`${name} -> 400 con formato de error`, async () => {
      const res = await app().inject({ method: "GET", url: `/phase-change-diagram${qs}` });
      assert.equal(res.statusCode, 400);
      assert.match(String(res.headers["content-type"]), /^application\/problem\+json/);
    });
  }

  // 0.05 = 30 °C: excluido porque el reto dice T > 30 °C (estricto).
  for (const p of ["0.05", "0.01", "10.5", "-1"]) {
    test(`fuera de rango (pressure=${p}) -> 400`, async () => {
      const res = await app().inject({ method: "GET", url: `/phase-change-diagram?pressure=${p}` });
      assert.equal(res.statusCode, 400);
      assert.match(res.json().detail, /0\.05 < pressure ≤ 10 MPa/);
    });
  }

  test("justo por encima de 0.05 sí es válido", async () => {
    const res = await app().inject({ method: "GET", url: "/phase-change-diagram?pressure=0.0500001" });
    assert.equal(res.statusCode, 200);
  });

  test("las rutas del reto s1e7 siguen funcionando", async () => {
    const a = app();
    assert.equal((await a.inject({ method: "GET", url: "/status" })).statusCode, 200);
    assert.equal((await a.inject({ method: "GET", url: "/repair-bay" })).statusCode, 200);
    assert.equal((await a.inject({ method: "POST", url: "/teapot" })).statusCode, 418);
  });
});
