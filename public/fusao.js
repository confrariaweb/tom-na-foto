// A IA redesenha a foto inteira, mesmo quando só pedimos para incluir o Tom.
// Aqui descobrimos onde ele entrou e recortamos só essa parte para colar na
// foto original. Fora desse recorte, os pixels são os da foto original.
//
// Tudo recebe { data: RGBA, w, h } com as duas imagens no mesmo tamanho.

function luz({ data, w, h }) {
  const s = new Float32Array(w * h);
  for (let i = 0, p = 0; i < s.length; i++, p += 4)
    s[i] = 0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2];
  return s;
}

function borrar(m, w, h, r) {
  let a = m, b = new Float32Array(w * h);
  const passo = (src, dst, n, linhas, inc, salto) => {
    for (let l = 0; l < linhas; l++) {
      const o = l * salto;
      let soma = 0;
      for (let k = -r; k <= r; k++) soma += src[o + Math.min(n - 1, Math.max(0, k)) * inc];
      for (let x = 0; x < n; x++) {
        dst[o + x * inc] = soma / (2 * r + 1);
        soma += src[o + Math.min(n - 1, x + r + 1) * inc] - src[o + Math.max(0, x - r) * inc];
      }
    }
  };
  passo(a, b, w, h, 1, w);
  const c = new Float32Array(w * h);
  passo(b, c, h, w, w, 1);
  return c;
}

// Procura o pequeno deslocamento/zoom que a IA às vezes introduz.
// Um ponto (x, y) da original corresponde a (cx + (x-cx)*s + dx, ...) na gerada.
export function alinhar(orig, ger) {
  const { w, h } = orig;
  // Compara contornos, não claridade: se a IA clareou a foto, os contornos
  // continuam no mesmo lugar.
  const raio = Math.max(4, Math.round(Math.max(w, h) * 0.02));
  const contornos = (img) => {
    const l = borrar(luz(img), w, h, 1), media = borrar(l, w, h, raio);
    return l.map((v, i) => v - media[i]);
  };
  const a = contornos(orig), b = contornos(ger);
  const cx = w / 2, cy = h / 2;
  const custo = (s, dx, dy, passo) => {
    let soma = 0, n = 0;
    for (let y = 2; y < h - 2; y += passo)
      for (let x = 2; x < w - 2; x += passo) {
        const u = Math.round(cx + (x - cx) * s + dx), v = Math.round(cy + (y - cy) * s + dy);
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
        soma += Math.min(40, Math.abs(a[y * w + x] - b[v * w + u]));
        n++;
      }
    return soma / n;
  };
  // Um leve favor à posição neutra evita "corrigir" o que já está certo.
  const peso = (s, dx, dy) => Math.abs(s - 1) * 8 + (Math.abs(dx) + Math.abs(dy)) * 0.01;
  let melhor = { s: 1, dx: 0, dy: 0, c: custo(1, 0, 0, 5) };
  const tentar = (s, dx, dy, passo) => {
    const c = custo(s, dx, dy, passo) + peso(s, dx, dy);
    if (c < melhor.c) melhor = { s, dx, dy, c };
  };
  for (let s = 0.96; s <= 1.0401; s += 0.01)
    for (let dy = -12; dy <= 12; dy += 2)
      for (let dx = -12; dx <= 12; dx += 2) tentar(s, dx, dy, 5);
  const m = { ...melhor };
  melhor.c = custo(m.s, m.dx, m.dy, 3) + peso(m.s, m.dx, m.dy);
  for (let s = m.s - 0.0075; s <= m.s + 0.0076; s += 0.0025)
    for (let dy = m.dy - 2; dy <= m.dy + 2; dy++)
      for (let dx = m.dx - 2; dx <= m.dx + 2; dx++) tentar(s, dx, dy, 3);
  return { s: melhor.s, dx: melhor.dx, dy: melhor.dy };
}

export function aplicarAlinhamento(orig, ger, { s, dx, dy }) {
  const { w, h } = orig;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = Math.min(w - 1, Math.max(0, Math.round(w / 2 + (x - w / 2) * s + dx)));
      const v = Math.min(h - 1, Math.max(0, Math.round(h / 2 + (y - h / 2) * s + dy)));
      const p = (y * w + x) * 4, q = (v * w + u) * 4;
      for (let k = 0; k < 4; k++) data[p + k] = ger.data[q + k];
    }
  return { data, w, h };
}

