import java.util.*;
import java.util.regex.*;

/**
 * TableZero Standalone Database Engine
 * 
 * An in-memory relational query processor supporting SQL commands:
 * - CREATE TABLE <name> (<cols...>)
 * - INSERT INTO <name> [(<cols...>)] VALUES (<vals...>), ...
 * - SELECT <cols...> FROM <name>
 * - UPDATE <name> SET <col> = <val>... [WHERE <col> = <val>]
 * - DELETE FROM <name> [WHERE <col> = <val>]
 * - DROP TABLE <name>
 * - TRUNCATE TABLE <name>
 */
public class DatabaseEngine {

    // --- Structural Model Classes ---
    
    public static class Column {
        public String name;
        public String type;
        public boolean isPK;
        public boolean isFK;
        public String fkRef;

        public Column(String name, String type, boolean isPK, boolean isFK, String fkRef) {
            this.name = name;
            this.type = type;
            this.isPK = isPK;
            this.isFK = isFK;
            this.fkRef = fkRef;
        }
    }

    public static class Table {
        public String name;
        public List<Column> columns;
        public List<List<String>> rows;

        public Table(String name, List<Column> columns) {
            this.name = name;
            this.columns = columns;
            this.rows = new ArrayList<>();
        }

        public int getColumnIndex(String colName) {
            for (int i = 0; i < columns.size(); i++) {
                if (columns.get(i).name.equalsIgnoreCase(colName)) {
                    return i;
                }
            }
            return -1;
        }
    }

    public static class Database {
        public String name;
        public Map<String, Table> tables;

        public Database(String name) {
            this.name = name;
            this.tables = new HashMap<>();
        }
    }

    public static class QueryResult {
        public List<String> headers;
        public List<List<String>> rows;
        public int rowsAffected;
        public long executionTimeMs;
        public String message;

        public QueryResult() {
            this.headers = new ArrayList<>();
            this.rows = new ArrayList<>();
            this.rowsAffected = 0;
            this.executionTimeMs = 0;
            this.message = null;
        }
    }

    // --- State and Engine Store ---
    
    private final Map<String, Database> databases;

    public DatabaseEngine() {
        this.databases = new HashMap<>();
    }

    public Database getOrCreateDatabase(String name) {
        String cleanName = name.trim().toLowerCase();
        if (!databases.containsKey(cleanName)) {
            databases.put(cleanName, new Database(cleanName));
        }
        return databases.get(cleanName);
    }

    public Database getDatabase(String name) {
        String cleanName = name.trim().toLowerCase();
        if (!databases.containsKey(cleanName)) {
            throw new IllegalArgumentException("Database \"" + name + "\" does not exist.");
        }
        return databases.get(cleanName);
    }

    // --- Parser Helpers ---

