const { chromium } = require('playwright');
const { mkdir, writeFile } = require('node:fs/promises');

const site = 'https://tfibuzzzone.com';
const articlePath = '/2026/12/05/hello-prema-hello-kadhal-reviews-nikhila-vimal-veena/';
const titlePath = '/movies/rrr-2022/';
const surfaces = [
  ['Homepage', '/', 7, 'Apple TV', 9.5, 'Offer immediate browsing with an optional cinematic intro.'],
  ['In cinemas', '/in-cinemas/', 7.2, 'Apple TV discovery', 9, 'Add location context and title-specific showtime actions.'],
  ['Streaming', '/streaming-now/', 6.6, 'Apple TV', 9.2, 'Use one card destination and separate title-specific provider links.'],
  ['Coming soon', '/coming-soon/', 6.8, 'Apple TV discovery', 9, 'Unify dates, source status and upcoming entries across release views.'],
  ['OTT articles', '/ott/', 6.4, 'Apple TV discovery', 9, 'Make verified streaming availability the first task and place related news below.'],
  ['Film directory', '/movies/', 6.8, 'IMDb discovery', 9.2, 'Show useful metadata and visible active filters without waiting on artwork enrichment.'],
  ['Film detail', titlePath, 6.9, 'IMDb detail', 9.3, 'Reconcile runtime and add structured credits and releases.'],
  ['Release calendar', '/upcoming-releases/', 6.8, 'Apple TV discovery', 9, 'Use the same confirmed release dates and track the source of each change.'],
  ['People directory', '/people/', 7.1, 'IMDb name search', 9.2, 'Offer more context in results and link to canonical person profiles.'],
  ['Actor filmography', '/film-actor/mahesh-babu/', 6.3, 'IMDb name profiles', 9.1, 'Add roles, years and filmography sorting to profiles.'],
  ['Ratings hub', '/reviews/', 5.6, 'Rotten Tomatoes', 9.4, 'Repair the catalogue request and test score, count and review links end to end.'],
  ['Audience ratings', '/reviews/', 3, 'Letterboxd', 9.5, 'Explain how to participate and display real counts and distributions when available.'],
  ['Worldwide box office', '/box-office/', 6.3, 'Box Office Mojo', 9.4, 'Normalize dates, territories, gross/net and estimates across title records.'],
  ['Telugu box office', '/telugu/telugu-box-office/', 6.3, 'Box Office Mojo', 9.4, 'Make the selected industry scope and source coverage visible.'],
  ['Film collection tracker', '/telugu/telugu-box-office/aakasamlo-oka-tara-box-office/', 6.2, 'Box Office Mojo', 9.3, 'Add a dated collection timeline and distinguish cumulative from daily figures.'],
  ['This week box office', '/box-office-this-week/', 5.9, 'Box Office Mojo', 9.2, 'Clarify period coverage and add daily source-backed rows.'],
  ['Film comparison', '/compare-films/', 6.5, 'Box Office Mojo', 9.1, 'Make both titles searchable and shareable and align comparable reporting periods.'],
  ['Newsroom', '/blog/', 7.4, 'Variety', 9.2, 'Show freshness and bylines prominently and strengthen story grouping.'],
  ['Telugu news archive', '/category/telugu/', 7, 'Variety', 9, 'Use consistent reading times and make author, topic and date easy to scan.'],
  ['Article detail', articlePath, 7.8, 'Variety', 9.3, 'Use appropriate lead art and show author, time and related coverage prominently.'],
];
const references = [
  ['Apple TV', 'https://tv.apple.com/'],
  ['IMDb title', 'https://www.imdb.com/title/tt8178634/'],
  ['IMDb discovery documentation', 'https://help.imdb.com/article/imdb/discover-watch/using-the-advanced-search-feature/GLUEUYWPQNPTEVPU'],
  ['Rotten Tomatoes RRR', 'https://www.rottentomatoes.com/m/rrr'],
  ['Letterboxd RRR', 'https://letterboxd.com/film/rrr/'],
  ['Box Office Mojo RRR', 'https://www.boxofficemojo.com/title/tt8178634/'],
  ['Variety film news', 'https://variety.com/v/film/news/'],
];
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const output = 'artifacts';
const ignoreHTTPSErrors = process.env.AUDIT_LOCAL_TLS_PROXY === '1';
const launchOptions = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};

