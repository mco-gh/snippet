# Snippet (prototype)

A song-guessing game. The host picks a genre and a number of songs, then plays the first second or two of
each one. If nobody can name it, the host plays a little more until they can. The results show how many
seconds each song took.

Live at <https://mco.dev/snippet/>.

Static files, no build step. To run it here: `python3 -m http.server 4174`, then open <http://localhost:4174/>.
The link-preview image is rendered from `build/og/card.html` with `bash build/og/render.sh`.

- `songs.js` the starter genres
- `player.js` the YouTube player, and stopping it after a few seconds
- `store.js` what's saved in the browser, and reading pasted links
- `app.js` the three screens: set up, play, results

Why YouTube: Spotify's developer policy bans games, and Apple's and Deezer's terms have similar limits.
YouTube's rules say the video can't be hidden or covered, and it shows the title, so the
game screen is for the host only. YouTube may show ads.

## License

Code by Marc Cohen is licensed under the [Apache License 2.0](LICENSE). If you
redistribute it or build on it, keep the [NOTICE](NOTICE) file with your copy, as the
license requires. I'd also appreciate a credit in your README and on any website or app
you make from it, such as: *Based on [Snippet](https://github.com/mco-gh/snippet) by Marc Cohen.*

© 2026 Marc Cohen
