import { preparar, juntar, paraBlob, paraReferencia } from "./imagem.js";

const $ = (id) => document.getElementById(id);
const VAGAS = [["rosto", "Rosto de frente"], ["perfil", "De lado"], ["corpo", "Corpo inteiro"], ["sorriso", "Outra, sorrindo"]];
const ESPERA = ["Avisando o Tom…", "Ele estava distraído…", "Agora ele viu a mensagem…", "Pedindo para ele chegar mais perto…", "Conferindo se é ele mesmo…", "Quase lá, ele piscou…"];

let fotosTom = {};       // slot -> data URL
let trocadas = new Set(); // slots em que o grupo pôs uma foto própria
let restantes = 0;
let foto = null;         // { original, envio, proporcao, corte }
let resultado = null;    // { gerada, final, fiel }
let ocupado = false, semTom = false, inteira = false;

async function api(caminho, opcoes = {}) {
  let r;
  try {
    r = await fetch("/api/" + caminho, opcoes);
  } catch {
    throw new Error("Sem conexão. Confira a internet e tente de novo.");
  }
  if (r.ok) return r;
  const { erro } = await r.json().catch(() => ({}));
  throw new Error(erro || "Algo falhou. Tente de novo.");
}

function avisar(texto = "", erro = false, onde = "aviso") {
  $(onde).textContent = texto;
  $(onde).classList.toggle("erro", erro);
}

function mostrar() {
  const temTom = Object.keys(fotosTom).length > 0;
  $("turma").toggleAttribute("hidden", !!foto);
  $("convite").hidden = !!foto;
  $("foto").hidden = !foto;
  $("moldura").disabled = ocupado;
  $("moldura").setAttribute("aria-label", foto ? "Trocar foto" : "Escolher foto");
  $("chegando").toggleAttribute("hidden", !ocupado);
  $("colocar").hidden = !foto || !!resultado || ocupado;
  $("trocar").hidden = !foto || ocupado;
  for (const id of ["salvar", "comparar", "outra"]) $(id).hidden = !resultado || ocupado;
  $("versao").hidden = !resultado?.fiel || ocupado;
  $("versao").textContent = inteira ? "Usar só o recorte do Tom" : "Usar a versão inteira da IA";
  $("comparar").textContent = semTom ? "Ver com o Tom" : "Ver sem o Tom";
  $("comparar").setAttribute("aria-pressed", semTom);
  $("abrirTom").disabled = ocupado;
  $("restantes").textContent = restantes === 1 ? "Resta 1 foto hoje" : `Restam ${restantes} fotos hoje`;
  $("chamada").textContent = resultado && !ocupado ? "Achamos!" : ocupado ? "Procurando…"
    : foto ? (temTom ? "Falta ele aqui." : "Antes, mostre para a IA quem é o Tom.") : "Escolha uma foto em que ele não saiu.";
  if (foto) {
    const fonte = resultado && !semTom && !ocupado ? atual() : foto.original;
    const c = $("foto");
    c.width = fonte.width; c.height = fonte.height;
    c.getContext("2d").drawImage(fonte, 0, 0);
  }
}
const atual = () => (inteira ? resultado.gerada : resultado.final);

async function entrar() {
  try {
    const e = await (await api("estado")).json();
    restantes = e.restantes;
    trocadas = new Set(e.trocadas);
    $("recarregar").hidden = true; $("palco").hidden = false;
    const lidas = await Promise.all(e.fotos.map(async (s) => [s, await (await api("tom/" + s)).text()]));
    fotosTom = Object.fromEntries(lidas);
    mostrar(); desenharVagas();
  } catch (e) {
    $("palco").hidden = true; $("recarregar").hidden = false;
    $("chamada").textContent = e.message;
  }
}
$("recarregar").onclick = entrar;

$("moldura").onclick = $("trocar").onclick = () => $("arquivo").click();
$("arquivo").onchange = async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) await usarFoto(f); };
async function usarFoto(arquivo) {
  if (ocupado) return;
  avisar("Abrindo a foto…");
  try {
    foto = await preparar(arquivo);
    resultado = null; semTom = inteira = false;
    avisar();
  } catch (e) { avisar(e.message, true); }
  mostrar();
}
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  const f = e.dataTransfer?.files[0];
  if (f && !$("palco").hidden && !$("tom").open) usarFoto(f);
});

