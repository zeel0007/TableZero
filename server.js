import express from 'express';
import cors from 'cors';

const app = express();
const port = 3001;

app.use(cors());
app.use(express.json());

// In-memory state for mock databases
let databases = [
  { id: 'orders_db', name: 'orders_db', tableCount: 3, lastConnected: '2 hours ago' },
  { id: 'analytics', name: 'analytics', tableCount: 2, lastConnected: '1 day ago' },
  { id: 'users_db', name: 'users_db', tableCount: 2, lastConnected: '5 mins ago' },
  { id: 'logs', name: 'logs', tableCount: 1, lastConnected: '3 days ago' }
];

import { schemas, tableData, executeSql, loadFromDisk, saveToDisk, checkpoint } from './queryEngine.js';

// FEATURE 6: DATA PERSISTENCE — Load persisted state on startup
const loaded = loadFromDisk();
if (loaded) {
  // Rebuild the databases array from persisted schemas so table counts are accurate
  const persistedDbNames = Object.keys(schemas);
  // Update existing entries and add new ones
  for (const dbName of persistedDbNames) {
    const existing = databases.find(db => db.name === dbName);
    if (existing) {
      existing.tableCount = (schemas[dbName] || []).length;
    } else {
      databases.push({
        id: dbName,
        name: dbName,
        tableCount: (schemas[dbName] || []).length,
        lastConnected: 'restored'
      });
    }
  }
  console.log('[PERSISTENCE] Database state restored from db.json');
}

// In-memory query history
let queryHistory = [
  { id: 'q1', sql: 'SELECT * FROM users LIMIT 100;', timestamp: '2026-06-22 14:10:00', rows: 5, database: 'orders_db' },
  { id: 'q2', sql: 'SELECT order_id, sum(price) FROM order_items GROUP BY order_id;', timestamp: '2026-06-22 14:05:00', rows: 5, database: 'orders_db' },
  { id: 'q3', sql: 'INSERT INTO users (email, role) VALUES (\'test@tablezero.dev\', \'admin\');', timestamp: '2026-06-22 13:45:00', rows: 1, database: 'orders_db' },
  { id: 'q4', sql: 'SELECT * FROM events WHERE event_name = \'click\' ORDER BY timestamp DESC;', timestamp: '2026-06-22 12:30:00', rows: 5, database: 'analytics' },
  { id: 'q5', sql: 'SELECT url, count(*) FROM page_views GROUP BY url;', timestamp: '2026-06-22 11:15:00', rows: 3, database: 'analytics' },
  { id: 'q6', sql: 'SELECT * FROM system_logs WHERE level = \'ERROR\';', timestamp: '2026-06-22 10:00:00', rows: 2, database: 'logs' }
];


// Mock Auth
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  // Allow any login for mockup
  return res.json({
    token: 'mock-jwt-token-table-zero-2026',
    user: {
      username: username,
      avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`
    }
  });
});

// Databases API
app.get('/api/databases', (req, res) => {
  res.json(databases);
});

app.post('/api/databases', (req, res) => {
  const { name } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Database name is required' });
  }
  const cleanName = name.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
  if (databases.find(db => db.name === cleanName)) {
    return res.status(400).json({ error: 'Database already exists' });
  }

  const newDb = {
    id: cleanName,
    name: cleanName,
    tableCount: 0,
    lastConnected: 'just now'
  };
  databases.push(newDb);
  schemas[cleanName] = [];
  res.status(201).json(newDb);
});

// Tables API
app.get('/api/databases/:name/tables', (req, res) => {
  const dbName = req.params.name;
  const dbTables = schemas[dbName] || [];
  res.json(dbTables);
});

app.post('/api/databases/:name/tables', (req, res) => {
  const dbName = req.params.name;
  const { tableName, columns } = req.body;

  if (!databases.find(db => db.name === dbName)) {
    return res.status(404).json({ error: 'Database not found' });
  }

  if (!tableName || !columns || !Array.isArray(columns)) {
    return res.status(400).json({ error: 'Table name and column definitions are required' });
  }

  const cleanTableName = tableName.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
  if (!schemas[dbName]) {
    schemas[dbName] = [];
  }

  if (schemas[dbName].find(t => t.name === cleanTableName)) {
    return res.status(400).json({ error: 'Table already exists' });
  }

  const formattedColumns = columns.map(c => ({
    name: c.name,
    type: c.type || 'VARCHAR(255)',
    isPK: !!c.isPK,
    isFK: !!c.isFK,
    fkRef: c.fkRef || null
  }));

  const newTable = {
    name: cleanTableName,
    columns: formattedColumns
  };

  schemas[dbName].push(newTable);

  if (!tableData[dbName]) {
    tableData[dbName] = {};
  }
  tableData[dbName][cleanTableName] = [];

  // Update table count
  const dbIdx = databases.findIndex(db => db.name === dbName);
  if (dbIdx !== -1) {
    databases[dbIdx].tableCount = schemas[dbName].length;
  }

  res.status(201).json(newTable);
});

// History API
app.get('/api/queries', (req, res) => {
  res.json(queryHistory);
});

// Query Execution API
app.post('/api/queries', (req, res) => {
  const { sql, database } = req.body;
  if (!sql || !database) {
    return res.status(400).json({ error: 'SQL query and active database name are required' });
  }

  try {
    const result = executeSql(sql, database, databases, (stmt, db, rowsCount) => {
      saveQueryToHistory(stmt, db, rowsCount);
    });
    return res.json(result);
  } catch (err) {
    saveQueryToHistory(sql, database, 0);
    return res.status(400).json({ error: err.message });
  }
});

function saveQueryToHistory(sql, database, rowsCount) {
  const now = new Date();
  const formatTime = now.getFullYear() + '-' + 
    String(now.getMonth() + 1).padStart(2, '0') + '-' + 
    String(now.getDate()).padStart(2, '0') + ' ' + 
    String(now.getHours()).padStart(2, '0') + ':' + 
    String(now.getMinutes()).padStart(2, '0') + ':' + 
    String(now.getSeconds()).padStart(2, '0');

  const newLog = {
    id: 'q' + (queryHistory.length + 1),
    sql: sql,
    timestamp: formatTime,
    rows: rowsCount,
    database: database
  };

  queryHistory.unshift(newLog);
}


app.listen(port, () => {
  console.log(`TableZero API mock backend listening at http://localhost:${port}`);
});

// Graceful shutdown handling to ensure in-memory state is flushed to disk (checkpoint)
const gracefulShutdown = () => {
  console.log('\n[SERVER] Shutdown signal received. Performing final checkpoint...');
  try {
    checkpoint();
    console.log('[SERVER] Database state saved. Exiting.');
    process.exit(0);
  } catch (err) {
    console.error('[SERVER] Checkpoint failed during shutdown:', err.message);
    process.exit(1);
  }
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
