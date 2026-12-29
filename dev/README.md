# Test tools

- `try.mjs`: builds the branch you're on and runs it for a computer or phone. `npm run try:pretend` uses the two pretend services below; `npm run try:real` uses your real accounts. Phone options are at the top of the file.
- `fake-kodi.mjs`: a pretend Kodi box with no dependencies. `node dev/fake-kodi.mjs`, then add 127.0.0.1:8080 (kodi / kodi) in Settings.
- `fake-services.mjs`: pretend Trakt, MDBList and TMDB, with made-up titles. Each can be switched off, and every call is logged. Usage is at the top of the file.
