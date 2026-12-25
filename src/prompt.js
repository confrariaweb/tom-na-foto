// Sugestões sorteadas para as fotos não ficarem todas iguais. O banco lembra as
// últimas usadas (ver worker.js). O contexto da foto sempre vale mais que elas.
export const GESTOS = [
  "one arm around the shoulder of the nearest person",
  "a warm side hug with the nearest person",
  "a thumbs up at chest height",
  "a peace sign near his face",
  "one hand in his pocket, relaxed",
  "arms crossed, proud stance",
  "leaning in slightly towards the others",
  "one hand waving at the camera",
  "pointing playfully at the person next to him",
  "a hand resting on the nearest person's shoulder",
  "a fist raised in celebration",
  "one hand on his hip, the other hanging naturally",
  "head tilted towards the nearest person",
  "body turned three-quarters, face towards the camera",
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
export const LUGARES = [
  "between two people near the middle of the group",
  "between two people on the left half of the group",
  "between two people on the right half of the group",
  "at the left end, right next to the last person",
  "at the right end, right next to the last person",
];

const sortear = (l) => l[Math.floor(Math.random() * l.length)];

export function novaPose(recentes = []) {
  const usadas = recentes.map((r) => r.split("|"));
  const livres = (lista, i, janela) => {
    const fora = new Set(usadas.slice(0, janela).map((u) => u[i]));
    return lista.filter((x) => !fora.has(x));
  };
  return [
    sortear(livres(GESTOS, 0, 10)),
    sortear(livres(EXPRESSOES, 1, 4)),
    sortear(livres(LUGARES, 2, 2)),
  ].join("|");
}

export function montarPrompt(pose) {
  const [gesto, expressao, lugar] = pose.split("|");
  return `Edit image 1 so that Tom, an adult friend of these people, was there with them when the photo was taken. Add exactly one person: Tom.

Image 1 is the photo to edit.
Image 2 is a reference sheet that only shows what Tom looks like. Its four panels are the same single man: close-up of his face (the main reference for his identity), full body from the front, from the side, and from behind. The sheet itself, its captions, its panels and its grey background must never appear in the result.

STEP 1 - STUDY IMAGE 1 BEFORE EDITING
- Arrangement: are the people in a line, in rows, in a circle, around a table, in a selfie, scattered? What are the spacing, the depth and the direction they face?
- Contact: are they hugging, arms over shoulders, holding hands, standing side by side, not touching?
- Posture: standing, sitting, crouching, lying, jumping, doing an activity?
- Dress: what is the common style? Formal, casual, costumes, team shirts, beach, winter, work, party?
- Light: where does it come from, looking at the highlights and shadows on the faces? Is it hard or soft, warm or cool, direct flash, window, sun, shade, lamps, backlight? How bright are the faces, how deep are the shadows?
Tom must follow all five.

STEP 2 - TOM'S IDENTITY (most important)
- He must be immediately recognizable as the man in image 2: same face shape, eyes, nose, mouth, ears, hairline, hair, beard, natural skin tone, age, marks and body build. He does not wear glasses.
- Do not beautify, slim, rejuvenate or stylize him. Correct anatomy, natural hands with five fingers.
- Do not copy the background, lighting, pose or clothes of image 2.

STEP 3 - HE BELONGS TO THE SCENE
- Tom is one more member of the arrangement, never someone pasted on the side. In a line, he stands in that same line: same depth, same spacing, feet on the same ground level, facing the same way. In rows, he is in one of the rows. Around a table, he sits at the table. In a selfie, he squeezes in with the others.
- He does what they do. If they are hugging or have arms over each other's shoulders, Tom is inside that chain: his arms go around his neighbors and his neighbors' arms go around him. If they do the same gesture, he does it too.
- With a single person, he is right next to them, touching naturally: side by side, hugging or arm over the shoulder, whichever suits the photo. With nobody, he poses in the scene.
- His head size and height must be right next to people at the same distance from the camera. He may be partly behind someone or in front of someone's body, as in real group photos, but never covers a face.
- Suggested place in a group: ${lugar}. Choose another if the arrangement asks for it.
- Suggested expression: ${expressao}. Suggested gesture, only when the people have no shared pose or gesture: ${gesto}. The mood of the photo always wins.

STEP 4 - HE IS DRESSED FOR THE SAME OCCASION
- The navy t-shirt and jeans in image 2 are not part of who he is. Dress him as if he had got ready at home for this same event, matching what most people in image 1 wear.
- Suits: he wears a suit. Costumes: he wears a costume of the same theme. Team shirts: he wears a shirt of the same team. Beach, party, winter, sport, work: same kind of clothes, same level of formality.
- Same style, not a copy: he does not wear the exact same outfit as someone else, unless everyone is wearing an identical shirt or uniform; then he wears it too. Keep it decent and add no text or logos, except the ones on that shared shirt or uniform.
- Only his clothes, shoes and costume accessories change. His face, hair, beard, body and age never change, and a costume never hides his face.

STEP 5 - HE IS LIT BY THE LIGHT OF IMAGE 1
- Image 2 was shot with soft, even studio light. Ignore that light completely and relight Tom from scratch with the light of image 1. This is what most often makes him look pasted in.
- Use the people right next to him as the light reference. The highlights and shadows on his face, neck, hands and clothes fall on the same side as theirs, with the same hardness, contrast and depth.
- Same exposure: his face is neither brighter nor darker than the light at that spot allows. If the neighbors are in shade, he is in shade; if they are blown out by flash, so is he; if they are backlit, he is backlit. His natural skin tone stays his own; only the light falling on it changes.
- Same color cast: warm lamps, cool shade, green or colored light tint his skin, hair and clothes exactly as they tint the others.
- Shared shadows: he casts a shadow in the same direction and softness as the others, with contact shadows where he touches or stands close to people, furniture and the ground, and receives the shadows and bounced color of whoever is beside him.
- Same camera: same perspective, focus, depth-of-field blur, motion blur, grain, compression, black level, haze and sharpness as people at his distance. In a blurry, dark or low-quality photo, he is just as blurry, dark or low-quality. Never sharper or cleaner than the rest.
- Only Tom is adjusted to the photo. The light, colors and exposure of image 1 never change to suit him.

STEP 6 - WHAT MAY BE ADJUSTED TO FIT HIM
- Only if needed to place him naturally, you may slightly move the people closest to him to open a space, and change the position of their arms or hands so they hug or touch him. Make the smallest adjustment that works.
- When someone is moved, the whole person moves, with no duplicated or missing parts, and the background behind them is filled in naturally.

EVERYTHING ELSE STAYS EXACTLY THE SAME
- Every person of image 1 is still there, and nobody else is added. Their faces, expressions, gaze, hair, skin, body shape, clothes and accessories are identical, including the people who were moved.
- Same framing, crop, zoom and camera angle. Do not remove, add, replace or retouch any object, text or background detail. Do not change colors, exposure or sharpness.

Before returning, check: Tom is unmistakably the man in image 2; he is in the same arrangement and contact as the others; his clothes fit the occasion; covering the others and looking only at him, and then the reverse, the brightness, color cast, shadow direction and sharpness are the same; every original person is present with the same face and clothes; exactly one person was added. Return only the edited photo.`;
}
