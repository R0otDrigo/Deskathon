import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error -- Node corre el .ts directo; tsc no permite la extensión sin allowImportingTsExtensions
import { actualizar, eloDesdeVotos, esperado, ranking, INICIO } from "./elo.ts";

test("duelo parejo mueve 16 puntos", () => {
  const e = actualizar({ a: INICIO, b: INICIO }, "a", "b");
  assert.equal(e.a, 1016);
  assert.equal(e.b, 984);
});

test("la suma de puntajes se conserva", () => {
  const e = eloDesdeVotos(["a", "b", "c"], [
    { a: "a", b: "b", ganadora: "a" }, { a: "b", b: "c", ganadora: "c" }, { a: "a", b: "c", ganadora: "c" },
  ]);
  assert.ok(Math.abs(e.a + e.b + e.c - 3000) < 0.5);
  assert.deepEqual(ranking(e)[0], "c");
});

test("ganarle a una favorita da más puntos", () => {
  assert.ok(esperado(1200, 1000) > 0.7);
  const e = actualizar({ fav: 1200, under: 1000 }, "under", "fav");
  assert.ok(e.under - 1000 > 16);
});

test("no muta la entrada", () => {
  const base = { a: 1000, b: 1000 };
  actualizar(base, "a", "b");
  assert.deepEqual(base, { a: 1000, b: 1000 });
});
