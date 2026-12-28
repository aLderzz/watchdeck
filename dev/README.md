# Test tools and design reference

- `fake-kodi.mjs`: a pretend Kodi box with no dependencies. `node dev/fake-kodi.mjs`, then add 127.0.0.1:8080 (kodi / kodi) in Settings.
- `fake-services.mjs`: pretend Trakt, MDBList and TMDB, with made-up titles. Each can be switched off, and every call is logged. Usage is at the top of the file.
- `design/`: the "TV guide" mock-ups for Home, Now playing, Cast and info, and Actor, at 390x844. They are a visual reference, not code to import: the `{{ }}` parts are filled from the script at the end of each file, and shows, people and numbers are made up.
