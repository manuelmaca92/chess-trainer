/**
 * Nombres en español de las familias de aperturas más conocidas. El resto del nombre (la variante) se deja
 * como en el catálogo de Lichess: casi siempre es un nombre propio ("Najdorf Variation", "English Attack").
 */
const FAMILY_NAMES: Readonly<Record<string, string>> = {
  'Sicilian Defense': 'Defensa Siciliana',
  'Ruy Lopez': 'Apertura Española (Ruy López)',
  'French Defense': 'Defensa Francesa',
  "Queen's Gambit": 'Gambito de Dama',
  "Queen's Gambit Declined": 'Gambito de Dama Rehusado',
  "Queen's Gambit Accepted": 'Gambito de Dama Aceptado',
  'Italian Game': 'Apertura Italiana',
  'English Opening': 'Apertura Inglesa',
  "King's Gambit": 'Gambito de Rey',
  "King's Gambit Accepted": 'Gambito de Rey Aceptado',
  "King's Gambit Declined": 'Gambito de Rey Rehusado',
  "King's Indian Defense": 'Defensa India de Rey',
  "King's Indian Attack": 'Ataque Indio de Rey',
  'Caro-Kann Defense': 'Defensa Caro-Kann',
  'Nimzo-Indian Defense': 'Defensa Nimzoindia',
  "Queen's Pawn Game": 'Apertura de Peón de Dama',
  "Queen's Indian Defense": 'Defensa India de Dama',
  'Semi-Slav Defense': 'Defensa Semieslava',
  'Slav Defense': 'Defensa Eslava',
  'Dutch Defense': 'Defensa Holandesa',
  'Benoni Defense': 'Defensa Benoni',
  'Grünfeld Defense': 'Defensa Grünfeld',
  'Neo-Grünfeld Defense': 'Defensa Neo-Grünfeld',
  'Alekhine Defense': 'Defensa Alekhine',
  'Indian Defense': 'Defensa India',
  'Old Indian Defense': 'Defensa India Antigua',
  'Bogo-Indian Defense': 'Defensa Bogoindia',
  'Scotch Game': 'Apertura Escocesa',
  "Petrov's Defense": 'Defensa Petrov',
  'Four Knights Game': 'Apertura de los Cuatro Caballos',
  'Three Knights Opening': 'Apertura de los Tres Caballos',
  'Scandinavian Defense': 'Defensa Escandinava',
  'Philidor Defense': 'Defensa Philidor',
  'Nimzowitsch Defense': 'Defensa Nimzowitsch',
  'Réti Opening': 'Apertura Réti',
  'Zukertort Opening': 'Apertura Zukertort',
  "Bishop's Opening": 'Apertura de Alfil',
  'Vienna Game': 'Apertura Vienesa',
  'Vienna Gambit': 'Gambito Vienés',
  'Modern Defense': 'Defensa Moderna',
  'Pirc Defense': 'Defensa Pirc',
  'Tarrasch Defense': 'Defensa Tarrasch',
  "King's Pawn Game": 'Apertura de Peón de Rey',
  'Catalan Opening': 'Apertura Catalana',
  'Bird Opening': 'Apertura Bird',
  'Polish Opening': 'Apertura Polaca',
  'Hungarian Opening': 'Apertura Húngara',
  'Grob Opening': 'Apertura Grob',
  'Center Game': 'Apertura del Centro',
  'Ponziani Opening': 'Apertura Ponziani',
  'Portuguese Opening': 'Apertura Portuguesa',
  'London System': 'Sistema Londres',
  'Colle System': 'Sistema Colle',
  'Rapport-Jobava System': 'Sistema Rapport-Jobava',
  'Trompowsky Attack': 'Ataque Trompowsky',
  'Torre Attack': 'Ataque Torre',
  'Richter-Veresov Attack': 'Ataque Richter-Veresov',
  'Nimzo-Larsen Attack': 'Ataque Nimzo-Larsen',
  'Blackmar-Diemer Gambit': 'Gambito Blackmar-Diemer',
  'Blackmar-Diemer Gambit Accepted': 'Gambito Blackmar-Diemer Aceptado',
  'Blackmar-Diemer Gambit Declined': 'Gambito Blackmar-Diemer Rehusado',
  'Benko Gambit': 'Gambito Benko',
  'Benko Gambit Accepted': 'Gambito Benko Aceptado',
  'Benko Gambit Declined': 'Gambito Benko Rehusado',
  'Danish Gambit': 'Gambito Danés',
  'Danish Gambit Accepted': 'Gambito Danés Aceptado',
  'Danish Gambit Declined': 'Gambito Danés Rehusado',
  'Latvian Gambit': 'Gambito Letón',
  'Latvian Gambit Accepted': 'Gambito Letón Aceptado',
  'Englund Gambit': 'Gambito Englund',
  'Englund Gambit Declined': 'Gambito Englund Rehusado',
  'Elephant Gambit': 'Gambito Elefante',
  'Blumenfeld Countergambit': 'Contragambito Blumenfeld',
  'Pterodactyl Defense': 'Defensa Pterodáctilo',
  'Owen Defense': 'Defensa Owen',
  'English Defense': 'Defensa Inglesa',
  'Rat Defense': 'Defensa Rata',
  'Lion Defense': 'Defensa León',
  'Hippopotamus Defense': 'Defensa Hipopótamo',
  'Kangaroo Defense': 'Defensa Canguro',
  'Mexican Defense': 'Defensa Mexicana',
  'Polish Defense': 'Defensa Polaca',
  'Czech Defense': 'Defensa Checa',
  'St. George Defense': 'Defensa San Jorge',
};

