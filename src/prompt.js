// Cada foto recebe uma combinação de gesto + expressão. O banco lembra as
// últimas usadas (ver worker.js) para o Tom não repetir a mesma pose.
export const GESTOS = [
  "one arm around the shoulder of the nearest person",
  "a warm side hug with the nearest person",
  "a thumbs up at chest height",
  "a peace sign near his face",
  "both hands in his pockets, relaxed",
  "arms crossed, proud stance",
  "leaning in slightly from the side so he fits in the frame",
  "one hand waving at the camera",
  "pointing playfully at the person next to him",
  "a hand resting on the nearest person's shoulder",
  "a fist raised in celebration",
  "one hand on his hip, the other hanging naturally",
  "head tilted towards the nearest person",
  "body turned three-quarters, looking at the camera over his shoulder",
  "hands clasped in front of him, calm posture",
  "open arms, as if saying 'I made it!'",
];
export const EXPRESSOES = [
  "a big open laugh",
  "a gentle closed-mouth smile",
  "a wide happy smile",
  "a cheeky half smile",
  "a surprised but happy look",
  "a proud, confident smile",
  "a candid smile, caught mid-laugh",
];

const sortear = (l) => l[Math.floor(Math.random() * l.length)];

export function novaPose(recentes = []) {
  const usadas = recentes.map((r) => r.split("|"));
  const livres = (lista, i, janela) => {
    const fora = new Set(usadas.slice(0, janela).map((u) => u[i]));
    return lista.filter((x) => !fora.has(x));
  };
  const gesto = sortear(livres(GESTOS, 0, 10));
  const expressao = sortear(livres(EXPRESSOES, 1, 4));
  return `${gesto}|${expressao}`;
}

export function montarPrompt(pose) {
  const [gesto, expressao] = pose.split("|");
  return `Edit image 1 by adding exactly one person to it: Tom, an adult friend of the group.

Image 1 is the photo to edit. The other images are only references of what Tom looks like:
- Image 2: Tom, close-up of his face. This is the main reference for his identity.
- Image 3: Tom, full body from the front, showing his build and proportions.
- Image 4: Tom again, from the side and from behind.

TOM'S IDENTITY (most important)
- The references all show the same single man. Add him only once.
- He must be immediately recognizable as the same man in the references: same face shape, eyes, nose, mouth, ears, hairline, hair, facial hair, skin tone, age, marks and body build. He does not wear glasses.
- Do not beautify, slim, rejuvenate or stylize him. Correct anatomy, natural hands with five fingers.
- Do not copy the background, lighting or pose of the references.

WHERE AND HOW HE APPEARS
- Look at image 1 first and make him do what the people there are doing: standing if they stand, sitting if they sit, crouching if they crouch.
- Group: he is part of the group, beside or behind someone, at the same distance from the camera. One person: he is right next to them, side by side or hugging. Nobody: he is posing in the scene.
- Use free space. If there is little, place him partly behind someone or cropped by the frame edge. Never cover anyone's face.
- Suggested gesture, only if it suits the scene: ${gesto}. Expression: ${expressao}. If they do not suit the scene, choose something natural that does.
- Match image 1's perspective, scale, light direction, shadows, color, focus, grain and sharpness, so he looks photographed there with the same camera.

HIS CLOTHES CAN CHANGE
- The navy t-shirt and jeans in the references are only an example, not part of who he is. Dress him in modest everyday clothes that suit the occasion, place and weather of image 1, with no logos or text.
- Only clothes and shoes may change. His face, hair, beard, body and age never change.

EVERYTHING ELSE IN IMAGE 1 STAYS IDENTICAL (as strict as his identity)
- Same framing, crop, zoom and camera angle. Do not move, shift or rescale anything.
- Do not remove, add, replace, move or retouch any other person, face, pose, clothing, object, text or background detail.
- Do not change colors, exposure or sharpness of the photo.
- The only differences allowed are Tom and the contact shadows he casts.

Before returning, check: Tom is unmistakably the man in the references, everyone and everything from image 1 is still there and unchanged, and exactly one person was added. Return only the edited photo.`;
}
