# Plan SEO malowaniebielsko.pl — stan 10.12.2026

## Gdzie jesteśmy (dane)

- Search Console, ostatnie 90 dni: 430 wyświetleń, 5 kliknięć. Mapa witryny: 51 adresów, poprawna.
- Najmocniejsza strona to **/cennik/** (średnia pozycja ~10). Blog ściąga zapytania poradnikowe (wilgoć/grzyb ~6, Q1–Q4 ~12, gładzie gipsowe czy polimerowe ~10).
- „malowanie bielsko” (210 wyszukiwań/mies.): jesteśmy na ~6. miejscu. Wyżej są OLX, bikstyl.pl, oto-mistrz.pl i oferteo.pl (katalogi), a do tego pakiet Map Google.
- W Mapach („malarz bielsko-biała”) w pierwszej 20 nie widać naszej wizytówki. Konkurenci są słabi: najlepsi wykonawcy mają 3–24 opinii.
- Audyt AI (GEO): 75/100; zaufanie C. Brakowało llms.txt, dat aktualizacji, schematu WebSite i RSS.

### Słowa kluczowe (Polska, wyszukiwania miesięcznie, trudność 0–5 = łatwe)

| Fraza | Wolumen | Gdzie celujemy |
|---|---|---|
| malowanie natryskowe | 1900 | blog: natryskowe czy wałkiem + usługa malowanie |
| malowanie mieszkania | 1600 | usługa malowanie / cennik |
| malowanie sufitu | 1300 | nowy poradnik (do napisania) |
| malowanie ścian cena za m2 | 1300 | **cennik** |
| cena malowania za m2 | 880 | **cennik** |
| szpachlowanie ścian cena | 720 | cennik + usługa gładzie |
| gładź cena za m2 | 590 | cennik + blog „ile kosztują gładzie” |
| malowanie mieszkania cena | 480 | cennik |
| malowanie bielsko | 210 | strona główna |
| remonty bielsko-biała | 140 | (poza ofertą: nie celujemy) |
| wykończenia wnętrz bielsko-biała | 90 | usługa prace wykończeniowe |

Frazy lokalne („malarz bielsko”, „gładzie bielsko”) mają po ok. 10 wyszukiwań. **Lokalnie wygrywa się Mapami, nie treścią.**

## Zrobione teraz (w kodzie)

1. Cennik ma nowy tytuł i H1 pod „cena za m²” oraz odpowiedź w pierwszym zdaniu. Doszła tabela przykładów (pokój 20 m², mieszkanie 50 i 70 m², dom 120 m²) i 3 pytania z „Podobnych pytań” Google, a także schemat WebPage z datą i okruszki.
2. Usługi:
   - H1 z miastem („… w Bielsku-Białej”);
   - tytuły z ceną dla malowania, gładzi i sufitów G-K;
   - data aktualizacji widoczna i w schemacie.
3. Strona główna: schemat WebSite, link do RSS, krótszy tytuł.
4. Nowe pliki:
   - /llms.txt (skrót strony z cenami dla ChatGPT i innych);
   - /feed.xml (RSS bloga);
   - daty lastmod w mapie witryny;
   - nagłówki bezpieczeństwa (`dist/_headers`);
   - klucz IndexNow dla Binga.

## Do zrobienia przez Ciebie

1. **Wizytówka Google (najważniejsze):**
   - kategoria główna „Malarz”, dodatkowe „Wykonawca ścian z płyt gipsowo-kartonowych” i „Usługi remontowo-budowlane”;
   - 10+ zdjęć realizacji;
   - po każdym zleceniu prośba o opinię z linkiem;
   - cel: 25+ opinii do wiosny 2027, co da więcej niż ma najlepszy konkurent.
2. Sprawdź, czy w Mapach „Malowanie Bielsko” z kategorią „Firma budowlana” to Twoja wizytówka. Jeśli nie, to inna firma o tej samej nazwie, i warto wyróżnić się w nazwie (bez upychania słów kluczowych).
3. Search Console: „Poproś o zindeksowanie” dla /cennik/ i /uslugi/malowanie/.
4. Bing Webmaster Tools: dodaj stronę (import z Search Console, 2 kliknięcia).
5. Katalogi z linkiem: Oferteo, oto-mistrz, Panorama Firm, pkt.pl, Fixly, Facebook. To one są w top10 na „malowanie bielsko”, więc profil tam to dodatkowe wejście z wyników.

## Długoterminowo (2027)

- 1–2 poradniki miesięcznie. Najpierw „malowanie sufitu” (1300), potem „ile kosztuje malowanie pokoju”, „malowanie klatki schodowej cena” i „sufit po zalaniu”.
- Prawdziwe realizacje z miejscowością (zdjęcia przed i po, metraż, czas, cena „od”). To najlepszy sygnał zaufania i treść dla stron lokalnych.
- Linki lokalne: współpraca ze sklepami z farbami, deweloperami i projektantami wnętrz w Bielsku-Białej, lokalne portale i sponsoring.
- Co miesiąc raport z Search Console: frazy na pozycjach 5–20 to kandydaci do dopisania treści.

Cele na koniec 2027:
- top 3 w Mapach na „malarz / malowanie Bielsko-Biała”;
- top 3 w wynikach na „malowanie bielsko”;
- top 10 na „cena malowania za m2” i „gładź cena za m2”.
