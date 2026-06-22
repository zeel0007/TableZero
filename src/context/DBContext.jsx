import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  databases,
  queryHistory,
  schemas,
  tableData,
  loadFromLocalStorage,
  saveToLocalStorage,
  runQueryInBrowser
} from '../utils/browserQueryEngine.js';
import { rebuildTableIndex } from '../utils/coreQueryEngine.js';

const DBContext = createContext(null);

export const DBProvider = ({ children }) => {
  const [dbList, setDbList] = useState([]);
  const [activeDatabase, setActiveDatabase] = useState(null);
  const [tables, setTables] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  // Initialize browser database on mount
  useEffect(() => {
    loadFromLocalStorage();
    setDbList([...databases]);
    setHistory([...queryHistory]);
  }, []);

  const selectDatabase = (dbName) => {
    if (!dbName) {
      setActiveDatabase(null);
      setTables([]);
      return;
    }

    const db = dbList.find(d => d.name === dbName);
    setActiveDatabase(db || { name: dbName, tableCount: 0, lastConnected: 'just now' });
    setTables(schemas[dbName] || []);
  };

  const createDatabase = async (name) => {
    try {
      const cleanName = name.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
      if (dbList.find(db => db.name === cleanName)) {
        throw new Error('Database already exists');
      }

      const newDb = {
        id: cleanName,
        name: cleanName,
        tableCount: 0,
        lastConnected: 'just now'
      };
      
      databases.push(newDb);
      schemas[cleanName] = [];
      tableData[cleanName] = {};
      
      saveToLocalStorage();
      setDbList([...databases]);
      
      return { success: true, db: newDb };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const createTable = async (dbName, tableName, columns) => {
    try {
      const cleanTableName = tableName.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
      if (!schemas[dbName]) {
        schemas[dbName] = [];
      }

      if (schemas[dbName].find(t => t.name === cleanTableName)) {
        throw new Error('Table already exists');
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
      
      rebuildTableIndex(dbName, cleanTableName);

      // Update database table count
      const dbIdx = databases.findIndex(db => db.name === dbName);
      if (dbIdx !== -1) {
        databases[dbIdx].tableCount = schemas[dbName].length;
      }

      saveToLocalStorage();
      setDbList([...databases]);
      setTables([...schemas[dbName]]);
      
      return { success: true, table: newTable };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const runQuery = async (sql) => {
    if (!activeDatabase) {
      return { success: false, error: 'No active database selected' };
    }

    try {
      const result = runQueryInBrowser(sql, activeDatabase.name);
      
      // Update state arrays
      setHistory([...queryHistory]);
      setDbList([...databases]);
      setTables(schemas[activeDatabase.name] || []);
      
      return { success: true, result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  return (
    <DBContext.Provider value={{
      databases: dbList,
      activeDatabase,
      tables,
      queryHistory: history,
      loading,
      selectDatabase,
      createDatabase,
      createTable,
      runQuery,
      refreshDatabases: () => setDbList([...databases])
    }}>
      {children}
    </DBContext.Provider>
  );
};

export const useDB = () => {
  const context = useContext(DBContext);
  if (!context) {
    throw new Error('useDB must be used within a DBProvider');
  }
  return context;
};
