const FRASES = [
  "Agora o Tom não fica mais fora das fotos.",
  "Deixa eu ver onde o Tom está e já coloco ele aqui.",
  "Vou avisar o Tom, e ele vai sair na foto.",
  "Ninguém mais tira foto sem o Tom.",
  "Calma, o Tom está chegando.",
  "O Tom pediu um minutinho para ajeitar o cabelo.",
  "Abre um espacinho aí, gente.",
  "O Tom estava ali do lado o tempo todo.",
  "Foto sem o Tom nem devia valer.",
  "Escolhendo uma roupa que combine com vocês.",
  "Ele jura que estava olhando para a câmera.",
  "Achei o Tom! Estava perto da comida.",
  "Todo mundo junto, falta só um.",
  "Dessa vez ele não escapa.",
  "O Tom disse que já está na esquina.",
  "Fala para o Tom largar o celular.",
  "Convencendo o Tom a sorrir.",
  "Quem foi que esqueceu de chamar o Tom?",
  "Aperta mais um pouquinho que ele cabe.",
  "Procurando o melhor lado do Tom.",
  "Ele piscou. Vamos de novo.",
  "O Tom só foi ali e já volta.",
  "Corrigindo uma injustiça histórica.",
  "Mais um registro para o álbum do Tom.",
  "Quem olhar vai jurar que ele estava lá.",
  "Gritei o nome dele. Agora ele ouviu.",
  "O Tom perguntou se precisa ir arrumado.",
  "Guardando o lugar do Tom na foto.",
  "Um dia ele ainda chega na hora.",
  "Digam xis! Você também, Tom.",
];

// Sorteia sem repetir: só volta a usar uma frase depois que todas saíram.
let fila = [], ultima = "";
export function proximaFrase() {
  if (!fila.length) {
    fila = [...FRASES];
    for (let i = fila.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [fila[i], fila[j]] = [fila[j], fila[i]];
    }
    if (fila.at(-1) === ultima) fila.unshift(fila.pop());
  }
  return (ultima = fila.pop());
}
export const TOTAL_FRASES = FRASES.length;
