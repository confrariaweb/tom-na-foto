import { preparar, juntar, paraBlob } from "./imagem.js";
import { proximaFrase } from "./frases.js";

const iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const $ = (id) => document.getElementById(id);

let foto = null;         // { original, envio, proporcao, corte }
let resultado = null;    // canvas com o Tom na foto
let ocupado = false;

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

function avisar(texto = "", erro = false) {
  $("aviso").textContent = texto;
  $("aviso").classList.toggle("erro", erro);
}

function mostrar() {
  $("turma").toggleAttribute("hidden", !!foto);
  $("escolher").hidden = !!foto;
  $("foto").hidden = !foto;
  $("moldura").disabled = ocupado;
  $("moldura").setAttribute("aria-label", resultado ? "Baixar foto" : foto ? "Trocar foto" : "Escolher foto");
  $("chegando").toggleAttribute("hidden", !ocupado);
  $("colocar").hidden = !foto || !!resultado || ocupado;
  $("trocar").hidden = !foto || ocupado;
  for (const id of ["salvar", "outra"]) $(id).hidden = !resultado || ocupado;
  $("chamada").textContent = resultado && !ocupado ? "Achamos!" : ocupado ? "Procurando…"
    : foto ? "Falta ele aqui." : "Escolha uma foto sem o Tom.";
  if (foto) {
    const fonte = resultado && !ocupado ? resultado : foto.original;
    const c = $("foto");
    c.width = fonte.width; c.height = fonte.height;
    c.getContext("2d").drawImage(fonte, 0, 0);
  }
}

const escolher = () => $("arquivo").click();
$("escolher").onclick = $("trocar").onclick = escolher;
// Com a foto pronta, tocar nela baixa; antes disso, abre a escolha.
$("moldura").onclick = () => (resultado ? baixar() : escolher());
$("arquivo").onchange = async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) await usarFoto(f); };
async function usarFoto(arquivo) {
  if (ocupado) return;
  avisar("Abrindo a foto…");
  try {
    foto = await preparar(arquivo);
    resultado = null;
    avisar();
  } catch (e) { avisar(e.message, true); }
  mostrar();
}
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  const f = e.dataTransfer?.files[0];
  if (f) usarFoto(f);
});

$("colocar").onclick = $("outra").onclick = async () => {
  ocupado = true; mostrar();
  avisar(proximaFrase());
  const relogio = setInterval(() => avisar(proximaFrase()), 5000);
  let mensagem = "", falhou = false;
  try {
    const r = await api(`foto?proporcao=${foto.proporcao}`, { method: "POST", body: foto.envio });
    const img = (await r.json()).data?.[0];
    if (!img?.b64_json) throw new Error("A IA não devolveu a foto. Tente de novo ou use outra.");
    const blob = await (await fetch(`data:${img.media_type || "image/png"};base64,${img.b64_json}`)).blob();
    resultado = await juntar(foto, blob);
  } catch (e) { mensagem = e.message; falhou = true; }
  clearInterval(relogio);
  ocupado = false;
  avisar(mensagem, falhou); mostrar();
};
$("salvar").onclick = baixar;
async function baixar() {
  const arquivo = new File([await paraBlob(resultado)], `com-o-tom-${Date.now()}.jpg`, { type: "image/jpeg" });
  // No iPhone, o download comum vai para Arquivos; pelo menu dá para salvar em Fotos.
  if (iphone && navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(arquivo), download: arquivo.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  avisar("Foto baixada.");
}

// Instalação: Android e computador têm uma janela própria; no iPhone é pelo menu.
let pedido = null;
const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
$("instalar").hidden = instalado || !iphone;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedido = e; $("instalar").hidden = false; });
addEventListener("appinstalled", () => { $("instalar").hidden = true; });
$("instalar").onclick = async () => {
  if (!pedido) return avisar("Toque no botão Compartilhar do navegador (o quadrado com a seta) e depois em \"Adicionar à Tela de Início\".");
  pedido.prompt();
  const { outcome } = await pedido.userChoice;
  pedido = null; // o navegador só deixa usar cada pedido uma vez
  if (outcome === "accepted") $("instalar").hidden = true;
};

mostrar();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
