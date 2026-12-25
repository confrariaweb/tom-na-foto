import { analisar } from "./fusao.js";

const PROPORCOES = { "1:1": 1, "2:3": 2 / 3, "3:2": 1.5, "3:4": 0.75, "4:3": 4 / 3, "4:5": 0.8, "5:4": 1.25, "9:16": 9 / 16, "16:9": 16 / 9, "21:9": 21 / 9 };
const LADO_FINAL = 3000, LADO_ENVIO = 1600, LADO_ANALISE = 480;

function tela(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  return [c, g];
}

export async function abrir(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("Não deu para abrir essa foto. Tente outra, em JPG ou PNG.");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function reduzir(img, lado) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const e = Math.min(1, lado / Math.max(w, h));
  const [c, g] = tela(w * e, h * e);
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export const paraReferencia = async (blob) => reduzir(await abrir(blob), 1024).toDataURL("image/jpeg", 0.88);

// O modelo só trabalha em proporções fixas. Completamos as bordas espelhando a
// foto até a proporção mais próxima e guardamos onde ela ficou, para recortar na volta.
export async function preparar(blob) {
  const original = reduzir(await abrir(blob), LADO_FINAL);
  const r = original.width / original.height;
  const nome = Object.keys(PROPORCOES).reduce((a, b) =>
    Math.abs(Math.log(PROPORCOES[b] / r)) < Math.abs(Math.log(PROPORCOES[a] / r)) ? b : a);
  const alvo = PROPORCOES[nome];
  const foto = reduzir(original, LADO_ENVIO), { width: w, height: h } = foto;
  const [c, g] = tela(Math.max(w, h * alvo), Math.max(h, w / alvo));
  const x = Math.round((c.width - w) / 2), y = Math.round((c.height - h) / 2);
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) {
    g.save();
    g.translate(x + i * w + (i ? w : 0), y + j * h + (j ? h : 0));
    g.scale(i ? -1 : 1, j ? -1 : 1);
    g.drawImage(foto, 0, 0);
    g.restore();
  }
  return {
    original, proporcao: nome, envio: c.toDataURL("image/jpeg", 0.92),
    corte: { x: x / c.width, y: y / c.height, w: w / c.width, h: h / c.height },
  };
}

const pixels = (c) => {
  const { data, width: w, height: h } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
  return { data, w, h };
};

export async function juntar({ original, corte }, blobGerado) {
  const img = await abrir(blobGerado);
  const { width: W, height: H } = original;
  const [gerada, gg] = tela(W, H);
  gg.drawImage(img, corte.x * img.naturalWidth, corte.y * img.naturalHeight,
    corte.w * img.naturalWidth, corte.h * img.naturalHeight, 0, 0, W, H);

  const po = reduzir(original, LADO_ANALISE);
  const [pg, g2] = tela(po.width, po.height);
  g2.drawImage(gerada, 0, 0, pg.width, pg.height);
  const { alinhamento: { s, dx, dy }, cor, mascara, cobertura } = analisar(pixels(po), pixels(pg));
  // Sem mudança visível, ou mudança em quase tudo: não há recorte confiável.
  if (cobertura < 0.004) return { semTom: true, gerada };
  if (cobertura > 0.7) return { gerada, final: gerada, fiel: false };

  const [cam, gc] = tela(W, H);
  const k = W / po.width;
  // Por baixo, sem alinhar: cobre a faixa de borda que o alinhamento deixa vazia.
  gc.drawImage(gerada, 0, 0);
  gc.translate(W / 2, H / 2);
  gc.scale(1 / s, 1 / s);
  gc.translate(-W / 2 - dx * k, -H / 2 - dy * k);
  gc.drawImage(gerada, 0, 0);
  gc.resetTransform();
  const d = gc.getImageData(0, 0, W, H), px = d.data;
  const tabela = cor.map(([g, o]) => Uint8ClampedArray.from({ length: 256 }, (_, i) => i * g + o));
  for (let p = 0; p < px.length; p += 4) {
    px[p] = tabela[0][px[p]]; px[p + 1] = tabela[1][px[p + 1]]; px[p + 2] = tabela[2][px[p + 2]];
  }
  gc.putImageData(d, 0, 0);

  const [m, gm] = tela(po.width, po.height);
  const dm = gm.createImageData(m.width, m.height);
  for (let i = 0; i < mascara.length; i++) dm.data[i * 4 + 3] = mascara[i] * 255;
  gm.putImageData(dm, 0, 0);
  gc.globalCompositeOperation = "destination-in";
  gc.drawImage(m, 0, 0, W, H);

  const [final, gf] = tela(W, H);
  gf.drawImage(original, 0, 0);
  gf.drawImage(cam, 0, 0);
  return { gerada, final, fiel: true };
}

export const paraBlob = (c) => new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.95));