    public static List<String> parseSqlValues(String valuesStr) {
        List<String> values = new ArrayList<>();
        StringBuilder currentVal = new StringBuilder();
        boolean inQuotes = false;
        char quoteChar = '\0';

        for (int i = 0; i < valuesStr.length(); i++) {
            char c = valuesStr.charAt(i);
            if ((c == '\'' || c == '"') && (i == 0 || valuesStr.charAt(i - 1) != '\\')) {
                if (inQuotes && c == quoteChar) {
                    inQuotes = false;
                } else if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = c;
                }
            } else if (c == ',' && !inQuotes) {
                values.add(cleanVal(currentVal.toString()));
                currentVal = new StringBuilder();
            } else {
                currentVal.append(c);
            }
        }
        values.add(cleanVal(currentVal.toString()));
        return values;
    }

    public static String cleanVal(String val) {
        String cleaned = val.trim();
        if ((cleaned.startsWith("'") && cleaned.endsWith("'")) || (cleaned.startsWith("\"") && cleaned.endsWith("\""))) {
            cleaned = cleaned.substring(1, cleaned.length() - 1);
        }
        return cleaned;
    }

    // --- Execution Dispatcher ---

    public QueryResult executeSql(String sql, String activeDbName) {
        String[] statements = sql.split(";");
        QueryResult finalResult = null;

        for (String stmt : statements) {
            stmt = stmt.trim();
            if (stmt.isEmpty()) continue;

            String stmtClean = stmt;
            String stmtLower = stmtClean.toLowerCase();

            long startTime = System.currentTimeMillis();

            if (stmtLower.startsWith("create table")) {
                finalResult = executeCreateTable(stmtClean, activeDbName);
            } else if (stmtLower.startsWith("insert into")) {
                finalResult = executeInsert(stmtClean, activeDbName);
            } else if (stmtLower.startsWith("select")) {
                finalResult = executeSelect(stmtClean, activeDbName);
            } else if (stmtLower.startsWith("update")) {
                finalResult = executeUpdate(stmtClean, activeDbName);
            } else if (stmtLower.startsWith("delete from")) {
                finalResult = executeDelete(stmtClean, activeDbName);
            } else if (stmtLower.startsWith("drop table")) {
                finalResult = executeDropTable(stmtClean, activeDbName);
            } else if (stmtLower.startsWith("truncate table") || stmtLower.startsWith("truncate ")) {
                finalResult = executeTruncateTable(stmtClean, activeDbName);
            } else {
                throw new IllegalArgumentException("Statement unsupported in Java database engine. " +
                        "Use CREATE TABLE, INSERT INTO, SELECT, UPDATE, DELETE FROM, DROP TABLE, or TRUNCATE TABLE.");
            }

            long endTime = System.currentTimeMillis();
            if (finalResult != null) {
                finalResult.executionTimeMs = Math.max(1, endTime - startTime);
            }
        }

        if (finalResult == null) {
            throw new IllegalArgumentException("No SQL statements found.");
        }
        return finalResult;
    }

    // --- Statement Processors ---

    private QueryResult executeCreateTable(String stmt, String activeDbName) {
        Pattern p = Pattern.compile("create\\s+table\\s+(\\w+)", Pattern.CASE_INSENSITIVE);
        Matcher m = p.matcher(stmt);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid CREATE TABLE statement.");
        }
        String tableName = m.group(1).toLowerCase();
        
        int firstParen = stmt.indexOf('(');
        int lastParen = stmt.lastIndexOf(')');
        if (firstParen == -1 || lastParen == -1 || lastParen <= firstParen) {
            throw new IllegalArgumentException("Syntax Error: Missing or invalid column parentheses in CREATE TABLE.");
        }
        String colsStr = stmt.substring(firstParen + 1, lastParen);


        // Split columns by comma that is NOT inside parentheses
        String[] colDefs = colsStr.split(",(?![^(]*\\))");

        List<Column> columns = new ArrayList<>();
        for (String colDef : colDefs) {
            colDef = colDef.trim();
            String[] parts = colDef.split("\\s+");
            String name = parts[0];
            String type = parts.length > 1 ? parts[1] : "VARCHAR(255)";
            boolean isPK = name.equalsIgnoreCase("id");
            columns.add(new Column(name, type, isPK, false, null));
        }

        Database db = getOrCreateDatabase(activeDbName);
        if (db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" already exists in database \"" + activeDbName + "\".");
        }

        Table newTable = new Table(tableName, columns);
        db.tables.put(tableName, newTable);

        QueryResult res = new QueryResult();
        res.message = "Table \"" + tableName + "\" created successfully.";
        return res;
    }

    private QueryResult executeInsert(String stmt, String activeDbName) {
        // Split insert and values part
        String[] parts = stmt.split("(?i)\\bvalues\\b");
        if (parts.length < 2) {
            throw new IllegalArgumentException("Syntax Error: Missing VALUES keyword in INSERT statement.");
        }
        
        String insertPart = parts[0].trim();
        Pattern p = Pattern.compile("insert\\s+into\\s+(\\w+)", Pattern.CASE_INSENSITIVE);
        Matcher m = p.matcher(insertPart);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid INSERT INTO statement.");
        }
        String tableName = m.group(1).toLowerCase();

        List<String> insertCols = new ArrayList<>();
        Pattern colsPattern = Pattern.compile("\\((.*?)\\)");
        Matcher colsMatcher = colsPattern.matcher(insertPart);
        if (colsMatcher.find()) {
            String[] colNames = colsMatcher.group(1).split(",");
            for (String colName : colNames) {
                insertCols.add(colName.trim().toLowerCase());
            }
        }

        Database db = getDatabase(activeDbName);
        if (!db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" does not exist in database \"" + activeDbName + "\".");
        }
        Table table = db.tables.get(tableName);

        // Reassemble the values part in case 'values' was a substring in values
        StringBuilder valuesPartBuilder = new StringBuilder();
        for (int i = 1; i < parts.length; i++) {
            if (i > 1) valuesPartBuilder.append("values");
            valuesPartBuilder.append(parts[i]);
        }
        String valuesPart = valuesPartBuilder.toString().trim();

        List<List<String>> allInsertVals = new ArrayList<>();
        Pattern tuplePattern = Pattern.compile("\\((.*?)\\)");
        Matcher tupleMatcher = tuplePattern.matcher(valuesPart);
        while (tupleMatcher.find()) {
            allInsertVals.add(parseSqlValues(tupleMatcher.group(1)));
        }

        if (allInsertVals.isEmpty()) {
            throw new IllegalArgumentException("Syntax Error: No values specified after VALUES keyword.");
        }

        int countInserted = 0;
        for (List<String> insertVals : allInsertVals) {
            List<String> newRow = new ArrayList<>(Collections.nCopies(table.columns.size(), null));
            
            if (!insertCols.isEmpty()) {
                if (insertCols.size() != insertVals.size()) {
                    throw new IllegalArgumentException("Column count (" + insertCols.size() + ") does not match value count (" + insertVals.size() + ").");
                }
                for (int i = 0; i < insertCols.size(); i++) {
                    String colName = insertCols.get(i);
                    int colIdx = table.getColumnIndex(colName);
                    if (colIdx == -1) {
                        throw new IllegalArgumentException("Column \"" + colName + "\" does not exist in table \"" + tableName + "\".");
                    }
                    newRow.set(colIdx, insertVals.get(i));
                }
            } else {
                if (insertVals.size() != table.columns.size()) {
                    throw new IllegalArgumentException("Table \"" + tableName + "\" has " + table.columns.size() 
                            + " columns, but " + insertVals.size() + " values were provided.");
                }
                for (int i = 0; i < insertVals.size(); i++) {
                    newRow.set(i, insertVals.get(i));
                }
            }
            table.rows.add(newRow);
            countInserted++;
        }

        QueryResult res = new QueryResult();
        res.rowsAffected = countInserted;
        res.message = countInserted + " rows inserted successfully.";
        return res;
    }

    private QueryResult executeSelect(String stmt, String activeDbName) {
        String[] orderParts = stmt.split("(?i)\\border\\s+by\\b");
        String selectAndWherePart = orderParts[0].trim();

        String orderCol = null;
        String orderDir = "asc";
        if (orderParts.length > 1) {
            String orderExpr = orderParts[1].trim();
            String[] exprParts = orderExpr.split("\\s+");
            orderCol = exprParts[0].replace(";", "").trim().toLowerCase();
            if (exprParts.length > 1) {
                orderDir = exprParts[1].replace(";", "").trim().toLowerCase();
            }
        }

        String[] whereParts = selectAndWherePart.split("(?i)\\bwhere\\b");
        String selectPart = whereParts[0].trim();

        String whereCol = null;
        String whereVal = null;
        if (whereParts.length > 1) {
            Pattern whereP = Pattern.compile("(\\w+)\\s*=\\s*(.*)", Pattern.DOTALL);
            Matcher whereM = whereP.matcher(whereParts[1].trim());
            if (whereM.find()) {
                whereCol = whereM.group(1).toLowerCase();
                whereVal = cleanVal(whereM.group(2).replace(";", ""));
            }
        }

        Pattern p = Pattern.compile("select\\s+(.*?)\\s+from\\s+(\\w+)", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
        Matcher m = p.matcher(selectPart);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid SELECT statement.");
        }
        String selectColsStr = m.group(1).trim();
        String tableName = m.group(2).toLowerCase();

        Database db = getDatabase(activeDbName);
        if (!db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" does not exist in database \"" + activeDbName + "\".");
        }
        Table table = db.tables.get(tableName);

        // Filter rows first
        List<List<String>> filteredRows = new ArrayList<>();
        int whereColIdx = whereCol != null ? table.getColumnIndex(whereCol) : -1;
        if (whereCol != null && whereColIdx == -1) {
            throw new IllegalArgumentException("Column \"" + whereCol + "\" does not exist in table \"" + tableName + "\".");
        }

        for (List<String> row : table.rows) {
            if (whereCol != null) {
                String val = row.get(whereColIdx);
                if (val != null && val.equalsIgnoreCase(whereVal)) {
                    filteredRows.add(new ArrayList<>(row));
                }
            } else {
                filteredRows.add(new ArrayList<>(row));
            }
        }

        // Sort rows next
        if (orderCol != null) {
            final int sortColIdx = table.getColumnIndex(orderCol);
            if (sortColIdx == -1) {
                throw new IllegalArgumentException("Column \"" + orderCol + "\" does not exist in table \"" + tableName + "\".");
            }
            final String direction = orderDir;
            filteredRows.sort((a, b) -> {
                String valA = a.get(sortColIdx);
                String valB = b.get(sortColIdx);
                if (valA == null) valA = "";
                if (valB == null) valB = "";
                
                try {
                    double numA = Double.parseDouble(valA);
                    double numB = Double.parseDouble(valB);
                    return direction.equals("desc") ? Double.compare(numB, numA) : Double.compare(numA, numB);
                } catch (NumberFormatException e) {
                    return direction.equals("desc") ? valB.compareToIgnoreCase(valA) : valA.compareToIgnoreCase(valB);
                }
            });
        }

        QueryResult res = new QueryResult();
        if (selectColsStr.equals("*")) {
            for (Column col : table.columns) {
                res.headers.add(col.name);
            }
            res.rows = filteredRows;
        } else {
            String[] selectCols = selectColsStr.split(",");
            List<Integer> colIndices = new ArrayList<>();
            for (String colName : selectCols) {
                colName = colName.trim();
                int idx = table.getColumnIndex(colName);
                if (idx == -1) {
                    throw new IllegalArgumentException("Column \"" + colName + "\" does not exist in table \"" + tableName + "\".");
                }
                colIndices.add(idx);
                res.headers.add(table.columns.get(idx).name);
            }
            for (List<String> row : filteredRows) {
                List<String> newRow = new ArrayList<>();
                for (int idx : colIndices) {
                    newRow.add(row.get(idx));
                }
                res.rows.add(newRow);
            }
        }
        res.rowsAffected = res.rows.size();
        return res;
    }


    private QueryResult executeUpdate(String stmt, String activeDbName) {
        // Split update and where parts
        String[] whereParts = stmt.split("(?i)\\bwhere\\b");
        String updatePart = whereParts[0].trim();
        Pattern p = Pattern.compile("update\\s+(\\w+)\\s+set\\s+(.*)", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
        Matcher m = p.matcher(updatePart);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid UPDATE statement.");
        }
        String tableName = m.group(1).toLowerCase();
        String assignmentsStr = m.group(2);

        String whereCol = null;
        String whereVal = null;
        if (whereParts.length > 1) {
            Pattern whereP = Pattern.compile("(\\w+)\\s*=\\s*(.*)", Pattern.DOTALL);
            Matcher whereM = whereP.matcher(whereParts[1].trim());
            if (!whereM.find()) {
                throw new IllegalArgumentException("Syntax Error: Invalid WHERE clause in UPDATE statement.");
            }
            whereCol = whereM.group(1).toLowerCase();
            whereVal = cleanVal(whereM.group(2));
        }

        Database db = getDatabase(activeDbName);
        if (!db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" does not exist in database \"" + activeDbName + "\".");
        }
        Table table = db.tables.get(tableName);

        // Parse assignments
        String[] assignmentsArray = assignmentsStr.split(",");
        class Assignment {
            final int colIdx;
            final String val;
            Assignment(int colIdx, String val) {
                this.colIdx = colIdx;
                this.val = val;
            }
        }
        List<Assignment> assignments = new ArrayList<>();
        for (String assign : assignmentsArray) {
            int eqIdx = assign.indexOf('=');
            if (eqIdx == -1) {
                throw new IllegalArgumentException("Syntax Error: Invalid assignments in SET clause.");
            }
            String colName = assign.substring(0, eqIdx).trim();
            String colVal = cleanVal(assign.substring(eqIdx + 1));
            int colIdx = table.getColumnIndex(colName);
            if (colIdx == -1) {
                throw new IllegalArgumentException("Column \"" + colName + "\" does not exist in table \"" + tableName + "\".");
            }
            assignments.add(new Assignment(colIdx, colVal));
        }

        int countUpdated = 0;
        int colIdxFilter = -1;
        if (whereCol != null) {
            colIdxFilter = table.getColumnIndex(whereCol);
            if (colIdxFilter == -1) {
                throw new IllegalArgumentException("Column \"" + whereCol + "\" does not exist in table \"" + tableName + "\".");
            }
        }

        for (List<String> row : table.rows) {
            boolean shouldUpdate = false;
            if (whereCol != null) {
                String val = row.get(colIdxFilter);
                if (val != null && val.equalsIgnoreCase(whereVal)) {
                    shouldUpdate = true;
                }
            } else {
                shouldUpdate = true;
            }
            if (shouldUpdate) {
                for (Assignment assign : assignments) {
                    row.set(assign.colIdx, assign.val);
                }
                countUpdated++;
            }
        }

        QueryResult res = new QueryResult();
        res.rowsAffected = countUpdated;
        res.message = countUpdated + " rows updated successfully.";
        return res;
    }

    private QueryResult executeDelete(String stmt, String activeDbName) {
        String[] whereParts = stmt.split("(?i)\\bwhere\\b");
        String deletePart = whereParts[0].trim();
        Pattern p = Pattern.compile("delete\\s+from\\s+(\\w+)", Pattern.CASE_INSENSITIVE);
        Matcher m = p.matcher(deletePart);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid DELETE statement.");
        }
        String tableName = m.group(1).toLowerCase();

        String whereCol = null;
        String whereVal = null;
        if (whereParts.length > 1) {
            Pattern whereP = Pattern.compile("(\\w+)\\s*=\\s*(.*)", Pattern.DOTALL);
            Matcher whereM = whereP.matcher(whereParts[1].trim());
            if (!whereM.find()) {
                throw new IllegalArgumentException("Syntax Error: Invalid WHERE clause in DELETE statement.");
            }
            whereCol = whereM.group(1).toLowerCase();
            whereVal = cleanVal(whereM.group(2));
        }

        Database db = getDatabase(activeDbName);
        if (!db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" does not exist in database \"" + activeDbName + "\".");
        }
        Table table = db.tables.get(tableName);

        int countDeleted = 0;
        if (whereCol != null) {
            int colIdx = table.getColumnIndex(whereCol);
            if (colIdx == -1) {
                throw new IllegalArgumentException("Column \"" + whereCol + "\" does not exist in table \"" + tableName + "\".");
            }
            List<List<String>> remainingRows = new ArrayList<>();
            for (List<String> row : table.rows) {
                String val = row.get(colIdx);
                if (val != null && val.equalsIgnoreCase(whereVal)) {
                    countDeleted++;
                } else {
                    remainingRows.add(row);
                }
            }
            table.rows = remainingRows;
        } else {
            countDeleted = table.rows.size();
            table.rows.clear();
        }

        QueryResult res = new QueryResult();
        res.rowsAffected = countDeleted;
        res.message = countDeleted + " rows deleted successfully.";
        return res;
    }

    private QueryResult executeDropTable(String stmt, String activeDbName) {
        Pattern p = Pattern.compile("drop\\s+table\\s+(\\w+)", Pattern.CASE_INSENSITIVE);
        Matcher m = p.matcher(stmt);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid DROP TABLE statement.");
        }
        String tableName = m.group(1).toLowerCase();

        Database db = getDatabase(activeDbName);
        if (!db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" does not exist in database \"" + activeDbName + "\".");
        }
        db.tables.remove(tableName);

        QueryResult res = new QueryResult();
        res.message = "Table \"" + tableName + "\" dropped successfully.";
        return res;
    }

    private QueryResult executeTruncateTable(String stmt, String activeDbName) {
        Pattern p = Pattern.compile("truncate\\s+(?:table\\s+)?(\\w+)", Pattern.CASE_INSENSITIVE);
        Matcher m = p.matcher(stmt);
        if (!m.find()) {
            throw new IllegalArgumentException("Syntax Error: Invalid TRUNCATE statement.");
        }
        String tableName = m.group(1).toLowerCase();

        Database db = getDatabase(activeDbName);
        if (!db.tables.containsKey(tableName)) {
            throw new IllegalArgumentException("Table \"" + tableName + "\" does not exist in database \"" + activeDbName + "\".");
        }
        Table table = db.tables.get(tableName);
        table.rows.clear();

        QueryResult res = new QueryResult();
        res.message = "Table \"" + tableName + "\" truncated successfully.";
        return res;
    }

    // --- Mock Data Initialization ---

    public void initializeDefaultData() {
        // 1. orders_db
        Database ordersDb = getOrCreateDatabase("orders_db");

        // users
        List<Column> usersCols = new ArrayList<>();
        usersCols.add(new Column("id", "INT", true, false, null));
        usersCols.add(new Column("email", "VARCHAR(255)", false, false, null));
        usersCols.add(new Column("role", "VARCHAR(50)", false, false, null));
        usersCols.add(new Column("created_at", "TIMESTAMP", false, false, null));
        Table usersTable = new Table("users", usersCols);
        usersTable.rows.add(new ArrayList<>(Arrays.asList("1001", "alpha@tablezero.dev", "admin", "2026-01-10 09:12:00")));
        usersTable.rows.add(new ArrayList<>(Arrays.asList("1002", "beta@tablezero.dev", "editor", "2026-02-14 12:20:00")));
        usersTable.rows.add(new ArrayList<>(Arrays.asList("1003", "gamma@tablezero.dev", "viewer", "2026-03-01 15:45:00")));
        usersTable.rows.add(new ArrayList<>(Arrays.asList("1004", "delta@tablezero.dev", "viewer", "2026-04-10 18:30:00")));
        usersTable.rows.add(new ArrayList<>(Arrays.asList("1005", "epsilon@tablezero.dev", "editor", "2026-05-22 10:00:00")));
        ordersDb.tables.put("users", usersTable);

        // orders
        List<Column> ordersCols = new ArrayList<>();
        ordersCols.add(new Column("id", "INT", true, false, null));
        ordersCols.add(new Column("user_id", "INT", false, true, "users.id"));
        ordersCols.add(new Column("total_amount", "DECIMAL(10,2)", false, false, null));
        ordersCols.add(new Column("status", "VARCHAR(50)", false, false, null));
        ordersCols.add(new Column("created_at", "TIMESTAMP", false, false, null));
        Table ordersTable = new Table("orders", ordersCols);
        ordersTable.rows.add(new ArrayList<>(Arrays.asList("101", "1001", "189.97", "DELIVERED", "2026-06-20 14:32:00")));
        ordersTable.rows.add(new ArrayList<>(Arrays.asList("102", "1003", "349.50", "PROCESSING", "2026-06-21 09:15:00")));
        ordersTable.rows.add(new ArrayList<>(Arrays.asList("103", "1001", "118.99", "SHIPPED", "2026-06-22 11:24:00")));
        ordersTable.rows.add(new ArrayList<>(Arrays.asList("104", "1002", "45.00", "PENDING", "2026-06-22 13:02:00")));
        ordersTable.rows.add(new ArrayList<>(Arrays.asList("105", "1005", "1250.00", "DELIVERED", "2026-06-18 16:45:00")));
        ordersDb.tables.put("orders", ordersTable);

        // order_items
        List<Column> itemsCols = new ArrayList<>();
        itemsCols.add(new Column("id", "INT", true, false, null));
        itemsCols.add(new Column("order_id", "INT", false, true, "orders.id"));
        itemsCols.add(new Column("product_name", "VARCHAR(100)", false, false, null));
        itemsCols.add(new Column("price", "DECIMAL(10,2)", false, false, null));
        itemsCols.add(new Column("quantity", "INT", false, false, null));
        Table itemsTable = new Table("order_items", itemsCols);
        itemsTable.rows.add(new ArrayList<>(Arrays.asList("1", "101", "Mechanical Keyboard", "149.99", "1")));
        itemsTable.rows.add(new ArrayList<>(Arrays.asList("2", "101", "USB-C Cable (2m)", "19.99", "2")));
        itemsTable.rows.add(new ArrayList<>(Arrays.asList("3", "102", "Ergonomic Desk Chair", "349.50", "1")));
        itemsTable.rows.add(new ArrayList<>(Arrays.asList("4", "103", "Trackball Mouse", "79.99", "1")));
        itemsTable.rows.add(new ArrayList<>(Arrays.asList("5", "103", "Felt Desk Pad", "39.00", "1")));
        ordersDb.tables.put("order_items", itemsTable);

        // 2. analytics
        Database analyticsDb = getOrCreateDatabase("analytics");
        List<Column> eventsCols = new ArrayList<>();
        eventsCols.add(new Column("id", "INT", true, false, null));
        eventsCols.add(new Column("event_name", "VARCHAR(100)", false, false, null));
        eventsCols.add(new Column("user_id", "INT", false, false, null));
        eventsCols.add(new Column("device_type", "VARCHAR(50)", false, false, null));
        eventsCols.add(new Column("timestamp", "TIMESTAMP", false, false, null));
        Table eventsTable = new Table("events", eventsCols);
        eventsTable.rows.add(new ArrayList<>(Arrays.asList("201", "login_success", "1001", "desktop", "2026-06-22 14:00:00")));
        eventsTable.rows.add(new ArrayList<>(Arrays.asList("202", "click_run_query", "1001", "desktop", "2026-06-22 14:05:12")));
        eventsTable.rows.add(new ArrayList<>(Arrays.asList("203", "logout", "1005", "mobile", "2026-06-22 14:08:24")));
        eventsTable.rows.add(new ArrayList<>(Arrays.asList("204", "click_new_database", "1002", "desktop", "2026-06-22 14:10:00")));
        eventsTable.rows.add(new ArrayList<>(Arrays.asList("205", "login_success", "1003", "tablet", "2026-06-22 14:12:35")));
        analyticsDb.tables.put("events", eventsTable);

        List<Column> viewsCols = new ArrayList<>();
        viewsCols.add(new Column("id", "INT", true, false, null));
        viewsCols.add(new Column("url", "VARCHAR(500)", false, false, null));
        viewsCols.add(new Column("referrer", "VARCHAR(500)", false, false, null));
        viewsCols.add(new Column("duration_seconds", "INT", false, false, null));
        viewsCols.add(new Column("timestamp", "TIMESTAMP", false, false, null));
        Table viewsTable = new Table("page_views", viewsCols);
        viewsTable.rows.add(new ArrayList<>(Arrays.asList("501", "/docs/intro", "https://google.com", "124", "2026-06-22 14:02:11")));
        viewsTable.rows.add(new ArrayList<>(Arrays.asList("502", "/dashboard", "https://tablezero.dev/login", "340", "2026-06-22 14:05:00")));
        viewsTable.rows.add(new ArrayList<>(Arrays.asList("503", "/pricing", "https://twitter.com", "45", "2026-06-22 14:10:45")));
        viewsTable.rows.add(new ArrayList<>(Arrays.asList("504", "/docs/faq", "/docs/intro", "92", "2026-06-22 14:12:10")));
        viewsTable.rows.add(new ArrayList<>(Arrays.asList("505", "/blog/release-v1", "https://news.ycombinator.com", "180", "2026-06-22 14:15:00")));
        analyticsDb.tables.put("page_views", viewsTable);

        // 3. users_db
        Database usersDb = getOrCreateDatabase("users_db");
        List<Column> profilesCols = new ArrayList<>();
        profilesCols.add(new Column("id", "INT", true, false, null));
        profilesCols.add(new Column("bio", "TEXT", false, false, null));
        profilesCols.add(new Column("avatar_url", "VARCHAR(255)", false, false, null));
        profilesCols.add(new Column("updated_at", "TIMESTAMP", false, false, null));
        Table profilesTable = new Table("profiles", profilesCols);
        profilesTable.rows.add(new ArrayList<>(Arrays.asList("1", "Developer profile", "https://api.dicebear.com/7.x/bottts/svg?seed=admin", "2026-06-22 14:00:00")));
        usersDb.tables.put("profiles", profilesTable);

        List<Column> credentialsCols = new ArrayList<>();
        credentialsCols.add(new Column("id", "INT", true, false, null));
        credentialsCols.add(new Column("password_hash", "VARCHAR(255)", false, false, null));
        credentialsCols.add(new Column("salt", "VARCHAR(255)", false, false, null));
        credentialsCols.add(new Column("last_changed", "TIMESTAMP", false, false, null));
        Table credentialsTable = new Table("credentials", credentialsCols);
        credentialsTable.rows.add(new ArrayList<>(Arrays.asList("1", "pbkdf2_sha256$260000$hash", "saltsalt", "2026-06-22 14:00:00")));
        usersDb.tables.put("credentials", credentialsTable);

        // 4. logs
        Database logsDb = getOrCreateDatabase("logs");
        List<Column> logsCols = new ArrayList<>();
        logsCols.add(new Column("id", "INT", true, false, null));
        logsCols.add(new Column("level", "VARCHAR(20)", false, false, null));
        logsCols.add(new Column("message", "TEXT", false, false, null));
        logsCols.add(new Column("created_at", "TIMESTAMP", false, false, null));
        Table logsTable = new Table("system_logs", logsCols);
        logsTable.rows.add(new ArrayList<>(Arrays.asList("8991", "INFO", "Database server started successfully", "2026-06-22 08:00:00")));
        logsTable.rows.add(new ArrayList<>(Arrays.asList("8992", "WARNING", "High memory consumption detected (84%)", "2026-06-22 09:12:45")));
        logsTable.rows.add(new ArrayList<>(Arrays.asList("8993", "INFO", "Connection pool established with client", "2026-06-22 09:15:00")));
        logsTable.rows.add(new ArrayList<>(Arrays.asList("8994", "ERROR", "Deadlock detected: txn 123 waiting on txn 456", "2026-06-22 10:00:00")));
        logsTable.rows.add(new ArrayList<>(Arrays.asList("8995", "INFO", "Transaction 456 resolved and aborted", "2026-06-22 10:00:02")));
        logsDb.tables.put("system_logs", logsTable);
    }

    // --- Tabular ASCII Printing ---

    public static void printResult(QueryResult result) {
        if (result == null) return;
        if (result.message != null && !result.message.isEmpty()) {
            System.out.println(result.message);
        }
        if (result.headers != null && !result.headers.isEmpty()) {
            int[] widths = new int[result.headers.size()];
            for (int i = 0; i < result.headers.size(); i++) {
                widths[i] = result.headers.get(i).length();
            }
            for (List<String> row : result.rows) {
                for (int i = 0; i < row.size(); i++) {
                    String val = row.get(i);
                    if (val == null) val = "NULL";
                    widths[i] = Math.max(widths[i], val.length());
                }
            }

            printDivider(widths);
            System.out.print("|");
            for (int i = 0; i < result.headers.size(); i++) {
                System.out.printf(" %-" + widths[i] + "s |", result.headers.get(i).toUpperCase());
            }
            System.out.println();
            printDivider(widths);

            for (List<String> row : result.rows) {
                System.out.print("|");
                for (int i = 0; i < row.size(); i++) {
                    String val = row.get(i);
                    if (val == null) val = "NULL";
                    System.out.printf(" %-" + widths[i] + "s |", val);
                }
                System.out.println();
            }
            printDivider(widths);
        }
        System.out.println(result.rowsAffected + " rows affected (" + result.executionTimeMs + " ms)");
        System.out.println();
    }

    private static void printDivider(int[] widths) {
        System.out.print("+");
        for (int w : widths) {
            for (int i = 0; i < w + 2; i++) {
                System.out.print("-");
            }
            System.out.print("+");
        }
        System.out.println();
    }

    // --- Main Shell and Demo Mode ---

    public static void main(String[] args) {
        DatabaseEngine engine = new DatabaseEngine();
        engine.initializeDefaultData();
        String activeDb = "orders_db";

        System.out.println("===============================================================================");
        System.out.println("                    TableZero Java SQL Engine Demo Suite                       ");
        System.out.println("===============================================================================");
        System.out.println();

        // RUNNING DEMO QUERIES:
        try {
            // 1. Create product table and insert 10 records
            System.out.println("--- 1. CREATE TABLE product ---");
            QueryResult q1 = engine.executeSql("CREATE TABLE product (id INT, name VARCHAR(100), price DECIMAL(10,2), in_stock INT);", activeDb);
            printResult(q1);

            System.out.println("--- 2. INSERT 10 product records ---");
            String insertSql = "INSERT INTO product VALUES (1, 'Premium Mechanical Keyboard', 129.99, 1);" +
                               "INSERT INTO product VALUES (2, 'Ergonomic Vertical Mouse', 59.50, 1);" +
                               "INSERT INTO product VALUES (3, 'UltraWide 34 inch Monitor', 449.99, 1);" +
                               "INSERT INTO product VALUES (4, 'Noise Cancelling Headset', 89.00, 1);" +
                               "INSERT INTO product VALUES (5, 'Desk Pad felt medium', 29.99, 1);" +
                               "INSERT INTO product VALUES (6, 'USB-C Hub Multiport', 39.99, 1);" +
                               "INSERT INTO product VALUES (7, 'Smart LED Desk Lamp', 45.00, 1);" +
                               "INSERT INTO product VALUES (8, 'External SSD 1TB USB3.2', 99.99, 1);" +
                               "INSERT INTO product VALUES (9, 'HD Webcam 1080p AutoFocus', 49.00, 1);" +
                               "INSERT INTO product VALUES (10, 'Wireless Charging Stand', 19.99, 1);";
            QueryResult q2 = engine.executeSql(insertSql, activeDb);
            printResult(q2);

            System.out.println("--- 3. SELECT * FROM product ---");
            QueryResult q3 = engine.executeSql("SELECT * FROM product;", activeDb);
            printResult(q3);

            System.out.println("--- 4. UPDATE product price WHERE id = 10 ---");
            QueryResult q4 = engine.executeSql("UPDATE product SET price = 24.99 WHERE id = 10;", activeDb);
            printResult(q4);

            System.out.println("--- 5. SELECT id, name, price FROM product ---");
            QueryResult q5 = engine.executeSql("SELECT id, name, price FROM product;", activeDb);
            printResult(q5);

            System.out.println("--- 6. DELETE FROM product WHERE id = 5 ---");
            QueryResult q6 = engine.executeSql("DELETE FROM product WHERE id = 5;", activeDb);
            printResult(q6);

            System.out.println("--- 7. SELECT * FROM product ---");
            QueryResult q7 = engine.executeSql("SELECT * FROM product;", activeDb);
            printResult(q7);

            System.out.println("--- 8. SELECT name, price FROM product ORDER BY price DESC ---");
            QueryResult q8 = engine.executeSql("SELECT name, price FROM product ORDER BY price DESC;", activeDb);
            printResult(q8);


        } catch (Exception e) {
            System.out.println("Demo Error: " + e.getMessage());
            e.printStackTrace();
        }

        Scanner scanner = new Scanner(System.in);
        System.out.println("===============================================================================");
        System.out.println("                  TableZero Java SQL Engine Interactive Shell                  ");
        System.out.println("===============================================================================");
        System.out.println("Active Database: " + activeDb);
        System.out.println("Commands: USE <db_name> | EXIT | any standard SQL query");
        System.out.println("Supported: CREATE TABLE, INSERT INTO, SELECT, UPDATE, DELETE, DROP, TRUNCATE");
        System.out.println("===============================================================================");

        while (true) {
            System.out.print("tablezero> ");
            if (!scanner.hasNextLine()) break;
            String line = scanner.nextLine().trim();
            if (line.equalsIgnoreCase("exit") || line.equalsIgnoreCase("quit")) {
                System.out.println("Goodbye!");
                break;
            }
            if (line.isEmpty()) continue;

            if (line.toLowerCase().startsWith("use ")) {
                String dbName = line.substring(4).replace(";", "").trim().toLowerCase();
                if (dbName.isEmpty()) {
                    System.out.println("Error: Database name required.");
                } else {
                    engine.getOrCreateDatabase(dbName);
                    activeDb = dbName;
                    System.out.println("Database changed to '" + activeDb + "'.");
                }
                continue;
            }

            try {
                QueryResult result = engine.executeSql(line, activeDb);
                printResult(result);
            } catch (Exception e) {
                System.out.println("ERROR: " + e.getMessage());
                System.out.println();
            }
        }
        scanner.close();
    }
}