/** "Sicilian Defense: Najdorf Variation" → "Defensa Siciliana: Najdorf Variation". */
export function openingLabel(name: string): string {
  const match = /^([^:,]+)(.*)$/.exec(name);
  const family = match?.[1]?.trim() ?? name;
  const translated = FAMILY_NAMES[family];
  return translated === undefined ? name : `${translated}${match?.[2] ?? ''}`;
}

/** Palabras frecuentes en los nombres de variantes y cómo se dicen en español, para poder buscarlas así. */
const WORD_ALIASES: Readonly<Record<string, string>> = {
  variation: 'variante',
  attack: 'ataque',
  gambit: 'gambito',
  countergambit: 'contragambito',
  defense: 'defensa',
  opening: 'apertura',
  game: 'partida apertura',
  system: 'sistema',
  line: 'linea',
  main: 'principal',
  accepted: 'aceptado',
  declined: 'rehusado',
  advance: 'avance',
  exchange: 'cambio',
  classical: 'clasica clasico',
  modern: 'moderna moderno',
  closed: 'cerrada cerrado',
  open: 'abierta abierto',
  old: 'antigua antiguo',
  accelerated: 'acelerado acelerada',
  symmetrical: 'simetrica simetrico',
  dragon: 'dragon',
  knight: 'caballo',
  knights: 'caballos',
  bishop: 'alfil',
  queen: 'dama',
  king: 'rey',
  pawn: 'peon',
  rook: 'torre',
  fianchetto: 'fianchetto',
  center: 'centro',
  counterattack: 'contraataque',
};

/** Las equivalencias en español de las palabras del nombre que las tengan. */
export function searchAliasesOf(name: string): string {
  const words = searchableText(name).split(/[^a-z]+/);
  return words.map((word) => WORD_ALIASES[word.replace(/s$/, '')] ?? WORD_ALIASES[word] ?? '').filter(Boolean).join(' ');
}

/** Texto comparable al buscar: sin tildes, sin apóstrofos y en minúsculas ("Réti" y "reti" coinciden). */
export function searchableText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase();
}

/** Coincide si cada palabra buscada aparece en el texto, en cualquier orden. */
export function matchesSearch(searchable: string, query: string): boolean {
  const words = searchableText(query).split(/\s+/).filter(Boolean);
  return words.every((word) => searchable.includes(word));
}
