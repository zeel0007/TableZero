# TableZero - Flat Blueprint Database Engine Console

TableZero is an educational, in-memory SQL database engine featuring a client-server web app (React + Vite & Node Express) styled with a retro blue grid blueprint design and a matching standalone Java execution CLI port.

The engine parses, validates, and runs 7 core SQL query statement types directly in memory with real side effects (mutating schemas and row states).

---

## 🛠️ Supported Queries & Syntax

The engine supports the following SQL statements, which can be executed individually or chained together in sequence separated by semicolons (`;`).

### 1. `CREATE TABLE`
Registers a new schema layout with specific column names and datatypes.
* **Syntax:** `CREATE TABLE table_name (col1 Type1, col2 Type2, ...);`
* **Example:** 
  ```sql
  CREATE TABLE product (id INT, name VARCHAR(100), price DECIMAL(10,2), in_stock INT);
  ```
* *Key Feature: Supports nested parenthesis parameters in type declarations, such as `DECIMAL(10,2)` or `VARCHAR(255)`.*

### 2. `INSERT INTO`
Appends data records to a registered table. Supports single inserts and bulk tuple blocks.
* **Syntax (Explicit Columns):** `INSERT INTO table_name (col1, col2) VALUES (val1, val2);`
* **Syntax (Positional Values):** `INSERT INTO table_name VALUES (val1, val2, ...);`
* **Syntax (Bulk Inserts):** `INSERT INTO table_name VALUES (1, 'a'), (2, 'b'), (3, 'c');`
* **Example:**
  ```sql
  INSERT INTO product VALUES (1, 'Premium Mechanical Keyboard', 129.99, 1);
  ```

### 3. `SELECT`
Retrieves, filters, and orders dataset projections.
* **Syntax:** `SELECT column1, column2 FROM table_name [WHERE filter_col = filter_val] [ORDER BY sort_col [ASC|DESC]];`
* **Example (Filter and Sort):**
  ```sql
  SELECT name, price FROM product WHERE in_stock = 1 ORDER BY price DESC;
  ```
* *Key Feature: Automatically detects whether sorting values are numeric or text and sorts appropriately (ascending or descending).*

### 4. `UPDATE`
Mutates column fields in rows that match an optional condition.
* **Syntax:** `UPDATE table_name SET col1 = val1, col2 = val2 [WHERE filter_col = filter_val];`
* **Example:**
  ```sql
  UPDATE product SET price = 24.99 WHERE id = 10;
  ```

### 5. `DELETE`
Deletes rows matching an optional filter.
* **Syntax:** `DELETE FROM table_name [WHERE filter_col = filter_val];`
* **Example:**
  ```sql
  DELETE FROM product WHERE id = 5;
  ```

### 6. `TRUNCATE TABLE`
Clears all rows from a table while keeping its columns and schema definition intact.
* **Syntax:** `TRUNCATE TABLE table_name;` or `TRUNCATE table_name;`

### 7. `DROP TABLE`
Completely deletes a table schema and all of its associated rows from the database.
* **Syntax:** `DROP TABLE table_name;`

---

## ⚙️ How the Query Engine Works (Under the Hood)

Both the Javascript backend (`queryEngine.js`) and the Java class (`DatabaseEngine.java`) follow a identical execution pipeline:

```mermaid
graph TD
    A[Raw SQL String] --> B[Semicolon Splitting]
    B --> C[Trim & Clean Statements]
    C --> D[Identify Command Prefix]
    D -->|create table| E[CREATE TABLE Processor]
    D -->|insert into| F[INSERT INTO Processor]
    D -->|select| G[SELECT Processor]
    D -->|update / delete| H[UPDATE / DELETE Processor]
    D -->|truncate / drop| I[Schema Purger]
    E --> J[In-Memory Schema Update]
    F --> K[In-Memory Row Appender]
    G --> L[Filter -> Sort -> Project Columns]
    H --> M[Scan Rows & Mutate State]
    I --> N[Clear/Delete Schema Keys]
    J & K & L & M & N --> O[Compile QueryResult Object]
    O --> P[Output tabular response grid]
```

### 1. Statement Splitting
Multi-statement SQL text inputs (e.g. scripts containing many consecutive `INSERT` statements) are split by semicolons (`;`), trimmed of whitespace, and executed sequentially in a loop. The result of the final statement is returned.

### 2. Column Extraction (CREATE TABLE)
To isolate columns without getting tripped up by internal parenthesis inside type signatures (such as `VARCHAR(255)` or `DECIMAL(10,2)`):
* The engine finds the **first** open parenthesis `(` and the **last** close parenthesis `)` in the statement.
* It slices the substring between them to get raw column definitions.
* It splits columns using a **negative lookahead regular expression**:
  `,(?![^(]*\))`
  This prevents commas nested inside brackets from being treated as column separators.

### 3. Smart Tuple Parsing (INSERT INTO)
Values often contain commas inside quotes (e.g. `'John, Smith'`). To parse these values correctly:
* The engine splits on case-insensitive boundaries of the word `\bvalues\b`.
* For value tuples, it uses a character-by-character scanner. It toggles a state flag `inQuotes` when encountering quote characters (`'` or `"`).
* Comma characters found while `inQuotes` is `true` are treated as literal text. Only commas found while `inQuotes` is `false` are used to split values.

### 4. Row Filtering & Projecting (SELECT)
When a `SELECT` query runs:
1. **WHERE Filtering**: If a `WHERE` clause is present, the engine scans the table's records in memory, matches the filter column index, and evaluates whether the cell value equals the filter parameter (case-insensitively).
2. **ORDER BY Sorting**: If an `ORDER BY` clause is present, the filtered rows are sorted. The engine attempts to parse values as floats/doubles for a **numeric comparison**; if parsing fails, it falls back to a case-insensitive **alphabetical string comparison**.
3. **Column Projection**: Maps requested column names to index numbers in the schema and copies only those items to construct the final output headers and rows array.

---

## 🚀 Running the Engines Local

### 💻 Web Console Environment (JS client-server)
The full visual console runs an Express backend server on port 3001 and a Vite React frontend on port 5173:
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start both developer servers concurrently:
   ```bash
   npm run dev
   ```
3. Open your browser and navigate to: `http://localhost:5173`

### ☕ Standalone Command Line CLI (Java CLI)
A single-file, zero-dependency Java port is included for standalone educational testing:
1. Compile the Java class:
   ```bash
   javac DatabaseEngine.java
   ```
2. Run the class:
   ```bash
   java DatabaseEngine
   ```
*This will execute a demonstration suite showing all 7 queries executing, project sorted ASCII output tables to the terminal, and open an interactive shell loop where you can type queries manually.*
