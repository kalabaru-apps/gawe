/**
 * Offline cheat sheets. Starting points written from common documentation; not yet checked by a reviewer.
 * Compare against the official docs listed under sources before relying on an entry.
 */
import type { DataFile } from '@/lib/data'

export interface CheatItem {
  code: string
  en: string
  id?: string // Bahasa Indonesia description or Excel name, where known
}

export interface CheatSheet {
  id: string
  title: string
  titleId?: string
  tags: string[]
  items: CheatItem[]
}

export const cheatsheets: CheatSheet[] = [
  {
    id: 'git',
    title: 'Git',
    titleId: 'Git',
    tags: ['git', 'version control', 'kontrol versi', 'commit', 'branch'],
    items: [
      { code: 'git status', en: 'Show changed and staged files', id: 'Lihat file yang berubah' },
      { code: 'git add -p', en: 'Stage hunks interactively', id: 'Stage sebagian isi file' },
      { code: 'git commit --amend', en: 'Change the last commit (rewrites history)', id: 'Ubah commit terakhir' },
      { code: 'git switch -c feature/x', en: 'Create and switch to a branch', id: 'Buat dan pindah branch' },
      { code: 'git restore --staged file.txt', en: 'Unstage a file, keep edits', id: 'Batalkan stage file' },
      { code: 'git stash push -m "wip"', en: 'Save uncommitted work with a label', id: 'Simpan perubahan sementara' },
      { code: 'git stash pop', en: 'Apply the latest stash and drop it', id: 'Terapkan stash terakhir' },
      { code: 'git log --oneline --graph --all', en: 'Compact history of all branches', id: 'Riwayat ringkas semua branch' },
      { code: 'git reflog', en: 'Where HEAD was; recovers lost commits', id: 'Riwayat posisi HEAD' },
      { code: 'git cherry-pick <sha>', en: 'Copy one commit onto the current branch', id: 'Salin satu commit' },
      { code: 'git reset --soft HEAD~1', en: 'Undo last commit, keep changes staged', id: 'Batalkan commit, simpan perubahan' },
      { code: 'git push --force-with-lease', en: 'Force push only if remote is unchanged', id: 'Force push aman' },
      { code: 'git bisect start / bad / good <sha>', en: 'Binary search for the commit that broke things', id: 'Cari commit penyebab bug' },
      { code: 'git worktree add ../dir branch', en: 'Second checkout of a branch in another folder', id: 'Checkout kedua di folder lain' },
    ],
  },
  {
    id: 'regex',
    title: 'Regular expressions (JavaScript)',
    titleId: 'Ekspresi reguler (JavaScript)',
    tags: ['regex', 'regexp', 'pattern', 'ekspresi reguler'],
    items: [
      { code: '.', en: 'Any character except newline', id: 'Karakter apa pun kecuali baris baru' },
      { code: '^ $', en: 'Start and end of input (or line with m flag)', id: 'Awal dan akhir teks' },
      { code: '\\d \\w \\s', en: 'Digit, word character, whitespace', id: 'Angka, huruf/angka/_, spasi' },
      { code: '\\D \\W \\S', en: 'Negated versions of the above', id: 'Kebalikan dari \\d \\w \\s' },
      { code: '[abc]  [^abc]', en: 'Any of a, b, c  /  none of them', id: 'Salah satu / selain' },
      { code: 'a* a+ a? a{2,4}', en: 'Zero or more, one or more, optional, 2 to 4', id: 'Kuantitas' },
      { code: 'a*? a+?', en: 'Lazy: as few as possible', id: 'Paling sedikit (lazy)' },
      { code: '(abc)  (?:abc)', en: 'Capturing group  /  non-capturing group', id: 'Grup tangkap / tanpa tangkap' },
      { code: '(?<year>\\d{4})', en: 'Named group, read as match.groups.year', id: 'Grup bernama' },
      { code: '\\b', en: 'Word boundary', id: 'Batas kata' },
      { code: 'a(?=b)  a(?!b)', en: 'Lookahead: a followed by b / not followed by b', id: 'Lihat ke depan' },
      { code: '(?<=\\$)\\d+', en: 'Lookbehind: digits after a dollar sign', id: 'Lihat ke belakang' },
      { code: 'flags: g i m s u y', en: 'global, ignore case, multiline, dotAll, unicode, sticky', id: 'Bendera pencocokan' },
      { code: '\\p{L}  (with u flag)', en: 'Any Unicode letter', id: 'Huruf Unicode apa pun' },
    ],
  },
  {
    id: 'sql',
    title: 'SQL',
    titleId: 'SQL',
    tags: ['sql', 'database', 'basis data', 'query'],
    items: [
      { code: 'SELECT DISTINCT col FROM t', en: 'Unique values of a column', id: 'Nilai unik' },
      { code: 'WHERE a = 1 AND b IS NOT NULL', en: 'Filter rows; NULL needs IS NULL', id: 'Filter baris' },
      { code: 'JOIN u ON u.id = t.user_id', en: 'Inner join: rows matching on both sides', id: 'Gabung baris yang cocok' },
      { code: 'LEFT JOIN u ON ...', en: 'Keep every left row, NULL when no match', id: 'Gabung, pertahankan kiri' },
      { code: 'GROUP BY dept HAVING COUNT(*) > 5', en: 'Group, then filter groups', id: 'Kelompokkan lalu saring' },
      { code: 'ORDER BY created DESC LIMIT 10 OFFSET 20', en: 'Sort and page results', id: 'Urutkan dan halaman' },
      { code: 'WITH x AS (SELECT ...) SELECT * FROM x', en: 'Common table expression', id: 'Subquery bernama (CTE)' },
      { code: 'ROW_NUMBER() OVER (PARTITION BY g ORDER BY d)', en: 'Window function: number rows per group', id: 'Nomor baris per kelompok' },
      { code: 'COALESCE(a, b, 0)', en: 'First non-NULL value', id: 'Nilai pertama yang tidak NULL' },
      { code: 'CASE WHEN x > 0 THEN ... ELSE ... END', en: 'Conditional value', id: 'Nilai bersyarat' },
      { code: 'INSERT INTO t (a, b) VALUES (1, 2)', en: 'Add a row', id: 'Tambah baris' },
      { code: 'UPDATE t SET a = 2 WHERE id = 5', en: 'Change rows; always add WHERE', id: 'Ubah baris (pakai WHERE)' },
      { code: 'DELETE FROM t WHERE id = 5', en: 'Remove rows; always add WHERE', id: 'Hapus baris (pakai WHERE)' },
      { code: 'CREATE INDEX ix ON t (col)', en: 'Speed up lookups on a column', id: 'Indeks untuk pencarian cepat' },
    ],
  },
  {
    id: 'bash',
    title: 'Bash shell',
    titleId: 'Shell Bash',
    tags: ['bash', 'shell', 'terminal', 'linux'],
    items: [
      { code: 'ls -la', en: 'List all files with details', id: 'Daftar file lengkap' },
      { code: 'grep -rn "pattern" .', en: 'Recursive search with line numbers', id: 'Cari teks di semua file' },
      { code: 'find . -name "*.ts" -mtime -1', en: 'Files changed in the last day', id: 'File berubah sehari terakhir' },
      { code: 'cmd > out.txt 2>&1', en: 'Write stdout and stderr to a file', id: 'Simpan output dan error' },
      { code: 'cmd1 | cmd2', en: 'Pipe output of one command into another', id: 'Alirkan output ke perintah lain' },
      { code: 'cmd1 && cmd2  /  cmd1 || cmd2', en: 'Run next only on success / on failure', id: 'Jalankan jika berhasil / gagal' },
      { code: '$?', en: 'Exit code of the last command (0 = success)', id: 'Kode keluar perintah terakhir' },
      { code: 'set -euo pipefail', en: 'Stop on errors, unset vars and pipe failures', id: 'Hentikan skrip saat error' },
      { code: '${var:-default}', en: 'Use default when var is unset or empty', id: 'Nilai cadangan' },
      { code: 'for f in *.txt; do echo "$f"; done', en: 'Loop over files', id: 'Ulangi untuk setiap file' },
      { code: 'tar -czf a.tar.gz dir/', en: 'Create a gzip archive', id: 'Buat arsip terkompresi' },
      { code: 'chmod +x script.sh', en: 'Make a script executable', id: 'Jadikan skrip bisa dijalankan' },
      { code: 'tail -f app.log', en: 'Follow a log as it grows', id: 'Pantau log secara langsung' },
      { code: 'xargs -I{} cp {} dest/', en: 'Run a command once per input line', id: 'Jalankan per baris masukan' },
    ],
  },
  {
    id: 'http-status',
    title: 'HTTP status codes',
    titleId: 'Kode status HTTP',
    tags: ['http', 'status', 'kode status', 'api', 'error'],
    items: [
      { code: '200 OK', en: 'Request succeeded' },
      { code: '201 Created', en: 'Resource created' },
      { code: '204 No Content', en: 'Success, empty body' },
      { code: '206 Partial Content', en: 'Range request served' },
      { code: '301 Moved Permanently', en: 'Permanent redirect; cached' },
      { code: '302 Found', en: 'Temporary redirect' },
      { code: '304 Not Modified', en: 'Cached copy is still valid' },
      { code: '307 / 308', en: 'Redirect that keeps the method (temporary / permanent)' },
      { code: '400 Bad Request', en: 'Malformed request' },
      { code: '401 Unauthorized', en: 'Missing or bad credentials' },
      { code: '403 Forbidden', en: 'Logged in but not allowed' },
      { code: '404 Not Found', en: 'No resource at this URL' },
      { code: '405 Method Not Allowed', en: 'Method not supported here' },
      { code: '409 Conflict', en: 'Conflicts with current state' },
      { code: '410 Gone', en: 'Removed on purpose' },
      { code: '413 Content Too Large', en: 'Body over the server limit' },
      { code: '422 Unprocessable Content', en: 'Valid syntax, invalid data' },
      { code: '429 Too Many Requests', en: 'Rate limit hit; see Retry-After' },
      { code: '500 Internal Server Error', en: 'Unhandled server failure' },
      { code: '502 Bad Gateway', en: 'Upstream returned an invalid response' },
      { code: '503 Service Unavailable', en: 'Down or overloaded; retry later' },
      { code: '504 Gateway Timeout', en: 'Upstream did not answer in time' },
    ],
  },
  {
    id: 'cron',
    title: 'Cron expressions',
    titleId: 'Ekspresi cron',
    tags: ['cron', 'schedule', 'jadwal', 'crontab'],
    items: [
      { code: 'm h dom mon dow', en: 'Minute (0-59), hour (0-23), day of month (1-31), month (1-12), day of week (0-7, 0 and 7 are Sunday)', id: 'Menit, jam, tanggal, bulan, hari' },
      { code: '*/5 * * * *', en: 'Every 5 minutes', id: 'Setiap 5 menit' },
      { code: '0 9 * * 1-5', en: 'Weekdays at 09:00', id: 'Hari kerja pukul 09.00' },
      { code: '30 2 1 * *', en: 'Day 1 of each month at 02:30', id: 'Tanggal 1 setiap bulan, 02.30' },
      { code: '0 */6 * * *', en: 'Every 6 hours, on the hour', id: 'Setiap 6 jam' },
      { code: '0 0 * * 0', en: 'Sunday at midnight', id: 'Minggu tengah malam' },
      { code: '1,15 * * * *', en: 'Minute 1 and 15 of every hour (list)', id: 'Daftar nilai' },
      { code: '@daily  @weekly  @monthly', en: 'Shortcuts for common times', id: 'Pintasan jadwal umum' },
      { code: '@reboot', en: 'Once at startup (not on all systems)', id: 'Saat sistem menyala' },
      { code: 'dom and dow both set', en: 'Vixie cron runs on either match (OR), not both', id: 'Keduanya cocok: berlaku OR' },
    ],
  },
  {
    id: 'excel',
    title: 'Excel formulas',
    titleId: 'Rumus Excel',
    tags: ['excel', 'spreadsheet', 'formula', 'rumus', 'lembar kerja'],
    items: [
      { code: '=SUM(A1:A10)', en: 'Add a range', id: 'SUM' },
      { code: '=AVERAGE(A1:A10)', en: 'Mean of a range', id: 'AVERAGE' },
      { code: '=IF(A1>0, "ya", "tidak")', en: 'Condition with two results', id: 'JIKA' },
      { code: '=IFERROR(A1/B1, 0)', en: 'Fallback when the formula errors', id: 'IFERROR' },
      { code: '=COUNTIF(A1:A10, ">5")', en: 'Count cells matching a condition', id: 'COUNTIF' },
      { code: '=SUMIF(A1:A10, "x", B1:B10)', en: 'Sum where the condition holds', id: 'SUMIF' },
      { code: '=VLOOKUP(key, A1:C100, 3, FALSE)', en: 'Exact match lookup in the first column', id: 'VLOOKUP' },
      { code: '=INDEX(C:C, MATCH(key, A:A, 0))', en: 'Lookup that works left of the key column', id: 'INDEKS, MENCOCOKKAN' },
      { code: '=XLOOKUP(key, A:A, C:C, "-")', en: 'Modern lookup with a not-found value', id: 'XLOOKUP' },
      { code: '=MAX(A1:A10)  =MIN(A1:A10)', en: 'Largest and smallest value', id: 'MAX, MIN' },
      { code: '=LEFT(A1, 3)  =RIGHT(A1, 3)', en: 'First or last characters of text', id: 'LEFT, RIGHT' },
      { code: '=TODAY()', en: 'Current date, updates on recalc' },
      { code: '=TEXTJOIN(", ", TRUE, A1:A5)', en: 'Join a range with a separator, skipping blanks', id: 'TEXTJOIN' },
      { code: '$A$1 vs A1', en: 'Absolute reference stays fixed when copied', id: 'Referensi absolut' },
    ],
  },
]

export const data: DataFile<CheatSheet[]> = {
  id: 'dev/cheatsheets',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'Git documentation', url: 'https://git-scm.com/docs' },
    { title: 'MDN: Regular expressions', url: 'https://developer.mozilla.org/docs/Web/JavaScript/Guide/Regular_expressions' },
    { title: 'PostgreSQL / SQL standard references', url: 'https://www.postgresql.org/docs/current/' },
    { title: 'GNU Bash manual', url: 'https://www.gnu.org/software/bash/manual/' },
    { title: 'RFC 9110 HTTP Semantics', url: 'https://www.rfc-editor.org/rfc/rfc9110' },
    { title: 'crontab(5) man page', note: 'Vixie cron behaviour for day fields' },
    { title: 'Microsoft Excel functions (Indonesian, alphabetical)', url: 'https://support.microsoft.com/id-ID/Excel/excel-functions-alphabetical', note: 'Indonesian names checked 2026-12-25; names not listed there were removed' },
    { title: 'IANA HTTP status code registry', url: 'https://www.iana.org/assignments/http-status-codes/http-status-codes.xhtml', note: 'English status phrases checked 2026-12-25' },
  ],
  values: cheatsheets,
}
