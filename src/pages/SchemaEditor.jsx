import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDB } from '../context/DBContext';
import TableCard from '../components/TableCard';
import { Plus, X, List, Eye, Terminal, History, ChevronRight } from 'lucide-react';

export default function SchemaEditor() {
  const { name: dbRouteName } = useParams();
  const navigate = useNavigate();
  const { 
    activeDatabase, 
    tables, 
    selectDatabase, 
    createTable, 
    loading 
  } = useDB();

  const [highlightedTable, setHighlightedTable] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  
  // Table creation form states
  const [tableName, setTableName] = useState('');
  const [columns, setColumns] = useState([
    { name: 'id', type: 'INT', isPK: true, isFK: false, fkRef: '' }
  ]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (dbRouteName && (!activeDatabase || activeDatabase.name !== dbRouteName)) {
      selectDatabase(dbRouteName);
    }
  }, [dbRouteName, activeDatabase, selectDatabase]);

  // Pre-defined layout grid positions for schema canvas cards
  const cardPositions = [
    { x: 30, y: 50 },    // Table 1 (left)
    { x: 340, y: 130 },  // Table 2 (middle)
    { x: 650, y: 50 },   // Table 3 (right)
    { x: 340, y: 390 },  // Table 4 (below middle)
    { x: 30, y: 390 },   // Table 5 (below left)
    { x: 650, y: 390 },  // Table 6 (below right)
  ];

  const getTablePosition = (index) => {
    return cardPositions[index % cardPositions.length];
  };

  const handleAddColumnField = () => {
    setColumns([...columns, { name: '', type: 'VARCHAR(255)', isPK: false, isFK: false, fkRef: '' }]);
  };

  const handleRemoveColumnField = (idx) => {
    setColumns(columns.filter((_, i) => i !== idx));
  };

  const handleColChange = (idx, field, value) => {
    const updated = [...columns];
    updated[idx][field] = value;
    setColumns(updated);
  };

  const handleCreateTableSubmit = async (e) => {
    e.preventDefault();
    if (!tableName) {
      setFormError('Table name is required');
      return;
    }
    
    const invalidCol = columns.find(c => !c.name);
    if (invalidCol) {
      setFormError('All columns must have names');
      return;
    }

    setFormError('');
    const dbName = activeDatabase?.name || dbRouteName;
    const res = await createTable(dbName, tableName, columns);
    if (res.success) {
      setTableName('');
      setColumns([{ name: 'id', type: 'INT', isPK: true, isFK: false, fkRef: '' }]);
      setModalOpen(false);
    } else {
      setFormError(res.error || 'Failed to create table');
    }
  };

  // Helper to draw FK relationship lines
  const renderRelations = () => {
    const lines = [];

    tables.forEach((table, sourceIdx) => {
      table.columns.forEach((col) => {
        if (col.isFK && col.fkRef) {
          // Parse e.g., "users.id"
          const targetTableName = col.fkRef.split('.')[0];
          const targetIdx = tables.findIndex(t => t.name === targetTableName);
          
          if (targetIdx !== -1) {
            const sourcePos = getTablePosition(sourceIdx);
            const targetPos = getTablePosition(targetIdx);

            // Card dimensions are: Width 240px, Height roughly ~180px
            // Calculate anchor points (draw line from source left edge to target right edge or vice versa)
            let startX, startY, endX, endY;

            if (sourcePos.x > targetPos.x) {
              // Target is to the left: draw from Source Left to Target Right
              startX = sourcePos.x;
              startY = sourcePos.y + 70;
              endX = targetPos.x + 240;
              endY = targetPos.y + 70;
            } else {
              // Target is to the right: draw from Source Right to Target Left
              startX = sourcePos.x + 240;
              startY = sourcePos.y + 70;
              endX = targetPos.x;
              endY = targetPos.y + 70;
            }

            const midX = (startX + endX) / 2;
            const midY = (startY + endY) / 2;

            lines.push(
              <g key={`${table.name}-${col.name}-${targetTableName}`}>
                {/* Dashed Line */}
                <path 
                  d={`M ${startX} ${startY} L ${endX} ${endY}`} 
                  fill="none" 
                  stroke="#D98C2B" 
                  strokeWidth="2" 
                  strokeDasharray="6,4" 
                  className="transition-all duration-300"
                />
                {/* FK Label Badge */}
                <foreignObject 
                  x={midX - 18} 
                  y={midY - 10} 
                  width="36" 
                  height="20"
                >
                  <div className="bg-amber border border-[#4A6FA5] rounded text-[9px] font-mono text-white font-extrabold text-center leading-4 select-none">
                    FK
                  </div>
                </foreignObject>
              </g>
            );
          }
        }
      });
    });

    return lines;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Database Context Header / Secondary Tab Bar */}
      <div className="flex justify-between items-center mb-6 border-b border-[#4A6FA5]/25 pb-3">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-1 text-slate-grey font-mono text-xs">
            <span className="font-semibold text-navy uppercase">Cluster Node:</span>
            <span>sqlite-memory://{activeDatabase?.name}</span>
          </div>

          {/* Sub Navigation tabs */}
          <div className="flex border border-[#4A6FA5] rounded-[6px] overflow-hidden text-xs bg-white">
            <span className="bg-[#1B2A41] text-white px-3 py-1.5 font-sans font-bold flex items-center gap-1">
              <Eye size={13} />
              Schema Browser
            </span>
            <Link 
              to={`/database/${dbRouteName}/editor`} 
              className="text-slate-grey hover:bg-[#EAF1F7]/50 hover:text-navy px-3 py-1.5 font-sans font-medium flex items-center gap-1 border-l border-[#4A6FA5]/20"
            >
              <Terminal size={13} />
              Query Editor
            </Link>
            <Link 
              to={`/database/${dbRouteName}/history`} 
              className="text-slate-grey hover:bg-[#EAF1F7]/50 hover:text-navy px-3 py-1.5 font-sans font-medium flex items-center gap-1 border-l border-[#4A6FA5]/20"
            >
              <History size={13} />
              Query History
            </Link>
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={() => setModalOpen(true)}
          className="rounded-full bg-amber hover:bg-amber/90 active:scale-95 text-white font-bold px-4 py-1.5 text-xs uppercase tracking-wider shadow font-sans border border-amber flex items-center gap-1.5 transition-all cursor-pointer"
        >
          <Plus size={13} className="stroke-[2.5]" />
          <span>New table</span>
        </button>
      </div>

      {/* Main Workspace: Left sidebar & right canvas */}
      <div className="flex flex-grow bg-white border-blueprint rounded-[10px] overflow-hidden min-h-[560px]">
        {/* Left sidebar: Listing tables */}
        <div className="w-[200px] border-r border-[#4A6FA5] bg-[#EAF1F7]/25 flex flex-col shrink-0">
          <div className="px-4 py-3 bg-[#1B2A41]/5 border-b border-[#4A6FA5]/20 text-xs font-mono font-bold text-navy flex items-center gap-1.5">
            <List size={13} className="text-[#4A6FA5]" />
            <span>TABLES ({tables.length})</span>
          </div>
          <div className="p-2 overflow-auto flex-grow flex flex-col gap-1">
            {tables.length === 0 ? (
              <span className="text-[10px] text-slate-grey p-3 font-mono">No tables defined yet.</span>
            ) : (
              tables.map((table) => (
                <button
                  key={table.name}
                  onClick={() => setHighlightedTable(highlightedTable === table.name ? null : table.name)}
                  className={`w-full text-left font-mono text-xs px-3 py-2 rounded transition-colors flex items-center justify-between ${
                    highlightedTable === table.name
                      ? 'bg-amber/10 border border-amber/40 text-amber font-semibold'
                      : 'hover:bg-[#EAF1F7]/60 text-navy border border-transparent'
                  }`}
                >
                  <span className="truncate">{table.name}</span>
                  <ChevronRight size={12} className={highlightedTable === table.name ? 'text-amber' : 'text-slate-grey/40'} />
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Canvas: Floating table Cards */}
        <div className="flex-grow relative overflow-auto bg-[#EAF1F7]/10 bg-graph-paper min-h-[500px]">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-slate-grey">
              COMPILING SCHEMA SCHEMATIC...
            </div>
          ) : tables.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-grey">
              <Eye size={36} className="stroke-[1.2] mb-2 text-[#4A6FA5]" />
              <p className="font-mono text-xs">No tables in this database.</p>
              <button 
                onClick={() => setModalOpen(true)}
                className="mt-2 text-xs font-mono text-amber hover:underline"
              >
                CREATE TABLE &rarr;
              </button>
            </div>
          ) : (
            <div className="absolute w-[950px] h-[650px] p-8">
              {/* Dynamic SVG Relation Connections */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                {renderRelations()}
              </svg>

              {/* Render Table Cards */}
              {tables.map((table, idx) => (
                <TableCard
                  key={table.name}
                  table={table}
                  position={getTablePosition(idx)}
                  isHighlighted={highlightedTable === table.name}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* New Table Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-[#1B2A41]/40 backdrop-blur-[1px] flex items-center justify-center z-50 animate-fade-in">
          <div className="card-blueprint bg-white w-full max-w-[550px] overflow-hidden shadow-2xl relative">
            
            {/* Modal Title Bar */}
            <div className="bg-[#1B2A41] text-white px-5 py-3 flex items-center justify-between border-b border-[#4A6FA5]">
              <span className="font-mono font-bold text-xs uppercase tracking-wider">CREATE TABLE DEFINITION</span>
              <button 
                onClick={() => { setModalOpen(false); setFormError(''); setTableName(''); }}
                className="text-slate-grey hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateTableSubmit} className="p-5 flex flex-col gap-4 max-h-[500px] overflow-y-auto">
              {formError && (
                <div className="bg-red-50 text-red-700 text-xs font-mono p-2.5 rounded border border-red-300">
                  {formError}
                </div>
              )}

              {/* Table Name Input */}
              <div className="flex flex-col gap-1">
                <label className="font-mono text-xs text-navy font-bold">TABLE NAME:</label>
                <input 
                  type="text" 
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="e.g. products"
                  className="w-full px-3 py-1.5 rounded border border-[#4A6FA5] font-mono text-xs text-navy placeholder-[#6B7A8D]/45 focus:outline-none focus:border-amber focus:ring-1 focus:ring-amber bg-white"
                />
              </div>

              {/* Columns Builder */}
              <div className="flex flex-col gap-2 mt-2">
                <div className="flex justify-between items-center border-b border-[#4A6FA5]/25 pb-1">
                  <span className="font-mono text-xs text-navy font-bold">COLUMNS DEFINITIONS</span>
                  <button
                    type="button"
                    onClick={handleAddColumnField}
                    className="text-[10px] font-mono text-amber hover:underline flex items-center gap-0.5"
                  >
                    + Add Column
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {columns.map((col, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2 bg-[#EAF1F7]/30 p-2 rounded border border-[#4A6FA5]/10">
                      
                      {/* Name */}
                      <input 
                        type="text"
                        value={col.name}
                        onChange={(e) => handleColChange(idx, 'name', e.target.value)}
                        placeholder="col_name"
                        className="flex-grow min-w-[90px] px-2 py-1 rounded border border-[#4A6FA5]/40 font-mono text-xs text-navy"
                      />

                      {/* Type */}
                      <select
                        value={col.type}
                        onChange={(e) => handleColChange(idx, 'type', e.target.value)}
                        className="px-2 py-1 rounded border border-[#4A6FA5]/40 font-mono text-xs text-navy bg-white"
                      >
                        <option value="INT">INT</option>
                        <option value="VARCHAR(50)">VARCHAR(50)</option>
                        <option value="VARCHAR(255)">VARCHAR(255)</option>
                        <option value="DECIMAL(10,2)">DECIMAL(10,2)</option>
                        <option value="TEXT">TEXT</option>
                        <option value="TIMESTAMP">TIMESTAMP</option>
                      </select>

                      {/* PK */}
                      <label className="flex items-center gap-1 font-mono text-[10px] text-navy select-none">
                        <input 
                          type="checkbox"
                          checked={col.isPK}
                          onChange={(e) => handleColChange(idx, 'isPK', e.target.checked)}
                          className="accent-amber"
                        />
                        PK
                      </label>

                      {/* FK */}
                      <label className="flex items-center gap-1 font-mono text-[10px] text-navy select-none">
                        <input 
                          type="checkbox"
                          checked={col.isFK}
                          onChange={(e) => handleColChange(idx, 'isFK', e.target.checked)}
                          className="accent-amber"
                        />
                        FK
                      </label>

                      {/* FK Reference Target */}
                      {col.isFK && (
                        <input 
                          type="text"
                          value={col.fkRef}
                          onChange={(e) => handleColChange(idx, 'fkRef', e.target.value)}
                          placeholder="target_table.id"
                          className="w-[110px] px-2 py-0.5 rounded border border-[#4A6FA5]/40 font-mono text-[10px] text-navy"
                        />
                      )}

                      {/* Remove button */}
                      {columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColumnField(idx)}
                          className="text-red-500 hover:text-red-700 text-xs font-mono ml-auto"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 mt-4 pt-3 border-t border-[#4A6FA5]/15">
                <button
                  type="button"
                  onClick={() => { setModalOpen(false); setFormError(''); setTableName(''); }}
                  className="rounded-full border border-[#4A6FA5] text-slate-grey hover:text-navy hover:bg-[#EAF1F7]/50 font-semibold px-4 py-1.5 text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-amber text-white border border-amber hover:bg-amber/90 font-bold px-4 py-1.5 text-xs uppercase tracking-wider shadow transition-colors"
                >
                  Create Table
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
