import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import Database from "better-sqlite3";

const isDev = process.env.NODE_ENV === "development";

// --- Offline sales queue -----------------------------------------------------
// A tiny local SQLite database (bundled via better-sqlite3, no server needed) that lives
// entirely inside the desktop app's own user-data folder. When the renderer can't reach
// the API (network drop, server restart, etc.), a completed sale is written here instead
// of being lost. Nothing about inventory, reports, or any other module is available
// offline — this queue exists for exactly one job: billing must never stop because the
// internet blipped. When connectivity returns, each queued sale is replayed against the
// real /api/sales endpoint in the order it was rung up.
let db: Database.Database;

function initDatabase() {
  const dbPath = path.join(app.getPath("userData"), "offline-queue.db");
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS pending_sales (
      id TEXT PRIMARY KEY,
      api_base TEXT NOT NULL,
      auth_token TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      last_error TEXT,
      synced_invoice_no TEXT
    );
  `);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: "ERA MART POS",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    win.loadURL("http://localhost:5173");
    win.webContents.openDevTools({ mode: "detach" });
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(() => {
  initDatabase();
  registerOfflineIpcHandlers();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

function registerOfflineIpcHandlers() {
  ipcMain.handle("offline:queue-sale", (_event, args: { apiBase: string; authToken: string; payload: unknown }) => {
    const id = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    db.prepare(
      `INSERT INTO pending_sales (id, api_base, auth_token, payload, created_at, status) VALUES (?, ?, ?, ?, ?, 'PENDING')`
    ).run(id, args.apiBase, args.authToken, JSON.stringify(args.payload), new Date().toISOString());
    return { id };
  });

  ipcMain.handle("offline:count-pending", () => {
    const row = db.prepare(`SELECT COUNT(*) as count FROM pending_sales WHERE status = 'PENDING'`).get() as { count: number };
    return row.count;
  });

  ipcMain.handle("offline:list-pending", () => {
    return db.prepare(`SELECT * FROM pending_sales ORDER BY created_at ASC`).all();
  });

  // Replays every pending sale against the real API, in the order it was created.
  // Uses Node's built-in fetch (bundled with Electron's Node runtime) — no extra HTTP lib
  // needed in the main process.
  ipcMain.handle("offline:sync", async () => {
    const pending = db.prepare(`SELECT * FROM pending_sales WHERE status = 'PENDING' ORDER BY created_at ASC`).all() as any[];
    const results = { synced: 0, failed: 0, errors: [] as string[] };

    for (const row of pending) {
      try {
        const response = await fetch(`${row.api_base}/sales`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${row.auth_token}` },
          body: row.payload,
        });

        if (!response.ok) {
          const body = await response.json().catch(() => ({ message: "Unknown error" }));
          throw new Error(body.message || `Server responded with ${response.status}`);
        }

        const data = await response.json();
        db.prepare(`UPDATE pending_sales SET status = 'SYNCED', synced_invoice_no = ? WHERE id = ?`).run(data.invoiceNo, row.id);
        results.synced++;
      } catch (err: any) {
        db.prepare(`UPDATE pending_sales SET last_error = ? WHERE id = ?`).run(err.message || String(err), row.id);
        results.failed++;
        results.errors.push(err.message || String(err));
      }
    }

    return results;
  });

  ipcMain.handle("offline:clear-synced", () => {
    db.prepare(`DELETE FROM pending_sales WHERE status = 'SYNCED'`).run();
  });
}
