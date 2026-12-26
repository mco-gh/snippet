# Snippet

A song-guessing game. The host picks a genre and a number of songs, then plays the first second or two of
each one. If nobody can name it, the host plays a little more until they can. The results show how many
seconds each song took. Add players' names to keep score: the host presses the name of whoever guessed each song.

Live at <https://mco.dev/snippet/>.

Static files, no build step. To run it here: `python3 -m http.server 4174`, then open <http://localhost:4174/>.
The link-preview image is rendered from `build/og/card.html` with `bash build/og/render.sh`.

- `songs.js` the built-in genres
- `player.js` the YouTube player, and stopping it after a few seconds
- `skip.js` finds where a song's music starts, using [SponsorBlock](https://sponsor.ajay.app/) data
  ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), so for non-commercial use)
- `listen.js` tells when the tab is making a sound, so silence isn't counted (Chrome and Edge)
- `store.js` what's saved in the browser, and reading pasted links
- `app.js` the three screens: set up, play, results
- `languages/` the text in English, French, Spanish and German, used through `i18n.js`. After changing any text, run
  `node build/check-i18n.mjs`
- `sw.js` and `manifest.webmanifest` make it installable, and let it open offline. Songs still need the internet.
  A new file must be added to the list in `sw.js`. `bash build/icons/render.sh` renders the icons

Why YouTube: Spotify's developer policy bans games, and Apple's and Deezer's terms have similar limits.
YouTube's rules say the video can't be hidden or covered, and it shows the title, so the
game screen is for the host only. YouTube may show ads.

## Searching for a genre

Keywords that aren't a built-in genre go to `/api/songs`, a Netlify function in the
[mco.dev repo](https://github.com/mco-gh/mco.dev/blob/master/netlify/functions/songs.mjs). It finds matching
YouTube playlists and picks out the songs that can play on other sites. What it finds lasts until the page closes.
It needs a YouTube Data API key; without one, the app asks for a playlist link instead.

`node dev.mjs` runs the app with search on <http://localhost:4176/snippet/>, when this repo is checked out inside
mco.dev and `YOUTUBE_API_KEY` is set.

## Tests

`npm ci && npx playwright install chromium` once, then `npm test`. The tests play through 14 user journeys in a real
browser, with YouTube, SponsorBlock and the song search replaced by pretend ones. See [CLAUDE.md](CLAUDE.md).

## License

Code by Marc Cohen is licensed under the [Apache License 2.0](LICENSE). If you
redistribute it or build on it, keep the [NOTICE](NOTICE) file with your copy, as the
license requires. I'd also appreciate a credit in your README and on any website or app
you make from it, such as: *Based on [Snippet](https://github.com/mco-gh/snippet) by Marc Cohen.*

© 2026 Marc Cohen
