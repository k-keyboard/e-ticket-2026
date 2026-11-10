# Nuxt Minimal Starter

## Railway persistent image uploads

- Attach a Volume to the application service with mount path `/app/public/uploads`.
- Use `NUXT_UPLOAD_DIR=./public/uploads` in both the local `.env` and Railway service Variables.
- Run all commands from the project root. On Railway the working directory must be `/app`, so the relative path resolves to the Volume mount `/app/public/uploads`.
- Build with `npm run build` and start with `npm start` (Node server, not static generation).
- Use Node 22, matching `.nvmrc`.
- The application creates `articles/` and `gallery/` beneath the upload root at runtime.
- Without `NUXT_UPLOAD_DIR`, the default is also `./public/uploads`. Local images are stored in `<project>/public/uploads`.
- Runtime uploads are excluded from Git, Nitro static asset copying and PWA precaching. The existing server routes serve images at runtime.
- Existing URLs stay unchanged: `/uploads/articles/<filename>` and `/api/gallery/view/<filename>`.
- Back up and copy existing files into the matching Volume subdirectories before retiring the old deployment. Changing configuration does not migrate files.
- For older local installations, copy `../uploads_data/articles/` and `../uploads_data/gallery/` into `public/uploads/`, preserving names. Keep the source as a backup; do not commit uploaded images.
- Uploads accept JPEG, PNG, WebP and GIF files up to 5 MiB each, with file signature checks. SVG and other formats are rejected.
- Verify upload, display and gallery deletion after deployment; redeploy and verify the same images remain accessible.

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