$("colocar").onclick = $("outra").onclick = async () => {
  if (!Object.keys(fotosTom).length) return $("tom").showModal();
  ocupado = true; mostrar();
  let i = 0;
  avisar(ESPERA[0]);
  const relogio = setInterval(() => avisar(ESPERA[++i % ESPERA.length]), 5000);
  let mensagem = "", falhou = false;
  try {
    const r = await api(`foto?proporcao=${foto.proporcao}`, { method: "POST", body: foto.envio });
    restantes = Math.max(0, restantes - 1);
    const img = (await r.json()).data?.[0];
    if (!img?.b64_json) throw new Error("A IA não devolveu a foto. Tente de novo ou use outra.");
    const blob = await (await fetch(`data:${img.media_type || "image/png"};base64,${img.b64_json}`)).blob();
    const novo = await juntar(foto, blob);
    if (novo.semTom) throw new Error("A IA devolveu a foto sem o Tom. Tente de novo.");
    resultado = novo; semTom = inteira = false;
    if (!novo.fiel) mensagem = "Nesta, a IA mexeu em mais do que o Tom. Compare com a original antes de salvar, ou tente outra pose.";
  } catch (e) { mensagem = e.message; falhou = true; }
  clearInterval(relogio);
  ocupado = false;
  avisar(mensagem, falhou); mostrar();
};
$("comparar").onclick = () => { semTom = !semTom; mostrar(); };
$("versao").onclick = () => {
  inteira = !inteira; semTom = false;
  avisar(inteira ? "Esta é a foto como a IA devolveu. Ela pode ter mudado outros detalhes." : "");
  mostrar();
};
$("salvar").onclick = async () => {
  const arquivo = new File([await paraBlob(atual())], `com-o-tom-${Date.now()}.jpg`, { type: "image/jpeg" });
  const celular = matchMedia("(pointer: coarse)").matches;
  if (celular && navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(arquivo), download: arquivo.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  avisar("Foto salva.");
};

let vagaAtual = "";
function desenharVagas() {
  $("vagas").replaceChildren(...VAGAS.map(([slot, nome]) => {
    const caixa = document.createElement("div");
    caixa.className = "vagaTom" + (fotosTom[slot] ? " cheia" : "");
    const b = Object.assign(document.createElement("button"), { type: "button", onclick: () => { vagaAtual = slot; $("arquivoTom").click(); } });
    b.setAttribute("aria-label", `${fotosTom[slot] ? "Trocar" : "Adicionar"}: ${nome}`);
    if (fotosTom[slot]) b.append(Object.assign(new Image(), { src: fotosTom[slot], alt: "" }));
    else b.textContent = "Adicionar";
    const linha = document.createElement("div");
    linha.append(nome);
    if (trocadas.has(slot)) {
      const tirar = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: "Tirar", onclick: () => mexerNoTom(slot, null) });
      tirar.setAttribute("aria-label", `Tirar: ${nome}`);
      linha.append(tirar);
    }
    caixa.append(b, linha);
    return caixa;
  }));
}
async function mexerNoTom(slot, arquivo) {
  avisar(arquivo ? "Guardando…" : "Tirando…", false, "avisoTom");
  try {
    if (arquivo) {
      const dados = await paraReferencia(arquivo);
      await api("tom/" + slot, { method: "PUT", body: dados });
      fotosTom[slot] = dados;
      trocadas.add(slot);
    } else {
      await api("tom/" + slot, { method: "DELETE" });
      trocadas.delete(slot);
      // Se o app tem uma padrão para este lugar, ela volta; senão, fica vazio.
      const { fotos } = await (await api("estado")).json();
      if (fotos.includes(slot)) fotosTom[slot] = await (await api("tom/" + slot)).text();
      else delete fotosTom[slot];
    }
    avisar("", false, "avisoTom");
  } catch (e) { avisar(e.message, true, "avisoTom"); }
  desenharVagas(); mostrar();
}
$("arquivoTom").onchange = (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) mexerNoTom(vagaAtual, f); };
$("abrirTom").onclick = () => $("tom").showModal();
$("fecharTom").onclick = () => $("tom").close();

entrar();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