// Ganho e deslocamento por canal que levam as cores da gerada às da original,
// ignorando onde as duas são muito diferentes (o Tom). O que sobra de erro aqui
// aparece como iluminação errada nele, então:
// - compara versões borradas, para o grão não achatar o contraste;
// - começa pela mediana das diferenças, para não errar quando a IA clareou tudo;
// - "onde" limita a conta à vizinhança do Tom, que é a luz que importa para ele.
export function ajustarCor(orig, ger, onde = null, inicial = null) {
  const { w, h } = orig, total = w * h;
  const canal = (img, k) => {
    const c = new Float32Array(total);
    for (let i = 0; i < total; i++) c[i] = img.data[i * 4 + k];
    return borrar(c, w, h, 2);
  };
  const o = [0, 1, 2].map((k) => canal(orig, k)), g = [0, 1, 2].map((k) => canal(ger, k));
  // Preto total e branco estourado perderam a informação de luz: ficam fora da conta.
  let corte = new Float32Array(total);
  for (let i = 0; i < total; i++)
    for (let k = 0; k < 3; k++) {
      const a = orig.data[i * 4 + k], b = ger.data[i * 4 + k];
      if (a < 3 || b < 3 || a > 252 || b > 252) corte[i] = 1;
    }
  corte = borrar(corte, w, h, 2);
  const serve = (i) => corte[i] < 0.02;
  let cor = inicial ?? [0, 1, 2].map((k) => {
    const d = [];
    for (let i = 0; i < total; i += 7) if (serve(i)) d.push(o[k][i] - g[k][i]);
    return [1, d.length ? d.sort((a, b) => a - b)[d.length >> 1] : 0];
  });
  for (const limite of inicial ? [30, 25] : [60, 40, 30, 25]) {
    const usar = new Uint8Array(total);
    let n = 0;
    for (let i = 0; i < total; i++) {
      if ((onde && !onde[i]) || !serve(i)) continue;
      let dif = 0;
      for (let k = 0; k < 3; k++) dif = Math.max(dif, Math.abs(g[k][i] * cor[k][0] + cor[k][1] - o[k][i]));
      if (dif <= limite) { usar[i] = 1; n++; }
    }
    if (n < 500) return cor;
    cor = cor.map(([ganho], k) => {
      let sx = 0, sy = 0, sxx = 0, syy = 0;
      for (let i = 0; i < total; i++) {
        if (!usar[i]) continue;
        const x = g[k][i], y = o[k][i];
        sx += x; sy += y; sxx += x * x; syy += y * y;
      }
      const mx = sx / n, my = sy / n, vx = sxx / n - mx * mx, vy = syy / n - my * my;
      // Em área lisa não dá para medir contraste: mantém o ganho e acerta só o nível.
      if (vx > 60 && vy > 60) ganho = Math.min(1.35, Math.max(0.74, Math.sqrt(vy / vx)));
      return [ganho, my - ganho * mx];
    });
  }
  return cor;
}

function ilhas(bin, w, h) {
  const rot = new Int32Array(w * h), lista = [], pilha = [];
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i] || rot[i]) continue;
    const c = { id: lista.length + 1, area: 0, x0: w, x1: 0, y0: h, y1: 0 };
    lista.push(c);
    rot[i] = c.id; pilha.push(i);
    while (pilha.length) {
      const j = pilha.pop(), x = j % w, y = (j / w) | 0;
      c.area++;
      c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x);
      c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
      for (const k of [x > 0 && j - 1, x < w - 1 && j + 1, y > 0 && j - w, y < h - 1 && j + w])
        if (k !== false && bin[k] && !rot[k]) { rot[k] = c.id; pilha.push(k); }
    }
  }
  return { rot, lista };
}

