# Phone directory label maker for the Panasonic KX-TGA660

Make your own printed speed-dial label for the KX-TGA660 cordless handset. Type
up to six names and numbers, check the preview, and download a 3MF for Bambu
Studio. Everything runs in your browser: names and numbers never leave your
device, and the app stores nothing unless you save a design file.

**Use it here: <https://xozai.github.io/kx-tga660-label-maker/>**

The product is two printed parts:

- a **sleeve** that clips onto the handset (fixed; `public/sleeve-curved-v2.stl`)
- a thin two-colour **label** that slides into rails on the sleeve

## Photos

_Photo of the printed sleeve on the handset: to be added._

_Photo of a printed label: to be added._

## How to use

1. Enter between one and six names and numbers. Use the arrows to reorder them.
2. Adjust the font and text heights if you like. **Auto-fit** (on by default)
   shrinks lines that are too wide, shrinks rows too tall for their slot (at
   default sizes, all six when there are six entries),
   and moves an accented first row down to keep the 2 mm end margin.
3. Fix any errors shown under the preview. Warnings do not block the download.
4. Download **3MF: label only**, or **label + sleeve** for both on one plate.
5. Open it in Bambu Studio. The message that only geometry data is loaded is
   expected. Check in the Objects list that the label body uses filament 1 and
   the label text filament 2.

**Save design** writes a small JSON file you can load again. An uploaded font is
not stored in it; upload the font again after loading.

## Bambu Studio import check

Checked on 25 December 2026 with Bambu Studio 2.9.2 on macOS, using a
"label + sleeve" 3MF from this app's writer with a test shape as the label text:

- It loads with the "geometry data only" warning, as expected.
- The label arrives as two parts: the body on filament 1 and the text on
  filament 2, as shown in the Objects list.

Other versions and slicers have not been checked. Repeat this check after any
change to `src/export/threemf.ts`.

## Print settings

- Material: PETG
- Layer height 0.2 mm, first layer 0.2 mm (the text is exactly the first layer)
- Label: text face down, as exported
- Sleeve: standing on its end, with a brim
- No supports

## Run locally

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev
```

## Tests

```bash
npm test
```

```bash
npx playwright install
```

```bash
npm run test:browser
```

## Deploy

`.github/workflows/pages.yml` tests every push and pull request and deploys
`main` to GitHub Pages. In the repository settings, set Pages to deploy from
GitHub Actions.

## Fixed label geometry (mm)

38.0 x 70.5 x 0.6 plate with 1.0 corner radius. Text is inlaid 0.2 deep in the
printed-down face and mirrored. The sleeve rails leave a 33.0 wide window; text
stays within the central 32.4 and at least 2.0 from the top and bottom.

## Contributing

Issues and pull requests are welcome.

- Run `npm test` and `npm run build` before opening a pull request.
- Never commit real names or phone numbers. Use placeholders such as "Alex" and
  "555-010-0123" in examples, tests and screenshots.
- Do not regenerate or modify the sleeve STL; a test checks its hash.
- Only add fonts that allow redistribution, and record the licence in
  `public/fonts/FONTS.md`.

## Licence

GPL-3.0-or-later; see [LICENSE](LICENSE). Bundled fonts have their own licences:
see [public/fonts/FONTS.md](public/fonts/FONTS.md).
