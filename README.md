# Public Square EA

Open this folder in your editor. Run `npm run dev` from the folder with Node.js 20 or newer, then open **http://127.0.0.1:4173/**. The development server uses Node.js standard libraries. No package installation or Wix account is required. Stop a foreground server with Ctrl+C.

This standalone edition preserves the public content collected on 2 December 2026. The current design includes a civic briefing homepage, searchable research library and Kampala air-data guide. The research behind the design and the proposed production milestones are in [the global benchmark](research/global-benchmark.html).

The shared publication design is in `assets/publication.css`. The main layout is in `layout.html`. The library reads local article titles, bylines and excerpts at render time. Add new non-article publications to the appropriate format in `catalogue.mjs`. Build the static edition after changing source content.

## Make an edit

### Write and publish in the editorial desk

Open **http://127.0.0.1:4173/editor/** on the computer running the site. Choose Article or Weekly air bulletin, enter the byline and text, then use Save draft or Preview. For a bulletin, enter the reporting dates, weekly PM2.5 average and source. Publish makes that edition visible in the running local site and research library. The latest weekly bulletin also updates the homepage reading. Editing a published item and saving a draft keeps the public version available until you publish again.

The desk saves drafts and published versions in `var/editorial.json`. Back up this file with the project. Existing imported stories remain in `content/`. The local desk supports editors taking turns on this computer. A static build includes only published versions.

1. Open `content/index.html` to edit the homepage, or choose another file in `content/`. Each file starts with its browser title in an HTML comment.
2. Save your change and refresh the browser. The server reads the current template on each page request.
3. Run `npm run build` when you want to regenerate the static homepage and files in `pages/`. Open `index.html` directly to read the static edition.

Edit `layout.html` for the shared header and footer, `assets/site.css` for the design, and `assets/site.js` for the menu and article pagination. Changes to files under `assets/` take effect when you refresh. The map uses `map/index.html` and `assets/map.css`. Shared interface icons are in `icons.mjs`.

To add a page, copy a template in `content/` to a new filename. Use lowercase letters, numbers and hyphens. Link to the new page with `{{page:filename-without-extension}}`. Use `{{root}}assets/` for asset paths.

## What works offline

Page navigation, article pagination, photographs, fonts and the report PDF use local files. The content is a snapshot. Edits in this folder and updates in Wix are independent.

Article topic links open local index pages. The contact form on the local server saves one JSON file per enquiry in `var/inquiries/`. This folder is excluded from Git and from the public web routes. The form does not send email. The email links open the visitor’s mail app. The map controls use local copies of Leaflet 1.9.4 and Papa Parse 5.3.0. Community readings and map tiles load over the internet. Videos and external sources open on their respective services.

## Credits

Article bylines and project credits are included on their pages. The homepage market photograph is by Alvinategyeka and is displayed cropped to fit the layout. [Original photograph](https://commons.wikimedia.org/wiki/File:ST._BALIKUDEMBE_OWINO_MARKET.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
