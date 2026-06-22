import {
  schemas,
  tableData,
  indexes,
  buildIndexes,
  rebuildTableIndex,
  executeSql
} from './coreQueryEngine.js';

// Local variables mapping databases and history lists
export let databases = [
  { id: 'orders_db', name: 'orders_db', tableCount: 3, lastConnected: '2 hours ago' },
  { id: 'analytics', name: 'analytics', tableCount: 2, lastConnected: '1 day ago' },
  { id: 'users_db', name: 'users_db', tableCount: 2, lastConnected: '5 mins ago' },
  { id: 'logs', name: 'logs', tableCount: 1, lastConnected: '3 days ago' }
];

export let queryHistory = [
  { id: 'q1', sql: 'SELECT * FROM users LIMIT 100;', timestamp: '2026-06-22 14:10:00', rows: 5, database: 'orders_db' },
  { id: 'q2', sql: 'SELECT order_id, sum(price) FROM order_items GROUP BY order_id;', timestamp: '2026-06-22 14:05:00', rows: 5, database: 'orders_db' },
  { id: 'q3', sql: 'INSERT INTO users (email, role) VALUES (\'test@tablezero.dev\', \'admin\');', timestamp: '2026-06-22 13:45:00', rows: 1, database: 'orders_db' },
  { id: 'q4', sql: 'SELECT * FROM events WHERE event_name = \'click\' ORDER BY timestamp DESC;', timestamp: '2026-06-22 12:30:00', rows: 5, database: 'analytics' }
];

let replayInProgress = false;
let mutationCounter = 0;
const CHECKPOINT_THRESHOLD = 10;

// Re-expose schemas and tableData so they can be inspected in DBContext
export { schemas, tableData, indexes };

// Save everything to localStorage
export function saveToLocalStorage() {
  try {
    localStorage.setItem('tablezero_db', JSON.stringify({ schemas, tableData }));
    localStorage.setItem('tablezero_dbs_list', JSON.stringify(databases));
    localStorage.setItem('tablezero_history', JSON.stringify(queryHistory));
  } catch (err) {
    console.error('[BROWSER-PERSISTENCE] Failed to save to localStorage:', err.message);
  }
}

// Append mutation sql command to WAL log in localStorage
export function writeToWalBrowser(database, sql) {
  try {
    const existingWal = localStorage.getItem('tablezero_wal') || '';
    localStorage.setItem('tablezero_wal', existingWal + `${database}|${sql}\n`);
  } catch (err) {
    console.error('[BROWSER-WAL] Failed to write to browser WAL:', err.message);
  }
}

// Checkpoint: flush to localStorage and truncate WAL log
export function checkpointBrowser() {
  try {
    console.log('[BROWSER-WAL] Checkpoint started. Saving browser database state...');
    saveToLocalStorage();
    localStorage.setItem('tablezero_wal', '');
    mutationCounter = 0;
    console.log('[BROWSER-WAL] Checkpoint completed. Browser WAL cleared.');
  } catch (err) {
    console.error('[BROWSER-WAL] Checkpoint failed:', err.message);
  }
}

// Replay outstanding transactions from browser WAL log
export function replayWalBrowser() {
  if (replayInProgress) return;
  replayInProgress = true;
  try {
    const walLog = localStorage.getItem('tablezero_wal') || '';
    const lines = walLog.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length > 0) {
      console.log(`[BROWSER-WAL] Found WAL log with ${lines.length} uncheckpointed transaction(s). Replaying...`);
      let replayedCount = 0;
      for (const line of lines) {
        const pipeIdx = line.indexOf('|');
        if (pipeIdx === -1) continue;
        const dbName = line.substring(0, pipeIdx).trim();
        const sql = line.substring(pipeIdx + 1).trim();

        // Run statement internally (without trigger onMutate callback)
        executeSql(sql, dbName, databases, () => {}, null, null);
        replayedCount++;
      }
      console.log(`[BROWSER-WAL] Replayed ${replayedCount} transaction(s) successfully.`);
      checkpointBrowser();
    }
  } catch (err) {
    console.error('[BROWSER-WAL] Replay failed:', err.message);
  } finally {
    replayInProgress = false;
  }
}

