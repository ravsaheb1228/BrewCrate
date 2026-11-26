# BrewCrate ERP/CRM - Entity Relationship Diagrams & Domain Architecture

This document contains the complete Entity Relationship (ER) diagrams for **BrewCrate**, including domain-specific subgraphs (CRM, Inventory & Procurement, Sales & Finance) and the full schema design with field definitions.

---

## 1. Unified System ER Diagram

```mermaid
erDiagram
    User ||--o{ RefreshToken : "sessions"
    User ||--o{ PasswordResetToken : "reset tokens"
    User ||--o{ Company : "account manager"
    User ||--o{ Lead : "lead owner"
    User ||--o{ Deal : "deal owner"
    User ||--o{ Task : "assignee"
    User ||--o{ Activity : "creator"
    User ||--o{ StockMovement : "authorized by"
    User ||--o{ PurchaseOrder : "purchaser"
    User ||--o{ Quote : "quoted by"
    User ||--o{ Invoice : "issued by"
    User ||--o{ Payment : "received by"
    User ||--o{ AuditLog : "actor"

    Company ||--o{ Contact : "employees"
    Company ||--o{ Lead : "prospective branch"
    Company ||--o{ Deal : "business deal"
    Company ||--o{ Quote : "client"
    Company ||--o{ Invoice : "billed account"
    Company ||--o{ Activity : "account history"
    Company ||--o{ Task : "scheduled tasks"

    Contact ||--o{ Lead : "primary contact"
    Contact ||--o{ Deal : "deal contact"
    Contact ||--o{ Quote : "addressee"
    Contact ||--o{ Invoice : "contact person"
    Contact ||--o{ Activity : "participant"
    Contact ||--o{ Task : "assigned contact"

    PipelineStage ||--o{ Deal : "stage"
    Lead |o--o| Deal : "converts into"
    Lead ||--o{ Activity : "interactions"
    Lead ||--o{ Task : "followups"

    Deal ||--o{ Quote : "sales quote"
    Deal ||--o{ Invoice : "sales invoice"
    Deal ||--o{ Activity : "history"
    Deal ||--o{ Task : "deal tasks"

    Product ||--o{ StockMovement : "inventory ledger"
    Product ||--o{ PurchaseOrderItem : "line items"
    Product ||--o{ QuoteItem : "line items"
    Product ||--o{ InvoiceItem : "line items"

    Supplier ||--o{ PurchaseOrder : "vendor"
    PurchaseOrder ||--o{ PurchaseOrderItem : "items"

    Quote ||--o{ QuoteItem : "items"
    Quote |o--o{ Invoice : "converts to"

    Invoice ||--o{ InvoiceItem : "items"
    Invoice ||--o{ Payment : "settled with"

    User {
        uuid id PK
        string email UK
        string passwordHash
        enum role "ADMIN | SALES_MANAGER | SALES_REP | INVENTORY_MANAGER | ACCOUNTANT"
        boolean isActive
        datetime lastLoginAt
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        uuid id PK
        uuid userId FK
        string tokenHash
        string familyId
        boolean isRevoked
        datetime expiresAt
        datetime createdAt
    }

    PasswordResetToken {
        uuid id PK
        uuid userId FK
        string tokenHash
        datetime expiresAt
        datetime usedAt
        datetime createdAt
    }

    Company {
        uuid id PK
        string name
        string industry
        string website
        string address
        string city
        string country
        enum status "PROSPECT | ACTIVE | CHURNED"
        uuid ownerId FK
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    Contact {
        uuid id PK
        string firstName
        string lastName
        string email
        string phone
        string jobTitle
        boolean isPrimary
        uuid companyId FK
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    Lead {
        uuid id PK
        string title
        enum source "WEBSITE | REFERRAL | TRADE_SHOW | COLD_CALL | SOCIAL"
        enum status "NEW | CONTACTED | QUALIFIED | UNQUALIFIED | CONVERTED"
        int score
        uuid contactId FK
        uuid companyId FK
        uuid ownerId FK
        uuid convertedDealId FK
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    PipelineStage {
        uuid id PK
        string name
        int order
        int probability
        boolean isWon
        boolean isLost
        datetime createdAt
        datetime updatedAt
    }

    Deal {
        uuid id PK
        string title
        decimal value
        string currency
        datetime expectedCloseDate
        uuid stageId FK
        uuid companyId FK
        uuid contactId FK
        uuid ownerId FK
        string lostReason
        datetime closedAt
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    Activity {
        uuid id PK
        enum type "CALL | EMAIL | MEETING | NOTE"
        string subject
        text body
        datetime occurredAt
        uuid createdById FK
        uuid leadId FK
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
        datetime createdAt
        datetime updatedAt
    }

    Task {
        uuid id PK
        string title
        text description
        datetime dueDate
        enum status "PENDING | IN_PROGRESS | COMPLETED | CANCELLED"
        enum priority "LOW | MEDIUM | HIGH | URGENT"
        uuid assigneeId FK
        uuid leadId FK
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
        datetime createdAt
        datetime updatedAt
    }

    Product {
        uuid id PK
        string sku UK
        string name
        enum category "GREEN_BEANS | ROASTED | EQUIPMENT | MERCH"
        string origin
        string roastLevel
        string unitOfMeasure
        decimal unitPrice
        decimal costPrice
        string currency
        decimal taxRate
        decimal reorderLevel
        decimal quantityOnHand
        boolean isActive
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    StockMovement {
        uuid id PK
        uuid productId FK
        enum type "PURCHASE | SALE | ADJUSTMENT | ROAST_CONSUME | ROAST_PRODUCE | RETURN"
        decimal quantity
        decimal balanceAfter
        string referenceType
        string referenceId
        string note
        uuid createdById FK
        datetime createdAt
    }

    Supplier {
        uuid id PK
        string name
        string contactName
        string email
        string phone
        string address
        string city
        string country
        int leadTimeDays
        boolean isActive
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    PurchaseOrder {
        uuid id PK
        string poNumber UK "Nullable until ordered"
        uuid supplierId FK
        enum status "DRAFT | ORDERED | RECEIVED | CANCELLED"
        datetime orderDate
        datetime expectedDate
        datetime receivedAt
        decimal subtotal
        decimal taxTotal
        decimal total
        string currency
        text notes
        uuid createdById FK
        datetime createdAt
        datetime updatedAt
    }

    PurchaseOrderItem {
        uuid id PK
        uuid purchaseOrderId FK
        uuid productId FK
        decimal quantity
        decimal unitCost
        decimal totalCost
        decimal receivedQuantity
        datetime createdAt
        datetime updatedAt
    }

    Quote {
        uuid id PK
        string quoteNumber UK "Nullable until sent"
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
        enum status "DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED"
        datetime issueDate
        datetime validUntil
        string currency
        decimal subtotal
        decimal discountTotal
        decimal taxTotal
        decimal total
        text notes
        uuid createdById FK
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    QuoteItem {
        uuid id PK
        uuid quoteId FK
        uuid productId FK
        string description
        decimal quantity
        decimal unitPrice
        decimal discount
        decimal taxRate
        decimal total
        datetime createdAt
        datetime updatedAt
    }

    Invoice {
        uuid id PK
        string invoiceNumber UK "Nullable until sent/issued"
        uuid quoteId FK
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
        enum status "DRAFT | SENT | PARTIALLY_PAID | PAID | OVERDUE | VOID"
        datetime issueDate
        datetime dueDate
        string currency
        decimal subtotal
        decimal discountTotal
        decimal taxTotal
        decimal total
        decimal amountPaid
        text notes
        uuid createdById FK
        datetime lastRemindedAt
        datetime deletedAt
        datetime createdAt
        datetime updatedAt
    }

    InvoiceItem {
        uuid id PK
        uuid invoiceId FK
        uuid productId FK
        string description
        decimal quantity
        decimal unitPrice
        decimal unitCost "Snapshot of costPrice at issue"
        decimal discount "Fixed amount discount"
        decimal taxRate
        decimal total
        datetime createdAt
        datetime updatedAt
    }

    Payment {
        uuid id PK
        uuid invoiceId FK
        decimal amount
        string currency
        enum method "BANK_TRANSFER | CARD | CASH"
        datetime paidAt
        string reference
        text notes
        uuid createdById FK
        datetime createdAt
        datetime updatedAt
    }

    NumberSequence {
        string name PK "e.g. INV-2026, QTE-2026, PO-2026"
        int lastNumber
        datetime updatedAt
    }

    AuditLog {
        uuid id PK
        uuid userId FK
        enum action "CREATE | UPDATE | DELETE | STATUS_CHANGE"
        string entityType
        string entityId
        json before "Sensitive fields redacted"
        json after "Sensitive fields redacted"
        string ipAddress
        string userAgent
        datetime createdAt
    }
```

