# WortWeg — Lessico Tedesco A1 → B2

Web app gratuita, responsive e **PWA offline-first** per imparare il vocabolario tedesco su telefono, tablet e computer — pensata per italofoni che partono dal livello **A1.1 / A1.2** e puntano a costruire solide basi verso **A2 → B1 → B2**.

## Cosa include

- **721 parole tedesche curate a mano** (zero duplicati) in **4 livelli** (`A1.1`, `A1.2`, `A2.1`, `A2.2`) e **19 pacchetti tematici** (città & trasporti, casa & mobili, WG & trasloco, lavoro & quotidiano, shopping & meteo, verbi con Perfekt & Dativ, salute, viaggi, università, opinioni, connettori B1/B2 e vita in Germania).
- **Articoli colorati (`der` blu · `die` rosso · `das` verde)**, plurali, 3ª persona singolare + Perfekt (`hat`/`ist`) per i verbi, frasi d'esempio contestuali e note mirate per italofoni (suffissi di genere, falsi amici, verbi + Dativ).
- **Ripetizione Spaziata (SM-2 adattato)** con coda giornaliera calibrata (default: **10 parole nuove/giorno** — ritmo sostenibile verso il B2).
- **4 modalità di allenamento**:
  1. **Flashcard SRS** (`DE → IT`, `IT → DE`, o `Mista`) con scorciatoie da tastiera su PC.
  2. **Der · Die · Das Sprint** — allenatore mirato sui generi dei sostantivi con tracciamento degli errori.
  3. **Quiz Rapido** (4 opzioni, comodo con una mano dal telefono).
  4. **Scrittura Attiva** con barra rapida **`ä ö ü ß`** e supporto tollerante `ae/oe/ue/ss`.
- **Pronuncia audio `de-DE`** (velocità normale e lenta `0.72x` tramite Web Speech API).
- **Le mie parole**: aggiungi nuove parole incontrate a lezione o nella vita quotidiana.
- **Guida rapida integrata**: regole `der/die/das`, `haben vs sein` nel Perfekt, top 10 verbi + Dativ, falsi amici e roadmap A1 → B2.
- **Sync cross-device senza account**: esporta/incolla un codice compatto o un file `.json` per spostare i progressi tra telefono, tablet e PC.

## Installazione come App (PWA)

- **iPhone / iPad (Safari)**: Apri il link → Condividi → *Aggiungi alla schermata Home*.
- **Android (Chrome)**: Menu `⋮` → *Installa app* / *Aggiungi a schermata Home*.
- **Desktop (Chrome / Edge)**: Icona di installazione nella barra indirizzi.

## Sviluppo locale

Nessuna dipendenza o build step richiesto: basta servire la cartella con qualsiasi server statico, ad esempio:

```bash
python -m http.server 8080
```
