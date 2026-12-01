# Invest Radar

Dashboard personale per monitorare strumenti finanziari, analisi e IPO.

## Stack
- Frontend statico HTML/CSS/JavaScript
- GitHub Pages + GitHub Actions
- Supabase Auth + PostgreSQL + Row Level Security

## Sicurezza
- L'accesso applicativo è limitato a `mariolik@hotmail.it`.
- Tutte le tabelle esposte hanno RLS attivo; le policy verificano sia `auth.uid()` sia l'email autenticata autorizzata.
- Nel frontend è presente esclusivamente la chiave Supabase **publishable**. Non inserire mai service-role key, secret key o chiavi di provider nel repository.
- I dati finanziari sono privati e non devono essere inseriti in file statici o nel codice sorgente.
- L'applicazione è informativa: non invia ordini e non esegue operazioni di trading.

## Avvio locale
Aprire `index.html` tramite un server statico locale. Non usare il file direttamente se il browser blocca gli script.

## Pubblicazione
Il workflow `.github/workflows/pages.yml` pubblica automaticamente il contenuto del repository su GitHub Pages a ogni push su `main`.

Dopo la prima esecuzione, verificare in **Settings → Pages** che la sorgente sia **GitHub Actions**. URL atteso:
`https://arst-calcolo-tratte.github.io/invest-radar/`

## Primo accesso
1. Aprire l'app pubblicata.
2. Selezionare **Primo accesso? Crea il tuo account**.
3. Usare esclusivamente `mariolik@hotmail.it` e scegliere una password robusta.
4. Confermare l'indirizzo tramite l'email inviata da Supabase.
5. Accedere.

In Supabase, impostare l'URL del sito e aggiungere `https://arst-calcolo-tratte.github.io/invest-radar/**` tra i redirect URL consentiti in **Authentication → URL Configuration**.

## Stato
Base applicativa iniziale: autenticazione, dashboard, watchlist e lettura dei report salvati. Le integrazioni di quotazioni, news, analisi automatizzate e IPO saranno aggiunte solo con fonti verificate e chiavi conservate lato server.


Ultimo aggiornamento: scaffold iniziale e deploy Pages automatico tramite Actions.
