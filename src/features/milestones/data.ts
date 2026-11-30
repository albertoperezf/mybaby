import type { Locale } from "@/db/types";

export type MilestoneCategory = "social" | "language" | "cognitive" | "movement";

export const MILESTONE_CATEGORIES: MilestoneCategory[] = ["social", "language", "cognitive", "movement"];

export const MILESTONE_STAGES = [2, 4, 6, 9, 12, 15, 18, 24] as const;
export type MilestoneStage = (typeof MILESTONE_STAGES)[number];

export interface MilestoneTemplate {
  code: string;
  months: MilestoneStage;
  category: MilestoneCategory;
  en: string;
  es: string;
}

export const MILESTONES_SOURCE = {
  en: "CDC · Learn the Signs. Act Early. (2022–2026)",
  es: "CDC · Aprenda los signos. Reaccione pronto. (2022–2026)",
  url: "https://www.cdc.gov/act-early/milestones/index.html",
  urlEs: "https://www.cdc.gov/act-early/es/milestones/index.html",
} as const;

/** Official CDC developmental milestones (things >=75% of children do by each age). */
export const MILESTONES: MilestoneTemplate[] = [
  // ---- 2 months ------------------------------------------------------------
  { code: "m2-soc-1", months: 2, category: "social", en: "Calms down when spoken to or picked up", es: "Se calma cuando le hablan o lo alzan" },
  { code: "m2-soc-2", months: 2, category: "social", en: "Looks at your face", es: "Te mira a la cara" },
  { code: "m2-soc-3", months: 2, category: "social", en: "Seems happy to see you when you walk up", es: "Parece feliz de verte cuando te acercas" },
  { code: "m2-soc-4", months: 2, category: "social", en: "Smiles when you talk to or smile at them", es: "Sonríe cuando le hablas o le sonríes" },
  { code: "m2-lan-1", months: 2, category: "language", en: "Makes sounds other than crying", es: "Hace sonidos además de llorar" },
  { code: "m2-lan-2", months: 2, category: "language", en: "Reacts to loud sounds", es: "Reacciona a los sonidos fuertes" },
  { code: "m2-cog-1", months: 2, category: "cognitive", en: "Watches you as you move", es: "Te sigue con la mirada cuando te mueves" },
  { code: "m2-cog-2", months: 2, category: "cognitive", en: "Looks at a toy for several seconds", es: "Mira un juguete durante varios segundos" },
  { code: "m2-mov-1", months: 2, category: "movement", en: "Holds head up when on tummy", es: "Sostiene la cabeza levantada cuando está boca abajo" },
  { code: "m2-mov-2", months: 2, category: "movement", en: "Moves both arms and both legs", es: "Mueve ambos brazos y ambas piernas" },
  { code: "m2-mov-3", months: 2, category: "movement", en: "Opens hands briefly", es: "Abre las manos brevemente" },

  // ---- 4 months ------------------------------------------------------------
  { code: "m4-soc-1", months: 4, category: "social", en: "Smiles on their own to get your attention", es: "Sonríe por sí solo para llamar tu atención" },
  { code: "m4-soc-2", months: 4, category: "social", en: "Chuckles when you try to make them laugh", es: "Suelta risitas cuando intentas hacerlo reír" },
  { code: "m4-soc-3", months: 4, category: "social", en: "Looks at you, moves, or makes sounds to get attention", es: "Te mira, se mueve o hace sonidos para llamar tu atención" },
  { code: "m4-lan-1", months: 4, category: "language", en: "Makes cooing sounds like 'oooo' or 'aahh'", es: "Hace gorjeos como «oooo» o «aahh»" },
  { code: "m4-lan-2", months: 4, category: "language", en: "Makes sounds back when you talk", es: "Responde con sonidos cuando le hablas" },
  { code: "m4-lan-3", months: 4, category: "language", en: "Turns head toward the sound of your voice", es: "Gira la cabeza hacia el sonido de tu voz" },
  { code: "m4-cog-1", months: 4, category: "cognitive", en: "Opens mouth when hungry and sees breast or bottle", es: "Abre la boca si tiene hambre al ver el pecho o el biberón" },
  { code: "m4-cog-2", months: 4, category: "cognitive", en: "Looks at their hands with interest", es: "Mira sus propias manos con interés" },
  { code: "m4-mov-1", months: 4, category: "movement", en: "Holds head steady without support when held", es: "Mantiene la cabeza firme sin apoyo cuando lo cargas" },
  { code: "m4-mov-2", months: 4, category: "movement", en: "Holds a toy when you put it in their hand", es: "Sostiene un juguete cuando se lo pones en la mano" },
  { code: "m4-mov-3", months: 4, category: "movement", en: "Uses arm to swing at toys", es: "Usa los brazos para intentar golpear juguetes" },
  { code: "m4-mov-4", months: 4, category: "movement", en: "Brings hands to mouth", es: "Se lleva las manos a la boca" },
  { code: "m4-mov-5", months: 4, category: "movement", en: "Pushes up onto elbows/forearms when on tummy", es: "Se apoya en los codos o antebrazos cuando está boca abajo" },

  // ---- 6 months ------------------------------------------------------------
  { code: "m6-soc-1", months: 6, category: "social", en: "Knows familiar people", es: "Reconoce a las personas conocidas" },
  { code: "m6-soc-2", months: 6, category: "social", en: "Likes to look at self in a mirror", es: "Le gusta mirarse en el espejo" },
  { code: "m6-soc-3", months: 6, category: "social", en: "Laughs", es: "Se ríe" },
  { code: "m6-lan-1", months: 6, category: "language", en: "Takes turns making sounds with you", es: "Se turna contigo para hacer sonidos" },
  { code: "m6-lan-2", months: 6, category: "language", en: "Blows 'raspberries' (sticks tongue out and blows)", es: "Hace pedorretas con la boca" },
  { code: "m6-lan-3", months: 6, category: "language", en: "Makes squealing noises", es: "Hace grititos de alegría" },
  { code: "m6-cog-1", months: 6, category: "cognitive", en: "Puts things in mouth to explore them", es: "Se lleva cosas a la boca para explorarlas" },
  { code: "m6-cog-2", months: 6, category: "cognitive", en: "Reaches to grab a toy they want", es: "Estira la mano para agarrar un juguete que quiere" },
  { code: "m6-cog-3", months: 6, category: "cognitive", en: "Closes lips to show they don't want more food", es: "Cierra los labios para indicar que no quiere más comida" },
  { code: "m6-mov-1", months: 6, category: "movement", en: "Rolls from tummy to back", es: "Se da la vuelta de boca abajo a boca arriba" },
  { code: "m6-mov-2", months: 6, category: "movement", en: "Pushes up with straight arms when on tummy", es: "Se empuja con los brazos estirados cuando está boca abajo" },
  { code: "m6-mov-3", months: 6, category: "movement", en: "Leans on hands to support self when sitting", es: "Se apoya en las manos para mantenerse sentado" },

  // ---- 9 months ------------------------------------------------------------
  { code: "m9-soc-1", months: 9, category: "social", en: "Is shy, clingy, or fearful around strangers", es: "Es tímido o se aferra a ti ante desconocidos" },
  { code: "m9-soc-2", months: 9, category: "social", en: "Shows several facial expressions (happy, sad, angry, surprised)", es: "Muestra varias expresiones faciales (feliz, triste, enfadado, sorprendido)" },
  { code: "m9-soc-3", months: 9, category: "social", en: "Looks when you call their name", es: "Mira cuando lo llamas por su nombre" },
  { code: "m9-soc-4", months: 9, category: "social", en: "Reacts when you leave (looks, reaches, or cries)", es: "Reacciona cuando te vas (te busca, estira los brazos o llora)" },
  { code: "m9-soc-5", months: 9, category: "social", en: "Smiles or laughs when you play peek-a-boo", es: "Sonríe o se ríe al jugar al cucú-tras" },
  { code: "m9-lan-1", months: 9, category: "language", en: "Makes many different sounds like 'mamamama' and 'babababa'", es: "Hace muchos sonidos distintos como «mamamama» y «babababa»" },
  { code: "m9-lan-2", months: 9, category: "language", en: "Lifts arms up to be picked up", es: "Levanta los brazos para que lo cargues" },
  { code: "m9-cog-1", months: 9, category: "cognitive", en: "Looks for objects when dropped out of sight", es: "Busca los objetos cuando se caen fuera de su vista" },
  { code: "m9-cog-2", months: 9, category: "cognitive", en: "Bangs two things together", es: "Golpea dos objetos entre sí" },
  { code: "m9-mov-1", months: 9, category: "movement", en: "Gets to a sitting position by themselves", es: "Se sienta por sí solo" },
  { code: "m9-mov-2", months: 9, category: "movement", en: "Moves things from one hand to the other", es: "Pasa objetos de una mano a la otra" },
  { code: "m9-mov-3", months: 9, category: "movement", en: "Uses fingers to 'rake' food toward themselves", es: "Usa los dedos para acercarse la comida" },
  { code: "m9-mov-4", months: 9, category: "movement", en: "Sits without support", es: "Se mantiene sentado sin apoyo" },

  // ---- 12 months -----------------------------------------------------------
  { code: "m12-soc-1", months: 12, category: "social", en: "Plays games with you, like pat-a-cake", es: "Juega contigo a juegos como palmitas" },
  { code: "m12-lan-1", months: 12, category: "language", en: "Waves 'bye-bye'", es: "Dice adiós con la mano" },
  { code: "m12-lan-2", months: 12, category: "language", en: "Calls a parent 'mama' or 'dada' or another special name", es: "Llama a mamá o papá (u otro nombre especial)" },
  { code: "m12-lan-3", months: 12, category: "language", en: "Understands 'no' (pauses briefly or stops)", es: "Entiende «no» (hace una pausa o se detiene)" },
  { code: "m12-cog-1", months: 12, category: "cognitive", en: "Puts something in a container, like a block in a cup", es: "Mete algo en un recipiente, como un bloque en una taza" },
  { code: "m12-cog-2", months: 12, category: "cognitive", en: "Looks for things they see you hide (e.g. under a blanket)", es: "Busca cosas que te vio esconder (p. ej. bajo una manta)" },
  { code: "m12-mov-1", months: 12, category: "movement", en: "Pulls up to stand", es: "Se apoya para ponerse de pie" },
  { code: "m12-mov-2", months: 12, category: "movement", en: "Walks, holding on to furniture", es: "Camina apoyándose en los muebles" },
  { code: "m12-mov-3", months: 12, category: "movement", en: "Drinks from a cup without a lid as you hold it", es: "Bebe de un vaso sin tapa mientras lo sostienes" },
  { code: "m12-mov-4", months: 12, category: "movement", en: "Picks up small items between thumb and pointer finger", es: "Agarra cosas pequeñas entre el pulgar y el índice (pinza)" },

  // ---- 15 months -----------------------------------------------------------
  { code: "m15-soc-1", months: 15, category: "social", en: "Copies other children while playing", es: "Imita a otros niños mientras juega" },
  { code: "m15-soc-2", months: 15, category: "social", en: "Shows you an object they like", es: "Te muestra un objeto que le gusta" },
  { code: "m15-soc-3", months: 15, category: "social", en: "Claps when excited", es: "Aplaude cuando se emociona" },
  { code: "m15-soc-4", months: 15, category: "social", en: "Hugs stuffed doll or other toy", es: "Abraza un peluche u otro juguete" },
  { code: "m15-soc-5", months: 15, category: "social", en: "Shows you affection (hugs, cuddles, or kisses)", es: "Te muestra cariño (abrazos, mimos o besos)" },
  { code: "m15-lan-1", months: 15, category: "language", en: "Tries to say 1 or 2 words besides 'mama' or 'dada'", es: "Intenta decir 1 o 2 palabras además de «mamá» o «papá»" },
  { code: "m15-lan-2", months: 15, category: "language", en: "Looks at a familiar object when you name it", es: "Mira un objeto conocido cuando lo nombras" },
  { code: "m15-lan-3", months: 15, category: "language", en: "Follows directions given with both a gesture and words", es: "Sigue instrucciones dadas con gestos y palabras" },
  { code: "m15-lan-4", months: 15, category: "language", en: "Points to ask for something or to get help", es: "Señala para pedir algo o pedir ayuda" },
  { code: "m15-cog-1", months: 15, category: "cognitive", en: "Tries to use things the right way (phone, cup, book)", es: "Intenta usar objetos de forma correcta (teléfono, vaso, libro)" },
  { code: "m15-cog-2", months: 15, category: "cognitive", en: "Stacks at least two small objects, like blocks", es: "Apila al menos dos objetos pequeños, como bloques" },
  { code: "m15-mov-1", months: 15, category: "movement", en: "Takes a few steps on their own", es: "Da algunos pasos por sí solo" },
  { code: "m15-mov-2", months: 15, category: "movement", en: "Uses fingers to feed themselves some food", es: "Usa los dedos para comer algunos alimentos" },

  // ---- 18 months -----------------------------------------------------------
  { code: "m18-soc-1", months: 18, category: "social", en: "Moves away from you, but looks to make sure you are close", es: "Se aleja de ti, pero mira para asegurarse de que estás cerca" },
  { code: "m18-soc-2", months: 18, category: "social", en: "Points to show you something interesting", es: "Señala para mostrarte algo interesante" },
  { code: "m18-soc-3", months: 18, category: "social", en: "Puts hands out for you to wash them", es: "Extiende las manos para que se las laves" },
  { code: "m18-soc-4", months: 18, category: "social", en: "Looks at a few pages in a book with you", es: "Mira algunas páginas de un libro contigo" },
  { code: "m18-soc-5", months: 18, category: "social", en: "Helps you dress them (pushes arm through sleeve or lifts foot)", es: "Te ayuda a vestirlo (mete el brazo en la manga o levanta el pie)" },
  { code: "m18-lan-1", months: 18, category: "language", en: "Tries to say 3 or more words besides 'mama' or 'dada'", es: "Intenta decir 3 o más palabras además de «mamá» o «papá»" },
  { code: "m18-lan-2", months: 18, category: "language", en: "Follows 1-step directions without gestures", es: "Sigue instrucciones de un paso sin gestos" },
  { code: "m18-cog-1", months: 18, category: "cognitive", en: "Copies you doing chores, like sweeping", es: "Te imita haciendo tareas, como barrer" },
  { code: "m18-cog-2", months: 18, category: "cognitive", en: "Plays with toys in a simple way, like pushing a toy car", es: "Juega con juguetes de forma sencilla, como empujar un cochecito" },
  { code: "m18-mov-1", months: 18, category: "movement", en: "Walks without holding on to anyone or anything", es: "Camina sin agarrarse de nadie ni de nada" },
  { code: "m18-mov-2", months: 18, category: "movement", en: "Scribbles", es: "Garabatea" },
  { code: "m18-mov-3", months: 18, category: "movement", en: "Drinks from a cup without a lid (may spill sometimes)", es: "Bebe de un vaso sin tapa (puede derramar un poco)" },
  { code: "m18-mov-4", months: 18, category: "movement", en: "Feeds themselves with fingers and tries to use a spoon", es: "Come con los dedos e intenta usar una cuchara" },
  { code: "m18-mov-5", months: 18, category: "movement", en: "Climbs on and off a couch or chair without help", es: "Se sube y baja de un sofá o silla sin ayuda" },

  // ---- 24 months -----------------------------------------------------------
  { code: "m24-soc-1", months: 24, category: "social", en: "Notices when others are hurt or upset", es: "Nota cuando otros están heridos o tristes" },
  { code: "m24-soc-2", months: 24, category: "social", en: "Looks at your face to see how to react in a new situation", es: "Te mira a la cara para ver cómo reaccionar en una situación nueva" },
  { code: "m24-lan-1", months: 24, category: "language", en: "Points to things in a book when you ask", es: "Señala cosas en un libro cuando se lo preguntas" },
  { code: "m24-lan-2", months: 24, category: "language", en: "Says at least two words together, like 'More milk'", es: "Dice al menos dos palabras juntas, como «más leche»" },
  { code: "m24-lan-3", months: 24, category: "language", en: "Points to at least two body parts when asked", es: "Señala al menos dos partes del cuerpo cuando se lo pides" },
  { code: "m24-lan-4", months: 24, category: "language", en: "Uses more gestures beyond waving and pointing (e.g. nodding yes)", es: "Usa más gestos además de saludar y señalar (p. ej. asentir)" },
  { code: "m24-cog-1", months: 24, category: "cognitive", en: "Holds something in one hand while using the other (e.g. taking off a lid)", es: "Sostiene algo en una mano mientras usa la otra (p. ej. quitar una tapa)" },
  { code: "m24-cog-2", months: 24, category: "cognitive", en: "Tries to use switches, knobs, or buttons on a toy", es: "Intenta usar interruptores, perillas o botones de un juguete" },
  { code: "m24-cog-3", months: 24, category: "cognitive", en: "Plays with more than one toy at the same time", es: "Juega con más de un juguete al mismo tiempo" },
  { code: "m24-mov-1", months: 24, category: "movement", en: "Kicks a ball", es: "Patea una pelota" },
  { code: "m24-mov-2", months: 24, category: "movement", en: "Runs", es: "Corre" },
  { code: "m24-mov-3", months: 24, category: "movement", en: "Walks up a few stairs with or without help", es: "Sube algunos escalones caminando, con o sin ayuda" },
  { code: "m24-mov-4", months: 24, category: "movement", en: "Eats with a spoon", es: "Come con cuchara" },
];

export const MILESTONE_BY_CODE = new Map(MILESTONES.map((m) => [m.code, m]));

export function milestoneText(code: string, locale: Locale): string {
  const item = MILESTONE_BY_CODE.get(code);
  return item ? item[locale] : code;
}
