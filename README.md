# SalvaCopia 📋

Un gestore della cronologia degli appunti (Clipboard Manager) "local-first" costruito con Electron e Vite. Gira silenziosamente in background e salva l'intera cronologia dei tuoi appunti (Testo, Link, Codice, HTML e Immagini) in modo sicuro in un database SQLite locale.

## 🚀 Funzionalità
- **Cattura Tutto:** Salva automaticamente testo semplice, frammenti di codice, link, HTML e file di immagine direttamente negli appunti.
- **Ricerca Istantanea (Full-Text):** Sfrutta la potenza di SQLite FTS5 per ritrovare frammenti tra migliaia di elementi in millisecondi.
- **Deduplicazione Intelligente:** Riconosce i contenuti identici e non li duplica, aggiornandone semplicemente l'orario di utilizzo.
- **Fissa & Preferiti:** Blocca in alto (`Pin`) gli elementi che usi più spesso o marcali come preferiti (`Favorite`).
- **Interfaccia Premium:** Design moderno in stile Dark Glassmorphism, completamente responsivo.
- **Integrazione Nativa Windows:** Si nasconde nella System Tray, supporta la scorciatoia globale `Ctrl+Shift+V` e ri-copia i dati nel sistema operativo con un click.
- **Esportazione:** Puoi esportare in qualsiasi momento la tua cronologia in JSON o CSV.

## 💻 Tech Stack
- **Electron + Vite** (`electron-vite`) per un'architettura robusta e modulare.
- **Vanilla JS + CSS:** Nessun framework frontend (React/Vue/ecc.) per garantire la massima leggerezza e velocità all'avvio.
- **SQLite:** Motore di database locale tramite `sqlite` + `sqlite3`.

## 🛠️ Come iniziare

### Prerequisiti
- [Node.js](https://nodejs.org/) (Versione 20+ consigliata)
- Git

### Installazione

1. Clona questo repository:
   ```bash
   git clone https://github.com/tuo-username/salvacopia.git
   cd salvacopia
   ```

2. Installa le dipendenze:
   ```bash
   npm install
   ```

3. Avvia il server di sviluppo:
   ```bash
   npm run dev
   ```

### 📦 Build (Creare l'eseguibile Windows)
Per creare il file di installazione standalone `.exe` (NSIS) per Windows:

```bash
npm run package
```

Troverai il file di setup generato all'interno della cartella `dist/`.

## 🔒 Privacy & Sicurezza
SalvaCopia è progettato con l'architettura `local-first` in mente. 
Nessun dato del tuo clipboard lascia mai il tuo computer. Il database SQLite viene salvato esclusivamente in locale nella directory `AppData` del tuo utente Windows. Il file `.gitignore` è configurato per impedire il commit accidentale del database della cronologia (`*.db`) per mantenere i tuoi appunti al sicuro.

---
*Progettato come utility di produttività permanente per Windows.*
