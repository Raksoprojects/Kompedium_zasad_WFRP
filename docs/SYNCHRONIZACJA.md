# Synchronizacja między urządzeniami – krok po kroku

Instrukcja jest dla mistrza gry i dotyczy czterech programów: Kompendium, Generatora BN, Skarbca Imperium (Cennik) i Karty Postaci. Wszystkie korzystają z tego samego hasła i tego samego tokenu, ale każdy synchronizuje tylko własne dane: Generator z Generatorem, Kompendium z Kompendium.

**Gracze** nie dostają hasła ani tokenu. W Karcie Postaci łączą swoje urządzenia własnym kodem; instrukcja jest w programie pod znakiem „?” w oknie „Postacie”. Kody wymagają serwera, który trzeba raz uruchomić; do tego czasu gracze ich nie widzą. Uruchomienie serwera oraz tworzenie i używanie kodu opisuje [serwer/README.md](https://github.com/Raksoprojects/Program_postac_GUI/blob/master/serwer/README.md).

| Program | Adres | Gdzie jest synchronizacja | Co się przenosi |
|---|---|---|---|
| Kompendium | <https://raksoprojects.github.io/Kompedium_zasad_WFRP/> | Ustawienia | notatki, ulubione, wybrane warianty zasad, kontekst sesji |
| Generator BN | <https://raksoprojects.github.io/Generator_NPC/> | przycisk „☁ Synchronizacja” u góry | zapisani BN, grupy, zapisane skarby, wariant zasad |
| Skarbiec Imperium | <https://raksoprojects.github.io/Cennik_Warhammer_4ed/> | zakładka „Synchronizacja” (ostatnia) | moi kupcy, Edycja cen, osady i sytuacje MG |
| Karta Postaci | <https://raksoprojects.github.io/Program_postac_GUI/> | przycisk „Postacie ☁” u góry, część „Mistrz gry” | wszystkie postacie z listy, ustawienia programu |

Potrzebujesz dwóch rzeczy:

- **Hasło** – to samo, którym odblokowujesz pełny tekst książek w Kompendium. Na komputerze z projektem jest ono zapisane w pliku `.env.local` w folderze Kompendium, w wierszu `KOMPENDIUM_PASS=`. Wpisujesz to, co stoi po znaku `=`.
- **Token GitHub** – generujesz go raz (część 1) i wklejasz na każdym urządzeniu.

## Część 1. Wygeneruj token (raz, na komputerze)

1. Zaloguj się na GitHub na konto `Raksoprojects`.
2. Otwórz <https://github.com/settings/personal-access-tokens/new>. Ta sama strona jest w menu: zdjęcie profilowe → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
3. W polu **Token name** wpisz na przykład `Synchronizacja WFRP`.
4. W polu **Resource owner** zostaw `Raksoprojects`.
5. W polu **Expiration** wybierz datę ważności. Po tej dacie synchronizacja się zatrzyma i trzeba będzie wygenerować nowy token, więc wygodny jest rok.
6. W części **Repository access** zaznacz **Only select repositories** i wybierz z listy `Kompedium_zasad_WFRP`. Wystarczy to jedno repozytorium, także dla pozostałych programów.
7. W części **Permissions** znajdź uprawnienia repozytorium (**Repositories**), dodaj **Contents** i ustaw dla niego **Read and write**. Uprawnienie **Metadata: Read-only** doda się samo. Innych nie dodawaj.
8. Kliknij **Generate token**.
9. Skopiuj token. Zaczyna się od `github_pat_`. GitHub pokazuje go tylko raz, więc zapisz go w menedżerze haseł.

Token traktuj jak hasło: nie wklejaj go do plików projektu ani do wiadomości i nie dawaj go graczom. Pozwala zmieniać całe repozytorium Kompendium.

## Część 2. Połącz komputer

1. Otwórz program, który chcesz synchronizować, pod adresem z tabeli.
2. Otwórz w nim synchronizację (miejsce podaje tabela).
3. Wpisz **hasło** i kliknij **Zapamiętaj**. W Kompendium wpisz hasło w części „Pełny tekst książek i synchronizacja”, zostaw zaznaczone „Zapamiętaj na tym urządzeniu” i kliknij **Odblokuj**.
4. Wklej **token** w pole `github_pat_…` i kliknij **Połącz**. Właściciela, repozytorium i gałęzi nie zmieniaj – są już wpisane.
5. Poczekaj na komunikat „Zsynchronizowano o …”. Przy pierwszym połączeniu program sam utworzy na GitHubie gałąź `userdata` na zaszyfrowane dane.

## Część 3. Połącz telefon

1. Przenieś token na telefon, najlepiej przez menedżer haseł.
2. Otwórz na telefonie **ten sam adres** programu.
3. Powtórz kroki 2–5 z części 2: to samo hasło i ten sam token.
4. Po komunikacie „Zsynchronizowano” dane z komputera są już na telefonie.

## Część 4. Pozostałe programy

W tej samej przeglądarce na tym samym urządzeniu nie wpisujesz niczego drugi raz. Otwórz kolejny program raz na każdym urządzeniu – sam znajdzie hasło i token.

Wyjątek: na iPhonie i iPadzie program dodany do ekranu głównego ma własną pamięć, oddzielną od Safari i od pozostałych programów. Hasło i token trzeba wtedy wpisać w każdej ikonie osobno.

## Część 5. Sprawdź, czy działa

1. Na komputerze zapisz coś małego, na przykład jednego BN w Generatorze.
2. Poczekaj około 10 sekund. Zmiany wysyłają się same po 5 sekundach.
3. Otwórz ten program na telefonie albo wróć do niego. BN powinien być na liście.
4. Usuń go na telefonie i sprawdź na komputerze, czy zniknął.

## Jak to działa na co dzień

- Zmiany wysyłają się same po kilku sekundach. Pobierają się przy otwarciu programu, po powrocie do niego i po odzyskaniu internetu. Przycisk **Synchronizuj teraz** robi to od razu.
- Bez internetu program działa normalnie, a zmiany czekają na urządzeniu.
- Każdy BN, kupiec i każda postać synchronizują się osobno. Jeżeli zmienisz tę samą rzecz na dwóch urządzeniach, zostaje zmiana późniejsza.
- Nie edytuj tej samej postaci na dwóch urządzeniach naraz: zostanie tylko jedna wersja.
- Usunięcie na jednym urządzeniu usuwa także na pozostałych.

## Pytanie przy pierwszym połączeniu

Jeżeli ta sama pozycja jest na urządzeniu i w chmurze, ale w różnych wersjach, program nie zgaduje, która jest nowsza. Pokazuje listę różnic i pyta:

- **Wersja z chmury** – zostają dane z pierwszego połączonego urządzenia.
- **Wersja z tego urządzenia** – dane stąd zastąpią te w chmurze.

Rzeczy, które są tylko w jednym miejscu, zawsze się dołączają i nic z nich nie ginie. Kompendium nie zadaje tego pytania.

## Komunikaty o błędach

| Komunikat | Co zrobić |
|---|---|
| „brak odpowiedzi GitHuba” albo „Failed to fetch” | Sprawdź internet i blokadę reklam. Zamknij wszystkie karty z programem i otwórz go ponownie, żeby wczytała się najnowsza wersja. |
| „Złe hasło” | Sprawdź wielkość liter i spacje. Hasło jest to samo co w Kompendium. |
| „token jest nieprawidłowy albo wygasł” | Wygeneruj nowy token (część 1) i wklej go na każdym urządzeniu. |
| „token nie ma prawa zapisu” | W ustawieniach tokenu na GitHubie ustaw Contents: **Read and write**. |
| „brak repozytorium albo token nie ma do niego dostępu” | W tokenie wybierz repozytorium `Kompedium_zasad_WFRP` i sprawdź w programie pola Właściciel oraz Repozytorium. |
| „nie da się odszyfrować zapisu” | Na drugim urządzeniu użyto innego hasła. |
| „Brak internetu” | Nic nie rób. Zmiany wyślą się same po powrocie sieci. |

## Bezpieczeństwo

- Hasło nie jest nigdzie zapisywane ani wysyłane. Przeglądarka przechowuje tylko wyliczony z niego klucz, którego nie da się odczytać.
- Repozytorium jest publiczne, więc pliki w gałęzi `userdata` każdy może pobrać, ale są zaszyfrowane (AES-256). Ich ochrona zależy od siły hasła. Jeżeli wolisz, załóż prywatne repozytorium z dowolnym plikiem, daj tokenowi dostęp do niego i wpisz jego nazwę w polu Repozytorium na każdym urządzeniu.
- **Zgubiony telefon:** wejdź na <https://github.com/settings/personal-access-tokens>, otwórz token i usuń go (**Delete** albo **Revoke**). Potem wygeneruj nowy dla pozostałych urządzeń.
- **Odłącz to urządzenie** usuwa hasło i token z tego urządzenia we wszystkich programach. Zapisane na nim dane zostają.
