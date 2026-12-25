import { montarPrompt, novaPose } from "./prompt.js";
import tom from "./referencias/tom.txt";

// A única referência do Tom é a imagem inteira de src/referencias/tom-original.jpg,
// em base64 e sem recompressão. O app não tem como receber outras.

// Padrões, usados quando a variável não existe no painel da Cloudflare.
const PADRAO = { MODELO: "google/gemini-nano-banana-3", RESOLUCAO: "2K", LIMITE_DIARIO: 30 };

// O que cada modelo exige, para poder trocar só o MODELO no painel.
const AJUSTES = {
  "google/gemini-3.1-flash-lite-image": { resolution: "1K" }, // só gera em 1K
  "meta/muse-image-2": { resolution: "1K" }, // em 2K a Meta pode recusar por excesso de pixels
};
function ajustes(modelo, resolucao) {
  // Os da OpenAI recusam "resolution"; quem define o nível de detalhe é "quality".
  if (modelo.startsWith("openai/")) return { quality: "high" };
  return AJUSTES[modelo] ?? { resolution: resolucao };
}

// Opções dos links de teste (/?teste=lite). Sem o parâmetro, vale o painel.
const TESTES = {
  atual: {},
  "1k": { resolucao: "1K" },
  lite: { modelo: "google/gemini-3.1-flash-lite-image" },
  muse: { modelo: "meta/muse-image-2" },
  seedream: { modelo: "bytedance-seed/seedream-5-5", resolucao: "2K" },
  gpt: { modelo: "openai/gpt-image-2.6-sunburst" },
};

const PROPORCOES = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
const FOTO_VALIDA = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_FOTO = 6_000_000;

const json = (dados, status = 200) =>
  Response.json(dados, { status, headers: { "cache-control": "no-store" } });
const erro = (mensagem, status) => json({ erro: mensagem }, status);

let bancoPronto = false;
async function prepararBanco(db) {
  if (bancoPronto) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS uso (dia TEXT PRIMARY KEY, total INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS poses (id INTEGER PRIMARY KEY AUTOINCREMENT, pose TEXT NOT NULL)"),
  ]);
  bancoPronto = true;
}

const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const limiteDiario = (env) => Number(env.LIMITE_DIARIO) || PADRAO.LIMITE_DIARIO;

async function lerFoto(request, maximo) {
  if (Number(request.headers.get("content-length")) > maximo) return null;
  const texto = await request.text();
  return texto.length <= maximo && FOTO_VALIDA.test(texto) ? texto : null;
}

// Só números, para curiosidade do dono. Nenhuma foto é guardada.
async function contagem(env) {
  const { results } = await env.DB.prepare("SELECT dia, total FROM uso WHERE total > 0 ORDER BY dia DESC").all();
  return json({
    fotos_geradas: results.reduce((soma, d) => soma + d.total, 0),
    hoje: results.find((d) => d.dia === hoje())?.total ?? 0,
    por_dia: Object.fromEntries(results.map((d) => [d.dia, d.total])),
  });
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

function motivo(texto) {
  try {
    const { message, metadata } = JSON.parse(texto).error;
    const bruto = metadata?.raw;
    return [message, typeof bruto === "string" ? bruto : bruto && JSON.stringify(bruto)].filter(Boolean).join(" | ").slice(0, 400);
  } catch {
    return texto.slice(0, 400);
  }
}

async function colocarTom(request, env, url) {
  if (!env.OPENROUTER_API_KEY) return erro("Falta cadastrar o segredo OPENROUTER_API_KEY na Cloudflare.", 503);
  const proporcao = url.searchParams.get("proporcao");
  if (!PROPORCOES.includes(proporcao)) return erro("Formato de foto não aceito.", 400);
  const teste = url.searchParams.get("teste");
  if (teste && !Object.hasOwn(TESTES, teste)) return erro("Esse teste não existe.", 400);
  const { modelo, resolucao } = {
    modelo: env.MODELO?.trim() || PADRAO.MODELO,
    resolucao: env.RESOLUCAO?.trim() || PADRAO.RESOLUCAO,
    ...TESTES[teste],
  };
  const foto = await lerFoto(request, MAX_FOTO);
  if (!foto) return erro("Não deu para ler essa foto. Tente outra, em JPG ou PNG.", 400);

  const poses = await env.DB.prepare("SELECT pose FROM poses ORDER BY id DESC LIMIT 10").all();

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
    model: modelo,
    prompt: montarPrompt(pose),
    ...ajustes(modelo, resolucao),
    aspect_ratio: proporcao,
    n: 1,
  }).slice(0, -1);
  const corpo = `${cabeca},"input_references":[${[foto, tom].map(imagem).join(",")}]}`;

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
    const detalhe = resposta ? (await resposta.text()).slice(0, 2000) : "sem resposta";
    console.error("openrouter", modelo, resposta?.status, detalhe);
    await devolverUso(env, dia);
    const mensagem = mensagemDoOpenRouter(resposta?.status);
    // Nos links de teste, mostra também o motivo que o modelo deu.
    return erro(teste ? `${mensagem} Motivo (${resposta?.status ?? "rede"}): ${motivo(detalhe)}` : mensagem, 502);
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
      const [, , rota] = url.pathname.split("/");
      if (rota === "contagem" && request.method === "GET") return await contagem(env);
      if (rota === "foto" && request.method === "POST") return await colocarTom(request, env, url);
      return erro("Não encontrado.", 404);
    } catch (e) {
      console.error(e);
      return erro("Algo falhou no servidor. Tente de novo.", 500);
    }
  },
};
