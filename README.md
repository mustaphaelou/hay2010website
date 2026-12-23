# HAY2010

The institutional website of HAY2010: French public pages for the Rabat-based
electrical-works contractor, with an embedded Payload CMS for the back office.
Built with the Next.js App Router, React and Payload CMS.

## Start

```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run test:browser
```

`npm test` builds the production app and runs the HTTP acceptance suite; [the
verification guide](docs/build/verification.md) covers its scenarios and the
merge gate. `npm run test:browser` is the required Chromium + WebKit card
browser gate with Linux visual baselines (refresh them with
`npm run test:browser:baselines`).

## Documentation

[docs/README.md](docs/README.md) is the index of every document — start with
its task table.

## License

Released under the [MIT License](LICENSE).
