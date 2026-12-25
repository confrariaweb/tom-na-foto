import { montarPrompt, novaPose } from "./prompt.js";
import rosto from "./referencias/rosto.txt";
import perfil from "./referencias/perfil.txt";
import corpo from "./referencias/corpo.txt";

// Referências que já vêm com o app. Ficam aqui, e não em public/, para não
// virarem arquivos com endereço próprio. Uma foto enviada pelo app substitui a do mesmo lugar.
const PADRAO = { rosto, perfil, corpo };

const SLOTS = ["rosto", "perfil", "corpo", "sorriso"];
const PROPORCOES = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
const FOTO_VALIDA = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_REFERENCIA = 1_400_000;
const MAX_FOTO = 6_000_000;

const json = (dados, status = 200) =>
  Response.json(dados, { status, headers: { "cache-control": "no-store" } });
const erro = (mensagem, status) => json({ erro: mensagem }, status);

let bancoPronto = false;
async function prepararBanco(db) {
  if (bancoPronto) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS tom (slot TEXT PRIMARY KEY, foto TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS uso (dia TEXT PRIMARY KEY, total INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS poses (id INTEGER PRIMARY KEY AUTOINCREMENT, pose TEXT NOT NULL)"),
  ]);
  bancoPronto = true;
}

const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const limiteDiario = (env) => Number(env.LIMITE_DIARIO) || 40;

async function lerFoto(request, maximo) {
  if (Number(request.headers.get("content-length")) > maximo) return null;
  const texto = await request.text();
  return texto.length <= maximo && FOTO_VALIDA.test(texto) ? texto : null;
}

async function estado(env) {
  const [fotos, uso] = await env.DB.batch([
    env.DB.prepare("SELECT slot FROM tom"),
    env.DB.prepare("SELECT total FROM uso WHERE dia = ?").bind(hoje()),
  ]);
  const usadas = uso.results[0]?.total ?? 0;
  return json({
    fotos: [...new Set([...Object.keys(PADRAO), ...fotos.results.map((f) => f.slot)])],
    trocadas: fotos.results.map((f) => f.slot),
    restantes: Math.max(0, limiteDiario(env) - usadas),
  });
}

