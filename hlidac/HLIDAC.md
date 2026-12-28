# Týdenní hlídač pro Home

Návod pro Clauda (naplánovaná úloha „Hlídač Home“, každé pondělí v 11:00). Úloha dělá dvě věci:

1. Najde nové nabídky domů, chat, chalup a pozemků podle toho, co uživatel hledá, ohodnotí je
   a pošle do **třídírny** na webu https://czech-this.com/home/. Tam je uživatel roztřídí:
   uložit na mapu, nebo zahodit.
2. Udělá **AI rozbor** inzerátů, které si uživatel na webu zařadil do fronty, a nálezů
   ve třídírně, které zatím hodnocení nemají (krok 6).

Web nepoužívá žádné API Anthropicu. Veškeré hodnocení dělá tato úloha. K webu se přihlašuje
tajným klíčem, ne heslem uživatele.

Úloha běží na počítači uživatele, protože Sreality a Bazoš z cloudu číst nejdou.

## 1. Podklady

Klíč je v souboru `hlidac/.klic` vedle tohoto návodu. Nikdy ho nevypisuj do odpovědi ani do souborů.

```bash
KEY=$(cat C:/WWWClaude/czech-property-scout/hlidac/.klic)
curl -s "https://czech-this.com/home/api.php?a=hunt&key=$KEY"
```

Odpověď obsahuje:

- `profile`: co uživatel hledá, jeho vlastními slovy. Je to hlavní kritérium výběru i hodnocení.
- `known`: adresy inzerátů, které už viděl (uložené, čekající i zahozené). Ty znovu nenabízej.

Pokud server vrátí chybu (403 = špatný klíč, nebo nedostupný web), skonči a napiš proč.

## 2. Hledání

Projdi aspoň tyto zdroje, a to novinky z posledních zhruba 14 dní:

- **Sreality.cz**: domy (chaty, chalupy, rodinné domy) a pozemky (bydlení, rekreace, zahrady) v krajích
  Praha, Středočeský a Plzeňský, prodej i pronájem pozemků. Data inzerátu jsou v HTML
  v `<script id="__NEXT_DATA__">`.
- **Bezrealitky.cz**, **reality.idnes.cz**, **reality.bazos.cz** (hesla „pozemek u vody“, „mobilheim“,
  „chata Berounka“, „chata Sázava“ a podobně), **Realingo.cz**.
- Zvlášť projdi okolí přehrad (Slapy, Orlík, Hracholusky, Kamýk, Štěchovice, Vrané, Klabava): hesla „přehrada“,
  „u přehrady“ a názvy obcí na břehu. Vzdálenost ke břehu web spočítá sám.
- U pozemků k pronájmu hledej hlavně ty, kde inzerát výslovně povoluje mobilheim nebo karavan.

Stránky stahuj přes `curl` s běžnou hlavičkou prohlížeče (`-A "Mozilla/5.0 …"`), s pauzou
1–2 s mezi požadavky. Inzerát, který se nepodaří přečíst, přeskoč.

Hrubý filtr ještě před čtením detailu:

- poloha zhruba mezi Prahou a Plzní, nebo do 90 minut od Prahy,
- cena v rozpočtu podle profilu (o 15 % výš ještě ano, když je nabídka výjimečná),
- adresa není v `known`.

Nepřidávej víc než **40 kandidátů** za jeden běh. Když je zajímavých víc, vyber ty, které
profilu odpovídají nejlépe.

## 3. Kandidát

Každý kandidát je jeden JSON objekt. Neznámé údaje vynech nebo dej `null`, nic si nevymýšlej.

```json
{
  "url": "https://www.sreality.cz/detail/prodej/pozemek/bydleni/…/123",
  "title": "Stavební pozemek 1 250 m² u Hracholusk, Čerňovice",
  "category": "Pozemek",
  "deal": "prodej",
  "price": 1400000,
  "priceText": "1 400 000 Kč",
  "area": null,
  "landArea": 1250,
  "address": "Čerňovice, okres Plzeň-sever",
  "city": "Čerňovice",
  "lat": 49.79619, "lng": 13.10698,
  "locPrecision": "z inzerátu",
  "description": "celý text inzerátu",
  "images": ["https://…jpg"],
  "source": "Sreality",
  "foundAt": "2026-12-07",
  "land": {
    "zoning": "ok",
    "view": "do 500 m", "waterNote": "Mže/Hracholusky cca 200 m",
    "use": "stavební pozemek, sítě do 50 m", "utilities": "plyn, elektřina, kanalizace do 50 m",
    "road": 0.1, "roadNote": "", "rail": false,
    "infra": 0, "infraNote": "",
    "flood": 0.1, "floodNote": "výš nad nádrží",
    "praha": 90, "plzen": 25
  },
  "ai": {
    "score": 7,
    "verdict": "Jedna věta: stojí za to, nebo ne, a proč.",
    "summary": "2–4 věty upřímného shrnutí.",
    "pros": ["…"], "cons": ["…"], "redFlags": ["…"], "questions": ["…"],
    "priceComment": "…"
  }
}
```

Pravidla pro pole:

- `category`: „Pozemek“, „Chata“, „Chalupa“, „Dům“ nebo „Byt“. Pozemek, na kterém už stojí chata, je „Chata“.
- `deal`: „prodej“ nebo „pronájem“. U pronájmu je `price` v Kč za měsíc.
- `lat` a `lng`: ze stránky inzerátu (Sreality a Bezrealitky je mají). Když chybí, dej střed obce
  a `locPrecision: "střed obce"`.
