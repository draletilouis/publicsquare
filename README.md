# Public Square EA

Open **index.html** in your browser to read the site. To work on the code, open this folder in your editor.

This standalone edition uses the public homepage design and content served by [Public Square EA](https://www.publicsquareea.org/) on 2 December 2026. It includes the 56 views in the published homepage component, plus nine reading pages drawn from the original Wix project accounts, organisation profile, team biographies, events introduction and bulletin text.

## Make an edit

1. Open `content/index.html` to edit the homepage, or choose another file in `content/`. Each file starts with its browser title in an HTML comment.
2. Run `node build.mjs` in this folder. The build uses only Node.js standard libraries.
3. Refresh `index.html` in your browser. The build regenerates the homepage and the files in `pages/` from your changes.

Edit `layout.html` for the shared header and footer, `assets/site.css` for the design, and `assets/site.js` for the menu and article pagination. Changes to files under `assets/` take effect when you refresh. The map has its own HTML, styles and JavaScript in `map/index.html`.

To add a page, copy a template in `content/` to a new filename. Use lowercase letters, numbers and hyphens. Link to the new page with `{{page:filename-without-extension}}`. Use `{{root}}assets/` for asset paths. Run the build after editing your templates.

## What works offline

Page navigation, article pagination, photographs, fonts and the report PDF use local files. The content is a snapshot. Edits in this folder and updates in Wix are independent.

The interactive map loads community readings, map tiles and mapping libraries over the internet. The contact form opens on the live Wix site. Email links open the visitor’s mail app. Videos and external sources open on their respective services. Wix administration, subscriber records and form submissions are managed by the live site.

## Credits

Article bylines and project credits are included on their pages. The homepage market photograph is by Alvinategyeka and is displayed cropped to fit the layout. [Original photograph](https://commons.wikimedia.org/wiki/File:ST._BALIKUDEMBE_OWINO_MARKET.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
