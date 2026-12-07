# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `{userId}` (`request.auth.uid == userId`), and every subcollection document stores `ownerId == userId == request.auth.uid`.
2. Unauthenticated users or users with `email_verified != true` have zero read/write access to any path.
3. All document IDs (`userId`, `prefId`, `linkId`, `slotId`, `scheduleId`, `todoId`, `memoId`, `subjectId`, `recordId`) must satisfy `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, length 1..128) on single-document reads and all writes.
4. No PII (`email`, `phone`, `address`) is stored inside Firestore documents.
5. `createdAt` is immutable after creation (`incoming().createdAt == existing().createdAt`) and both `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
6. `ownerId` is immutable after creation (`incoming().ownerId == existing().ownerId`).
7. `progressRecords` creation requires the referenced `subjectId` document to exist in `/users/{userId}/subjects/{subjectId}` (`existsAfter(...)` to support atomic batch creation and single writes).
8. All `list` rules explicitly enforce `resource.data.ownerId == request.auth.uid` on top of parent ownership.
9. All string fields enforce `.size()` bounds, and all array fields (`links`, `periods`, `classes`) enforce `.size()` upper bounds and element validation when non-empty.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated read/write**: `request.auth == null` reading `/users/u1/todos/t1`.
2. **Unverified email write**: `request.auth.token.email_verified == false` creating `/users/u1/todos/t1`.
3. **Cross-user access (IDOR)**: `uid == "u2"` reading or writing `/users/u1/memos/m1`.
4. **Identity spoofing (`ownerId`)**: `uid == "u1"` creating `/users/u1/todos/t1` with `ownerId: "u2"`.
5. **Shadow / Ghost field injection**: `uid == "u1"` creating `/users/u1/todos/t1` with extra field `isAdmin: true`.
6. **Immutable `ownerId` mutation**: `uid == "u1"` updating `/users/u1/todos/t1` changing `ownerId`.
7. **Temporal forgery (`createdAt` / `updatedAt`)**: `uid == "u1"` writing client timestamp instead of `request.time`.
8. **Immutable `createdAt` mutation**: `uid == "u1"` updating `/users/u1/memos/m1` modifying `createdAt`.
9. **Resource poisoning (oversized string)**: `uid == "u1"` creating `/users/u1/memos/m1` with `content` > 20,000 chars or `text` > 300 chars.
10. **Path ID poisoning**: `uid == "u1"` writing `/users/u1/todos/bad$id..` with invalid ID characters or > 128 chars.
11. **Unbounded array / invalid type injection**: `uid == "u1"` writing `timetableSlots` with `links` array > 4 items or `subjects` with `classes` > 30 items or non-string first element.
12. **Orphaned progressRecord**: `uid == "u1"` creating `/users/u1/progressRecords/r1` referencing a non-existent `subjectId`.
