# SalvaCopia 📋

A "local-first" clipboard manager built with Electron and Vite. It runs silently in the background and securely saves your entire clipboard history (Text, Links, Code, HTML, and Images) to a local SQLite database.

## 🚀 Features
- **Capture Everything:** Automatically saves plain text, code snippets, links, HTML, and image files directly from your clipboard.
- **Instant Search (Full-Text):** Leverages the power of SQLite FTS5 to find snippets among thousands of items in milliseconds.
- **Smart Deduplication:** Recognizes identical content and prevents duplicates by simply updating its usage timestamp.
- **Pin & Favorites:** Pin (`📌`) the items you use most frequently or mark them as favorites (`❤️`).
- **Premium UI:** Modern Dark Glassmorphism design, fully responsive and fluid.
- **Native Windows Integration:** Hides in the System Tray, supports the global shortcut `Ctrl+Shift+V`, and copies data back to the OS with a single click.
- **Export:** Export your history to JSON or CSV at any time.

## 💻 Tech Stack
- **Electron + Vite** (`electron-vite`) for a robust and modular architecture.
- **Vanilla JS + CSS:** No frontend frameworks (React/Vue/etc.) to ensure maximum lightness and fast startup times.
- **SQLite:** Local database engine via the `sqlite` and `sqlite3` packages.

## 🛠️ Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (Version 20+ recommended)
- Git

### Installation

1. Clone this repository:
   ```bash
   git clone https://github.com/your-username/salvacopia.git
   cd salvacopia
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

### 📦 Build (Create Windows Executable)
To create a standalone `.exe` setup file (NSIS) for Windows:

```bash
npm run package
```

You will find the generated setup file inside the `dist/` folder.

## 🔒 Privacy & Security
SalvaCopia is built with a strictly `local-first` architecture.
None of your clipboard data ever leaves your computer. The SQLite database is saved exclusively locally in your Windows `AppData` directory. The `.gitignore` file is configured to prevent accidental commits of your history database (`*.db`) to keep your private clipboard items secure.

---
*Designed as a permanent productivity utility for Windows.*
