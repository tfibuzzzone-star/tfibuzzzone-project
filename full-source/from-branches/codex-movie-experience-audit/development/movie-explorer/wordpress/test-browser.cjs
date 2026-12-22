const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { chromium } = require('playwright');

const php = process.env.PHP_BIN || 'php';
const fixture = execFileSync(php, [path.join(__dirname, 'test.php'), '--preview'], { encoding: 'utf8' });
const widths = [320, 375, 768, 1024, 1440];

async function checkBrowser() {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
    try {
        const context = await browser.newContext({ javaScriptEnabled: false });
        const page = await context.newPage();
        await page.route('https://fixture.test/**', route => route.fulfill({ contentType: 'text/html', body: fixture }));
        for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('https://fixture.test/movies/');
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
            assert.equal(overflow, false, `No horizontal overflow at ${width}px`);
            const controls = page.locator('.tfbz-explorer-facets a, .tfbz-explorer-pager a');
            const smallestTarget = await controls.evaluateAll(links => Math.min(...links.map(link => {
                const bounds = link.getBoundingClientRect();
                return Math.min(bounds.height, bounds.width);
            })));
            assert.ok(smallestTarget >= 44, `All facet and pagination controls are at least 44px at ${width}px`);
        }
        await page.setViewportSize({ width: 375, height: 900 });
        await page.reload();
        for (const name of ['Home', 'All movies', 'Skip to film results']) {
            await page.keyboard.press('Tab');
            assert.equal(await page.locator(':focus').textContent(), name);
        }
        assert.equal(await page.locator(':focus').evaluate(link => getComputedStyle(link).outlineStyle), 'solid');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator(':focus').getAttribute('id'), 'tfbz-explorer-results');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator(':focus').textContent(), 'Example film');

        const action = page.getByRole('navigation', { name: 'Genre' }).getByRole('link', { name: 'Action' });
        await action.click();
        const target = new URL(page.url());
        assert.equal(target.searchParams.get('tfbz_year'), '2026');
        assert.equal(target.searchParams.get('tfbz_language'), 'telugu');
        assert.equal(target.searchParams.get('tfbz_actor'), 'rag-mayur');
        assert.equal(target.searchParams.get('tfbz_genre'), 'action');
        assert.equal(target.searchParams.has('tfbz_page'), false);

        await page.getByRole('link', { name: 'More years' }).click();
        assert.equal(await page.locator(':focus').getAttribute('id'), 'tfbz-explorer-years');
        await context.close();
    } finally {
        await browser.close();
    }
}

checkBrowser().then(() => {
    process.stdout.write(`Movie Explorer keyboard and layout checks passed at ${widths.join(', ')}px.\n`);
}).catch(error => {
    process.stderr.write(`${error.stack}\n`);
    process.exitCode = 1;
});
