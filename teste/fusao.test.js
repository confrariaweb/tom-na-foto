import test from "node:test";
import assert from "node:assert/strict";
import { analisar } from "../public/fusao.js";
import { novaPose, montarPrompt, GESTOS } from "../src/prompt.js";
import { proximaFrase, TOTAL_FRASES } from "../public/frases.js";

const W = 240, H = 180;
const fundo = (x, y, k) => 120 + 50 * Math.sin(x / 9 + k) + 40 * Math.cos(y / 7) + 20 * Math.sin((x + y) / 4);
function cena({ dx = 0, dy = 0, ganho = 1, tom = false, extra = false, amigo = null } = {}) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) {
    let v = k === 3 ? 255 : fundo(x - dx, y - dy, k) * ganho;
    if (tom && k < 3 && x > 150 && x < 200 && y > 60) v = [20, 60, 230][k];
    if (amigo !== null && k < 3 && x >= amigo && x < amigo + 40 && y > 50) v = [200, 40, 40][k];
    if (extra && k < 3 && x > 10 && x < 30 && y > 10 && y < 30) v = [0, 255, 0][k];
    data[(y * W + x) * 4 + k] = v;
  }
  return { data, w: W, h: H };
}
const em = (m, x, y) => m[y * W + x];

test("recorta o Tom e descarta mudança indevida, mesmo com desvio de posição e cor", () => {
  const r = analisar(cena(), cena({ dx: 4, dy: -3, ganho: 1.06, tom: true, extra: true }));
  assert.equal(r.alinhamento.dx, 4);
  assert.equal(r.alinhamento.dy, -3);
  assert.ok(em(r.mascara, 172, 120) > 0.99);
  assert.ok(em(r.mascara, 172, H - 1) > 0.9);
  assert.equal(em(r.mascara, 20, 20), 0);
  assert.equal(em(r.mascara, 80, 100), 0);
});
test("quando a IA afasta um amigo, ele vem inteiro, sem sobras da posição antiga", () => {
  const antes = cena({ amigo: 105 }), depois = cena({ amigo: 90, tom: true, extra: true });
  const { mascara } = analisar(antes, depois);
  for (const x of [94, 100, 134, 140, 172]) assert.ok(em(mascara, x, 120) > 0.95, `x=${x}`);
  assert.equal(em(mascara, 20, 20), 0);
});
test("aceita poses antigas do banco, que não tinham lugar", () => {
  const p = novaPose(["a thumbs up at chest height|a big open laugh"]);
  assert.equal(p.split("|").length, 3);
  assert.ok(!montarPrompt(p).includes("undefined"));
});
test("as frases só se repetem depois que todas saíram", () => {
  assert.equal(TOTAL_FRASES, 30);
  for (let v = 0; v < 20; v++) assert.equal(new Set(Array.from({ length: 30 }, proximaFrase)).size, 30);
});
test("quando a IA clareia ou escurece a foto toda, o Tom volta à luz da original", () => {
  for (const [g, o] of [[1.15, 0], [0.85, 0], [1, -20], [1, 20]]) {
    const depois = cena({ tom: true });
    for (let p = 0; p < depois.data.length; p++) if (p % 4 !== 3) depois.data[p] = depois.data[p] * g + o;
    const { cor } = analisar(cena(), depois);
    const verde = (60 * g + o) * cor[1][0] + cor[1][1];
    assert.ok(Math.abs(verde - 60) < 3, `ganho ${g}, nível ${o}: ${verde}`);
  }
});
test("avisa quando a IA devolve a foto sem o Tom", () => {
  assert.equal(analisar(cena(), cena({ dx: 2 })).cobertura, 0);
});
test("não repete gesto entre as últimas 10 fotos", () => {
  const h = [];
  for (let i = 0; i < 500; i++) h.unshift(novaPose(h.slice(0, 10)));
  const g = h.map((p) => p.split("|")[0]);
  for (let i = 0; i + 10 < g.length; i++) assert.ok(!g.slice(i + 1, i + 11).includes(g[i]));
  assert.ok(new Set(g).size === GESTOS.length);
});
