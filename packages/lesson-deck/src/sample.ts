import type { LessonDeck } from './model';

/**
 * The presentation of the example, invented: a short lesson of science for a first year, with one
 * drawing of the teacher. The same one is in docs/formats/lezioni.md.
 */
export function sampleDeck(): LessonDeck {
  return {
    format: 1,
    title: 'Il ciclo dell’acqua',
    summary: 'Dove va l’acqua che evapora dal mare, e come torna a terra.',
    thread: 'L’acqua non si consuma: cambia stato e si sposta.',
    kind: 'lesson',
    subject: 'Scienze',
    schoolLevel: 'secondaria-primo-grado',
    year: 1,
    pages: 'pagine 40-45',
    homework: 'Disegna il ciclo dell’acqua sul quaderno con le quattro parole della lezione.',
    preset: 'generic',
    slides: [
      {
        id: 's1',
        section: 'apertura',
        title: 'Dove finisce una pozzanghera?',
        move: 'ask',
        minutes: 4,
        hidden: false,
        text: 'Ieri c’era una pozzanghera in cortile. Oggi non c’è più. Dove è andata?',
        keyPoints: [],
        card: null,
        images: [],
        deferCaption: false,
        otherSubjects: '',
        today: '',
        resources: [],
        pause: null,
        game: null,
        notes: {
          study:
            'L’acqua della pozzanghera non è sparita: è diventata vapore, un gas invisibile che sale nell’aria.',
          private: {
            direction:
              'Lascia rispondere almeno tre persone prima di dire la parola «evaporazione».',
            spoken: '',
            questions: [{ q: 'E se fa freddo?', a: 'Evapora lo stesso, più lentamente.' }],
            dates: [],
            further: [],
            links: [],
          },
          pages: 'pagina 40',
        },
      },
      {
        id: 's2',
        section: 'contenuto',
        title: 'Quattro passaggi',
        move: 'explain',
        minutes: 10,
        hidden: false,
        text: 'Il sole scalda il mare, il vapore sale, si raffredda e forma le nuvole; poi piove.',
        keyPoints: ['Evaporazione', 'Condensazione', 'Precipitazione', 'Scorrimento'],
        card: {
          template: 'scheda',
          fields: {
            title: 'Il ciclo dell’acqua',
            subtitle: 'Quattro passaggi',
            field1: 'Motore: il calore del sole',
          },
        },
        images: [
          {
            source: 'url',
            ref: 'https://example.org/disegni/ciclo-acqua.png',
            caption: 'Il ciclo dell’acqua disegnato alla lavagna: mare, nuvola, pioggia, fiume.',
            pickedBy: null,
            licence: 'public_domain',
            basis: 'licence',
            origin: 'web',
            author: 'Autore inventato',
            attribution: '',
            citation: '',
          },
        ],
        deferCaption: false,
        otherSubjects: 'Geografia: i fiumi della regione.',
        today: 'Il bucato steso asciuga per la stessa ragione.',
        resources: [],
        pause: {
          kind: 'closed',
          question: 'Che cosa forma le nuvole?',
          options: ['Il vapore che si raffredda', 'Il fumo', 'La sabbia'],
          correct: 0,
          answer: 'Il vapore si raffredda in alto e diventa goccioline.',
          competence: null,
        },
        game: null,
        notes: {
          study:
            'Il motore del ciclo è il sole. Il vapore sale, in alto fa più freddo e si condensa in goccioline: sono le nuvole. Quando le gocce sono pesanti, cadono come pioggia o neve e tornano al mare scorrendo nei fiumi.',
          private: {
            direction: '',
            spoken: '',
            questions: [],
            dates: [],
            further: ['L’acqua sotterranea: le falde.'],
            links: [],
          },
          pages: 'pagine 41-44',
        },
      },
    ],
  };
}
