// SQLite schema used by the MVP. Column types and names are chosen so the same
// model moves to PostgreSQL/Prisma without renames (see docs/SCHEMA.md).
export const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, phone TEXT, name TEXT NOT NULL,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('buyer','seller','admin')),
  must_change_pw INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  portal TEXT NOT NULL DEFAULT 'buyer', expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts (key TEXT PRIMARY KEY, n INTEGER NOT NULL, since TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sellers (
  id INTEGER PRIMARY KEY, store_name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  legal_type TEXT NOT NULL CHECK (legal_type IN ('company','entrepreneur')),
  voen TEXT NOT NULL, iban TEXT NOT NULL, legal_address TEXT NOT NULL, contact_phone TEXT NOT NULL,
  description TEXT DEFAULT '', return_policy TEXT DEFAULT '',
  delivery_fee_qepik INTEGER NOT NULL DEFAULT 500, free_delivery_from_qepik INTEGER NOT NULL DEFAULT 15000,
  pickup_address TEXT DEFAULT '', trusted INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
  reject_reason TEXT, rating REAL DEFAULT 0, created_at TEXT NOT NULL,
  pilot_no INTEGER UNIQUE, pilot_from TEXT); -- place among the first stores and when their 0% began
CREATE TABLE IF NOT EXISTS seller_members (
  seller_id INTEGER NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','warehouse','accountant')),
  PRIMARY KEY (seller_id, user_id));
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES categories(id), slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT 'plug', sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS attribute_definitions (
  id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  key TEXT NOT NULL, label TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('number','enum','bool','text')),
  unit TEXT, enum_values TEXT, filterable INTEGER NOT NULL DEFAULT 1, required INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0, UNIQUE (category_id, key));
CREATE TABLE IF NOT EXISTS brands (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES sellers(id),
  category_id INTEGER NOT NULL REFERENCES categories(id), brand_id INTEGER NOT NULL REFERENCES brands(id),
  title TEXT NOT NULL, description TEXT DEFAULT '', sku TEXT NOT NULL, part_number TEXT, ean TEXT,
  price_qepik INTEGER NOT NULL CHECK (price_qepik > 0), compare_at_qepik INTEGER,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0), warranty_months INTEGER NOT NULL DEFAULT 12,
  country TEXT NOT NULL DEFAULT '', image TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft','pending','approved','rejected','archived')),
  reject_reason TEXT, views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (seller_id, sku));
CREATE INDEX IF NOT EXISTS ix_products_cat ON products(category_id, status);
CREATE INDEX IF NOT EXISTS ix_products_seller ON products(seller_id);
CREATE TABLE IF NOT EXISTS product_attribute_values (
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  attribute_id INTEGER NOT NULL REFERENCES attribute_definitions(id),
  num_value REAL, text_value TEXT, bool_value INTEGER, PRIMARY KEY (product_id, attribute_id));
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, buyer_user_id INTEGER REFERENCES users(id),
  buyer_name TEXT NOT NULL, buyer_phone TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('card','cod')),
  total_qepik INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seller_orders (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), seller_id INTEGER NOT NULL REFERENCES sellers(id),
  status TEXT NOT NULL, delivery_method TEXT NOT NULL DEFAULT 'delivery' CHECK (delivery_method IN ('delivery','pickup')),
  items_qepik INTEGER NOT NULL, delivery_fee_qepik INTEGER NOT NULL, commission_qepik INTEGER NOT NULL,
  tracking TEXT, reject_reason TEXT, delivered_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_so_seller ON seller_orders(seller_id, status);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, seller_order_id INTEGER NOT NULL REFERENCES seller_orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id), title TEXT NOT NULL, sku TEXT NOT NULL,
  unit_price_qepik INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0),
  commission_bps INTEGER NOT NULL, commission_qepik INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS seller_order_events (
  id INTEGER PRIMARY KEY, seller_order_id INTEGER NOT NULL REFERENCES seller_orders(id),
  from_status TEXT, to_status TEXT NOT NULL, actor TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), provider TEXT NOT NULL,
  provider_ref TEXT, amount_qepik INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','succeeded','failed','refunded','partially_refunded')),
  refunded_qepik INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY, provider TEXT NOT NULL, received_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS commission_rules (
  id INTEGER PRIMARY KEY, scope TEXT NOT NULL CHECK (scope IN ('default','category','seller')),
  ref_id INTEGER, pct_bps INTEGER NOT NULL CHECK (pct_bps BETWEEN 0 AND 5000), UNIQUE (scope, ref_id));