---

## 2. CRM Domain ER Diagram

Focuses on relationship management from lead acquisition to account management, task execution, and customer activity history.

```mermaid
erDiagram
    User ||--o{ Company : "manages"
    User ||--o{ Contact : "reps"
    User ||--o{ Lead : "qualifies"
    User ||--o{ Deal : "negotiates"
    User ||--o{ Task : "executes"
    User ||--o{ Activity : "logs"

    Company ||--o{ Contact : "contacts"
    Company ||--o{ Lead : "branch leads"
    Company ||--o{ Deal : "opportunities"
    Company ||--o{ Activity : "timeline"
    Company ||--o{ Task : "todos"

    Contact ||--o{ Lead : "source contact"
    Contact ||--o{ Deal : "decision maker"
    Contact ||--o{ Activity : "communications"
    Contact ||--o{ Task : "assigned follow-ups"

    PipelineStage ||--o{ Deal : "sales stage"
    Lead |o--o| Deal : "conversion"
    Lead ||--o{ Activity : "discovery notes"
    Lead ||--o{ Task : "qualification tasks"

    Deal ||--o{ Activity : "deal notes"
    Deal ||--o{ Task : "closing tasks"

    Company {
        uuid id PK
        string name
        string industry
        enum status
        uuid ownerId FK
        datetime deletedAt
    }

    Contact {
        uuid id PK
        string firstName
        string lastName
        string email
        string phone
        string jobTitle
        boolean isPrimary
        uuid companyId FK
        datetime deletedAt
    }

    Lead {
        uuid id PK
        string title
        enum source
        enum status
        int score
        uuid contactId FK
        uuid companyId FK
        uuid ownerId FK
        uuid convertedDealId FK
        datetime deletedAt
    }

    PipelineStage {
        uuid id PK
        string name
        int order "Reorderable, not strictly unique"
        int probability
        boolean isWon
        boolean isLost
    }

    Deal {
        uuid id PK
        string title
        decimal value
        string currency
        datetime expectedCloseDate
        uuid stageId FK
        uuid companyId FK
        uuid contactId FK
        uuid ownerId FK
        string lostReason
        datetime closedAt
        datetime deletedAt
    }

    Activity {
        uuid id PK
        enum type "CALL | EMAIL | MEETING | NOTE"
        string subject
        text body
        datetime occurredAt
        uuid createdById FK
        uuid leadId FK "CHECK: at least 1 FK set"
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
    }

    Task {
        uuid id PK
        string title
        text description
        datetime dueDate
        enum status "PENDING | IN_PROGRESS | COMPLETED | CANCELLED"
        enum priority "LOW | MEDIUM | HIGH | URGENT"
        uuid assigneeId FK
        uuid leadId FK "CHECK: at least 1 FK set"
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
    }
```