export function acharTom(orig, ger, cor) {
  const { w, h } = orig, total = w * h;
  let dif = new Float32Array(total);
  // Compara as versões levemente borradas: nitidez e grão não contam como mudança.
  for (let k = 0; k < 3; k++) {
    const a = new Float32Array(total), b = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      a[i] = orig.data[i * 4 + k];
      b[i] = ger.data[i * 4 + k] * cor[k][0] + cor[k][1];
    }
    const x = borrar(a, w, h, 2), y = borrar(b, w, h, 2);
    for (let i = 0; i < total; i++) dif[i] += Math.abs(x[i] - y[i]);
  }
  dif = borrar(dif, w, h, 2);

  const { rot, lista } = ilhas(dif.map((d) => (d > 30 ? 1 : 0)), w, h);
  const forte = new Int32Array(lista.length + 1);
  for (let i = 0; i < total; i++) if (dif[i] > 80) forte[rot[i]]++;
  const validas = lista.filter((c) => forte[c.id] > total * 0.0004);
  if (!validas.length) return { mascara: new Float32Array(total), cobertura: 0 };
  const maior = validas.reduce((a, b) => (forte[b.id] > forte[a.id] ? b : a));
  // A IA pode afastar alguém ou mudar um braço para encaixar o Tom. Quem se moveu
  // aparece como várias partes, então seguimos de vizinho em vizinho: assim a pessoa
  // vem inteira. O que mudou longe disso volta ao original.
  const mx = Math.max((maior.x1 - maior.x0) * 0.7, w * 0.05), my = h * 0.05;
  const perto = (a, b) =>
    a.x1 >= b.x0 - mx && a.x0 <= b.x1 + mx && a.y1 >= b.y0 - my && a.y0 <= b.y1 + my;
  const ficam = new Set([maior.id]), fila = [maior];
  while (fila.length) {
    const atual = fila.pop();
    for (const c of validas) {
      if (ficam.has(c.id) || !perto(c, atual)) continue;
      ficam.add(c.id);
      // Só partes grandes puxam as próximas; um detalhe solto não abre caminho.
      if (c.area > total * 0.004) fila.push(c);
    }
  }

  let m = new Float32Array(total);
  for (let i = 0; i < total; i++) m[i] = ficam.has(rot[i]) ? 1 : 0;

  // Fecha buracos: roupa parecida com o fundo não aparece como diferença.
  const raio = Math.max(3, Math.round(Math.max(w, h) * 0.012));
  m = borrar(m, w, h, raio).map((v) => (v > 0.12 ? 1 : 0));
  const vazio = ilhas(m.map((v) => 1 - v), w, h);
  const borda = new Set(vazio.lista
    .filter((c) => c.x0 === 0 || c.y0 === 0 || c.x1 === w - 1 || c.y1 === h - 1).map((c) => c.id));
  let area = 0;
  for (let i = 0; i < total; i++) {
    if (!m[i] && !borda.has(vazio.rot[i])) m[i] = 1;
    area += m[i];
  }
  // A sombra que ele faz no chão e nos vizinhos é uma diferença fraca, abaixo do
  // corte. Sem ela o Tom parece colado, então o recorte avança por ela, só ali perto.
  let frente = [];
  for (let i = 0; i < total; i++) if (m[i]) frente.push(i);
  for (let passo = Math.round(Math.max(w, h) * 0.05); passo > 0 && frente.length; passo--) {
    const nova = [];
    for (const i of frente) {
      const x = i % w;
      for (const k of [x > 0 && i - 1, x < w - 1 && i + 1, i >= w && i - w, i < total - w && i + w])
        if (k !== false && !m[k] && dif[k] > 14) { m[k] = 1; area++; nova.push(k); }
    }
    frente = nova;
  }
  // Transição suave: 1 dentro do recorte, 0 logo depois da margem.
  const suave = borrar(borrar(m, w, h, 3), w, h, 2).map((v) => (v < 0.02 ? 0 : v));
  return { mascara: suave, cobertura: area / total };
}

export function analisar(orig, ger) {
  const alinhamento = alinhar(orig, ger);
  const alinhada = aplicarAlinhamento(orig, ger, alinhamento);
  const geral = ajustarCor(orig, alinhada);
  const primeira = acharTom(orig, alinhada, geral);
  if (!primeira.cobertura) return { alinhamento, cor: geral, ...primeira };
  // Segunda passada: acerta a luz pela vizinhança do Tom e refaz o recorte.
  const { w, h } = orig;
  const perto = borrar(primeira.mascara, w, h, Math.round(Math.max(w, h) * 0.1));
  const onde = perto.map((v, i) => (v > 0.02 && primeira.mascara[i] === 0 ? 1 : 0));
  const cor = ajustarCor(orig, alinhada, onde, geral);
  return { alinhamento, cor, ...acharTom(orig, alinhada, cor) };
}
