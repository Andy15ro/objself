# Objself

## Dashboard și Explore

- În Dashboard, butonul cu pătrățele de lângă Focus deschide configurarea cardurilor. Le poți ascunde, muta sau redimensiona. Pe telefon apar într-o singură coloană.
- Quick Add acceptă „Mâine la 17:00 sală 90 min” sau „În fiecare luni, miercuri și vineri citesc 30 min”. Verifică propunerea și alege obiectivul. Repetările se opresc la finalul anului.
- Explore → Live Day arată programul din Smart Day, timpul liber până la miezul nopții și următoarea activitate. Poți amâna cu 15 minute activitățile flexibile. Energy modifică programul doar după ce bifezi aplicarea. Lista Today păstrează sarcinile amânate de Energy.
- Explore mai include arborele obiectivelor, Personal DNA, Vision Board, calendarul vieții, Wrapped lunar sau anual și finanțele introduse manual. Imaginile micșorate, notițele și sumele sunt incluse în sincronizare și în backup. Nu publica fișierele tale de backup pe GitHub.
- În Focus poți activa Pomodoro înainte de pornire. Pauzele automate nu intră în timpul lucrat. Sunetul ambiental este opțional. Pentru trofee activează My life → Rewards. Early Bird folosește orele trecute prin Log wake time.
- Settings → Undo și Redo păstrează 20 de modificări în sesiunea curentă. Istoricul se golește la reîncărcare, restaurare sau primirea unei versiuni noi din cont. Pe PC poți folosi Ctrl+Z și Ctrl+Y în afara câmpurilor de editare.
- În Progress poți selecta o lună din graficul anual. Modul întunecat schimbă și fundalul calendarului, legenda și zilele fără bifă. În Settings → Appearance & navigation găsești și Midnight, Lavender și AMOLED.

Planificator personal în TypeScript, realizat cu ajutorul Codex, cu interfață în engleză. O bifă în lista zilei actualizează totalul general și toate calendarele legate de acel obiectiv sau de acea acțiune.
<img width="1266" height="674" alt="image" src="https://github.com/user-attachments/assets/4cf9f75d-f595-4600-b14b-6f7704f575f8" />


## Planificarea zilei

1. În **Smart Day** deschide rotița și alege intervalul de planificare, durata pauzelor și durata implicită a sarcinilor. Programul combină lista zilnică și Week-act. Pentru același element, intervalul din Week-act are prioritate. Activitățile fixe, inclusiv somnul peste miezul nopții, rămân pe loc. Două intervale fixe care se suprapun sunt semnalate.
2. Glisează o activitate flexibilă pe alta sau folosește săgețile de pe telefon. **Plan from now** recalculează de la ora apăsării și salvează alegerea pentru ziua curentă. **Show full day** revine la programul complet. Ce nu încape apare în **Needs more time**.
3. În meniul cu trei puncte setează efortul unei activități. Deschide **What now?** și introdu timpul disponibil și nivelul de efort. Recomandările respectă următorul interval fix.
4. **Recovery plan** propune între una și trei sesiuni suplimentare pe zi pentru activitățile flexibile rămase deschise în ultimele 14 zile. Selectează ce vrei să programezi în următoarele șapte zile din același an. Istoricul inițial se păstrează.
5. Folosește **Log time** pentru somn sau o activitate lucrată fără cronometru. În **Time Audit**, poți compara înregistrările cu ultima versiune Week-act din fiecare zi. Istoricul începe la prima deschidere a noii versiuni cu un plan Week-act. Zilele anterioare nu primesc retroactiv un program.

## Analiză și personalizare

- **My life → Balance** permite alegerea numelui, a activităților și a țintei săptămânale în minute pentru fiecare axă. Radarul compară timpul înregistrat de luni cu ținta fiecărui domeniu.
- **Year in Pixels** afișează anul integral sau pe luni. Atinge o zi pentru detalii. În **Sleep activity**, selectează blocul folosit pentru somn. Pentru înregistrări manuale folosește data trezirii. Somnul selectat este exclus din orele de concentrare și din experiență.
- **Milestones** împarte ținta numerică în luni și trimestre până la termen. Pentru 24 de cărți pe an rezultă două cărți pe lună și șase pe trimestru. Actualizează cantitatea din **Update**. Estimarea finalizării folosește ritmul de progres observat în cel puțin două zile.
- **Bad habits** păstrează zilele în care un obicei nedorit a apărut și motivul opțional. Zilele nemarcate de la începutul urmăririi sunt considerate zile fără acel obicei. Poți elimina o înregistrare selectând data ei.
- **Rewards** activează opțional nivelurile, medaliile, provocarea săptămânală și recompense cu un cost în XP. Revendicarea unei recompense scade soldul disponibil și păstrează nivelul.
- **Personal insights** caută tipare în ultimele 90 de zile. Comparațiile între două grupe cer cel puțin trei observații de fiecare parte. Rezultatele sunt orientative.
- **Ctrl+K** sau lupa găsește secțiuni, activități, idei și însemnări. În **Settings → Appearance & navigation** poți ascunde secțiuni și le poți schimba ordinea.

