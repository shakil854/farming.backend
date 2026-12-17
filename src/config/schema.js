import { pool } from './db.js';

/**
 * Safely adds a missing column to an existing table without data loss.
 */
export async function ensureColumn(tableName, columnName, columnDefinition) {
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName],
  );

  if (Number(rows[0]?.cnt || 0) === 0) {
    await pool.execute(
      `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`,
    );
  }
}

/**
 * Add any new columns for existing tables here so `npm run dev` / `npm start`
 * safely applies non-destructive `ALTER TABLE ... ADD COLUMN` migrations.
 */
const COLUMN_MIGRATIONS = [
  // Example: { table: 'users', column: 'village', definition: "VARCHAR(120) NOT NULL DEFAULT ''" },
  { table: 'tractor_entries', column: 'work_unit', definition: "ENUM('minute', 'vidha') NULL DEFAULT NULL" },
  { table: 'tractor_entries', column: 'quantity', definition: 'DECIMAL(10, 2) NULL DEFAULT NULL' },
  { table: 'tractor_entries', column: 'rate', definition: 'DECIMAL(10, 2) NULL DEFAULT NULL' },
  { table: 'tractor_entries', column: 'category_id', definition: 'INT NULL DEFAULT NULL' },
  { table: 'tractor_entries', column: 'category_name', definition: "VARCHAR(120) NOT NULL DEFAULT ''" },
];

/**
 * Safely creates required tables and applies non-destructive column migrations
 * without dropping or resetting existing data.
 */
export async function ensureSchema() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      mobile VARCHAR(20) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      type ENUM('income', 'expense') NOT NULL,
      title VARCHAR(150) NOT NULL,
      category VARCHAR(60) NOT NULL DEFAULT 'General',
      amount DECIMAL(12, 2) NOT NULL,
      entry_date DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_transactions_user_date (user_id, entry_date, id),
      CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS crops (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      crop_name VARCHAR(120) NOT NULL,
      variety VARCHAR(120) NOT NULL DEFAULT '',
      area VARCHAR(60) NOT NULL DEFAULT '',
      planted_date DATE NOT NULL,
      expected_harvest_date DATE NULL,
      status ENUM('planted', 'growing', 'harvested') NOT NULL DEFAULT 'planted',
      notes VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_crops_user_date (user_id, planted_date, id),
      CONSTRAINT fk_crops_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS chilli_entries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      rate DECIMAL(10, 2) NOT NULL,
      bags INT NOT NULL,
      entry_date DATE NOT NULL,
      notes VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_chilli_user_date (user_id, entry_date, id),
      CONSTRAINT fk_chilli_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS labour_accounts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      name VARCHAR(120) NOT NULL,
      mobile VARCHAR(20) NOT NULL DEFAULT '',
      notes VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_labour_user (user_id, id),
      CONSTRAINT fk_labour_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS labour_entries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      labour_id INT NOT NULL,
      type ENUM('avak', 'javak', 'upad') NOT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      entry_date DATE NOT NULL,
      notes VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_labour_entries_lookup (user_id, labour_id, entry_date, id),
      CONSTRAINT fk_labour_entry_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_labour_entry_account FOREIGN KEY (labour_id) REFERENCES labour_accounts(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS crop_reminders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      crop_name VARCHAR(120) NOT NULL,
      task_type ENUM('sowing', 'watering', 'fertilizer', 'harvesting') NOT NULL,
      due_date DATE NOT NULL,
      notes VARCHAR(255) NOT NULL DEFAULT '',
      is_done TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_reminders_user_date (user_id, due_date, is_done),
      CONSTRAINT fk_reminders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS tractor_accounts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      name VARCHAR(120) NOT NULL,
      mobile VARCHAR(20) NOT NULL DEFAULT '',
      notes VARCHAR(255) NOT NULL DEFAULT '',
      reminder_date DATE NULL,
      reminder_note VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tractor_user (user_id, id),
      CONSTRAINT fk_tractor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS tractor_entries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      tractor_id INT NOT NULL,
      type ENUM('work', 'payment') NOT NULL,
      category_id INT NULL DEFAULT NULL,
      category_name VARCHAR(120) NOT NULL DEFAULT '',
      work_unit ENUM('minute', 'vidha') NULL DEFAULT NULL,
      quantity DECIMAL(10, 2) NULL DEFAULT NULL,
      rate DECIMAL(10, 2) NULL DEFAULT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      entry_date DATE NOT NULL,
      notes VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tractor_entries_lookup (user_id, tractor_id, entry_date, id),
      CONSTRAINT fk_tractor_entry_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_tractor_entry_account FOREIGN KEY (tractor_id) REFERENCES tractor_accounts(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS tractor_categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      name VARCHAR(120) NOT NULL,
      unit ENUM('minute', 'vidha') NOT NULL,
      rate DECIMAL(10, 2) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tractor_cat_user (user_id, id),
      CONSTRAINT fk_tractor_cat_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  for (const migration of COLUMN_MIGRATIONS) {
    await ensureColumn(migration.table, migration.column, migration.definition);
  }
}
