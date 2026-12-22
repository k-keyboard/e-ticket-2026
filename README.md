# Nuxt Minimal Starter

## Gallery by event year

Back up the database and import `database/migrations/20261128_gallery_year_caption.sql` **once before deploying**. This ALTER migration is not automatically run or safe to re-import. It adds `event_year`, optional `caption` and a year index to the existing `gallery` table. Existing rows stay unassigned: do not infer event year from upload dates.

At `/admin/gallery`, active owner/staff users can upload a batch with an explicit Gregorian event year, enter optional captions per file, edit each image, filter by year or unassigned, and select up to 100 images for a bulk year assignment. Selection is scoped to the current page. Assign a year to legacy images before expecting them on public pages. Configure `JWT_SECRET` consistently with login.

The public `/gallery?year=2026` page defaults to the latest assigned year and shows only years with images. Unassigned images are visible only in the management listing (their existing image URLs remain accessible). Images and captions are paginated; full-size preview includes captions. The homepage displays up to eight images from the latest assigned year and links to that year.

Image files stay in the configured external storage; filenames and image URLs are unchanged. There is no automatic file move or data backfill. `/api/gallery` now returns `{ items, years, selectedYear, total, limit, offset }` instead of an array; all in-project consumers have been updated.

Run `npm run test:gallery` on Node 22 and `npm run build`. After importing into a test database, verify legacy bulk assignment, optional/individual captions, year filtering, pagination and latest-year homepage behavior before production deployment.

## Persistent image uploads (local and hosting)

- Use `NUXT_UPLOAD_DIR=../uploads_data` locally and in hosting environment variables.
- Run from the application root. On hosting, the app runs from `/home/allkeyse/domains/e-ticket.allkey-services.com/public_html` and storage resolves to `/home/allkeyse/domains/e-ticket.allkey-services.com/uploads_data`.
- Local storage resolves to `/Users/avalue/Desktop/uploads_data` when run from the project root.
- Images live outside the deployment directory; do not remove the sibling uploads_data folder when deploying.
- Migration: back up and copy images from public_html/public/uploads and public_html/uploads_data (and any older storage) into the sibling uploads_data/articles and uploads_data/gallery directories, preserving filenames. Resolve conflicting filenames manually. Retain originals until reads, uploads and deletion are verified.
- Set hosting NUXT_UPLOAD_DIR to ../uploads_data, deploy the new build, then restart and test before deleting old public assets.
- Existing URLs remain /uploads/articles/<filename> and /api/gallery/view/<filename>.
- Build with npm run build on Node 22. For the source layout use npm start. When deploying the contents of .output into public_html, startup remains server/index.mjs.
- After migrating storage successfully, stop the app and replace public/ and server/ with new build output. Preserve .htaccess, root node_modules symlink, root package.json and other hosting configuration.
- Legacy public/uploads backups remain ignored by Git, static copying and PWA precaching. They can be removed after migration is verified.
- Supported uploads: JPEG, PNG, WebP and GIF up to 5 MiB each, with signature checks.

The `.env.example` file documents only the upload setting. Existing database, SMTP, Stripe and other application settings are still required.

Upload checks (Node 22): `npm run test:uploads`; after building, run `npm run test:uploads:production`. The production smoke test uses temporary files and does not write to the application database. Successful database-backed upload and deletion still need verification in a test environment.

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.
## Setup
NODE 22.19.0

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## FAQ setup

For a new installation, import `database/migrations/20261128_create_faqs.sql` first. Before deploying formatted FAQ answers, apply `database/migrations/20261223_faq_answer_format.sql` once, including on installations that already have the FAQ table. Existing answers default to plain text. Migrations do not run automatically. Back up the database first.

Customers read published FAQs at /faq using the footer link. Active owner/staff accounts manage questions, answers, publication and display order at /admin/faqs. Dragon Editor supports paragraphs, bold, italic, inline code, and bullet lists. Formatted answers use a limited Markdown renderer, not raw HTML; legacy answers remain escaped plain text. New FAQs default to drafts.

Configure JWT_SECRET in the server environment to match login. FAQ admin APIs verify signed tokens and check current account role/status in MySQL; customer accounts cannot manage FAQs.

Run npm run test:faq with Node 22. Build using npm run build. Successful database CRUD needs verification after importing the migration in a test database.

## Gallery management setup

Back up MySQL before importing Gallery migrations, once each, in this order:

1. `database/migrations/20261128_gallery_year_caption.sql`
2. `database/migrations/20261128_gallery_year_management.sql`

If the first migration was already imported, do not run it again. The second creates `gallery_years`, seeds existing event years, and adds a foreign key. Check that `gallery` uses InnoDB and `event_year` is `SMALLINT UNSIGNED` before importing. Stop Gallery writes during migration; MySQL DDL is not an all-or-nothing transaction. No migration runs automatically.

Active owner/staff accounts can add Gregorian years (1900–9999) through the year Select in upload, bulk assignment, and the image editor. Only empty years can be deleted; the database constraint also blocks concurrent deletion of years still in use. New uploads and year changes must select a registered year. Public Gallery/homepage still use only years with images, not empty planned years. Unassigned legacy images remain unassigned.

Admin Gallery supports server-side filename/caption/ID search, caption filters, upload-ID ordering, Grid/list views, thumbnail sizes, and 24/48/96 images per page. Search/filter/page/view settings are stored in the URL. Selection applies only to the current page and clears when search/filter/page changes. The preview editor navigates within that page and warns before discarding unsaved changes. Saving keeps the current page unless it becomes empty.

Bulk deletion confirms the exact selected images, removes database records in a transaction, then cleans up external files. A cleanup failure is logged and reported without claiming that database deletion failed; the administrator must remove any orphan files after checking logs/backups. Storage remains controlled by `NUXT_UPLOAD_DIR`; this feature does not move existing images.

Use Node 22 for `npm run test:gallery`, `npm run test:uploads:production` (after building), and `npm run build`. Database CRUD, foreign-key behavior and concurrent writes need verification against a migrated test database before deployment.

Gallery uploads open in a modal from the page header. The local-only preview queue supports image enlargement, per-image captions and removal, adding more files, and clearing the queue. The queue scrolls independently of the year selector and footer. Selecting files does not send them to the server; only the upload button submits them. Early browser checks enforce supported file types, the 5MB per-file limit and the 100-file limit, while server image-signature checks remain authoritative. Preview object URLs are released when removing/clearing images, closing after confirmation/success, or leaving the page. Failed requests retain the queue and warn before retrying, since the server may already have saved some images. No additional SQL migration is needed for the upload modal.
