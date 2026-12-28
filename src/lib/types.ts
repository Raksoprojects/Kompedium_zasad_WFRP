export type TierId = "pomoce" | "rdzen-mod" | "rdzen" | "oficjalne" | "nowsze" | "starsze" | "fan" | "przygoda" | "homebrew" | "kampania";

export interface Tier {
  rank: number;
  label: string;
  canon: boolean;
}

export interface Source {
  id: string;
  title: string;
  short: string;
  edition: string;
  tier: TierId;
  lang: "pl" | "en";
  file: string;
  kind?: string;
  note?: string;
  /** Kampania lub przygoda, do której należy źródło (znacznik treści z przygód). */
  campaign?: string;
  original?: { file: string };
}

export interface Category {
  id: string;
  label: string;
  icon: string;
  quick: boolean;
  group: string;
  desc: string;
}

export interface Place {
  id: string;
  name: string;
  type: string;
  parent?: string;
  aliases?: string[];
}

export interface Group {
  id: string;
  name: string;
  type: string;
  parent?: string;
  places?: string[];
  ref?: Ref;
}

export interface Ref {
  src: string;
  page: number;
  pageEnd?: number;
  from?: string;
  to?: string;
}

export interface Conflict {
  /** Wpisy, z którymi ten jest sprzeczny. */
  with: string[];
  note: string;
}

export interface Entry {
  id: string;
  title: string;
  category: string;
  tags?: string[];
  places?: string[];
  groups?: string[];
  summary: string;
  refs?: Ref[];
  see?: string[];
  /** Wspólny temat wariantów tej samej zasady z różnych źródeł. */
  topic?: string;
  status?: "opcjonalne" | "dom" | "do-sprawdzenia";
  conflict?: Conflict;
  /** Forma wpisu (talent, zaklęcie, profesja…); brak = zasada. */
  kind?: string;
  /** Treść z przygody zdradzająca fabułę – domyślnie zwinięta. */
  spoiler?: boolean;
  /** Krótkie dane w formie tabeli (np. Maks., Testy, PZ, Zasięg). */
  facts?: Record<string, string>;
}

export interface Facet {
  id: string;
  label: string;
  icon: string;
}

export interface Taxonomy {
  facets: Facet[];
  kinds: Record<string, string>;
  /** tag -> id fasety */
  tagFacet: Record<string, string>;
  /** Tagi fasety „sytuacja” w kolejności ze słownika. */
  situations: string[];
  /** Drugi zapis tagu -> tag właściwy (stare odnośniki). */
  aliases: Record<string, string>;
}

/** Podgrupa kategorii w menu; warunki łączą się przez „i”, wartości w warunku przez „lub”. */
export interface Subgroup {
  id: string;
  label: string;
  kinds?: string[];
  tags?: string[];
  /** Nazwa faktu wpisu i wzorzec jego wartości. */
  fact?: string;
  match?: string;
  /** Podgrupa „Pozostałe” (dopisywana przez build): wpisy spoza innych podgrup kategorii. */
  ids?: string[];
  children?: Subgroup[];
}

export interface CryptoMeta {
  salt: string;
  iterations: number;
  check: string;
  files: Record<string, string>;
}

/** Pozycja do przejrzenia przez użytkownika: decyzja podjęta przy konwersji. */
export interface ReviewItem {
  id: string;
  text: string;
  refs: string[];
  /** Odpowiedź znaleziona w źródłach 4 ed. albo we wcześniejszych decyzjach. */
  answer?: string;
  /** Odpowiedź rozstrzyga sprawę; bez tego jest tylko podpowiedzią. */
  settled?: boolean;
}

export interface ReviewGroup {
  title: string;
  items: ReviewItem[];
}

export interface DataIndex {
  builtAt: string;
  tiers: Record<TierId, Tier>;
  sources: Source[];
  categories: Category[];
  places: Place[];
  groups: Group[];
  entries: Entry[];
  topics: Record<string, string[]>;
  taxonomy: Taxonomy;
  /** Id kategorii -> podgrupy. */
  subgroups: Record<string, Subgroup[]>;
  review: ReviewGroup[];
  crypto: CryptoMeta | null;
}

export interface OriginalPart {
  src: string;
  page: number;
  pageEnd?: number;
  text: string;
}

export interface FullTextSection {
  title: string;
  page: number;
  pageEnd: number;
  text: string;
}
