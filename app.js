import { GENRES } from './songs.js';
import { read, write, parseLinks } from './store.js';
import { SnippetPlayer, lookUp } from './player.js';

const $ = (id) => document.getElementById(id);
const secs = (n) => `${+n.toFixed(1)} ${+n.toFixed(1) === 1 ? 'second' : 'seconds'}`;
const clock = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const LONGEST = 120;

let settings = { genre: '80s', count: 10, seconds: 1, more: 1, ...read('settings', {}) };
let mine = read('genres', []);   // the host's own: { name, playlist } or { name, videos }
const starts = read('starts', {}); // video id -> where its music begins, in seconds

// ───── Setting up ─────
const allGenres = () => [...GENRES, ...mine];

function show(id) {
  for (const s of ['setup', 'game', 'results']) $(s).hidden = s !== id;
  $(`${id}-title`).focus();
  scrollTo(0, 0);
}

function drawGenres() {
  const find = $('genre-search').value.trim().toLowerCase();
  const found = allGenres().filter((g) => g.name.toLowerCase().includes(find));
  if (found.length && !found.some((g) => g.name === settings.genre)) settings.genre = found[0].name;
  $('genres').replaceChildren(...found.map((g) => {
    const box = document.createElement('div');
    box.className = 'genre';
    const label = document.createElement('label');
    const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'genre', value: g.name, checked: g.name === settings.genre });
    radio.addEventListener('change', () => { settings.genre = g.name; });
    const size = document.createElement('small');
    size.textContent = g.playlist ? 'playlist' : `${(g.songs ?? g.videos).length} songs`;
    label.append(radio, g.name, size);
    box.append(label);
    if (mine.includes(g)) {
      const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: '✕' });
      remove.setAttribute('aria-label', `Remove ${g.name}`);
      remove.addEventListener('click', () => {
        if (!confirm(`Remove ${g.name} from your genres?`)) return;
        mine = mine.filter((x) => x !== g);
        write('genres', mine);
        drawGenres();
      });
      box.append(remove);
    }
    return box;
  }));
  $('no-genre').hidden = found.length > 0;
  $('no-genre-name').textContent = $('genre-search').value.trim();
  $('find-playlist').href = `https://www.youtube.com/results?${new URLSearchParams({ search_query: `${find} songs playlist` })}`;
  $('genre-error').textContent = '';
}

function openGenreDialog(name = '') {
  $('genre-form').reset();
  $('genre-form-error').textContent = '';
  $('new-name').value = name;
  $('genre-dialog').showModal();
  if (name) $('new-links').focus();
}

$('genre-search').addEventListener('input', drawGenres);
$('add-genre').addEventListener('click', () => openGenreDialog());
$('add-missing').addEventListener('click', () => openGenreDialog($('genre-search').value.trim()));
$('genre-cancel').addEventListener('click', () => $('genre-dialog').close());
$('genre-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('new-name').value.trim();
  const links = parseLinks($('new-links').value);
  const taken = allGenres().some((g) => g.name.toLowerCase() === name.toLowerCase());
  const problem = !name ? 'Give the genre a name.' : taken ? `You already have ${name}. Choose another name.` : links.error;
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

$('setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const genre = allGenres().find((g) => g.name === settings.genre);
  if (!genre || !$('no-genre').hidden) {
    $('genre-error').textContent = 'Choose a genre first.';
    $('genre-search').focus();
    return;
  }
  if (!e.target.reportValidity()) return;
  for (const k of ['count', 'seconds', 'more']) settings[k] = $(k).valueAsNumber;
  write('settings', settings);
  startGame(genre);
});

$('scheme').value = read('scheme', 'light');
$('scheme').addEventListener('change', () => {
  write('scheme', $('scheme').value);
  document.querySelector('meta[name="color-scheme"]').content = $('scheme').value;
});

// ───── Playing ─────
let game = null; // { genre, songs, spare, at, length }
const song = () => game.songs[game.at];
const startOf = (s) => starts[s.id] ?? 0;

const player = new SnippetPlayer({
  progress(played) {
    const s = song();
    // Counted once the song really starts, so an ad or a slow connection isn't.
    if (s.heard < game.length) { s.heard = game.length; drawLength(); }
    $('head').style.setProperty('--at', played / game.length);
  },
  stopped() { drawPlay(false); },
  error() { if (game && !$('game').hidden) swap('YouTube won’t play that video here, so it was swapped for another.'); },
});

async function startGame(genre) {
  const thisGame = game = { genre, songs: [], spare: [], at: 0, length: settings.seconds };
  show('game');
  $('game-title').textContent = 'Getting the songs…';
  $('answer-title').textContent = $('answer-artist').textContent = $('status').textContent = '';
  document.querySelector('.controls').hidden = true;
  try {
    await player.open($('video'));
    if (game !== thisGame) return;
    let songs = genre.songs?.map(([id, title, artist]) => ({ id, title, artist }));
    songs ??= (genre.videos ?? await player.playlist(genre.playlist)).map((id) => ({ id }));
    if (game !== thisGame) return;
    if (!songs.length) throw new Error('That playlist has no songs.');
    songs = shuffle(songs);
    game.songs = songs.slice(0, settings.count);
    game.spare = songs.slice(settings.count);
    document.querySelector('.controls').hidden = false;
    openSong(songs.length < settings.count ? `${genre.name} has ${songs.length} songs, so this game has ${songs.length}.` : '');
  } catch (err) {
    if (game !== thisGame) return;
    game = null;
    show('setup');
    $('genre-error').textContent = err.message;
  }
}

