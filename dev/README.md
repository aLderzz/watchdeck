# Test tools

- `fake-kodi.mjs`: a pretend Kodi box with no dependencies. `node dev/fake-kodi.mjs`, then add 127.0.0.1:8080 (kodi / kodi) in Settings.
- `fake-services.mjs`: pretend Trakt, MDBList and TMDB, with made-up titles. Each can be switched off, and every call is logged. Usage is at the top of the file.
