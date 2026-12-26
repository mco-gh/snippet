import { languagePicker, locale, num, startLanguage, t, tn } from './i18n.js';
import { GENRES } from './songs.js';
import { read, write, parseLinks } from './store.js';
import { SnippetPlayer, lookUp } from './player.js';
import { Listener, canListen } from './listen.js';
import { musicStart } from './skip.js';

const $ = (id) => document.getElementById(id);
startLanguage('snippet:lang');

const secs = (n) => tn('secs', tenths(n));
const points = (n) => tn('points', n);
const clock = (n) => { // 0:07, or 0:07.4
  const all = Math.round(n * 10), part = all % 10;
  return `${Math.floor(all / 600)}:${String(Math.floor(all / 10) % 60).padStart(2, '0')}${part ? num(part / 10).slice(1) : ''}`;
};
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const LONGEST = 120;
const SHORTEST = 0.1;
const tenths = (n) => Math.round(n * 10) / 10;

let settings = { genre: '80s', count: 10, seconds: 1, skip: true, players: [], ...read('settings', {}) };
let found = []; // genres found by searching: { name, songs }, gone when the page closes
let mine = read('genres', []);   // the host's own: { name, playlist } or { name, videos }
const starts = read('starts', {}); // video id -> where its music begins, in seconds

// ───── Setting up ─────
const allGenres = () => [...GENRES, ...mine, ...found];
/** What a genre is called on screen. The built-in ones are translated. */
const called = (g) => (GENRES.includes(g) ? t(`genre.${g.name}`) : g.name);
const names = (g) => [g.name, called(g)].map((name) => name.toLowerCase());

function show(id) {
  for (const s of ['setup', 'game', 'results']) $(s).hidden = s !== id;
  $(`${id}-title`).focus();
  scrollTo(0, 0);
}

function drawGenres() {
  const typed = keywords();
  const shown = allGenres().filter((g) => names(g).some((name) => name.includes(typed.toLowerCase())));
  if (shown.length && !shown.some((g) => g.name === settings.genre)) settings.genre = shown[0].name;
  $('genres').replaceChildren(...shown.map((g) => {
    const box = document.createElement('div');
    box.className = 'genre';
    const label = document.createElement('label');
    const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'genre', value: g.name, checked: g.name === settings.genre });
    radio.addEventListener('change', () => { settings.genre = g.name; });
    const size = document.createElement('small');
    size.textContent = g.playlist ? t('playlist') : tn('songs', (g.songs ?? g.videos).length);
    label.append(radio, called(g), size);
    box.append(label);
    if (mine.includes(g) || found.includes(g)) {
      const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: '✕' });
      remove.setAttribute('aria-label', t('remove', { name: g.name }));
      remove.addEventListener('click', () => {
        if (mine.includes(g) && !confirm(t('remove.sure', { name: g.name }))) return;
        mine = mine.filter((x) => x !== g);
        found = found.filter((x) => x !== g);
        write('genres', mine);
        drawGenres();
      });
      box.append(remove);
    }
    return box;
  }));
  $('find').hidden = !typed || Boolean(named(typed));
  $('find').textContent = t('find', { name: typed });
  $('no-genre').hidden = true;
  $('genre-error').textContent = $('find-status').textContent = '';
}

const keywords = () => $('genre-search').value.trim().replace(/\s+/g, ' ');
const named = (name) => {
  const wanted = name.toLowerCase(), all = allGenres();
  return all.find((g) => g.name.toLowerCase() === wanted) ?? all.find((g) => names(g).includes(wanted));
};

const whyNot = (status) => (status === 429 ? t('find.used') : status === 503 ? t('find.off') : t('find.failed'));
let searching = null;

/** Look for songs that match the keywords, and choose them as the genre. True if there are any. */
async function findGenre() {
  const name = keywords();
  searching?.abort();
  const stop = searching = new AbortController();
  $('no-genre').hidden = true;
  $('genre-error').textContent = '';
  $('find-status').textContent = t('find.busy', { name });
  let problem = '';
  try {
    const res = await fetch(`/api/songs?${new URLSearchParams({ q: name.toLowerCase() })}`, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(25000)]) });
    if (!res.ok) problem = whyNot(res.status);
    else {
      const { songs } = await res.json();
      if (songs.length) found.push({ name, songs: songs.map((s) => [s.id, s.title, s.artist]) });
      else problem = t('find.none', { name });
    }
  } catch {
    problem = t('find.connection');
  }
  if (searching !== stop) return false; // they've typed something else since
  searching = null;
  if (!problem) {
    settings.genre = name;
    $('genre-search').value = '';
    drawGenres();
    $('find-status').textContent = tn('found', found.at(-1).songs.length, { name });
    return true;
  }
  $('find-status').textContent = '';
  $('genre-error').textContent = problem;
  $('find-playlist').href = `https://www.youtube.com/results?${new URLSearchParams({ search_query: `${name} songs playlist` })}`;
  $('no-genre').hidden = false;
  return false;
}

