# Test tools and design reference

- `fake-kodi.mjs`: a pretend Kodi box with no dependencies. `node dev/fake-kodi.mjs`, then add 127.0.0.1:8080 (kodi / kodi) in Settings.
- `fake-services.mjs`: pretend Trakt, MDBList and TMDB, with made-up titles. Each can be switched off, and every call is logged. Usage is at the top of the file.
- `pov_contract_test.py`: checks Watchdeck's play links and assumptions against POV's real code, with Kodi and the network stubbed. Nothing is scraped or streamed. Usage is at the top of the file.
- `design/`: the approved "TV guide" mock-ups for Home, Now playing, Cast and info, and Actor, at 390x844. They are a visual reference, not code to import: the `{{ }}` parts are filled from the script at the end of each file, and shows, people and numbers are made up.
