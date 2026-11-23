import {
  emptyDeck,
  emptySlide,
  type ImageRef,
  type LessonDeck,
  type Slide,
} from '@registro/lesson-deck';

/**
 * The presentation of the preview page and of the tests, invented: a lesson of history of art on a
 * church that does not exist, with drawings written here as SVG (public domain, no address to reach,
 * no real work). It has every layout of the wall: text only, an image with details, a card with fields
 * the wall does not show, a pause, and one slide that is too long on purpose.
 */

function drawing(label: string, shape: string, tint: string): ImageRef {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${tint}"/>${shape}</svg>`;
  return {
    source: 'embedded',
    ref: `data:image/svg+xml;base64,${btoa(svg)}`,
    caption: label,
    pickedBy: null,
    licence: 'public_domain',
    basis: 'licence',
    origin: null,
    author: 'Disegno inventato',
    attribution: '',
    citation: '',
  };
}

const FACADE = drawing(
  'La facciata della chiesa inventata, disegnata a linee',
  '<polygon points="200,40 330,120 70,120" fill="#f4efe2"/><rect x="90" y="120" width="220" height="150" fill="#f4efe2"/><rect x="175" y="180" width="50" height="90" fill="#5a4632"/><circle cx="200" cy="145" r="18" fill="#5a4632"/>',
  '#8fa9b8',
);
const PORTAL = drawing(
  'Dettaglio: il portale',
  '<rect x="140" y="60" width="120" height="220" fill="#5a4632"/><path d="M140 60 Q200 0 260 60" fill="#f4efe2"/>',
  '#c9b48f',
);
const ROSE = drawing(
  'Dettaglio: il rosone',
  '<circle cx="200" cy="150" r="110" fill="#f4efe2"/><circle cx="200" cy="150" r="40" fill="#5a4632"/>',
  '#7c8fa0',
);

function slide(id: string, over: Partial<Slide>): Slide {
  return { ...emptySlide(id), ...over };
}

export function demoDeck(): LessonDeck {
  return {
    ...emptyDeck('storia-arte'),
    title: 'La pieve inventata di Valle Verde',
    summary: 'Come si legge la facciata di una chiesa: forme, parti, materiali.',
    thread: 'Una facciata si legge dall’alto in basso, come una pagina.',
    subject: 'Storia dell’arte',
    schoolLevel: 'secondaria-secondo-grado',
    year: 3,
    homework: 'Disegna la facciata di una chiesa del tuo paese e nomina tre parti.',
    slides: [
      slide('apertura', {
        section: 'apertura',
        title: 'Che cosa si vede per primo?',
        move: 'ask',
        minutes: 3,
        text: 'Guardate una facciata per dieci secondi, poi chiudete gli occhi.\n\nChe cosa ricordate?',
        notes: {
          study: 'Testo di studio: non va mai sul muro.',
          private: {
            direction: 'Nota della Regia: non va mai sul muro.',
            spoken: '',
            questions: [],
            dates: [],
            further: [],
            links: [],
          },
          pages: '',
        },
      }),
      slide('facciata', {
        section: 'opere',
        title: 'La facciata a capanna',
        move: 'observe',
        minutes: 8,
        text: 'Un tetto a due spioventi, un portale al centro, un rosone sopra.',
        keyPoints: ['Capanna', 'Portale', 'Rosone'],
        card: {
          template: 'opera',
          fields: {
            title: 'Pieve di Valle Verde',
            author: 'Maestranze inventate',
            date: 'XII secolo',
            location: 'Valle Verde',
            description: 'Descrizione per la dispensa: il muro non la mostra.',
          },
        },
        images: [FACADE, PORTAL, ROSE],
        today: 'Le stazioni ferroviarie copiano spesso questa forma.',
        otherSubjects: 'Storia: le pievi e la vita dei borghi.',
        resources: [
          { title: 'La pianta inventata della pieve', url: 'https://example.org/pieve-inventata' },
          { title: 'Un indirizzo che non si apre', url: 'javascript:alert(1)' },
        ],
        notes: {
          study:
            'La facciata a **capanna** ripete la forma del tetto: due spioventi e un timpano. È la forma più semplice e la più antica.\n\n*Si legge dall’alto in basso, come una pagina.*\n\n- il timpano\n- il rosone\n- il portale',
          private: {
            direction: 'Indica il rosone con la mano, poi chiedi che cosa illumina.',
            spoken:
              'Guardate in alto: due linee che scendono, come il tetto di una casa disegnata.',
            questions: [
              { q: 'Perché si chiama capanna?', a: 'Perché ha la forma del tetto di una capanna.' },
            ],
            dates: ['XII secolo: la pieve inventata'],
            further: ['Le pievi di campagna e le strade dei pellegrini'],
            links: ['La facciata a salienti, nella prossima lezione'],
          },
          pages: 'pagine 99-104',
        },
      }),
      slide('pausa', {
        section: 'verifica',
        title: 'Una domanda',
        move: 'check',
        minutes: 3,
        text: 'Rispondete sul foglio.',
        images: [FACADE],
        pause: {
          kind: 'closed',
          question: 'Che cosa sta sopra il portale?',
          options: ['Il rosone', 'Il campanile', 'La cupola'],
          correct: 0,
          answer: 'Il rosone: una finestra rotonda che porta luce nella navata.',
          competence: null,
        },
      }),
      slide('troppo-lunga', {
        section: 'opere',
        title: 'Una slide troppo lunga, apposta',
        move: 'explain',
        minutes: 2,
        text: Array.from(
          { length: 14 },
          (_, k) =>
            `Paragrafo ${k + 1}: un testo lungo che sul muro non entra nemmeno al carattere minimo, così la miniatura lo segnala.`,
        ).join('\n\n'),
        keyPoints: ['Uno', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei'],
      }),
      slide('nascosta', { title: 'Slide nascosta', hidden: true, text: 'Non va sul muro.' }),
    ],
  };
}
