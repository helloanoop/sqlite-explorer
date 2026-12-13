import { DatabaseSync } from 'node:sqlite';
import { existsSync, linkSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('shop.db', import.meta.url));
if (existsSync(file)) {
  console.log('Using the existing shop.db.');
  process.exit(0);
}

// Build privately so an interrupted seed never leaves a partial shop.db.
const temp = mkdtempSync(join(dirname(file), '.seed-'));
const staged = join(temp, 'shop.db');
try {
  const db = new DatabaseSync(staged);
  try {
    db.exec(`
      BEGIN;
      CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, passwordHash TEXT);
      CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price REAL NOT NULL, barcode INTEGER UNIQUE);
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY, status TEXT NOT NULL, total REAL NOT NULL, placedAt TEXT NOT NULL,
        customerId INTEGER REFERENCES customers, productId INTEGER REFERENCES products, quantity INTEGER NOT NULL
      );
      CREATE INDEX orders_by_status_date ON orders(status, placedAt DESC);
      CREATE INDEX orders_by_customer ON orders(customerId);
      CREATE TABLE sessions (id INTEGER PRIMARY KEY, customerId INTEGER REFERENCES customers, token TEXT NOT NULL);
      CREATE VIEW sales AS SELECT productId, SUM(quantity) AS units, ROUND(SUM(total), 2) AS revenue
        FROM orders WHERE status = 'shipped' GROUP BY productId;
    `);
    const customer = db.prepare('INSERT INTO customers VALUES (?, ?, ?, ?)');
    const product = db.prepare('INSERT INTO products VALUES (?, ?, ?, ?)');
    const session = db.prepare('INSERT INTO sessions VALUES (?, ?, ?)');
    const order = db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?)');
    const names = ['Asha', 'Mateo', 'Leila', 'Noah', 'Yuki', 'Arjun', 'Maya', 'Theo', 'Nina', 'Amir'];
    const surnames = ['Rao', 'Chen', 'Ng', 'Diaz', 'Singh', 'Patel', 'Park', 'Davis', 'Ali', 'Ito', 'Silva', 'Roy'];
    for (let i = 0; i < 120; i++) {
      const name = names[i % 10] + ' ' + surnames[Math.floor(i / 10)];
      customer.run(i + 1, name, name.toLowerCase().replace(' ', '.') + '@example.com', 'demo-hash-' + i);
    }
    const items = ['Notebook', 'Pen', 'Planner', 'Pencil case', 'Sketchbook'];
    const colors = ['Sage', 'Indigo', 'Coral', 'Sand'];
    const price = (id) => 3.25 + id * 1.5;
    for (let id = 1; id <= 20; id++) {
      const name = colors[Math.floor((id - 1) / 5)] + ' ' + items[(id - 1) % 5];
      product.run(id, name, price(id), 9100000000000000000n + BigInt(id));
      session.run(id, id, 'demo-token-' + id);
    }
    const states = ['shipped', 'paid', 'pending', 'shipped', 'cancelled', 'delivered', 'paid'];
    for (let i = 0; i < 600; i++) {
      const productId = 1 + ((i * 13 + Math.floor(i / 9)) % 20);
      const quantity = 1 + ((i * 7) % 5);
      const date = new Date(Date.UTC(2026, 0, 1, i * 5)).toISOString();
      order.run(
        i + 1,
        states[i % states.length],
        price(productId) * quantity,
        date,
        1 + ((i * 17) % 120),
        productId,
        quantity,
      );
    }
    db.exec('COMMIT');
  } finally {
    db.close();
  }
  linkSync(staged, file);
  console.log('Created shop.db with 120 customers, 20 products, 600 orders and 20 sessions.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