## Alerte și exporturi

În **Settings → Reminders**, alege orele, perioada de liniște și permisiunea pentru notificări pe fiecare dispozitiv. Alertele din aplicație necesită o pagină activă, deblocată, care poate rula cod la ora stabilită. Pentru un program separat, exportă din **Smart Day → Calendar file** șapte zile și importă fișierul ICS în calendarul telefonului. Este o copie a programului curent. Reimportul poate duplica evenimentele. [Documentația pentru notificări](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification) descrie cerințele browserului.

**Settings → Reports** generează Excel cu șapte foi sau CSV pentru o singură foaie. Pentru PDF alege foaia și **Print / Save as PDF**, apoi destinația PDF din dialogul sistemului. Rapoartele sunt pentru consultare. Folosește o copie completă la restaurare.

## PIN și copii criptate

- **Settings → Screen PIN** blochează interfața la pornire și după cinci minute de inactivitate. PIN-ul este local în profilul browserului și se setează separat pe fiecare dispozitiv. Datele din memoria browserului și fișierele JSON, HTML ori din dosarul automat rămân în clar.
- **Download encrypted backup** salvează un fișier `.objself` protejat printr-o parolă separată de minimum 12 caractere. Păstreaz-o în siguranță. Nu există recuperare a parolei. **Restore from backup** verifică și decriptează fișierul înainte de previzualizare. Implementarea folosește Web Crypto cu [AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) și [PBKDF2-HMAC-SHA-256](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) cu 600.000 de iterații.
- **Connect WebDAV backup** trimite copii criptate într-un dosar HTTPS privat ales de tine. Introdu adresa dosarului, utilizatorul, parola de aplicație a serviciului și o parolă separată pentru fișier. Conexiunea este opțională. Browserul trimite datele direct către serverul indicat. Configurația permite conexiuni HTTPS către furnizorul ales. Acesta trebuie să accepte [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) pentru originea aplicației, GET, PUT, OPTIONS, Authorization și Content-Type, fără redirecționări.
- După conectare, aplicația încarcă fișierul, îl citește din nou și verifică integritatea. Salvările din acea filă actualizează copia zilei. La reconectare se creează alt fișier. Datele de conectare sunt păstrate numai în memoria filei. După închidere sau reîncărcare, reconectează serviciul. La recuperare descarcă fișierul din WebDAV și importă-l în aplicație. Sincronizarea dintre telefon și PC rămâne separată.
- Dacă trec peste șapte zile de la prima utilizare sau de la ultima copie externă cunoscută pe dispozitiv, apare un avertisment. Pentru descărcările manuale se poate urmări doar inițierea descărcării. Verifică dacă fișierul a fost salvat.

## Păstrează o copie în afara Netlify

1. Înainte de actualizare, deschide site-ul actual, așteaptă **Synced to account** și alege **Settings → Download JSON backup**. Păstrează fișierul într-un dosar privat din afara proiectului Git.
2. După actualizare, apasă **Dashboard → Save portable copy**. Fișierul `Objself-portable-AAAA-LL-ZZ.html` conține aplicația și datele de la momentul exportului. Deschide-l pe PC fără internet și verifică o notă și un obiectiv. Modificările făcute ulterior în acest fișier rămân în browser. Descarcă din nou o copie înainte de a schimba dispozitivul.
3. Pe PC, într-un browser cu acces la dosare, alege **Settings → Choose automatic backup folder**. Poți alege un dosar privat sincronizat separat sau o unitate externă. Aplicația creează un subdosar cu o copie inițială, fișiere JSON datate și `Objself-rescue.html`. Verifică mesajul **Last verified file**. Dacă apare **Folder permission needed**, apasă **Allow & back up now**. Repetă după o actualizare majoră ca să reînnoiești și aplicația de recuperare.
4. Fișierul zilnic se actualizează după salvări și la verificarea periodică, în timp ce aplicația este deschisă pe PC și are permisiune de scriere. Dacă ai lucrat pe telefon, deschide aplicația pe PC și așteaptă sincronizarea și verificarea copiei. Datele din fișiere sunt în clar. Păstrează încă o copie privată pe alt dispozitiv. Evită publicarea fișierelor pe GitHub sau într-un dosar web.