---

## 3. Inventory & Procurement Domain ER Diagram

Focuses on raw coffee origins, roasted coffee, equipment, suppliers, purchase order receiving, and the immutable stock ledger.

```mermaid
erDiagram
    Supplier ||--o{ PurchaseOrder : "supplies"
    User ||--o{ PurchaseOrder : "orders"
    User ||--o{ StockMovement : "records"

    PurchaseOrder ||--o{ PurchaseOrderItem : "has items"
    Product ||--o{ PurchaseOrderItem : "procured"
    Product ||--o{ StockMovement : "stock ledger entries"

    Product {
        uuid id PK
        string sku UK
        string name
        enum category "GREEN_BEANS | ROASTED | EQUIPMENT | MERCH"
        string origin
        string roastLevel
        string unitOfMeasure
        decimal unitPrice
        decimal costPrice
        string currency
        decimal taxRate
        decimal reorderLevel
        decimal quantityOnHand "Cached transactional balance"
        boolean isActive
        datetime deletedAt
    }

    StockMovement {
        uuid id PK
        uuid productId FK
        enum type "PURCHASE | SALE | ADJUSTMENT | ROAST_CONSUME | ROAST_PRODUCE | RETURN"
        decimal quantity "Signed (+in, -out)"
        decimal balanceAfter "Snapshot balance"
        string referenceType "INVOICE | PO | ADJUSTMENT"
        string referenceId
        string note
        uuid createdById FK
        datetime createdAt
    }

    Supplier {
        uuid id PK
        string name
        string contactName
        string email
        string phone
        int leadTimeDays
        boolean isActive
        datetime deletedAt
    }

    PurchaseOrder {
        uuid id PK
        string poNumber UK "Nullable in draft, assigned on order"
        uuid supplierId FK
        enum status "DRAFT | ORDERED | RECEIVED | CANCELLED"
        datetime orderDate
        datetime expectedDate
        datetime receivedAt
        decimal total
        string currency
        uuid createdById FK
    }

    PurchaseOrderItem {
        uuid id PK
        uuid purchaseOrderId FK
        uuid productId FK
        decimal quantity
        decimal unitCost
        decimal totalCost
        decimal receivedQuantity
    }
```

