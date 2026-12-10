# FE-only Gaps Remaining

Source branch: `feature/manpower-excel-and-toolbar`

Scope: frontend-only. No backend changes are included.

## Implemented in this branch

1. PM production-cost visibility: hide contract value and profit; retain project cost.
2. FE RBAC guards for Application Cost, invoice/quotation, production-cost, and print-preview routes.
3. Invoice print-preview corrections for contract amount, invoice amount, discount, previous payment, and PPH presentation.
4. Quick Cost Category creation/editing: `Manpower`, `Konsumsi`, `Transport`; permission/API error feedback; quick chips `sudah ada` open `Edit`.
5. Full-page monthly project grouping; no `100` project cap in `Group per Bulan`; horizontal project toolbar with `flex-nowrap` + `overflow-x-auto`.
6. Explicit invoice DP workflow: `Invoice pertama / DP`, `Invoice kedua / sisa`, `Invoice biasa`.
7. `AddTaskModal` multi-day scheduling; create one task per selected date.
8. Client Company + Client PIC Excel import; Manpower / Vendor Excel import + export; Client Company Excel import uses `companyClientService.create` per row.

## Partial / not fully complete

### 1. True multi-assignee and multi-role per task

**Current state**

- `AddTaskModal` supports multi-day scheduling.
- A new task can be created once per selected date.
- Assignment remains `assignedToId?: string`.
- No field for `assignedToIds`, `projectRole`, `roles`, or per-day roles was added.

**Why it is not complete**

The current FE contract and backend task contract only support one `assignedToId` per `ProjectTask`. Simply changing FE props would not create a shared multi-assignee or multi-role task.

**Required follow-up**

Ask backend team to confirm/provide one of:

- `assignedToIds: string[]` + role assignment contract; or
- a project-member pivot table + role field; or
- separate endpoint for multi-assignee/multi-role task creation.

**FE-only workaround currently implemented**

Create separate tasks for separate days. Separate assignees/roles can already be created as separate tasks, but not one shared task with multiple assignees/roles.

### 2. Automatic `Invoice pertama / DP` + `Invoice kedua / sisa` two-invoice workflow

**Current state**

- UI buttons prefill `invoicePaymentTermLabel`.
- `Invoice pertama / DP` clears `invoiceDownPayment`.
- `Invoice kedua / sisa` sets `invoiceDownPayment` from `totalPaid` if no value is entered.
- Existing fields are `Contract Amount`, `Previous Payment / DP`, `PaymentTermLabel`, `Invoice Amount`.
- Calculation remains `invoiceAmountForPeriod = invoiceContractAmount - invoiceDownPayment`.
- User can still prepare invoice items and previous-payment amount manually.

**Not automated**

- First DP invoice is not auto-created from a DP nominal amount.
- First DP invoice line items are not auto-generated.
- Second invoice is not auto-created from an existing first invoice.
- `invoiceDownPayment` is not auto-derived from prior invoices.
- Full contract + previous payments are not automatically reconciled across multiple invoices.

**Required follow-up**

Confirm backend contract for previous invoices / paid amounts / invoice termin, or provide an endpoint that returns cumulative `previousPayment`.

### 3. Broader Excel import

**Currently supported**

- Client Company Excel import (`clients/company`): `.xlsx`, `.xls`, `.csv`.
- Client PIC Excel import (`clients/pic`): `.xlsx`, `.xls`, `.csv`.
- Manpower / Vendor Excel import + export (`manpower`): `.xlsx`, `.xls`, `.csv`.
- Application Cost Excel export.
- Project attachments can upload `.xls`, `.xlsx`, `.csv`, `.txt`, but not import them.

**Not added**

- Production Cost Excel import.
- Project Excel import.
- Cost Category Excel import.
- Company + PIC combined Excel template/import.

**Required follow-up**

Confirm backend bulk endpoints and required column contracts. Client Company uses `companyClientService.create` per row; no backend bulk company import endpoint was verified.

### 4. Existing invoice update / per-invoice editing

**Current state**

- Per-invoice fields are editable before creation: PPH, discount, DP, payment term, due date, terms.
- `invoicePph`, `invoiceDiscount`, `invoiceDownPayment`, etc. are per current invoice.
- `invoiceSetting` provides defaults.

**Not complete**

- `invoicePersisted` changes button label but `handleCreateInvoice` still calls `createInvoice` / `POST`, not `PATCH`.
- An already-persisted invoice is not loaded back into the editor for `PATCH`.
- Project-level PPH persistence was not found; PPH is global invoice-setting default + per-invoice `taxPercent`.
- `PUT/PATCH /invoices/:id` update was not used.

**Required follow-up**

Confirm backend update contract and whether invoice `DRAFT` can be patched; then add FE edit + `updateInvoice` service.

### 5. Category Cost permission mismatch

**Current FE state**

- FE page `RoleGuard`: `DIREKTUR`, `FINANCE`.
- Quick-add and form errors call `POST /production-cost-categories`.
- FE displays backend permission error.

**Backend mismatch found read-only**

- Backend `POST /production-cost-categories` `@Roles('DIREKTUR')`, not `FINANCE`, in `makromedia-backend`.
- Backend update/delete also require `DIREKTUR`.
- FE was not changed to hide Finance unilaterally; error is surfaced.

**Required follow-up**

Ask backend team to align roles or restrict FE `RoleGuard` to `DIREKTUR`. No backend change made.

### 6. PM / Production leaks outside touched pages

**Current FE state**

- PM `Contract Value`, `Total Profit`, contract-value percentages hidden in project detail + production-cost print/view pages.
- `PRODUKSI` denied protected Application Cost routes.
- Projects / dashboard / history conditionally render contract value only for financial roles.

**Not exhaustive**

- Every raw API object containing contract value may still reach browser memory if backend sends it.
- Every custom print/export page was not audited.
- Backend response scrubbing remains required; FE hiding is not a complete security boundary.

### 7. Lint warnings

**Current status**

- `pnpm lint`: `0 errors`, `33 warnings`.
- `pnpm build`: success.

**Remaining warnings**

- `<img>` vs `next/image`.
- Unused variables/imports.
- Hook dependency warnings.
- Existing project warnings unrelated to this feature.
