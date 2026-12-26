const crypto = require('crypto');
const { test, expect } = require('@playwright/test');
const pretendYouTube = require('./youtube');

/** Made-up songs, by the ids of their videos. */
const SONGS = {
  aaaaaaaaaa1: 'First Tune', aaaaaaaaaa2: 'Second Tune', aaaaaaaaaa3: 'Third Tune',
};
const link = (id) => `https://www.youtube.com/watch?v=${id}`;

/**
 * Open the app with everything outside it replaced.
 * @param options.blocked     ids of videos YouTube won't play here
 * @param options.playlists   { id: [video ids] }
 * @param options.openings    { video id: seconds before its music }, as marked on SponsorBlock
 * @param options.search      (keywords) => { status, songs } for the song search
 * @param options.silentUntil seconds of silence that open every video, or 'refused' if the tab isn't shared
 * @returns what was asked of the services: { sponsorBlock: [addresses], searches: [keywords] }
 */
async function openApp(page, { blocked = [], playlists = {}, openings = {}, search, silentUntil } = {}) {
  const asked = { sponsorBlock: [], searches: [] };
  const app = new URL('/', test.info().project.use.baseURL).origin;
  await page.route((url) => url.origin !== app, (route) => route.abort());
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({
    contentType: 'text/javascript', body: `(${pretendYouTube})(${JSON.stringify({ blocked, playlists, silentUntil })})`,
  }));
  const headers = { 'access-control-allow-origin': '*' };
  await page.route('https://www.youtube.com/oembed?*', (route) => {
    const id = new URL(new URL(route.request().url()).searchParams.get('url')).searchParams.get('v');
    return route.fulfill({ headers, json: { title: SONGS[id] ?? `Song ${id}`, author_name: 'The Testers' } });
  });
  await page.route('https://sponsor.ajay.app/**', (route) => {
    const url = new URL(route.request().url());
    asked.sponsorBlock.push(url.href);
    const prefix = url.pathname.split('/').pop();
    const marked = Object.entries(openings).filter(([id]) => crypto.createHash('sha256').update(id).digest('hex').startsWith(prefix));
    if (!marked.length) return route.fulfill({ status: 404, headers, body: 'Not Found' });
    const part = (to) => ({ category: 'music_offtopic', actionType: 'skip', segment: [0, to], locked: 0, votes: 1, videoDuration: 200 });
    // Another video that shares the start of the code comes back too, and comes first.
    return route.fulfill({ headers, json: [{ videoID: 'zzzzzzzzzzz', segments: [part(99)] }, ...marked.map(([videoID, to]) => ({ videoID, segments: [part(to)] }))] });
  });
  await page.route('**/api/songs?*', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q');
    asked.searches.push(q);
    const { status = 200, songs = [] } = search?.(q) ?? {};
    return route.fulfill({ status, json: { songs } });
  });
  await page.goto('/');
  return asked;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const genre = (page, name) => page.getByRole('radio', { name: new RegExp(`^${name} `) });
const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });

/** Add a genre from pasted YouTube links, which also chooses it. */
async function addGenre(page, name, links) {
  await button(page, 'Add a genre from your own playlist').click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('YouTube links').fill(links);
  await button(page, 'Save genre').click();
}

async function startGame(page, { songs, seconds }) {
  await page.getByLabel('Number of songs').fill(String(songs));
  await page.getByLabel('Seconds to start with').fill(String(seconds));
  await button(page, 'Start the game').click();
  await expect(page.getByRole('heading', { level: 1, name: /^Song 1 of/ })).toBeVisible();
}

/** The song on the host's screen. */
const answer = (page, title) => expect(page.getByText(title, { exact: true })).toBeVisible();

/** What the app says under the controls. */
const message = (page, text) => page.getByRole('status').filter({ hasText: text });

const played = (page) => page.evaluate(() => window.played);

/**
 * Do something that plays a snippet, wait for it to stop, and check what was played.
 * It can run on a little, as the app looks at the clock 50 times a second and the computer may be busy.
 */
async function expectSnippet(page, action, { id, from, seconds }) {
  const before = (await played(page)).length;
  await action();
  await expect.poll(async () => (await played(page)).length, { message: 'a snippet should play, then stop' }).toBe(before + 1);
  const last = (await played(page)).at(-1);
  if (id) expect(last.id).toBe(id);
  if (from !== undefined) expect(last.from).toBeCloseTo(from, 1);
  const length = last.to - last.from;
  expect(length).toBeGreaterThan(seconds - 0.05);
  expect(length).toBeLessThan(seconds + 0.25);
  await expect(page.getByRole('button', { name: /^Play / })).toBeVisible();
  return last;
}

module.exports = { SONGS, link, openApp, button, genre, heading, addGenre, startGame, answer, message, played, expectSnippet };
