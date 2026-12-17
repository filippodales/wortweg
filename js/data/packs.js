export const LEVELS = [
  {
    id: 'A1.1',
    name: 'A1.1 — Fondamenta',
    short: 'A1.1',
    badge: 'Ripasso rapido',
    color: '#0EA5E9',
    description: 'Le parole base indispensabili per orientarsi subito. Se le conosci già, puoi segnarle come note in un tap.'
  },
  {
    id: 'A1.2',
    name: 'A1.2 — Corso Attuale',
    short: 'A1.2',
    badge: 'Focus attivo',
    color: '#2563EB',
    description: 'Città, trasporti, casa, WG, quotidiano, lavoro, shopping, meteo e verbi al Perfekt e con il Dativ.'
  },
  {
    id: 'A2.1',
    name: 'A2.1 — Prossimo Passo',
    short: 'A2.1',
    badge: 'In arrivo',
    color: '#7C3AED',
    description: 'Salute, viaggi, relazioni, università, tecnologia e aggettivi per parlare con più sfumature.'
  },
  {
    id: 'A2.2',
    name: 'A2.2 — Ponte verso B1/B2',
    short: 'A2.2',
    badge: 'Verso il B2',
    color: '#059669',
    description: 'Opinioni, connettori logici, verbi ad alta frequenza e lessico pratico per vivere e lavorare in Germania.'
  }
];

export const PACKS = [
  // A1.1
  {
    id: 'basi-persone',
    level: 'A1.1',
    icon: '👋',
    title: 'Persone, Famiglia & Basi',
    subtitle: 'Identità, famiglia, saluti e parole d’uso continuo'
  },
  {
    id: 'cibo-bevande',
    level: 'A1.1',
    icon: '🥨',
    title: 'Cibo, Bevande & Spesa',
    subtitle: 'Alimenti base, bar, ristorante e supermercato'
  },
  {
    id: 'tempo-frequenza',
    level: 'A1.1',
    icon: '⏰',
    title: 'Tempo, Giorni & Frequenza',
    subtitle: 'Momenti della giornata, frequenza e punti nel tempo'
  },
  {
    id: 'verbi-a1-1',
    level: 'A1.1',
    icon: '⚡',
    title: 'Verbi Essenziali A1.1',
    subtitle: 'Modali e verbi pilastro con presente e Perfekt'
  },

  // A1.2
  {
    id: 'citta-trasporti',
    level: 'A1.2',
    icon: '🚆',
    title: 'Città, Luoghi & Trasporti',
    subtitle: 'Muoversi in città, stazione, treno, gite e indirizzi'
  },
  {
    id: 'casa-mobili',
    level: 'A1.2',
    icon: '🛋️',
    title: 'Casa, Stanze & Mobili',
    subtitle: 'Ambienti di casa, arredamento ed elettrodomestici'
  },
  {
    id: 'wg-trasloco',
    level: 'A1.2',
    icon: '📦',
    title: 'WG, Affitto & Trasloco',
    subtitle: 'Cercare stanza, contratto, coinquilini e faccende'
  },
  {
    id: 'lavoro-quotidiano',
    level: 'A1.2',
    icon: '💼',
    title: 'Quotidiano, Lavoro & Tempo Libero',
    subtitle: 'Routine, professioni, ufficio e dopo-lavoro'
  },
  {
    id: 'acquisti-colori-meteo',
    level: 'A1.2',
    icon: '🌦️',
    title: 'Shopping, Vestiti, Colori & Meteo',
    subtitle: 'Negozio, taglie, prezzi, colori e parlare del tempo'
  },
  {
    id: 'verbi-a1-2',
    level: 'A1.2',
    icon: '🔄',
    title: 'Verbi Chiave A1.2 (Perfekt & Dativ)',
    subtitle: 'Separabili, irregolari, -ieren e verbi col Dativ'
  },

  // A2.1
  {
    id: 'salute-corpo',
    level: 'A2.1',
    icon: '🩺',
    title: 'Corpo, Salute & Medico',
    subtitle: 'Sintomi, farmacia, visite e benessere quotidiano'
  },
  {
    id: 'viaggi-natura',
    level: 'A2.1',
    icon: '🏔️',
    title: 'Viaggi, Hotel & Natura',
    subtitle: 'Vacanze, prenotazioni, montagna, lago e paesaggio'
  },
  {
    id: 'feste-emozioni',
    level: 'A2.1',
    icon: '🎉',
    title: 'Emozioni, Amicizia & Feste',
    subtitle: 'Stati d’animo, inviti, compleanni e relazioni'
  },
  {
    id: 'studio-digitale',
    level: 'A2.1',
    icon: '💻',
    title: 'Università, Studio & Digitale',
    subtitle: 'Esami, lezioni, laptop, app e vita da studente'
  },
  {
    id: 'aggettivi-opposti',
    level: 'A2.1',
    icon: '⚖️',
    title: 'Aggettivi Essenziali & Contrari',
    subtitle: 'Descrivere persone, luoghi, prezzi e sensazioni'
  },

  // A2.2
  {
    id: 'opinioni-comunicazione',
    level: 'A2.2',
    icon: '💬',
    title: 'Opinioni & Comunicazione',
    subtitle: 'Esprimere pareri, telefonare, dubitare e discutere'
  },
  {
    id: 'connettori-avverbi',
    level: 'A2.2',
    icon: '🧩',
    title: 'Connettori & Parole Collante',
    subtitle: 'Le parole che fanno suonare fluide le frasi B1/B2'
  },
  {
    id: 'verbi-b1-bridge',
    level: 'A2.2',
    icon: '🚀',
    title: 'Verbi Ponte A2 → B1',
    subtitle: 'Verbi ad altissima frequenza per fare il salto di livello'
  },
  {
    id: 'vita-germania',
    level: 'A2.2',
    icon: '🏛️',
    title: 'Vita in Germania, Burocrazia & Finanze',
    subtitle: 'Uffici, banca, contratti, tasse e società'
  }
];

