# Weekly Dinners

[meals.junyahonda.com](https://meals.junyahonda.com) is a dinner planner for one week at a time. Choose meals for Monday through Sunday, then shop from the combined checklist. The library starts with 12 meals, and you can add your own. The plan, custom meals, and checkmarks stay in this browser; there’s no account or sync.

## Run locally

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open http://localhost:8000. No build step is needed. After the first load, the site shell can also open offline in browsers that support service workers.

## Test

With Node 22+ and Chrome installed, run `npm ci` and `npm test` while the local server is running. Set `CHROME_PATH` if Chrome isn't in its standard install location, `APP_URL` to test a different deployment, or `SCREENSHOT_DIR` to save screenshots of the mobile flow.

## Deploy

GitHub Pages publishes `site/` on pushes to `main`. Configure the Pages source as GitHub Actions, the custom hostname as `meals.junyahonda.com`, and HTTPS enforcement when the certificate is ready. DNS uses a CNAME from `meals.junyahonda.com` to `junyahonda.github.io`. When changing cached assets, also bump the cache version in `site/sw.js`.
