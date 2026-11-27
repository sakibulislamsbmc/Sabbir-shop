# Security Specification & Payload-First TDD (`Sabbir Shop: Healthy Bites`)

## 1. Data Invariants
1. **Strict Ownership**: Every business record (`products`, `ingredients`, `recipes`, `recipeItems`, `sales`, `saleItems`, `purchases`, `purchaseItems`, `expenses`, `capitalTransactions`, `ownerWithdrawals`, `cashAccounts`, `cashTransactions`, `customers`, `suppliers`, `duePayments`, `stockAdjustments`, `dailyClosings`) MUST belong to a valid `businessId` owned by `request.auth.uid` (`ownerId == request.auth.uid`).
2. **Email Verification**: All mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Audit Fields**: `ownerId`, `businessId`, `createdBy`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Terminal State Locking**:
   - Once a `Sale` or `SaleItem` reaches `status == "cancelled"`, no further updates are allowed.
   - Once a `Purchase` or `PurchaseItem` reaches `status == "cancelled"`, no further updates are allowed.
   - Once an `Expense` reaches `status == "reversed"`, no further updates are allowed.
5. **PII Isolation**: `/users/{userId}` containing email and personal metadata is readable/writable ONLY by `request.auth.uid == userId`. No blanket `isSignedIn()` reads or list queries are permitted on any collection.
6. **Strict Schema Enforcement**: Every `create` checks `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` uses `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Read/List on `/sales`**: `auth: null` -> `getDocs(collection(db, 'sales'))` -> DENIED.
2. **Cross-Tenant List Query on `/products`**: `auth: userB` querying `/products` without `where('ownerId', '==', userB.uid)` -> DENIED.
3. **Identity Spoofing on `/sales` Create**: `auth: userA`, payload sets `ownerId: "userB"` -> DENIED (`ownerId == request.auth.uid` fails).
4. **Shadow / Ghost Field Injection on `/products` Create**: Valid product payload + `isVerified: true` -> DENIED (`keys().hasOnly(...)` fails).
5. **Client Timestamp Forgery on `/expenses` Create**: `createdAt: new Date("2020-01-01")` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time` fails).
6. **ID Poisoning on `/products/{id}`**: Document ID length > 128 or containing `$` / spaces (`bad id!`) -> DENIED (`isValidId()` fails).
7. **Terminal State Bypass on `/sales/{saleId}`**: Updating a sale whose `existing().status == "cancelled"` back to `"completed"` -> DENIED.
8. **Immutable Field Mutation on `/businesses/{id}`**: Updating `ownerId` or `createdAt` -> DENIED (`affectedKeys().hasOnly(...)` & immutability check fails).
9. **Value Poisoning on `/products/{id}`**: Updating `name` with a 10,000-character string or numeric `sellingPrice: "free"` -> DENIED (`isValidProduct()` fails).
10. **Unverified Email Mutation**: `auth: { uid: "u1", token: { email_verified: false } }` creating a `/capitalTransactions` doc -> DENIED.
11. **PII Cross-User Read on `/users/{userA}`**: `auth: userB` calling `getDoc(doc(db, 'users', 'userA'))` -> DENIED.
12. **Orphaned Business Write on `/sales`**: Creating a sale pointing to non-existent `businessId: "fake_biz"` -> DENIED (`existsAfter(...)` fails).