function openSong(message = '') {
  const s = song();
  game.length = settings.seconds;
  s.heard = 0;
  player.cue(s.id, startOf(s));
  $('game-title').textContent = `Song ${game.at + 1} of ${game.songs.length}`;
  $('status').textContent = message;
  $('guessing').hidden = false;
  $('done').hidden = true;
  drawAnswer();
  drawLength();
  drawPlay(false);
  $('play').focus({ preventScroll: true });
  if (!s.title) {
    lookUp(s.id).catch(() => ({ title: 'Title not available', artist: 'See the video' }))
      .then((found) => { Object.assign(s, found); if (game?.songs[game.at] === s) drawAnswer(); });
  }
}

function drawAnswer() {
  $('answer-title').textContent = song().title ?? 'Looking up the title…';
  $('answer-artist').textContent = song().artist ?? '';
}

function drawLength() {
  const { length } = game;
  $('tape').style.setProperty('--len', length);
  $('tape').style.setProperty('--span', Math.max(10, Math.ceil(length * 1.25)));
  $('head').style.setProperty('--at', 0);
  $('length').textContent = song().heard ? `Heard ${secs(song().heard)} so far` : 'Nothing heard yet';
  $('play-more').textContent = `Add ${secs(settings.more)} and play`;
  $('play-more').disabled = length >= LONGEST;
  $('less').textContent = `Take off ${secs(settings.more)}`;
  $('less').disabled = length - settings.more < 0.5;
  $('start-at').textContent = clock(startOf(song()));
  $('got').disabled = $('gave-up').disabled = !song().heard;
}

let playing = false;
function drawPlay(on) {
  playing = on;
  $('play').textContent = on ? 'Stop' : `Play ${secs(game?.length ?? settings.seconds)}`;
}

function playSnippet() {
  $('status').textContent = '';
  drawLength();
  drawPlay(true);
  player.snippet(startOf(song()), game.length);
}

$('play').addEventListener('click', () => (playing ? player.stop() : playSnippet()));
$('play-more').addEventListener('click', () => { game.length = Math.min(LONGEST, game.length + settings.more); playSnippet(); });
$('less').addEventListener('click', () => { player.stop(); game.length -= settings.more; drawLength(); drawPlay(false); });

for (const button of document.querySelectorAll('[data-move]')) {
  button.addEventListener('click', () => {
    const s = song();
    starts[s.id] = Math.max(0, startOf(s) + Number(button.dataset.move));
    write('starts', starts);
    player.stop();
    player.cue(s.id, startOf(s));
    s.heard = 0; // what they heard before was a different part
    drawLength();
    drawPlay(false);
  });
}

function swap(message) {
  if (game.spare.length) {
    game.songs[game.at] = game.spare.pop();
    openSong(message);
    return;
  }
  // Nothing left to swap in: play one song fewer.
  game.songs.splice(game.at, 1);
  if (game.at < game.songs.length) openSong('There are no more songs in this genre, so that one was dropped.');
  else finish();
}
$('swap').addEventListener('click', () => { player.stop(); swap('Swapped for another song.'); });

function decide(result) {
  const s = song();
  player.stop();
  s.result = result;
  $('verdict').textContent = result === 'got' ? `Got it in ${secs(s.heard)}` : `Not guessed after ${secs(s.heard)}`;
  $('next').textContent = game.at + 1 < game.songs.length ? 'Next song' : 'See the results';
  $('guessing').hidden = true;
  $('done').hidden = false;
  $('next').focus({ preventScroll: true });
}
$('got').addEventListener('click', () => decide('got'));
$('gave-up').addEventListener('click', () => decide('missed'));
$('play-on').addEventListener('click', () => player.playOn(startOf(song())));
$('next').addEventListener('click', () => {
  player.stop();
  game.at++;
  if (game.at < game.songs.length) openSong();
  else finish();
});
$('end').addEventListener('click', () => {
  if (game?.songs.some((s) => s.result)) finish();
  else { player.stop(); game = null; show('setup'); }
});

// ───── Results ─────
function finish() {
  player.stop();
  const played = game.songs.filter((s) => s.result);
  const got = played.filter((s) => s.result === 'got');
  if (!played.length) { game = null; show('setup'); $('genre-error').textContent = 'None of those songs could be played. Try another genre.'; return; }
  $('results-title').textContent = `${got.length} of ${played.length} guessed`;
  const best = got.length ? got.reduce((a, b) => (b.heard < a.heard ? b : a)) : null;
  $('results-lede').textContent = best ? `Quickest: ${best.title}, in ${secs(best.heard)}.` : 'A tough set. Try starting with more seconds.';
  $('results-list').replaceChildren(...played.map((s) => {
    const li = document.createElement('li');
    const title = Object.assign(document.createElement('b'), { textContent: s.title });
    const artist = Object.assign(document.createElement('span'), { textContent: s.artist });
    const result = Object.assign(document.createElement('em'), { textContent: s.result === 'got' ? secs(s.heard) : 'Not guessed', className: s.result === 'got' ? 'hit' : '' });
    li.append(title, artist, result);
    return li;
  }));
  game = null;
  show('results');
}
$('again').addEventListener('click', () => show('setup'));

for (const k of ['count', 'seconds', 'more']) $(k).value = settings[k];
drawGenres();