function openGenreDialog(name = '') {
  $('genre-form').reset();
  $('genre-form-error').textContent = '';
  $('new-name').value = name;
  $('genre-dialog').showModal();
  if (name) $('new-links').focus();
}

$('genre-search').addEventListener('input', () => { searching?.abort(); searching = null; drawGenres(); });
$('genre-search').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault(); // Enter searches; it doesn't start the game
  if (!$('find').hidden && !searching) findGenre();
});
$('find').addEventListener('click', () => { if (!searching) findGenre(); });
$('add-genre').addEventListener('click', () => openGenreDialog());
$('add-missing').addEventListener('click', () => openGenreDialog($('genre-search').value.trim()));
$('genre-cancel').addEventListener('click', () => $('genre-dialog').close());
$('genre-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('new-name').value.trim();
  const links = parseLinks($('new-links').value);
  const taken = Boolean(named(name));
  const problem = !name ? t('new.unnamed') : taken ? t('new.taken', { name }) : links.error;
  if (problem) {
    $('genre-form-error').textContent = problem;
    $(!name || taken ? 'new-name' : 'new-links').focus();
    return;
  }
  mine.push({ name, ...links });
  write('genres', mine);
  settings.genre = name;
  $('genre-search').value = '';
  drawGenres();
  $('genre-dialog').close();
});

// ───── Players, for keeping score ─────
function drawPlayers() {
  $('players').replaceChildren(...settings.players.map((name) => {
    const li = document.createElement('li');
    const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: '✕' });
    remove.setAttribute('aria-label', t('remove', { name }));
    remove.addEventListener('click', () => {
      settings.players = settings.players.filter((p) => p !== name);
      write('settings', settings);
      drawPlayers();
      $('player').focus();
    });
    li.append(name, remove);
    return li;
  }));
}

/** Add the name that's been typed, if there is one. False if it can't be used. */
function addPlayer() {
  const name = $('player').value.trim().replace(/\s+/g, ' ');
  $('player-error').textContent = '';
  if (!name) return true;
  if (settings.players.some((p) => p.toLowerCase() === name.toLowerCase())) {
    $('player-error').textContent = t('players.taken', { name });
    $('player').focus();
    return false;
  }
  settings.players = [...settings.players, name];
  write('settings', settings);
  $('player').value = '';
  drawPlayers();
  return true;
}
$('add-player').addEventListener('click', () => { if (addPlayer()) $('player').focus(); });
$('player').addEventListener('input', () => { $('player-error').textContent = ''; });
$('player').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || !$('player').value.trim()) return;
  e.preventDefault(); // Enter adds the name; it doesn't start the game
  addPlayer();
});

$('setup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!addPlayer()) return; // a name typed but not added still counts
  if (searching || !e.target.reportValidity()) return;
  // Keywords that match no genre here: find some songs, then start with those.
  if (!$('genres').children.length && !(await findGenre())) return;
  const genre = named(settings.genre);
  for (const k of ['count', 'seconds']) settings[k] = $(k).valueAsNumber;
  write('settings', settings);
  startGame(genre);
});

for (const [button, box] of [['info', 'about'], ['open-settings', 'settings']]) {
  $(button).addEventListener('click', () => $(box).showModal());
  $(box).querySelector('[data-close]').addEventListener('click', () => $(box).close());
  // A click outside the box closes it, too.
  $(box).addEventListener('click', (e) => { if (e.target === $(box)) $(box).close(); });
}

for (const choice of document.querySelectorAll('[name=scheme]')) {
  choice.checked = choice.value === read('scheme', 'light');
  choice.addEventListener('change', () => {
    write('scheme', choice.value);
    document.querySelector('meta[name="color-scheme"]').content = choice.value;
  });
}

// ───── Playing ─────
let game = null; // { genre, songs, spare, at, length, players: [{ name, points }], last }
let ended = null; // the game on the scoreboard, in case its last point is undone
const song = () => game.songs[game.at];
/** The host's own start for a song wins, then the one SponsorBlock has. */
const startOf = (s) => starts[s.id] ?? (settings.skip ? s.music : 0) ?? 0;