-- Double-entry ledger: every txn_id sums to zero.
-- Accounts: platform_cash, buyer_clearing, commission_revenue, seller_payable (per seller_id).
CREATE TABLE IF NOT EXISTS ledger_entries (
  id INTEGER PRIMARY KEY, txn_id TEXT NOT NULL, kind TEXT NOT NULL, account TEXT NOT NULL,
  seller_id INTEGER REFERENCES sellers(id), seller_order_id INTEGER REFERENCES seller_orders(id),
  payout_id INTEGER, amount_qepik INTEGER NOT NULL, available_at TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_ledger_seller ON ledger_entries(seller_id, account);
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES sellers(id), amount_qepik INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('approved','paid')), iban TEXT NOT NULL,
  created_at TEXT NOT NULL, paid_at TEXT);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, user_id INTEGER, seller_id INTEGER, text TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
-- Password reset links: only a hash of the code is kept, so the table alone opens no account.
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_resets_user ON password_resets(user_id);
-- Letters. kept = written while no mail service is connected (never sent later); the text is erased once a letter is sent.
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY, to_addr TEXT NOT NULL, kind TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','sent','failed','kept')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at TEXT NOT NULL, created_at TEXT NOT NULL, sent_at TEXT);
CREATE INDEX IF NOT EXISTS ix_emails_queue ON emails(status, next_at);
-- Papers a store sends for the check. The file itself is in private storage under file_key.
CREATE TABLE IF NOT EXISTS seller_documents (
  id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('voen','registry','bank','other')), name TEXT NOT NULL, type TEXT NOT NULL,
  size INTEGER NOT NULL, file_key TEXT NOT NULL UNIQUE, uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_docs_seller ON seller_documents(seller_id);
-- Returns after delivery. The amounts are fixed when the buyer asks; the money moves once, when the return becomes 'refunded'.
CREATE TABLE IF NOT EXISTS order_returns (
  id INTEGER PRIMARY KEY, seller_order_id INTEGER NOT NULL REFERENCES seller_orders(id),
  status TEXT NOT NULL CHECK (status IN ('requested','accepted','declined','disputed','refunded','refused','withdrawn')),
  reason TEXT NOT NULL CHECK (reason IN ('changed_mind','defective','wrong_item','not_as_described')), note TEXT,
  amount_qepik INTEGER NOT NULL, fee_qepik INTEGER NOT NULL DEFAULT 0, commission_qepik INTEGER NOT NULL,
  restocked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_returns_so ON order_returns(seller_order_id);
CREATE TABLE IF NOT EXISTS return_items (
  id INTEGER PRIMARY KEY, return_id INTEGER NOT NULL REFERENCES order_returns(id) ON DELETE CASCADE,
  order_item_id INTEGER NOT NULL REFERENCES order_items(id), qty INTEGER NOT NULL CHECK (qty > 0));
CREATE INDEX IF NOT EXISTS ix_return_items ON return_items(return_id);
CREATE TABLE IF NOT EXISTS return_events (
  id INTEGER PRIMARY KEY, return_id INTEGER NOT NULL REFERENCES order_returns(id) ON DELETE CASCADE,
  to_status TEXT NOT NULL, actor TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_return_events ON return_events(return_id);
-- What buyers think of what they bought. Only a line of a delivered order can carry a review; ratings are counted from the visible ones.
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY, order_item_id INTEGER NOT NULL UNIQUE REFERENCES order_items(id), product_id INTEGER NOT NULL REFERENCES products(id),
  seller_id INTEGER NOT NULL REFERENCES sellers(id), user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, author TEXT NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5), body TEXT, status TEXT NOT NULL CHECK (status IN ('visible','hidden')), hidden_reason TEXT,
  reply TEXT, replied_at TEXT, reported_at TEXT, report_reason TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS ux_reviews_user ON reviews(product_id, user_id);
CREATE INDEX IF NOT EXISTS ix_reviews_seller ON reviews(seller_id);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER,
  detail TEXT, created_at TEXT NOT NULL);
`;
