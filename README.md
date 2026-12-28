# Kompendium WFRP

Kompendium zasad i wiedzy do Warhammer Fantasy Roleplay 4 ed. – aplikacja webowa (PWA) działająca na komputerze i telefonie, także offline.

- Menu boczne z podgrupami (np. Magia › Magia tajemna › Ogień), szerokość zmieniana przeciąganiem krawędzi; rozmiar tekstu A−/A+; osobny układ na komputer i telefon.
- Filtry list: słowa kluczowe, wiele tagów naraz (wszystkie albo dowolny), rodzaj wpisu, źródło; wybór zapisany w adresie.
- Szybkie zasady (walka, ruch i pościg, urazy i leczenie, choroby, zakupy…), wyszukiwanie (Ctrl+K), tagi, miejsca i grupy.
- Kontekst sesji: wybierz miejsce i sytuację, a aplikacja pokaże zasady, które mogą mieć zastosowanie.
- Warianty i konflikty: ta sama zasada z kilku źródeł obok siebie; polityka dla wszystkich naraz i wybór per temat.
- Każdy wpis to mój skrót z podaniem źródła i strony; oryginalny tekst rozwija się po kliknięciu (po odblokowaniu hasłem).

## Hierarchia źródeł

1. Zasady domowe [dom]
2. `Sources/4ed/Pomoce` (np. Kompendium MG)
3. Pod Bronią, Wiatry Magii
4. Podręcznik główny
5. Inne oficjalne (PDF-y w głównym folderze `Sources/4ed`, ich polskie tłumaczenia z `Przetłumaczone_dodatki`)
6. 5 edycja – pod całą 4 ed., nad starszymi edycjami; nigdy nie zastępuje wariantu z 4 ed.
7. Starsze edycje (`Sources/2ed`, `Sources/1ed`) – tylko to, czego nie ma w 4 ed.; wiedza o świecie stoi obok 4 ed. (edycja i strona przy źródle), mechanika przeliczona na 4 ed. ma w aplikacji osobną zakładkę
8. Fanowskie (podfoldery), przygody

Sprzeczności materiałów fanowskich z kanonem są oznaczane w aplikacji i zbierane w [KONFLIKTY.md](KONFLIKTY.md).
Decyzje przyjęte przy konwersji starszych edycji są w [DO-PRZEJRZENIA.md](DO-PRZEJRZENIA.md) (źródło: `data/review.json`) i w tymczasowej zakładce aplikacji.

## Prawa autorskie i bezpieczeństwo

- `Sources/` (PDF-y, cache tekstu) jest w `.gitignore` i nigdy nie trafia do repozytorium.
- Dosłowne cytaty fragmentów, na których opiera się wpis, są jawne (`public/data/quotes/<kategoria>.json`) – za zgodą autorów.
- Pełny tekst całych podręczników (wyszukiwanie pełnotekstowe) trafia do `public/data/orig/` **wyłącznie zaszyfrowany** (AES-GCM 256, klucz z hasła przez PBKDF2-SHA256). Bez hasła to szum.
- Hasło jest w `.env.local` (gitignored). Na urządzeniu wpisujesz je raz; przeglądarka trzyma tylko nieeksportowalny klucz w IndexedDB.
- Ekstrakcja usuwa znaki wodne sklepu z danymi kupującego.

## Uruchomienie

Wymagane: Node 20+ i Python 3.8+ z `pypdfium2` (w tym środowisku: `..\Generator_NPC\.venv\Scripts\`).

```bash
npm install
npm run dev          # http://localhost:5173/Kompedium_zasad_WFRP/
npm test             # testy logiki i szyfrowania
npm run build        # svelte-check + build produkcyjny do dist/
```

## Aktualizacja danych

```bash
python -I tools/extract.py 4ed      # PDF -> Sources/_cache/raw/*.json (tylko nowe/zmienione pliki)
npm run data                        # walidacja data/*.json, szyfrowanie oryginałów, index.json, KONFLIKTY.md
npm run data -- --check             # sama walidacja
```

Pierwsze `npm run data` wymaga pliku `.env.local`:

```
KOMPENDIUM_PASS=twoje-dlugie-haslo
```

Zmiana hasła = usuń `data/crypto.json`, zmień `.env.local`, uruchom `npm run data` i odblokuj aplikację na urządzeniach nowym hasłem.

### Struktura danych

| Plik | Zawartość |
|---|---|
| `data/sources.json` | rejestr źródeł: id, plik, poziom (tier), język, tłumaczenie |
| `data/categories.json` | kategorie i szybkie zasady |
| `data/subgroups.json` | podgrupy kategorii w menu (warunki: forma, tagi, fakt); wpisy spoza podgrup trafiają do „Pozostałe” |
| `data/tags.json` | słownik tagów wg grup, `aliases` (drugi zapis tagu) i `derived` (tagi dopisywane przez build, np. z Tradycji zaklęcia) |
| `data/places.json`, `data/groups.json` | hierarchia miejsc oraz grupy/kulty |
| `data/entries/*.json` | wpisy: skrót (markdown), tagi, miejsca, grupy, `refs` (źródło, strona, znaczniki `from`/`to` do wycięcia oryginału), `topic` (warianty), `conflict` |

## Synchronizacja PC ⇄ telefon

Instrukcja krok po kroku, wspólna dla Kompendium, Generatora BN, Skarbca Imperium i Karty Postaci: [docs/SYNCHRONIZACJA.md](docs/SYNCHRONIZACJA.md).

Ustawienia → Synchronizacja. Potrzebny token GitHub (fine-grained, tylko to repo, **Contents: Read and write**). Stan (wybory wariantów, notatki, ulubione, kontekst) zapisuje się zaszyfrowany w gałęzi `userdata`, scalany per pole (nowsza zmiana wygrywa). Pozostałe programy zapisują w tej samej gałęzi własne pliki i mają w `synchronizacja.ts` kopię soli i próbki z `data/crypto.json` – po zmianie hasła trzeba je tam zaktualizować.

## Publikacja

Push na `main` uruchamia GitHub Actions (`.github/workflows/deploy.yml`) i publikuje `dist/` na GitHub Pages. W ustawieniach repo: Pages → Source: GitHub Actions.
