# Data model

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ seller_members : "works in"
  sellers ||--o{ seller_members : has
  sellers ||--o{ products : sells
  categories ||--o{ attribute_definitions : "spec template"
  categories ||--o{ products : contains
  brands ||--o{ products : makes
  products ||--o{ product_attribute_values : specs
  orders ||--o{ seller_orders : "split per seller"
  sellers ||--o{ seller_orders : fulfils
  seller_orders ||--o{ order_items : lines
  seller_orders ||--o{ seller_order_events : history
  orders ||--o{ payments : paid_by
  payments ||--o{ webhook_events : confirms
  sellers ||--o{ ledger_entries : balance
  sellers ||--o{ payouts : receives
  commission_rules }o--|| categories : "category rule"
  commission_rules }o--|| sellers : "seller rule"
```

Full SQL: `src/core/schema.js`.

Seller order statuses: `pending_payment → paid → accepted → packed → shipped → delivered → completed`, cash orders start at `placed`. `rejected` and `cancelled` end the order and return stock. Allowed moves and who may make them: `src/core/status.js`.
