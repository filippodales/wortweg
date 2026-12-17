# WortWeg

**4.000 lemmi tedeschi reali (~95% del tedesco parlato). Un solo pulsante. Algoritmo adattivo.**

👉 **Apri l'app:** https://filippodales.github.io/wortweg/

## Come funziona

- **Interfaccia al minimo:** nessuna scelta di livello, nessuna categoria, nessuna impostazione. Apri, premi **Inizia**, tocca la carta per vedere la traduzione e scorri a destra (**La so**) o a sinistra (**Non la so**). Tema chiaro/scuro automatico del dispositivo.
- **Distribuzione di frequenza reale (Zipf):** i 4.000 lemmi sono ordinati per frequenza nel tedesco parlato (OpenSubtitles + Wiktionary) così da coprire ~95,3% delle parole realmente pronunciate in Germania.
- **Algoritmo intelligente:**
  - Parte dalle parole più probabili e calibra automaticamente la tua frontiera di conoscenza dai primi swipe.
  - Le parole sbagliate tornano subito in memoria a breve termine (dopo 3 carte, poi dopo 8), prima di passare al ripasso spaziato sulla curva dell'oblio.
  - I ripassi sono prioritizzati per **impatto probabilistico** (non dimentichi prima le parole più comuni).
  - Sulle parole consolidate, l'algoritmo attiva automaticamente il richiamo inverso (`IT → DE`).
- **Forme grammaticali essenziali:** articoli colorati (`der` / `die` / `das`) + plurale per i sostantivi; infinito in grande con le 3 forme (`Präsens · Präteritum · Perfekt`) sotto per ogni verbo; pronuncia audio `de-DE`.
- **PWA offline:** installabile su iPhone, iPad, Android e computer (*Aggiungi alla schermata Home*).
