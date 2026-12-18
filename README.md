# Acadally Clicker (web)

The Acadally Clicker app as a plain website. The browser talks to the clicker
base station directly over WebHID, so there is no installer and no DLL.

Works with both keypad sets:

| Set | Base station in Chrome's prompt | Answer |
|---|---|---|
| EasyTest | "EVS100 BaseSation" | press the key |
| SmartClick | "B100" | press the letter, then OK |

## Requirements

- Chrome or Edge (WebHID), on Windows, Mac or ChromeOS.
- Served over `https` (or `localhost` for local testing).
- The base station plugged into the computer running the browser.

## Run locally

```bash
python3 -m http.server 8080   # or: npx serve .
```

Open http://localhost:8080.

## Deploy on Vercel

Static site, no build step. Import the repo in Vercel with framework preset
"Other", leave the build command empty and the output directory as the root.
Or from this folder:

```bash
npx vercel          # preview
npx vercel --prod   # production
```

The backend must accept requests from the deployed origin (CORS), including the
`Refresh-Token` header sent when a session is stopped.

## Using it

- Opens on the dev backend. Add `?env=prod` once to switch to production; it is
  remembered in the browser.
- Click the connection badge (or Connect) and pick the base station. Chrome
  forgets the permission when the base station is unplugged, so pick it again
  after swapping base stations.

## Layout

- `pages/` – the app pages, the same as the desktop app's.
- `web/clicker-hid.js` – the clicker SDK: drives the base station over WebHID.
- `web/electron-api-web.js` – stands in for the desktop app's `preload.js` and
  `main.js`, calling the backend with `fetch`.

These files are copied from `acadally-electron-app/src`, so a fix to one
belongs in the other.