const waiting = () => $('status').textContent === t('silence.waiting');
const player = new SnippetPlayer({
  progress(played) {
    const s = song();
    // Counted once the song really starts, so an ad or a slow connection isn't.
    if (waiting()) $('status').textContent = '';
    if (s.heard < game.length) { s.heard = game.length; drawLength(); }
    $('head').style.setProperty('--at', played / game.length);
  },
  silence() { if (!waiting()) $('status').textContent = t('silence.waiting'); },
  noSound() { $('status').textContent = t('silence.long'); },
  stopped() { drawPlay(false); if (waiting()) $('status').textContent = ''; },
  error() { if (game && !$('game').hidden) swap(t('swapped.blocked')); },
});

async function startGame(genre) {
  const thisGame = game = { genre, songs: [], spare: [], at: 0, length: settings.seconds, players: settings.players.map((name) => ({ name, points: 0 })) };
  show('game');
  $('game-title').textContent = t('getting');
  $('answer-title').textContent = $('answer-artist').textContent = $('status').textContent = '';
  document.querySelector('.controls').hidden = $('so-far').hidden = true;
  try {
    await player.open($('video'));
    if (game !== thisGame) return;
    let songs = genre.songs?.map(([id, title, artist]) => ({ id, title, artist }));
    songs ??= (genre.videos ?? await player.playlist(genre.playlist)).map((id) => ({ id }));
    if (game !== thisGame) return;
    if (!songs.length) throw new Error(t('yt.empty'));
    songs = shuffle(songs);
    game.songs = songs.slice(0, settings.count);
    game.spare = songs.slice(settings.count);
    document.querySelector('.controls').hidden = false;
    openSong(songs.length < settings.count ? t('few', { name: called(genre), n: num(songs.length) }) : '');
  } catch (err) {
    if (game !== thisGame) return;
    game = null;
    show('setup');
    $('genre-error').textContent = err.message;
  }
}

/** Get the next song ready, or one that they've `heard` some of already. */
function openSong(message = '', heard = 0) {
  const s = song();
  game.length = heard || settings.seconds;
  s.heard = heard;
  turn++;
  player.cue(s.id, startOf(s));
  findMusic(s);
  findMusic(game.songs[game.at + 1]); // so it's ready in time
  $('status').textContent = message;
  drawSong();
  drawPlay(false);
  $('play').focus({ preventScroll: true });
  if (!s.title) {
    lookUp(s.id).catch(() => ({ title: t('title.none'), artist: t('title.see') }))
      .then((found) => { Object.assign(s, found); if (game?.songs[game.at] === s) drawAnswer(); });
  }
}

function drawSong() {
  $('game-title').textContent = t('song.at', { n: num(game.at + 1), total: num(game.songs.length) });
  drawWho();
  drawUndo('undo', game);
  drawSoFar();
  drawAnswer();
  drawLength();
}

/** When keeping score, a button for each player takes the place of "They got it". */
function drawWho() {
  const { players } = game;
  $('who').hidden = !players.length;
  $('verdict').hidden = Boolean(players.length);
  $('who-players').replaceChildren(...players.map((player) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn' });
    const name = Object.assign(document.createElement('span'), { textContent: player.name });
    const score = Object.assign(document.createElement('small'), { textContent: points(player.points) });
    button.append(name, ' ', score);
    button.addEventListener('click', () => decide('got', player));
    return button;
  }));
}

function drawAnswer() {
  $('answer-title').textContent = song().title ?? t('title.busy');
  $('answer-artist').textContent = song().artist ?? '';
}

function drawLength() {
  const { length } = game;
  $('tape').style.setProperty('--len', length);
  $('tape').style.setProperty('--span', Math.max(10, Math.ceil(length * 1.25)));
  $('head').style.setProperty('--at', 0);
  $('length').textContent = song().heard ? t('heard', { time: secs(song().heard) }) : t('heard.none');
  // Each step is as long as the first snippet: 0.3, 0.6, 0.9...
  $('play-more').textContent = t('more', { time: secs(settings.seconds) });
  $('play-more').disabled = length >= LONGEST;
  $('less').textContent = t('less', { time: secs(settings.seconds) });
  $('less').disabled = tenths(length - settings.seconds) < SHORTEST;
  for (const button of document.querySelectorAll('#who button, #verdict button')) button.disabled = !song().heard;
  drawStart();
}

function drawStart() {
  const s = song(), moved = starts[s.id] !== undefined;
  $('start-at').textContent = clock(startOf(s));
  $('reset-start').hidden = !moved;
  $('skip-now').textContent = !settings.skip ? ''
    : moved ? t('skip.yours')
      : s.music === undefined ? ''
        : s.music ? t('skip.at', { time: clock(s.music) }) : t('skip.none');
}