async function inspect(page, path, enterHomepage = false) {
  const response = await page.goto(new URL(path, site).href, { waitUntil: 'domcontentloaded', timeout: 20000 });
  if (enterHomepage && response?.ok()) {
    const skip = page.getByRole('button', { name: 'Skip cinematic introduction' });
    if (await skip.isVisible() || await skip.waitFor({ timeout: 1500 }).then(() => true, () => false)) {
      await skip.click();
      await skip.waitFor({ state: 'hidden' });
    }
  }
  const document = await page.evaluate(() => ({
    title: document.title,
    headings: Array.from(document.querySelectorAll('main h1, main h2, article h1')).slice(0, 12).map(heading => heading.textContent.trim()),
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  }));
  return { status: response?.status() ?? 0, url: page.url(), ...document };
}

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

const journeys = [
  ['Homepage', 'Skip intro and open streaming shelf', async page => {
    await inspect(page, '/', true);
    await page.locator('#dh-tab-1').click();
    await page.getByRole('heading', { name: 'New to streaming', exact: true }).waitFor();
    return 'Streaming shelf opened after entering the homepage.';
  }],
  ['Streaming', 'Netflix filter and empty state', async page => {
    await inspect(page, '/streaming-now/');
    await page.getByRole('button', { name: /Netflix/ }).first().click();
    const search = page.getByRole('searchbox', { name: 'Find a movie in this list' });
    await search.fill('zzzauditnonexistentfilmzzz');
    await page.getByText('No films match your search or filters.', { exact: false }).first().waitFor();
    return 'A provider can be selected and the empty state is shown for a missing title.';
  }],
  ['OTT articles', 'Reach live streaming catalogue', async page => {
    await inspect(page, '/ott/');
    requireValue(await page.locator('main a[href*="/streaming-now/"]').count(), 'No link from OTT to the streaming catalogue.');
    return 'OTT links to the streaming catalogue.';
  }],
  ['Film directory', 'Search for RRR and open the film', async page => {
    await inspect(page, '/movies/');
    await page.locator('#tfbz-cat-q').fill('RRR');
    await page.getByRole('button', { name: 'Search films' }).click();
    await page.locator('main a[href*="/movies/rrr-2022/"]').first().click();
    await page.waitForURL('**/movies/rrr-2022/');
    return 'The catalogue finds RRR and opens its title page.';
  }],
  ['Film detail', 'Watchlist survives a reload', async page => {
    await inspect(page, titlePath);
    await page.getByRole('button', { name: '+ Add to My list' }).click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /In My list/i }).first().waitFor();
    return 'A local watchlist entry survives a reload.';
  }],
  ['Film detail', 'Provider link on title page', async page => {
    await inspect(page, titlePath);
    const watch = page.locator('#dz-watch');
    const providerLink = watch.locator('a[href*="netflix.com/"], a[href*="zee5.com/"]');
    requireValue(await providerLink.count(), 'RRR lists providers but offers no direct Netflix or ZEE5 link in Where to watch.');
    return 'RRR includes a provider link in Where to watch. Playback requires a separate check.';
  }],
  ['Ratings hub', 'RRR review catalogue search', async page => {
    await inspect(page, '/reviews/');
    const responses = [];
    page.on('response', response => {
      if (response.url().includes('/wp-json/wp/v2/tfbz-movies')) responses.push(response.status());
    });
    const field = page.locator('#rm-catalog-search');
    await field.fill('RRR');
    await field.press('Enter');
    await page.waitForFunction(() => {
      const text = document.querySelector('main')?.innerText ?? '';
      return /Could not load the movie catalogue|\b(?:1 result|1 film|1 movie)\b/i.test(text);
    }, null, { timeout: 7500 }).catch(() => {});
    const text = await page.locator('main').innerText();
    requireValue(!/Could not load the movie catalogue/i.test(text) && !responses.some(status => status >= 400),
      'Ratings catalogue fails for RRR. Catalogue HTTP responses: ' + responses.join(', '));
    requireValue(responses.some(status => status === 200) &&
      !!await page.locator('main a[href*="/movies/rrr-2022/"]').count(), 'No successful RRR catalogue result was verified.');
    return 'Ratings catalogue returned matching RRR results.';
  }],
  ['Audience ratings', 'Find a public audience-rating entry point', async page => {
    await inspect(page, titlePath);
    const participation = page.locator('main').getByRole('button', { name: /rate this (film|movie)|submit (a |your )?rating/i });
    requireValue(await participation.count(), 'No audience-rating action was found on the RRR profile.');
    return 'An audience-rating action is present. The public audit does not cast a vote.';
  }],
  ['People directory', 'Search for Mahesh Babu', async page => {
    await inspect(page, '/people/');
    await page.locator('#tfbz-person-name').fill('Mahesh Babu');
    await page.getByText(/matching profiles/i).first().waitFor();
    requireValue(/Mahesh Babu/.test(await page.locator('main').innerText()), 'Mahesh Babu was absent from the results.');
    return 'The people filter returned a matching film professional.';
  }],
  ['This week box office', 'Find reporting scope and publisher', async page => {
    await inspect(page, '/box-office-this-week/');
    const text = await page.locator('main').innerText();
    requireValue(/Reporting scope/.test(text) && /Source/.test(text), 'Reporting scope or source is missing from the weekly table.');
    return 'Weekly results expose source and reporting scope.';
  }],
  ['Film comparison', 'Choose two films and display them together', async page => {
    await inspect(page, '/compare-films/');
    await page.locator('#tfbzc-a').selectOption({ label: 'RRR (2022)' });
    await page.locator('#tfbzc-b').selectOption({ label: 'Tillu Square (2024)' });
    const compare = page.getByRole('button', { name: /compare/i }).first();
    if (await compare.isVisible()) await compare.click();
    const headings = await page.locator('main h2, main h3').allTextContents();
    requireValue(headings.some(heading => /RRR/.test(heading)) && headings.some(heading => /Tillu Square/.test(heading)),
      'Both chosen films were not visible as comparison headings.');
    return 'The comparison shows both chosen films.';
  }],
  ['Worldwide box office', 'Filter by title and reset', async page => {
    await inspect(page, '/box-office/');
    const field = page.locator('#tfbz-live-film');
    await field.fill('zzzauditnonexistentfilmzzz');
    await page.getByText(/No eligible reporting records/i).first().waitFor();
    await page.locator('#tfbz-live-reset').click();
    requireValue(await field.inputValue() === '', 'Reset did not clear the film filter.');
    return 'Missing title results show an empty state and Reset clears the filter.';
  }],
  ['Newsroom', 'Open Telugu category', async page => {
    await inspect(page, '/blog/');
    await page.locator('main a[href*="/category/telugu/"]').first().click();
    await page.waitForURL('**/category/telugu/');
    return 'The Telugu news filter opens its category archive.';
  }],
  ['Article detail', 'Source links and byline', async page => {
    await inspect(page, articlePath);
    const main = page.locator('main');
    requireValue(/TFIBuzzZone Newsroom/.test(await main.innerText()), 'Expected newsroom attribution was missing.');
    requireValue(await main.locator('a[href*="timesofindia"], a[href*="venkatarangan.com"]').count(),
      'Expected primary review links were missing.');
    return 'The sampled article displays its byline and outbound source links.';
  }],
];

