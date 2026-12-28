# Namukilke 2.0

## Käynnistys ja kehittäminen

### Setup
Varmista, että seuraavat asiat on tehtynä:
- SSH-avain on luotu paikallisesti ja linkattu Githubiin (Tai HTTPS-autentikaatio kunnossa)
- Asenna Docker Desktop (Mac, Windows) tai Docker Engine ja Compose-plugin (Linux) (https://docs.docker.com/get-started/get-docker/). Dockeria käytetään vain tietokantaan.
- Asenna Node 24 (versio on määritelty `.nvmrc`-tiedostossa, joten nvm:llä riittää `nvm install`)

Nämä vaiheet tehdään vain kerran:
1. Kloonaa repositorio
  - SSH: `git clone git@github.com:Prodeko/namu2.git`. (SSH-avaimella) tai
  - HTTPS: `git clone https://github.com/Prodeko/namu2.git` (Käyttäen [Personal Access Tokeneita](https://github.com/settings/tokens))
2. Ota pnpm käyttöön komennolla `corepack enable`. Oikea versio tulee `package.json`-tiedostosta.
3. Asenna paketit komennolla `pnpm install`.
4. Kopioi ympäristömuuttujat komennolla `cp .env.template .env` ja täytä tyhjät arvot. Sovellus ei käynnisty, jos niitä puuttuu (vain `INFOSCREEN_API_KEY` on vapaaehtoinen). `NEXTAUTH_URL` on kehityksessä `http://localhost:3000`.
5. Käynnistä tietokanta taustalle komennolla `docker compose up -d`.
6. Aja migraatiot komennolla `pnpm prisma migrate dev`. Tämä luo tietokannan taulut `prisma/migrations`-kansion sisällä olevien migraatiotiedostojen mukaan.
7. Luo testidata tietokantaan ajamalla `pnpm db:generate-test-data`.

### Päivittäinen kehitys
1. Käynnistä tietokanta komennolla `docker compose up`. Komento varaa terminaalin, `-d` ajaa sen taustalla.
2. Käynnistä Next toisessa terminaalissa komennolla `pnpm dev`.

Sovellus käynnistyy porttiin 3000. Siirry siis selaimella [http://localhost:3000](http://localhost:3000).

### Siirtyminen devcontainerista
Vaihda `.env`-tiedoston `DATABASE_URL`:n hostiksi `localhost` (ennen `db`) ja `NEXT_PUBLIC_URL_DEV`:n sekä `NEXTAUTH_URL`:n arvoksi `http://localhost:3000`. Poista vanha `node_modules` ja aja `pnpm install`, koska kontin paketit on asennettu Linuxille. Vanhan devcontainerin tietokanta ei siirry mukana, joten aja migraatiot ja luo testidata uudelleen (yllä kohdat 5-7).

## Autentikaatio

Kirjautuminen ja käyttöoikeudet (NextAuth, Keycloak SSO, PIN-kirjautuminen ja
RFID) on dokumentoitu tiedostossa [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md).

## Tech stack

Namukilkkeen pohjana toimii seuraavat teknologiat:
- [React](https://beta.reactjs.org/learn) (Todella hyvä dokumentaatio!)
- [Next](https://nextjs.org/docs/app)
- [TypeScript](https://react-typescript-cheatsheet.netlify.app/docs/basic/setup)
- [Tailwind](https://tailwindcss.com/docs/installation)

Koodityylistä huolehtii
- [Biome](https://biomejs.dev/guides/getting-started/) Rust-pohjainen formatter / linter, tässä projektissa käytetään vain linttaukseen
- [Prettier](https://prettier.io/docs/en/) Default JS formatointi työkalu. Tässä projektissa tätä käytetään Biomen formatoijan oman formatoijan sijasta, koska Prettierillä on plugineja esimerkiksi Tailwind-classien sorttaamiseen mitä Biomelta ei löydy.

### Design system

Projektin väriteema on helposti muokattavissa `tailwind.config.ts`-tiedostosta. Vaihda vain `colors`-muuttujien arvoa ja koko projektin väriteema vaihtuu jokaiselle sivulle.

### Formatointi ja linttaus
- Linttausasetukset on määritelty `biome.json`-filussa.
- Formatointiasetukset on määritelty `prettier.config.mjs`-filussa. 
- `.vscode/settings.json` on määritelty, että tallentaessa formatointi runataan mutta linttausta ei. Näitä voi säätää muuttamalla asetuksia `source.fixAll.biome` (linttaus) ja `editor.formatOnSave` (formatointi)

### State

Suurimmaksi osaksi staten hallintaan käytämme Reactin omaa "useState"-hookkia. Joihinkin stateihin, jotka sijaitsevat samaan aikaan useammassa osassa appia, käytämme signaaleita, koska niitä voi päivittää mistä vai ja käyttää missä vain. Tällöin vältämme turhan proppien siirtelyn komponenteista komponentteihin. 

React-signaalien dokumentaatio löytyy (täältä)[https://github.com/preactjs/signals/blob/main/packages/react/README.md#react-integration].

### Components-kansio

#### ui

ui-directoryyn kirjoitetaan kaikki UI-layerin komponentin. Näissä komponenteissa määritellään lähinnä vain visuaalisen aspektit, mutta ei toimintalogiikkaa. Esimerkiksi Input ja Buttonit näyttävät eri paikoissa samanlaisilta mutta tekevät eri asioita. Nämä sitten importataan eri paikkoihin ja toimintalogiikka määritellään käyttökohtaisesti erikseen.


### Path aliakset

Tsconfig-filussa on määritetty ns. "path-aliakset" kansiolle, joita käytetään usein. Nämä osoittavat absoluuttisen reitin tähän kansioon ja näitä patheja voi siten kutsua mistä tahansa kansiosta.

Esimerkki:
- Olet kansiossa /src/components/index.tsx
- Haluat importttaa komponentin "Input" kansiosta /src/components/ui/Input/index.tsx
- --> Voit importtaa "Input"-komponentin kirjoittamalla `import { Input } from '@/src/components/ui/Input'`