let playing = false;
function drawPlay(on) {
  playing = on;
  $('play').textContent = on ? t('stop') : t('play', { time: secs(game?.length ?? settings.seconds) });
}

let turn = 0; // goes up with each play or stop, so a play that was waiting knows it's been overtaken

async function playSnippet() {
  const mine = ++turn, s = song();
  drawLength();
  drawPlay(true);
  if (settings.skip && s.music === undefined && starts[s.id] === undefined) {
    $('status').textContent = t('music.finding');
    await findMusic(s);
    if (mine !== turn) return;
  }
  $('status').textContent = '';
  player.snippet(startOf(s), game.length);
}

function stopPlaying() {
  turn++;
  player.stop();
  drawPlay(false);
}

/** Look up where a song's music starts, and get the video ready there if it's this one's turn. */
async function findMusic(s) {
  if (!s || !settings.skip || s.music !== undefined) return;
  const music = await musicStart(s.id);
  if (s.music !== undefined) return;
  s.music = music;
  if (game?.songs[game.at] !== s) return;
  // If they've already pressed Play, that will go to the right place itself.
  if (!s.heard && !playing && startOf(s)) player.cue(s.id, startOf(s));
  drawStart();
}

/** After the start has moved: what they heard before was a different part. */
function startMoved() {
  const s = song();
  stopPlaying();
  player.cue(s.id, startOf(s));
  s.heard = 0;
  drawLength();
  drawPlay(false);
  findMusic(s);
}

$('play').addEventListener('click', () => (playing ? stopPlaying() : playSnippet()));
$('play-more').addEventListener('click', () => { game.length = Math.min(LONGEST, tenths(game.length + settings.seconds)); playSnippet(); });
$('less').addEventListener('click', () => { stopPlaying(); game.length = tenths(game.length - settings.seconds); drawLength(); drawPlay(false); });

for (const button of document.querySelectorAll('[data-move]')) {
  button.addEventListener('click', () => {
    const s = song();
    starts[s.id] = Math.max(0, startOf(s) + Number(button.dataset.move));
    write('starts', starts);
    startMoved();
  });
}
$('reset-start').addEventListener('click', () => {
  delete starts[song().id];
  write('starts', starts);
  startMoved();
});

$('skip').checked = settings.skip;
$('skip').addEventListener('change', () => {
  settings.skip = $('skip').checked;
  write('settings', settings);
  startMoved();
});

$('silence').disabled = !canListen;
$('silence').addEventListener('change', async () => {
  stopPlaying();
  $('status').textContent = '';
  if (!$('silence').checked) { player.listener?.stop(); player.listener = null; return; }
  const listener = new Listener();
  $('silence').disabled = true;
  try {
    await listener.start(() => {
      stopPlaying();
      player.listener = null;
      $('silence').checked = false;
      $('status').textContent = t('silence.ended');
    });
    player.listener = listener;
    $('status').textContent = t('silence.on');
  } catch (err) {
    $('silence').checked = false;
    $('status').textContent = err.name === 'NotAllowedError' ? t('silence.refused') : err.message;
  } finally { $('silence').disabled = false; }
});

function swap(message) {
  if (game.spare.length) {
    game.songs[game.at] = game.spare.pop();
    openSong(message);
    return;
  }
  // Nothing left to swap in: play one song fewer.
  game.songs.splice(game.at, 1);
  if (game.at < game.songs.length) openSong(t('dropped'));
  else finish();
}
$('swap').addEventListener('click', () => { stopPlaying(); swap(t('swapped')); });

/** Note how the song went, and who guessed it if there are players. Then go straight on to the next one. */
function decide(result, player) {
  const s = song();
  stopPlaying();
  s.result = result;
  s.player = player;
  if (player) player.points++;
  game.last = s;
  game.at++;
  if (game.at < game.songs.length) openSong(t(player ? 'went.by' : result === 'got' ? 'went.got' : 'went.missed', { title: s.title, name: player?.name, time: secs(s.heard) }));
  else finish();
}
/** When keeping score, the last point given (or "No one got it") can be taken back. */
function drawUndo(id, { last, players }) {
  $(id).hidden = !last || !players.length;
  if (last) $(id).textContent = last.player ? t('undo.point', { name: last.player.name }) : t('undo.none');
}

/** Take it back, and return to that song to choose again. */
function undo() {
  game ??= ended;
  const s = game.last;
  stopPlaying();
  if (s.player) s.player.points--;
  s.result = s.player = game.last = undefined;
  game.at = game.songs.indexOf(s);
  show('game');
  openSong(t('undone', { title: s.title }), s.heard);
}
$('undo').addEventListener('click', undo);
$('undo-last').addEventListener('click', undo);
$('got').addEventListener('click', () => decide('got'));
$('gave-up').addEventListener('click', () => decide('missed'));
$('no-one').addEventListener('click', () => decide('missed'));
$('end').addEventListener('click', () => {
  if (game?.songs.some((s) => s.result)) finish();
  else { stopPlaying(); game = null; show('setup'); }
});

