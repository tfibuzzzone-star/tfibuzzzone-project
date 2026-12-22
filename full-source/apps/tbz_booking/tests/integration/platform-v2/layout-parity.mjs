// Checks that the PHP port (wordpress-handoff/tbz-booking/includes/platform-layout.php) builds exactly the same
// illustrative layouts as platform/shared/src/layout.ts, for every capacity from 0 to 1,450 seats.
// Usage: node tests/integration/platform-v2/layout-parity.mjs [php-binary]
// Needs Node 22.18+ (type stripping) and PHP 7.4+ on the PATH (or pass the binary).
import { execFileSync } from 'node:child_process';
import { deepStrictEqual } from 'node:assert';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { illustrativeLayout } = await import(root + 'platform/shared/src/layout.ts');
const php = process.argv[2] ?? 'php';
const MAX = 1450;
const script = `define('TBZ_LAYOUT_CLI', 1); require '${root}wordpress-handoff/tbz-booking/includes/platform-layout.php';
$out = array(); for ($c = 0; $c <= ${MAX}; $c++) { $out[] = TBZ_Platform_Layout::illustrative("x-$c", $c); }
echo json_encode($out);`;
const fromPhp = JSON.parse(execFileSync(php, ['-r', script], { maxBuffer: 1 << 30 }).toString());
let checked = 0;
for (let c = 0; c <= MAX; c++) {
  const expected = JSON.parse(JSON.stringify(illustrativeLayout(`x-${c}`, c)));
  deepStrictEqual(fromPhp[c], expected, `capacity ${c}`);
  checked++;
}
console.log(`layout parity: ${checked} capacities identical (PHP vs TypeScript)`);