---

## 4. Sales & Finance Domain ER Diagram

Focuses on Quotes, Invoices, Line Items with snapshots, Sequential number generation, Payments, and Concurrency-Safe Stock Deductions.

```mermaid
erDiagram
    Company ||--o{ Quote : "receives"
    Company ||--o{ Invoice : "billed"
    Deal ||--o{ Quote : "negotiated quote"
    Deal ||--o{ Invoice : "closed invoice"
    Quote |o--o{ Invoice : "converted to"
    Quote ||--o{ QuoteItem : "contains"
    Invoice ||--o{ InvoiceItem : "contains"
    Invoice ||--o{ Payment : "settled by"
    Product ||--o{ QuoteItem : "quoted product"
    Product ||--o{ InvoiceItem : "sold product"
    User ||--o{ Payment : "records"

    Quote {
        uuid id PK
        string quoteNumber UK "Assigned upon SENT"
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
        enum status "DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED"
        datetime issueDate
        datetime validUntil
        decimal subtotal
        decimal discountTotal
        decimal taxTotal
        decimal total
        string currency
        datetime deletedAt
    }

    QuoteItem {
        uuid id PK
        uuid quoteId FK
        uuid productId FK
        string description
        decimal quantity
        decimal unitPrice
        decimal discount "Fixed amount"
        decimal taxRate
        decimal total
    }

    Invoice {
        uuid id PK
        string invoiceNumber UK "Assigned upon SENT/ISSUE"
        uuid quoteId FK
        uuid dealId FK
        uuid companyId FK
        uuid contactId FK
        enum status "DRAFT | SENT | PARTIALLY_PAID | PAID | OVERDUE | VOID"
        datetime issueDate
        datetime dueDate
        decimal subtotal
        decimal discountTotal
        decimal taxTotal
        decimal total
        decimal amountPaid
        string currency
        datetime lastRemindedAt
        datetime deletedAt
    }

    InvoiceItem {
        uuid id PK
        uuid invoiceId FK
        uuid productId FK
        string description
        decimal quantity
        decimal unitPrice
        decimal unitCost "Snapshot of costPrice at issue"
        decimal discount "Fixed amount"
        decimal taxRate
        decimal total
    }

    Payment {
        uuid id PK
        uuid invoiceId FK
        decimal amount
        string currency
        enum method "BANK_TRANSFER | CARD | CASH"
        datetime paidAt
        string reference
        uuid createdById FK
    }

    NumberSequence {
        string name PK "e.g. INV-2026, QTE-2026"
        int lastNumber
        datetime updatedAt
    }
```

---

## 5. Architectural Implementation Notes

1. **Two-Stage Invoice & Quote Lifecycle:**
   - In `DRAFT` status, `invoiceNumber` and `quoteNumber` are `NULL`.
   - When transitioning from `DRAFT -> SENT` (Issuing):
     - An atomic sequence upsert generates the sequential number (`INV-YYYY-XXXX`).
     - Products are ordered by `id ASC` and locked with `FOR UPDATE` to prevent deadlocks.
     - Available stock is verified. If sufficient, `StockMovement` entries are inserted and `quantityOnHand` is decremented.
     - `InvoiceItem.unitCost` is populated with `Product.costPrice` snapshot for COGS tracking.
     - If the status is transitioned to `VOID`, balancing `RETURN` stock movements are written automatically in a single transaction.
2. **Session Security & Rotation:**
   - Instead of storing a single hash on `User`, tokens are tracked in `RefreshToken`.
   - Each token belongs to a `familyId`. If an already-rotated/expired token is reused, the entire token family is immediately revoked (compromise detection).
   - `PasswordResetToken` tracks single-use password reset tokens with strict expiry and `usedAt` timestamps.
3. **Audit Log Privacy:**
   - Interceptors recursively sanitize payload keys matching `password`, `passwordHash`, `token`, `refreshToken`, `secret`, `authorization`, and credit card values before writing JSON snapshots.
4. **PostgreSQL Trigram Search:**
   - Enabled with `CREATE EXTENSION IF NOT EXISTS pg_trgm;` and GIN trigram indexes on `Company(name)`, `Contact(lastName, firstName, email)`, `Deal(title)`, and `Product(name, sku)` to support instant fuzzy / prefix search.