async function capture(browser, surface, viewport, label) {
  const [name, path] = surface;
  const page = await browser.newPage({ ignoreHTTPSErrors, viewport, isMobile: label === 'mobile', hasTouch: label === 'mobile' });
  page.setDefaultTimeout(6500);
  try {
    const observed = await inspect(page, path, path === '/');
    const filename = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await page.screenshot({ path: output + '/' + filename + '-' + label + '.png', timeout: 5000 }).catch(() => {});
    return observed;
  } catch (error) {
    return { error: error.message.split('\n')[0] };
  } finally {
    await page.close();
  }
}

async function run() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch(launchOptions);
  const evidence = { generatedAt: new Date().toISOString(), pages: [], journeys: [], benchmarks: [] };
  try {
    for (const surface of surfaces) {
      const desktopResult = await capture(browser, surface, desktop, 'desktop');
      const mobileResult = await capture(browser, surface, mobile, 'mobile');
      evidence.pages.push({ surface, desktop: desktopResult, mobile: mobileResult });
    }
    for (const [area, name, test] of journeys) {
      const page = await browser.newPage({ ignoreHTTPSErrors, viewport: desktop });
      page.setDefaultTimeout(6500);
      try {
        evidence.journeys.push({ area, name, status: 'PASS', evidence: await test(page) });
      } catch (error) {
        evidence.journeys.push({ area, name, status: 'FAIL', evidence: error.message.split('\n')[0] });
      } finally {
        await page.close();
      }
    }
    for (const [name, url] of references) {
      const result = await capture(browser, [name, url], desktop, 'reference');
      evidence.benchmarks.push({ name, ...result });
    }
  } finally {
    await browser.close();
  }
  const failed = evidence.journeys.filter(item => item.status === 'FAIL');
  const report = [
    '# TFIBuzzZone browser and benchmark audit',
    '',
    'Run at ' + evidence.generatedAt + ' · ' + failed.length + ' of ' + evidence.journeys.length + ' journeys failed.',
    'Scores are the reviewed baseline dated 5 December 2026. The live score covers reachability (2 points), usable headings (2), no document overflow (2), and the attached journey checks (4). Scores without journey checks are scaled from 6 points. Restricted browser access is listed as unavailable. Visual and editorial judgments retain the reviewed baseline.',
    '',
    '## Page results',
    '',
    '| Surface | Reviewed TFI /10 | Reference /10 | Reviewed gap | Live checks /10 | Desktop | Mobile | Improvement |',
    '| --- | ---: | --- | ---: | ---: | --- | --- | --- |',
    ...evidence.pages.map(({ surface, desktop, mobile }) => {
      const [name, path, score, benchmark, target, improvement] = surface;
      const response = observation => observation.status ? observation.status + (observation.overflow ? ' · ' + observation.overflow + 'px overflow' : '') : 'Unavailable';
      const observed = [desktop, mobile];
      const tests = evidence.journeys.filter(item => item.area === name);
      const reachable = observed.filter(item => item.status >= 200 && item.status < 300);
      const pagePoints = reachable.length
        + reachable.filter(item => item.headings.length > 0).length
        + reachable.filter(item => item.overflow === 0).length;
      const journeyPoints = tests.length ? 4 * tests.filter(item => item.status === 'PASS').length / tests.length : 0;
      const blocked = observed.some(item => !item.status || [401, 403, 429].includes(item.status));
      const live = blocked ? 'Unavailable' : (10 * (pagePoints + journeyPoints) / (tests.length ? 10 : 6)).toFixed(1);
      return '| [' + name + '](' + new URL(path,site).href + ') | ' + score + ' | ' + benchmark + ' ' + target + ' | ' + (target-score).toFixed(1) + ' | ' + live + ' | ' + response(desktop) + ' | ' + response(mobile) + ' | ' + improvement + ' |';
    }),
    '',
    '## Live journey checks',
    '',
    ...evidence.journeys.map(item => '- ' + item.status + ' · ' + item.area + ' / ' + item.name + ' · ' + item.evidence),
    '',
    '## Benchmark availability',
    '',
    ...evidence.benchmarks.map(item => '- ' + item.name + ' · ' + (item.status ? 'HTTP ' + item.status : item.error)),
    '',
  ].join('\n');
  await writeFile(output + '/report.md', report);
  await writeFile(output + '/evidence.json', JSON.stringify(evidence, null, 2));
  console.log(report);
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