export const GRAMMAR_GUIDES = {
  articles: [
    {
      art: 'der',
      color: 'der',
      title: 'Maschile (der)',
      rules: [
        'Giorni, mesi, stagioni: der Montag, der Juli, der Winter',
        'Meteo (quasi tutto): der Regen, der Schnee, der Wind (eccezione: die Sonne)',
        'Suffissi tipici: -er (der Lehrer), -ling, -ismus, -or (der Motor), -ist'
      ]
    },
    {
      art: 'die',
      color: 'die',
      title: 'Femminile (die)',
      rules: [
        '100% sicuro con: -ung (die Wohnung), -heit (die Gesundheit), -keit (die Möglichkeit), -schaft (die Freundschaft)',
        '100% sicuro con: -ion (die Station), -tät (die Universität), -ik (die Musik), -ei (die Bäckerei)',
        'Moltissimi nomi in -e: die Lampe, die Straße, die Küche (eccezioni: der Name, der Käse, das Ende)'
      ]
    },
    {
      art: 'das',
      color: 'das',
      title: 'Neutro (das)',
      rules: [
        'Diminutivi in -chen / -lein: das Brötchen, das Mädchen',
        'Verbi sostantivati: das Essen, das Leben, das Lernen',
        'Suffissi tipici: -ment (das Dokument), -um (das Studium, das Museum), -nis (spesso), prefisso Ge- (das Gespräch, das Geschäft)'
      ]
    },
    {
      art: 'REGOLA D’ORO',
      color: 'pl',
      title: 'Parole composte',
      rules: [
        'In tedesco comanda SEMPRE l’ultima parola!',
        'die Küche + der Tisch → der Küchentisch',
        'die Wohnung + die Suche → die Wohnungssuche',
        'das Haus + die Tür + der Schlüssel → der Haustürschlüssel'
      ]
    }
  ],
  perfekt: [
    {
      title: 'Quando si usa SEIN nel Perfekt?',
      items: [
        'Cambio di luogo (movimento da A a B): gehen → ist gegangen, fahren → ist gefahren, kommen → ist gekommen, fliegen → ist geflogen, umziehen → ist umgezogen',
        'Cambio di stato: aufstehen → ist aufgestanden, einschlafen → ist eingeschlafen, werden → ist geworden',
        'Eccezioni fisse da sapere a memoria: sein (ist gewesen), bleiben (ist geblieben), passieren (ist passiert)'
      ]
    },
    {
      title: 'Come si forma il Partizip II?',
      items: [
        'Regolari: ge- + radice + -(e)t → machen → gemacht, arbeiten → gearbeitet',
        'Verbi in -ieren: NIENTE ge-! → studieren → studiert, reparieren → repariert, telefonieren → telefoniert',
        'Prefissi inseparabili (be-, ver-, er-, ent-, ge-, zer-): NIENTE ge-! → verstehen → verstanden, besuchen → besucht, vergessen → vergessen',
        'Prefissi separabili (auf-, ein-, an-, mit-, um-, weg-): ge- in MEZZO! → aufstehen → aufgestanden, einkaufen → eingekauft, mitbringen → mitgebracht'
      ]
    }
  ],
  dativVerbs: [
    { verb: 'helfen', forms: 'hilft · hat geholfen', ex: 'Kannst du mir helfen?', it: 'aiutare qualcuno' },
    { verb: 'gefallen', forms: 'gefällt · hat gefallen', ex: 'Die Wohnung gefällt mir gut.', it: 'piacere (a qualcuno)' },
    { verb: 'schmecken', forms: 'schmeckt · hat geschmeckt', ex: 'Der Kuchen schmeckt uns sehr.', it: 'piacere (cibo/gusto)' },
    { verb: 'passen', forms: 'passt · hat gepasst', ex: 'Passt dir morgen um 15 Uhr?', it: 'andare bene / stare bene' },
    { verb: 'gehören', forms: 'gehört · hat gehört', ex: 'Wem gehört dieser Schlüssel?', it: 'appartenere a' },
    { verb: 'danken', forms: 'dankt · hat gedankt', ex: 'Ich danke dir für deine Hilfe.', it: 'ringraziare qualcuno' },
    { verb: 'gratulieren', forms: 'gratuliert · hat gratuliert', ex: 'Wir gratulieren ihm zur Prüfung.', it: 'fare gli auguri / congratularsi' },
    { verb: 'antworten', forms: 'antwortet · hat geantwortet', ex: 'Sie antwortet ihrer Freundin.', it: 'rispondere a qualcuno' },
    { verb: 'glauben', forms: 'glaubt · hat geglaubt', ex: 'Bitte glaub mir!', it: 'credere a qualcuno' },
    { verb: 'fehlen', forms: 'fehlt · hat gefehlt', ex: 'Du fehlst mir.', it: 'mancare a qualcuno' }
  ],
  falseFriends: [
    { de: 'bekommen', wrong: 'diventare (come EN become)', right: 'ricevere / ottenere (diventare = werden)' },
    { de: 'die Kantine / das Regal', wrong: 'cantina / regalo', right: 'mensa / scaffale (regalo = das Geschenk)' },
    { de: 'die Kamera / der Fotoapparat', wrong: 'camera da letto', right: 'fotocamera (camera = das Zimmer)' },
    { de: 'kalt', wrong: 'caldo', right: 'freddo! (caldo = warm / heiß)' },
    { de: 'die Firma', wrong: 'firma autografa', right: 'azienda / ditta (firma = die Unterschrift)' },
    { de: 'fast', wrong: 'veloce', right: 'quasi (veloce = schnell)' },
    { de: 'spenden', wrong: 'spendere soldi', right: 'donare (spendere = ausgeben)' },
    { de: 'sympathisch', wrong: 'simpatico (comico)', right: 'gradevole / che ispira fiducia (divertente = lustig)' }
  ],
  roadmap: [
    { stage: 'A1.1 → A1.2', words: '~650 parole', months: 'Mesi 1–4 (sei qui!)', pace: '8–10 parole nuove/giorno', desc: 'Sopravvivenza quotidiana, Perfekt, Dativ base, casa, città, lavoro.' },
    { stage: 'A2.1 → A2.2', words: '~1.300 parole', months: 'Mesi 5–9', pace: '8–10 parole nuove/giorno', desc: 'Conversazioni fluide su salute, viaggi, studio, opinioni, frasi secondarie (weil, dass, wenn).' },
    { stage: 'B1.1 → B1.2', words: '~2.400 parole', months: 'Mesi 10–16', pace: '8–10 parole nuove/giorno', desc: 'Autonomia reale in Germania: lavoro, università, notizie, discussioni e storie.' },
    { stage: 'B2.1 → B2.2', words: '~4.000 parole', months: 'Mesi 17–24', pace: '8–10 parole nuove/giorno', desc: 'Padronanza professionale e accademica, sfumature, argomentazione e ascolto nativo.' }
  ]
};
