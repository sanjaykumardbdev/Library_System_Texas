// Wallet builder for Library System Texas (Phase 4).
// Run:  node tools/build-wallet.mjs
//
// Derives backend/data/wallets.json from backend/data/loans.json — one
// wallet entry per RETURNED loan with a fine above $0. A wallet entry is
// the record of a fine actually collected when a book was returned:
//   { walletEntryId, loanId, copyId, bookId, memberId,
//     branchId,        // the branch where the book was RETURNED (the fine
//                      // is collected there, so that branch's wallet grows)
//     fineAmount,      // dollars, $1 per day past the 7-day due date
//     date }           // the return date (the day the fine was collected)
//
// Rules (settled in Phase 4, do not change silently):
// - Only RETURNED loans go in the wallet. A LOST loan's fine (if any) is
//   accrued on the loan record but is NOT a collected fine — it is not
//   in the wallet until San decides how lost-book charges are collected.
// - On-time returns (fine $0) have no entry.
// - The file is fully derived: rebuilding it from loans.json gives the
//   same entries in the same order, so it is safe to rerun after the
//   test-transaction generator writes new loans (the generator calls
//   buildWalletEntries itself — see tools/generate-test-transactions.mjs).
// - The live backend appends to this same file when a member returns an
//   overdue book (LibraryService.returnBook) — the file, not memory, is
//   the source of truth, so the wallet survives a restart.
//
// Also exports buildWalletEntries(loans, copyById) for the generator.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'backend', 'data');

/** One wallet entry per RETURNED loan with fine > 0, in loanId order. */
export function buildWalletEntries(loans, copyById) {
  const entries = [];
  let nextId = 1;
  for (const loan of [...loans].sort((a, b) => a.loanId - b.loanId)) {
    if (loan.status !== 'RETURNED' || !(loan.fine > 0)) continue;
    const copy = copyById.get(loan.copyId);
    entries.push({
      walletEntryId: nextId++,
      loanId: loan.loanId,
      copyId: loan.copyId,
      bookId: copy ? copy.bookId : null,
      memberId: loan.memberId,
      branchId: loan.returnBranchId,
      fineAmount: loan.fine,
      date: loan.returnDate,
    });
  }
  return entries;
}

function main() {
  const load = (f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
  const loans = load('loans.json');
  const copies = load('book-copies.json');
  const branches = load('branches.json');
  const copyById = new Map(copies.map((c) => [c.copyId, c]));
  const entries = buildWalletEntries(loans, copyById);
  writeFileSync(join(dataDir, 'wallets.json'), JSON.stringify(entries, null, 2) + '\n');
  const perBranch = new Map();
  for (const e of entries) perBranch.set(e.branchId, (perBranch.get(e.branchId) || 0) + e.fineAmount);
  console.log(`wallets.json rebuilt: ${entries.length} entries`);
  for (const b of branches.filter((x) => !x.central)) {
    console.log(`  ${b.branchName}: $${perBranch.get(b.branchId) || 0} (${entries.filter((e) => e.branchId === b.branchId).length} entries)`);
  }
  console.log(`  Grand total: $${entries.reduce((n, e) => n + e.fineAmount, 0)}`);
}

const invokedDirectly = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (invokedDirectly) main();