// ───── Results, so far and at the end ─────
const spans = (...texts) => texts.map((text) => Object.assign(document.createElement('span'), { textContent: text }));

/** How the songs have gone: the ones played, how many were guessed, and which was quickest. */
function tally({ songs }) {
  const played = songs.filter((s) => s.result);
  const got = played.filter((s) => s.result === 'got');
  const best = got.length ? got.reduce((a, b) => (b.heard < a.heard ? b : a)) : null;
  return { played, guessed: t('guessed', { n: num(got.length), total: num(played.length) }), quickest: best && t('quickest', { title: best.title, time: secs(best.heard) }) };
}

function songRow(s) {
  const li = document.createElement('li');
  const title = Object.assign(document.createElement('b'), { textContent: s.title });
  const got = s.result === 'got';
  const result = Object.assign(document.createElement('em'), {
    textContent: !got ? t('missed') : s.player ? t('row.by', { name: s.player.name, time: secs(s.heard) }) : secs(s.heard),
    className: got ? 'hit' : '',
  });
  li.append(title, ...spans(s.artist), result);
  return li;
}

/** The players, best first. Those with the same points share a place. */
function scoreRows(players) {
  const ranked = players.toSorted((a, b) => b.points - a.points);
  return ranked.map((p) => {
    const li = document.createElement('li');
    if (p.points && p.points === ranked[0].points) li.className = 'winner';
    li.append(...spans(ranked.findIndex((other) => other.points === p.points) + 1, p.name, points(p.points)));
    return li;
  });
}

function drawSoFar() {
  const { played, guessed, quickest } = tally(game);
  $('so-far').hidden = !played.length;
  $('so-far-summary').textContent = `${guessed}. ${quickest ?? ''}`;
  $('so-far-scores').replaceChildren(...scoreRows(game.players));
  $('so-far-songs').replaceChildren(...played.map(songRow));
}

function finish() {
  stopPlaying();
  if (!tally(game).played.length) { game = null; show('setup'); $('genre-error').textContent = t('yt.unplayable'); return; }
  for (const id of ['so-far-summary', 'so-far-scores', 'so-far-songs']) $(id).replaceChildren();
  ended = game;
  game = null;
  drawResults();
  show('results');
}

function drawResults() {
  const { players } = ended, { played, guessed, quickest } = tally(ended);
  $('results-title').textContent = guessed;
  $('results-lede').textContent = quickest ?? t('tough');
  $('results-list').replaceChildren(...played.map(songRow));
  $('scores').hidden = $('songs-title').hidden = !players.length;
  $('scores').replaceChildren(...scoreRows(players));
  if (players.length) announce(players, played.length);
  drawUndo('undo-last', ended);
}

/** Say who won. */
function announce(players, songs) {
  const top = Math.max(...players.map((p) => p.points));
  const winners = players.filter((p) => p.points === top).map((p) => p.name);
  const tied = winners.length > 1;
  $('results-title').textContent = !top ? t('no.score') : tied ? t('tie', { names: new Intl.ListFormat(locale()).format(winners) }) : t('won', { name: winners[0] });
  if (top) $('results-lede').textContent = `${t(tied ? 'lead.each' : 'lead', { points: points(top), songs: tn('songs', songs) })} ${$('results-lede').textContent}`;
}
$('again').addEventListener('click', () => show('setup'));

for (const k of ['count', 'seconds']) $(k).value = settings[k];

// ───── Installing, and being offline ─────
// iPhone and iPad: Safari has no install API, so show how to do it by hand.
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) $('install-tip').hidden = false;
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('install').hidden = false; });
$('install').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  $('install').hidden = true;
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

const drawOffline = () => { $('offline').hidden = navigator.onLine; };
for (const change of ['online', 'offline']) addEventListener(change, drawOffline);
drawOffline();

// ───── Go ─────
/** Draw the text that isn't in index.html, at the start and when the language changes. */
function drawText() {
  drawPlayers();
  drawGenres();
  $('player-error').textContent = '';
  $('silence-help').textContent = canListen ? t('silence.help') : t('silence.needs');
  if (game?.songs.length) { $('status').textContent = ''; drawSong(); drawPlay(playing); }
  if (!$('results').hidden) drawResults();
}
languagePicker($('lang'), drawText);
drawText();
