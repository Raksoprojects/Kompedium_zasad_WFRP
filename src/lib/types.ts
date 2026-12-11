export type TierId = "pomoce" | "rdzen-mod" | "rdzen" | "oficjalne" | "fan" | "przygoda" | "homebrew";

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
}

export interface CryptoMeta {
  salt: string;
  iterations: number;
  check: string;
  files: Record<string, string>;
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