### Dacă pierzi accesul la cont sau schimbi hostul

- Pentru acces imediat, deschide fișierul HTML portabil cu date. Dacă ai copii JSON mai recente, deschide `Objself-rescue.html` și folosește **Settings → Restore from backup**. Aplicația de recuperare este goală până imporți o copie.
- Pe noua instalare, folosește aceeași comandă cu un JSON sau HTML portabil. Verifică anii și totalurile, descarcă datele existente și confirmă **Replace all data**. Importul înlocuiește întregul spațiu. O copie de dinaintea restaurării se păstrează în istoric dacă browserul permite stocarea și separat în dosarul configurat dacă are acces.
- Poți genera o instalare locală cu `npm.cmd run build` și copia fișierele din `dist/` pe un host static HTTPS. În această configurație datele se salvează în fiecare browser. Pentru sincronizare comună pe alt furnizor, este necesar un serviciu autentificat care implementează `/api/workspace`. Modulul `server/workspace.mjs` conține logica de validare și versiuni. Adaptorul Netlify folosește serviciile platformei.
- GitHub conține codul. Datele recuperabile depind de ultima copie pe care o ai. Copiile din cont sau din browser pot deveni inaccesibile dacă pierzi contul sau domeniul.

## Sincronizare între telefon și PC

Versiunea online folosește autentificarea Netlify, două funcții pe server și un spațiu Netlify Blobs separat pe fiecare cont. Serverul local de mai jos păstrează accesul la datele din browserul inițial.