async function fotosDoTom(request, env, slot) {
  if (!SLOTS.includes(slot)) return erro("Essa foto não existe.", 404);
  if (request.method === "GET") {
    const linha = await env.DB.prepare("SELECT foto FROM tom WHERE slot = ?").bind(slot).first();
    const foto = linha?.foto ?? PADRAO[slot];
    if (!foto) return erro("Essa foto não existe.", 404);
    return new Response(foto, { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
  }
  if (request.method === "PUT") {
    const foto = await lerFoto(request, MAX_REFERENCIA);
    if (!foto) return erro("Não deu para usar essa foto. Tente outra, em JPG ou PNG.", 400);
    await env.DB.prepare(
      "INSERT INTO tom (slot, foto) VALUES (?1, ?2) ON CONFLICT(slot) DO UPDATE SET foto = ?2",
    ).bind(slot, foto).run();
    return json({ ok: true });
  }
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM tom WHERE slot = ?").bind(slot).run();
    return json({ ok: true });
  }
  return erro("Método não aceito.", 405);
}

const devolverUso = (env, dia) =>
  env.DB.prepare("UPDATE uso SET total = MAX(0, total - 1) WHERE dia = ?").bind(dia).run();

function mensagemDoOpenRouter(status) {
  if (status === 401) return "A chave do OpenRouter não foi aceita. Confira o segredo OPENROUTER_API_KEY.";
  if (status === 402) return "Acabaram os créditos no OpenRouter.";
  if (status === 429) return "A IA está com muita fila agora. Espere um minuto e tente de novo.";
  if (status === 400 || status === 403) return "A IA não aceitou essa foto. Tente outra.";
  return "A IA não respondeu. Tente de novo em instantes.";
}

async function colocarTom(request, env, url) {
  if (!env.OPENROUTER_API_KEY) return erro("Falta cadastrar o segredo OPENROUTER_API_KEY na Cloudflare.", 503);
  const proporcao = url.searchParams.get("proporcao");
  if (!PROPORCOES.includes(proporcao)) return erro("Formato de foto não aceito.", 400);
  const foto = await lerFoto(request, MAX_FOTO);
  if (!foto) return erro("Não deu para ler essa foto. Tente outra, em JPG ou PNG.", 400);

  const [tom, poses] = await env.DB.batch([
    env.DB.prepare("SELECT slot, foto FROM tom"),
    env.DB.prepare("SELECT pose FROM poses ORDER BY id DESC LIMIT 10"),
  ]);
  const fotos = { ...PADRAO, ...Object.fromEntries(tom.results.map((t) => [t.slot, t.foto])) };
  const refs = SLOTS.filter((s) => fotos[s]).map((slot) => ({ slot, foto: fotos[slot] }));

  const dia = hoje();
  const { total } = await env.DB.prepare(
    "INSERT INTO uso (dia, total) VALUES (?, 1) ON CONFLICT(dia) DO UPDATE SET total = total + 1 RETURNING total",
  ).bind(dia).first();
  if (total > limiteDiario(env)) {
    await devolverUso(env, dia);
    return erro("O limite de fotos de hoje acabou. Amanhã o Tom volta.", 429);
  }

  const pose = novaPose(poses.results.map((p) => p.pose));
  // As fotos já foram validadas como base64 puro, então entram direto no JSON.
  // Isso poupa CPU: o plano grátis dos Workers dá só 10 ms por requisição.
  const imagem = (f) => `{"type":"image_url","image_url":{"url":"${f}"}}`;
  const cabeca = JSON.stringify({
    model: env.MODELO,
    prompt: montarPrompt(refs.map((r) => r.slot), pose),
    resolution: env.RESOLUCAO,
    aspect_ratio: proporcao,
    n: 1,
  }).slice(0, -1);
  const corpo = `${cabeca},"input_references":[${[foto, ...refs.map((r) => r.foto)].map(imagem).join(",")}]}`;

  let resposta;
  try {
    resposta = await fetch(env.OPENROUTER_URL || "https://openrouter.ai/api/v1/images", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "content-type": "application/json",
        "x-title": "Tom na Foto",
      },
      body: corpo,
    });
  } catch (e) {
    console.error("openrouter sem resposta", e.message);
  }
  if (!resposta?.ok) {
    if (resposta) console.error("openrouter", resposta.status, (await resposta.text()).slice(0, 500));
    await devolverUso(env, dia);
    return erro(mensagemDoOpenRouter(resposta?.status), 502);
  }
  await env.DB.prepare("INSERT INTO poses (pose) VALUES (?)").bind(pose).run();
  // Repassa a resposta sem abrir: o navegador decodifica a imagem.
  return new Response(resposta.body, {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      // Outros sites não podem usar o app por meio do navegador de quem o abriu.
      const origem = request.headers.get("sec-fetch-site");
      if (origem && origem !== "same-origin" && origem !== "none") return erro("Acesso não permitido.", 403);
      const ip = request.headers.get("cf-connecting-ip") || "local";
      if (env.LIMITE && !(await env.LIMITE.limit({ key: ip })).success)
        return erro("Muitas tentativas seguidas. Espere um minuto.", 429);

      await prepararBanco(env.DB);
      const [, , rota, slot] = url.pathname.split("/");
      if (rota === "estado" && request.method === "GET") return await estado(env);
      if (rota === "tom") return await fotosDoTom(request, env, slot);
      if (rota === "foto" && request.method === "POST") return await colocarTom(request, env, url);
      return erro("Não encontrado.", 404);
    } catch (e) {
      console.error(e);
      return erro("Algo falhou no servidor. Tente de novo.", 500);
    }
  },
};