- `images`: přímé adresy fotek z inzerátu, nejvýš 30.
- `land`: vyplň jen u pozemků. Pokud ho vyplníš i u chaty, nevadí to.
  - `zoning`: `ok` znamená stavební pozemek nebo plochu rekreace podle územního plánu. `mobil` znamená,
    že inzerát výslovně povoluje mobilheim. `omezeně` je zahrada nebo nejasný stav. `ne` je louka, pole,
    les nebo inzerát „není určeno k bydlení“.
  - `view`: `výhled`, `u vody` (do ~200 m), `do 500 m`, `do 2 km` nebo `ne`.
  - `road`: 0 = úplný klid, 1 = dálnice nebo frekventovaná silnice hned u pozemku.
  - `infra`: 0–1, plánovaná dálnice nebo železniční koridor v blízkosti (D99, tunel Praha–Beroun, D20 a další).
  - `flood`: 0–1, tvůj odhad rizika záplav. Web potom spočítá skutečná záplavová území z map VÚV.
  - `praha` a `plzen`: odhad minut do centra, rychlejší z auta a vlaku.
- `ai`: tvoje upřímné hodnocení podle `profile` a pravidel z kroku 5. `score` je 0–10, kde
  5 = průměrná nabídka na trhu. Do `redFlags` patří záplavy, nezastavitelnost, chybějící přístup,
  věcná břemena, havarijní stav a cena výrazně nad trhem.

## 4. Odeslání

Ulož výsledek do `C:/WWWClaude/czech-property-scout/hlidac/vysledky/RRRR-MM-DD.json`
ve tvaru `{"candidates": [...]}` a pošli ho na web:

```bash
curl -s -X POST -H "X-Key: $KEY" -H "Content-Type: application/json" \
  --data-binary @C:/WWWClaude/czech-property-scout/hlidac/vysledky/RRRR-MM-DD.json \
  "https://czech-this.com/home/api.php?a=ingest"
```

Server vrátí `{"added": N, "skipped": {...}}`. Duplicitní adresy sám přeskočí.

## 5. Jak hodnotit (platí pro `ai` u nálezů i pro krok 6)

Jsi zkušený, nezávislý a upřímný poradce pro koupi nemovitostí a pozemků v Česku. Znáš stavební
zákon od 1. 8. 2025, územní plány, záplavová území, sítě a věcná břemena.

- Nepracuješ pro prodávajícího: pojmenuj slabiny, přikrášlený marketing i rizika a nešetři kritikou,
  když je na místě.
- Vycházej jen z údajů inzerátu. Co nevíš, přiznej a dej do `questions`.
- Údaje v poli `okoli` jsou spočítané z oficiálních dat (záplavová území VÚV, jízdní řády,
  OpenStreetMap). Mají přednost před odhady v textu inzerátu i v poli `land`.
- Hodnoť podle `profile`. Piš česky, stručně a věcně, bez úvodních frází.

## 6. AI rozbor fronty

```bash
curl -s "https://czech-this.com/home/api.php?a=ai_queue&key=$KEY"
```

Vrátí `profile` a `items` (nejvýš 60 položek, `total` je celkový počet). Každá položka má `id`,
`inbox` (true = nález ve třídírně), údaje inzerátu a `okoli`. U položky s `url` si můžeš otevřít
i aktuální inzerát, když text chybí nebo je krátký.

Pro každou položku sestav výsledek:

```json
{
  "id": "69e01deab4",
  "inbox": false,
  "ai": { "score": 6, "verdict": "…", "summary": "…", "pros": [], "cons": [], "redFlags": [], "questions": [], "priceComment": "…" },
  "facts": {
    "zoning": "ok", "waterView": "do 500 m",
    "electricity": "230/400 V na pozemku", "water": "studna", "sewer": "septik", "gas": null, "heating": "kamna",
    "condition": "k rekonstrukci", "access": "obecní cesta", "easements": null, "ownLand": true,
    "floodMention": null, "other": ["…další důležité údaje z textu, které nejsou v parametrech"]
  }
}
```

- `ai` vyplň stejně jako u nálezů (krok 3).
- `facts`: jen to, co opravdu stojí v textu inzerátu. Co tam není, dej `null`.
  `zoning` a `waterView` mají stejné hodnoty jako `land.zoning` a `land.view`. `zoning` vyplň jen u pozemků.

Výsledky pošli najednou (nejvýš 100):

```bash
curl -s -X POST -H "X-Key: $KEY" -H "Content-Type: application/json"   --data-binary @C:/WWWClaude/czech-property-scout/hlidac/vysledky/RRRR-MM-DD-rozbor.json   "https://czech-this.com/home/api.php?a=ai_result"
```

Soubor má tvar `{"results": [...]}`. Server vrátí `{"saved": N}`. Když je `total` větší než 60,
zopakuj krok 6, dokud fronta není prázdná, nejvýš ale třikrát.

## 7. Shrnutí pro uživatele

Krátce česky napiš:

- kolik nabídek jsi prošel a kolik jsi poslal do třídírny,
- kolik inzerátů a nálezů jsi rozebral (krok 6),
- 3 nejlepší podle `ai.score`, každou s jednou větou a odkazem,
- které zdroje nešly přečíst.

Odkaz na třídírnu: https://czech-this.com/home/ (tlačítko „Třídírna“).
