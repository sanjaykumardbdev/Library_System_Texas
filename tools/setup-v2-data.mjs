// One-off data setup for Library System Texas v2 (run with: node tools/setup-v2-data.mjs).
// - branches.json: the five nearby branches San named (Dec 8, 2026).
// - book-copies.json: the 250 copies are spread round-robin across all five
//   branches (50 per branch; each book has exactly one copy per branch).
// - seats.json: 50 reading seats (R-1..R-50) + 20 computer seats (C-1..C-20)
//   PER branch = 350 seats. Seat ids: (branchId - 1) * 70 + 1..70.
// - seat-bookings.json: empty to start.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'backend', 'data');
const write = (file, rows) =>
  writeFileSync(join(dir, file), JSON.stringify(rows, null, 2) + '\n');

const branches = [
  { branchId: 1, branchName: 'Irving', location: 'Irving, Texas', capacity: 70 },
  { branchId: 2, branchName: 'Ranchview', location: 'Irving, Texas', capacity: 70 },
  { branchId: 3, branchName: 'MacArthur', location: 'Irving, Texas', capacity: 70 },
  { branchId: 4, branchName: 'Louise Valley', location: 'Irving, Texas', capacity: 70 },
  { branchId: 5, branchName: 'Central Park', location: 'Irving, Texas', capacity: 70 },
];
write('branches.json', branches);

const copies = JSON.parse(readFileSync(join(dir, 'book-copies.json'), 'utf8'));
for (const copy of copies) {
  // Round-robin by copy order: 5 copies per book -> one copy of each book
  // lands on each branch, 50 copies per branch.
  copy.branchId = ((copy.copyId - 1) % 5) + 1;
}
write('book-copies.json', copies);

const seats = [];
for (const b of branches) {
  for (let i = 1; i <= 50; i++)
    seats.push({ seatId: (b.branchId - 1) * 70 + i, branchId: b.branchId, type: 'READING', label: `R-${i}` });
  for (let i = 1; i <= 20; i++)
    seats.push({ seatId: (b.branchId - 1) * 70 + 50 + i, branchId: b.branchId, type: 'COMPUTER', label: `C-${i}` });
}
write('seats.json', seats);
write('seat-bookings.json', []);

console.log(`branches: ${branches.length}`);
console.log(`copies: ${copies.length}, per branch: ` +
  branches.map((b) => copies.filter((c) => c.branchId === b.branchId).length).join('/'));
console.log(`seats: ${seats.length} (${seats.filter((s) => s.type === 'READING').length} reading, ` +
  `${seats.filter((s) => s.type === 'COMPUTER').length} computer)`);
