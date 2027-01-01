# Raport de verificare Objself

## Smart Day, My life, Time Audit și exporturi

Am verificat cu date fictive migrarea formatului anterior, programarea lângă intervale fixe, reorganizarea zilei, filtrarea după energie, reprogramarea selectivă, versiunile Week-act și estimările pentru obiective. Testele acoperă anii bisecți, scorurile radar, obiceiurile, experiența, alertele, fișierele de calendar, exporturile și datele introduse de utilizator.

Am testat decriptarea corectă și respingerea unei parole greșite sau a unui fișier deteriorat. Verificarea WebDAV folosește un serviciu simulat. Fișierul Excel de test a trecut verificarea ZIP și parsarea XML a tuturor celor 11 componente. Testul portabil execută modulele aplicației în Node cu o simulare minimală a interfeței.

Rămân de confirmat vizual aspectul pe dispozitive reale, permisiunile notificărilor, integrarea cu un server WebDAV configurat de proprietar, importul în calendar și dialogul de tipărire PDF. Datele personale din producție nu au fost accesate.

## Dashboard și recuperare independentă de host

Cele 38 de teste automate Node au trecut. Pentru recuperare am folosit date fictive, o conexiune întreruptă simulată, două versiuni divergente și un dosar simulat. Am verificat citirea fișierelor datate, importul HTML și JSON, migrarea datelor vechi și respingerea copiilor invalide. Am încărcat modulele incluse în HTML într-un proces Node separat cu DOM minimal, fără rețea, autentificare sau IndexedDB. Am verificat navigarea, o editare și disponibilitatea fișierelor aplicației din cache-ul simulat.

Suita vizuală actualizată din `tests/acceptance.js` rămâne de confirmat într-un browser real. Chrome headless a întâmpinat o eroare GPU și apoi o expirare de timp. Permisiunea de scriere într-un dosar real, instalarea pe telefon și sincronizarea cu proiectul Netlify activ nu au fost testate cu date personale.

## Panou săptămânal, favorite și timp

Au trecut 13 teste Node, compilarea pentru Netlify și suita în Brave cu IndexedDB izolat. Am verificat săptămâna de luni până duminică la trecerea dintre ani, excluderea activităților bifate și omise, revenirea după debifare, prioritatea favoritelor și ordonarea manuală. Am testat intervale de timp valide și invalide, durate, compatibilitatea cu copiile vechi și păstrarea câmpurilor noi în testul de sincronizare simulat.

La 360 px am verificat că panoul și editorul încap în pagină, că funcționează steaua și că adăugarea pornește de la data aleasă. Aceste verificări au folosit date de test și nu au modificat contul online.

## Extensia pentru sincronizare

Au trecut cele 10 teste rulate cu `npm.cmd test`. Patru dintre ele folosesc două instanțe ale clientului și handlerul HTTP real cu un înlocuitor în memorie pentru Netlify Blobs. Acoperă citirea și scrierea între două dispozitive simulate, separarea conturilor, cererile neautentificate, originea incorectă, concurența, recuperarea ciornelor și copiile de siguranță. Serverul de pe portul 5173 continuă să servească versiunea locală. Conectarea reală la Netlify și testul între două dispozitive fizice rămân de verificat după publicare.

## Versiunea locală inițială

Verificat pe Windows, cu Node.js 22.14.0 și Brave, la 31 decembrie 2026.

- **Build și server local** — conversia TypeScript și încărcarea fișierelor HTML, CSS și JavaScript au reușit. Serverul normal nu expune pagina de teste.
- **Teste Node** — 6 din 6 au trecut. Au inclus 29 februarie, alinierea anilor 1999–2040, trecerea dintre ani, rutina de luni, omiterea și reprogramarea, schimbarea rutinei, arhivarea, păstrarea istoricului, validarea JSON și recuperarea după o scriere eșuată simulată.
- **Suită în Brave** — PASS pe un spațiu IndexedDB separat, pornit gol. Am verificat selecția implicită 2027, ghidul și grila de 81 de celule, apoi am folosit 30 decembrie 2026 pentru cele trei activități.

| Pas | Progres | General | Gym | Read |
| --- | --- | --- | --- | --- |
| Inițial | 0/3 | Neutru | Neutru | Neutru |
| Bifat Gym | 1/3 | Mentă | Albastru | Neutru |
| Bifat Read | 2/3 | Verde deschis | Albastru | Mov |
| Bifat Practice English | 3/3 | Verde mediu | Albastru | Mov |
| Debifat Gym | 2/3 | Verde deschis | Neutru | Mov |
| Reîncărcare | 2/3 | Verde deschis | Neutru | Mov |

Suita a verificat codurile de culoare, evitarea duplicatelor, redenumirea, bifările rapide, ordonarea listei, completarea retroactivă a unui tracker, editarea culorii, reordonarea, ascunderea și eliminarea trackerelor, copierea planului, data sugerată și blocarea bifelor viitoare.

La o lățime de 360 px, am verificat blocul central, vederea completă, panoul pe toată înălțimea, încadrarea paginii, sincronizarea derulării celor trei calendare și lista textuală de date.

## Limitele verificării

Testarea mobilă a folosit o fereastră de 360 px în Brave pe desktop. Nu am testat dispozitive fizice, Safari, Firefox sau un cititor de ecran. Am verificat în cod serializarea și validarea copiilor JSON, fără un transfer manual de fișier între dispozitive. Build-ul Node elimină tipurile. Compilatorul TypeScript nu a fost disponibil pentru analiza statică separată.