1. Pentru prima publicare, conectează-te cu contul tău la [Netlify](https://app.netlify.com/login) și încarcă `Objself-Online.zip` în [Netlify Drop](https://app.netlify.com/drop). Folosește arhiva cu sursele complete. Alternativ, poți importa un depozit GitHub privat cu proiectul în [Netlify](https://app.netlify.com/start). Configurarea din `netlify.toml` folosește Node 22 și `node scripts/build.mjs --cloud`.
2. Selectează proiectul personal și setează [Project visibility](https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/) pe **Private** pentru producție și previzualizări. Dacă folosești autentificarea pe rută, pagina de intrare poate fi vizibilă public. API-ul verifică identitatea furnizată de platformă la fiecare cerere.
3. Deschide aceeași adresă HTTPS de producție pe PC și telefon. Autentifică-te cu același cont Netlify pe ambele. Verifică mesajul **Synced to account** după ce modifici planul.
4. Dacă ai completat deja planul local, pe PC deschide [aplicația inițială](http://127.0.0.1:5173) în același profil de browser. Alege **Settings → Download JSON backup**, apoi în site-ul online alege **Settings → Restore from backup**. Verifică anii și totalurile înainte de confirmare. Restaurarea înlocuiește datele online ale contului. Copia locală rămâne intactă.

La revenirea în pagină sau la fiecare 15 secunde cât pagina este activă, aplicația verifică dacă s-a schimbat versiunea de pe server. Închide editorul sau fereastra de dialog pentru a permite actualizarea automată. Poți alege și **Settings → Sync now**. O conexiune la internet este necesară pentru sincronizare. Dacă salvezi simultan de pe două dispozitive, versiunea mai veche este refuzată. Descarcă modificările nesalvate, încarcă versiunea recentă și reaplică modificarea dorită.

**Settings → Recovery copies** arată copiile generate la prima schimbare din fiecare zi UTC, în șapte poziții pentru zilele săptămânii, și ultima versiune de dinaintea unei restaurări. Un dispozitiv care permite stocarea locală poate păstra și ciornele întrerupte. Pentru o copie independentă, descarcă regulat fișierul JSON. Pentru actualizări publică în același proiect Netlify. Un proiect nou are propriul spațiu de stocare.

Pe fiecare dispozitiv personal poți activa **Settings → Enable offline access**. Acest lucru păstrează o copie a contului în profilul de browser. Deschide aplicația online înainte de prima utilizare offline. Modificările se trimit la reconectare, după verificarea contului și versiunii. Dacă versiunile diferă, salvează copia locală din **Settings → Compare recovery options** înainte să alegi versiunea din cont. Păstrează ambele fișiere dacă trebuie să combini manual modificările. La dezactivare, istoricul local poate fi șters separat din **Recovery copies → Clear device history**.

## Codul pentru găzduire

`netlify/functions/` gestionează [autentificarea](https://docs.netlify.com/manage/security/secure-access-to-sites/team-login-for-routes/) și accesul la [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/). `server/workspace.mjs` validează datele și versiunile înainte de salvare. `src/cloud.ts` gestionează citirea contului, sincronizarea și ciornele. Modulele Netlify din `package.json` sunt necesare numai la găzduire. Fișierul JSON pentru sincronizare poate avea cel mult 1,8 MB după împachetarea cererii.

## Pornire pe Windows

Ai nevoie de Node.js 22.13+ și un browser modern cu IndexedDB. Proiectul nu are dependențe de instalat.

Din PowerShell, în dosarul proiectului, rulează

```powershell
node scripts/serve.mjs
```

Deschide [Objself](http://127.0.0.1:5173) și păstrează terminalul deschis. Poți folosi și `npm.cmd start`. Oprești serverul cu Ctrl+C. Dacă Node afișează un avertisment despre `stripTypeScriptTypes`, acesta vine de la conversia TypeScript inclusă în Node 22.

## Prima utilizare

1. **Year plan** se deschide pe anul următor. Selectează anul curent dacă vrei să bifezi o activitate astăzi. Scrie ambiția, un obiectiv și o acțiune sau alege **Skip for now**.
2. Selectează un obiectiv sau o acțiune. Folosește **Add to a day**, **Set a routine** sau **Create tracker**. Obiectivele și acțiunile se programează independent.
3. La vizitele următoare se deschide **Dashboard**. În **Today**, alege data din antet, apoi **Choose from plan**. Meniul unei activități permite schimbarea ordinii, omiterea zilei sau ajustarea rutinei.
4. **Progress** arată totalurile și calendarele personale. Deschide o dată pentru detalii și corecturi. Grilele acceptă tastele săgeți și Enter. **Date list** arată valorile lunii în text.
5. În **Year plan**, meniul cu trei puncte deschide instrucțiunile, arhiva și copierea planului. Copierea păstrează structura și notițele. Datele țintă, programările, calendarele și istoricul rămân în anul inițial. Destinația trebuie să fie liberă.

## Folosire zilnică

- **Dashboard** arată primele trei activități rămase, cu favoritele înaintea celorlalte, progresul și seria de zile încheiate integral. Timpul liber estimează cât rămâne până la miezul nopții după intervalele și duratele din Week-act.
- **Year plan → Measurable target** permite actualizarea manuală a valorii, țintei și unității. Poți folosi și cardul din Dashboard. La copierea anului se păstrează unitatea și ținta, cu valoarea curentă resetată la zero.
- În **Focus** alege o acțiune sau un bloc personal, pornește cronometrul și folosește **Finish & log** la final. Pauzele sunt excluse. Timpul trecut de miezul nopții este atribuit zilei următoare. Bifarea sarcinii rămâne independentă.
- **Insights** permite alegerea lunii, compararea timpului lucrat cu modelul Week-act actual și consultarea recordurilor. Seria se bazează pe aparițiile programate. Zilele libere și omisiunile explicite nu o întrerup. Zilele cu note de cel puțin 8 sunt analizate separat.
- **Journal → Evening review** păstrează răspunsurile și evaluările pentru energie, concentrare și dispoziție. Prioritățile se văd a doua zi pe Dashboard.
- **Weekly review** calculează în aplicație raportul de luni până duminică, cu un anunț duminica pe Dashboard. Săgețile permit revizuirea săptămânilor trecute. Prioritățile salvate pentru săptămâna următoare apar pe Dashboard.
- **Brain Dump → Capture** salvează idei pe categorii. **Make action** mută textul într-o acțiune a unui obiectiv cu spațiu liber.
- **Settings → Trash & archives** permite recuperarea ultimelor 40 de elemente eliminate și a elementelor arhivate din plan. În **Appearance & navigation** alegi culorile și ordinea secțiunilor. Pe telefon, primele patru sunt în bara de jos, celelalte în **More**. Pentru instalare folosește meniul browserului sau **Share → Add to Home Screen** pe iPhone, dacă opțiunea este disponibilă.

## Planificarea săptămânii

Pentru modul întunecat apasă pe lună în bara din stânga pe PC sau în antet pe telefon. Soarele readuce tema luminoasă. Pentru adaptare automată la dispozitiv alege **Settings → Appearance & navigation → Display → System**.

În **Week-act → Sync to Today** bifează acțiunile din plan pe care vrei să le repeți și apasă **Apply to Today**. Se folosesc zilele de început ale tuturor blocurilor aceleiași acțiuni. Dacă ai mai multe blocuri în aceeași zi, în Today apare o singură bifă. Sincronizarea înlocuiește programările viitoare ale acțiunii începând de azi, în limitele anului planului. Zilele deja bifate și omisiunile se păstrează. Pentru acțiuni noi din **From plan**, folosește **Repeat in Today**. Debifarea oprește rutina pentru întreaga acțiune. Somnul, mesele și celelalte blocuri **Custom** rămân separate.

În **Today → Week** vezi toate activitățile programate și încă nebifate, de luni până duminică. Săgețile schimbă săptămâna. Apasă **Add** sub o zi pentru a programa activități sau data pentru a deschide lista completă a zilei. Dacă bifezi o activitate, aceasta dispare din panoul săptămânal. Poți anula bifa din **Day**.

Apasă steaua din oricare listă pentru a afișa o activitate înaintea celorlalte în fiecare zi programată. Poți reordona manual activitățile în cadrul fiecărui grup. Apasă titlul pentru a alege **Time range** (început și sfârșit în aceeași zi), **Duration** (1–1440 de minute) sau **No time set**. Timpul și steaua se aplică tuturor aparițiilor acelui obiectiv sau acelei acțiuni. Programarea zilelor rămâne independentă.

## Jurnalul zilnic

Deschide **Journal** din meniu sau **Daily journal** de sub lista unei zile din **Today**. În calendar poți selecta ziua curentă și orice zi trecută. Folosește săgețile pentru lunile vecine sau apasă pe numele lunii pentru a sări la altă perioadă.

Poți da o notă de la 1 la 10, scrie ce ai făcut sau le poți face pe amândouă. **Add completed tasks** copiază în text activitățile deja bifate în ziua aleasă. Modificările ulterioare ale textului și ale bifelor sunt independente. Salvarea este automată. **Done** încheie editarea.

În calendar, creionul indică o însemnare, iar cercul colorat afișează nota. Media lunii include doar zilele cu notă. **Entries** permite căutarea în toate lunile. Copia JSON și copiile de recuperare conțin și jurnalul. Restaurarea unei copii mai vechi fără jurnal îl înlocuiește cu un jurnal gol.

## Păstrarea datelor în versiunea locală

Datele rămân în IndexedDB în profilul de browser folosit, la adresa exactă a aplicației. Folosește aceeași adresă și același port la fiecare pornire. Schimbarea browserului, a portului sau a adresei între `localhost` și `127.0.0.1` deschide alt spațiu. Evită ferestrele private pentru utilizarea zilnică.

În **Settings**, descarcă periodic o copie JSON. Restaurarea validează fișierul, afișează anii și totalurile, apoi cere confirmarea înainte de a înlocui datele. Folosește o singură filă pentru editare. Dacă altă filă a salvat între timp, aplicația protejează versiunea salvată și cere reîncărcarea.

## Dezvoltare și teste

| Comandă | Rezultat |
| --- | --- |
| `npm.cmd run dev` | Reconstruiește aplicația la reîncărcarea paginii |
| `npm.cmd run build` | Generează fișierele statice în `dist/` |
| `npm.cmd test` | Rulează testele de logică și salvare cu Node |
| `npm.cmd run test:browser` | Pornește un server separat. Deschide linkul afișat cu `/test.html` și așteaptă mesajul PASS. Oprește-l cu Ctrl+C |

Testele din browser folosesc o bază izolată și un port temporar. Exemplul din teste nu este inclus în aplicația normală.

În `src/`, fișierul `model.ts` conține regulile de programare și validarea copiilor, `dates.ts` face aritmetica datelor, iar `storage.ts` coordonează scrierile atomice. Modulul `app.ts` conectează ecranele `plan.ts`, `day.ts` și `progress.ts`. Sursele folosesc sintaxă TypeScript care se poate elimina direct prin Node. Pentru verificarea statică a tipurilor, se poate rula separat `tsc --noEmit` dacă există un compilator TypeScript instalat.

[Raport de verificare](VERIFICARE.md)