// Load database from localStorage on startup
export function loadFromLocalStorage() {
  try {
    const savedDbStr = localStorage.getItem('tablezero_db');
    const savedDbsListStr = localStorage.getItem('tablezero_dbs_list');
    const savedHistoryStr = localStorage.getItem('tablezero_history');

    if (savedDbStr) {
      const persisted = JSON.parse(savedDbStr);
      if (persisted.schemas) {
        Object.keys(schemas).forEach(k => delete schemas[k]);
        Object.assign(schemas, persisted.schemas);
      }
      if (persisted.tableData) {
        Object.keys(tableData).forEach(k => delete tableData[k]);
        Object.assign(tableData, persisted.tableData);
      }
      console.log('[BROWSER-PERSISTENCE] Loaded database state from localStorage');
    } else {
      // First time initialization: write default databases to LocalStorage
      console.log('[BROWSER-PERSISTENCE] Initializing default database in localStorage...');
      saveToLocalStorage();
    }

    if (savedDbsListStr) {
      const persistedDbs = JSON.parse(savedDbsListStr);
      databases.splice(0, databases.length, ...persistedDbs);
    }

    if (savedHistoryStr) {
      const persistedHistory = JSON.parse(savedHistoryStr);
      queryHistory.splice(0, queryHistory.length, ...persistedHistory);
    }

    // Always rebuild indexes and replay WAL
    buildIndexes();
    replayWalBrowser();

    return true;
  } catch (err) {
    console.error('[BROWSER-PERSISTENCE] Failed to load from localStorage:', err.message);
  }
  return false;
}

// Execute query using browser client parameters
export function runQueryInBrowser(sql, databaseName) {
  const saveHistoryCallback = (stmt, db, rowsCount) => {
    const now = new Date();
    const formatTime = now.getFullYear() + '-' + 
      String(now.getMonth() + 1).padStart(2, '0') + '-' + 
      String(now.getDate()).padStart(2, '0') + ' ' + 
      String(now.getHours()).padStart(2, '0') + ':' + 
      String(now.getMinutes()).padStart(2, '0') + ':' + 
      String(now.getSeconds()).padStart(2, '0');

    const newLog = {
      id: 'q' + (queryHistory.length + 1),
      sql: stmt,
      timestamp: formatTime,
      rows: rowsCount,
      database: db
    };
    queryHistory.unshift(newLog);
    localStorage.setItem('tablezero_history', JSON.stringify(queryHistory));
  };

  const mutateCallback = (statements) => {
    if (replayInProgress) return;
    for (const stmt of statements) {
      const stmtLower = stmt.toLowerCase();
      const isMutation = stmtLower.startsWith('create table') ||
                         stmtLower.startsWith('insert into') ||
                         stmtLower.startsWith('update') ||
                         stmtLower.startsWith('delete from') ||
                         stmtLower.startsWith('drop table') ||
                         stmtLower.startsWith('truncate table') ||
                         stmtLower.startsWith('truncate ') ||
                         stmtLower.startsWith('alter table');
      if (isMutation) {
        writeToWalBrowser(databaseName, stmt);
        mutationCounter++;
      }
    }
    if (mutationCounter >= CHECKPOINT_THRESHOLD) {
      checkpointBrowser();
    } else {
      // Save lists immediately even if checkpoint hasn't flushed data tables,
      // so database schema counts are kept updated in databases list.
      localStorage.setItem('tablezero_dbs_list', JSON.stringify(databases));
    }
  };

  const checkpointCallback = () => {
    checkpointBrowser();
  };

  // Run the core query engine
  const result = executeSql(
    sql,
    databaseName,
    databases,
    saveHistoryCallback,
    mutateCallback,
    checkpointCallback
  );

  return result;
}
