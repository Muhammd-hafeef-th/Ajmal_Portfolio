# Muhammed Ajmal R.M — Portfolio

A minimal portfolio for an interior designer and 3D visualizer, with an admin dashboard for managing every piece of content.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · MongoDB Atlas + Mongoose · Cloudinary · Auth.js v5 · Zod · React Hook Form · dnd-kit · Motion

---

## 1. Local setup

Requires Node.js 20.9 or later.

```bash
npm install
cp .env.example .env.local     # then fill it in (see below)
npm run seed                   # profile, settings, categories, admin account (no projects)
npm run seed:portfolio -- --dry-run   # optional: preview the three demo projects (see section 4)
npm run dev                    # http://localhost:3000  ·  admin at /admin
```

**No Atlas account yet?** Run a local database in a second terminal:

```bash
npm run db:local               # MongoDB on 127.0.0.1:27018, data kept in ./.local-db
```

and use `MONGODB_URI=mongodb://127.0.0.1:27018/portfolio`.

**No Cloudinary account yet?** In development, uploads are saved to `public/uploads` instead, so the whole admin works locally. On Vercel, uploads require Cloudinary.

## 2. Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `AUTH_SECRET` | Session encryption secret — generate with `npx auth secret` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin account (password: 10+ characters). Created by `npm run seed`, or on the first login if no account exists. Change the password later in **Admin → Settings**. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image, CV and video uploads. The secret stays on the server. |
| `CLOUDINARY_FOLDER` | Optional folder in the Cloudinary media library (default `ajmal-portfolio`) |
| `NEXT_PUBLIC_SITE_URL` | Public URL, used for the sitemap, canonical URLs and social previews |
| `VIDEO_MAX_MB` | Optional. Largest video an admin may upload, in MB (default `100`, the Cloudinary Free plan's video limit). Raise it only if your plan allows larger files. |
| `VIDEO_STREAMING` | Optional. `off` skips adaptive (HLS) streaming and serves films as a single H.264 MP4 only, which costs fewer Cloudinary transformations. Default: on. |
| `SHOW_DEMO_PROJECTS` | Optional. `true` shows the demonstration projects on a production build, `false` hides them in development too. Unset: shown in development only |

## 3. Deploying to Vercel

1. **MongoDB Atlas:** create a free cluster and a database user. Under *Network Access*, allow `0.0.0.0/0` (Vercel's IP addresses change). Copy the connection string.
2. **Cloudinary:** create a free account and copy the cloud name, API key and API secret.
3. **Vercel:** import the repository. If this folder is not the repository root, set *Root Directory* to `web`. Add every variable from the table above, then deploy.
4. **Seed once** from your computer against the production database:
   ```bash
   MONGODB_URI="<atlas uri>" ADMIN_EMAIL="…" ADMIN_PASSWORD="…" npm run seed
   ```
   Or skip seeding and sign in at `/admin` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`: the account is created on first login, and the profile is pre-filled from the CV.

Content changes are published the moment they are saved; no redeploy is needed.

## 4. Demonstration projects

`npm run seed:portfolio` creates three **demonstration projects** — *The Courtyard Residence*, *Still House* and *Forma Studio* — so the design can be reviewed before real work is added. They are concept presentations, not client work: the photographs are standard Unsplash License images (credited on each project as sample photography), the floor plans are original conceptual illustrations (`scripts/portfolio/plans`, marked "not to scale"), and no client, address, date or credit is claimed. Each project page says so under its title, and the admin marks them **Demo**.

```bash
npm run seed:portfolio -- --dry-run          # report what would change; changes nothing
npm run seed:portfolio -- --db <database>    # create or refresh them (name the database to confirm)
```

- Media goes to `<CLOUDINARY_FOLDER>/demo/<slug>/` with fixed public ids, so running it again reuses the uploads instead of duplicating them; plans are re-uploaded only when their file changes.
- Only records marked `isDemo` with a known key are written. A real project using a demo slug stops the run before anything changes, and admin, local and `sample_*` databases are refused.
- The homepage showcase is set to the demos only when it is empty or lists nothing but demos; categories are added, never removed. A JSON backup of every changed document is written to `.backups/` first.
- **Visibility:** demos appear in development. On a production build they are hidden unless `SHOW_DEMO_PROJECTS=true`, so sample work is never presented publicly by accident. If `NEXT_PUBLIC_SITE_URL` is not a local address, they are created as drafts (add `--publish` to override).

### Replacing the demos with real work

1. Add each real project in **Admin → Projects** (images, a plan as PNG/JPG with the *Drawing / floor plan* layout, section labels), and publish it.
2. In **Admin → Settings → Featured projects showcase**, add the real projects and remove the demos.
3. Remove the demos — individually in **Admin → Projects**, or all at once:
   ```bash
   npm run seed:portfolio -- --db <database> --remove --yes                 # records only
   npm run seed:portfolio -- --db <database> --remove --remove-media --yes  # and their Cloudinary media
   ```
4. Upload a high-resolution portrait in **Admin → Profile** if the CV portrait is still in use.

`npm run seed -- --reset` starts a **local** database over (keeps the admin account); it refuses to run against a hosted cluster. Seeds write to the database directly, so they clear Next's on-disk data cache; restart `npm run dev` afterwards if it was running.

### The homepage

The homepage opens with a typographic cover — the heading (*Interior / Design & / Visualization.* by default), a small original plan study, and an imprint line with the name and profession, the location and *Explore projects ↓*. It fits the first screen on every device, without a photograph.

Below it, **Selected work** presents projects as architectural chapters — photograph, number (01 / 03), name, place and year — in compositions that change with each photograph's proportions. Each chapter is one link to its project.

In **Admin → Settings**:

- **Opening:** the heading (one line per row, up to four), the line arrangement (stepped or flush), the scroll-prompt label and the drawing. Name, profession and location are the profile details and are edited here or under Profile.
- **Featured projects showcase:** the projects shown as chapters, in order. **Edit** opens the image choices — the desktop image (cover, any gallery image or a custom upload), an optional phone image, and a focal point for each (click or drag on the previews).
- **More homepage projects:** further projects listed after the showcase; a project is never shown twice.

After the projects, **Spaces in Motion.** presents the published films (see *Films* below). The section does not exist when no film is published, so the homepage is unchanged until the first one goes live.

Unpublished projects are skipped (and flagged); deleted projects are removed automatically. With nothing chosen, the first published projects are shown; with none at all, the cover stands alone. Settings saved for the former photo carousel (including autoplay) are read safely and never animate.

## 5. Admin guide

| Page | What it does |
| --- | --- |
| **Dashboard** | Overview and shortcuts |
| **Projects** | Drag to set the order on the Projects page · ★ adds a project to the homepage · Publish / Unpublish · Delete |
| **Project editor** | Details, description, category · upload many images at once (with progress) · drag images to arrange them · choose a layout per image · set the cover · replace or remove images · Save draft / Publish · Preview |
| **Videos** | The films in *Spaces in Motion* · search · drag to set the order · ★ Homepage shows or hides a film there · Preview · Publish / Unpublish · Delete · processing status while Cloudinary prepares a new upload |
| **Video editor** | Upload (drag and drop or choose; also from a phone) with real progress, cancel and retry · title, category, related project, location, year, description · poster (automatic frame, a chosen frame, or your own image) with a phone focal point · captions (WebVTT or SubRip) · homepage visibility and position · Save draft / Publish · Preview · Replace video · Delete |
| **Profile** | Portrait, name, title, biography, experience, education, software, skills, languages, CV PDF, contact details and social links |
| **Settings** | Opening text · featured projects showcase (order, images, focal points) · more homepage projects · showcase introduction and sharing image · wordmark, logo, favicon · SEO title and description · footer · categories · password |

**Image layouts:** *Full width* · *Side by side* (two consecutive images form a pair) · *Original ratio* (centred, three-quarter width) · *Portrait* (centred, narrow) · *Drawing / floor plan* (on a white sheet with a hairline frame, never cropped, with a full-screen viewer that zooms further for small text). An optional **section label** ("Spatial Planning", "Material Details"…) opens a numbered chapter of the case study: *01 / Spatial Planning*. The cover image opens the project page; the other images follow in order.

Uploads accept JPEG, PNG, WebP and AVIF only. SVG is refused in the browser, by the dev upload route and by the Cloudinary signature (`allowed_formats`), so no active vector content is ever served from uploads; export plans as PNG.

Images over ~9.5 MB are resized in the browser to 4096 px before upload, which suits phones and Cloudinary's free-plan limit.

### Films

1. **Admin → Videos → Add video**, then drop the file onto the box (or choose it). Export renders as **MP4 (H.264)**, ideally 1920 px on the long side; MOV, WebM and M4V are accepted too. The limit is 100 MB on the Cloudinary Free plan (`VIDEO_MAX_MB`).
2. While it uploads you can fill in the details; the title starts as the file name. The status shows *Preparing video… → Uploading — 42% → Processing video… → Generating thumbnail… → Ready to publish.* A dropped connection is retried automatically; **Cancel upload** stops it and **Retry** resumes.
3. Choose the **poster**: *Automatic frame* (a few seconds in, so a fade from black is never used), *Choose a frame* (scrub, pause, *Use this frame*) or *Custom image*. On the phone preview, tap to set the point that stays in view.
4. **Publish.** A film appears on the homepage only once Cloudinary has finished preparing it; until then the admin shows *Processing*. Drafts are never public.
5. **Replace video** keeps the current film online until the new one is ready, then removes the old file. **Delete** removes the film, its poster and captions from the website and Cloudinary (files used elsewhere are kept).

Landscape films fill the frame; portrait and square films are shown whole on a dark ground, never stretched or cropped hard. With one film there are no arrows, count or list.

## 6. How it works

- **Rendering & caching:** public pages render on request and read through a tagged data cache (`src/lib/data.ts`). Every admin save calls `revalidateTag("content")`, so changes appear immediately. The build never needs a database.
- **Images:** uploaded images are served by Cloudinary with `f_auto,q_auto` (AVIF/WebP) at responsive widths through a custom `next/image` loader (`src/components/ui/img.tsx`). Local images use the built-in optimiser.
- **Uploads:** the browser uploads straight to Cloudinary using a short-lived signature from `/api/upload/sign`, which only signed-in admins can get. Each kind of upload has its own folder (`images`, `files`, `videos`, `video-posters`, `video-captions`) and format list, both part of the signature. Videos go up in 6 MB chunks (retried individually) and never pass through the server.
- **Films:** MongoDB stores only metadata (public id, size, duration, poster choice); the server reads every new upload back from Cloudinary's Admin API before it can be published. Right after upload Cloudinary prepares, in the background, an adaptive HLS stream (`sp_auto`, up to 1080p) and an H.264 MP4 (`c_limit,w_1920,h_1920,q_auto:good,vc_h264`). Visitors download only the poster — a single optimised frame (`so_…/f_auto,q_auto`) — until they press play; the player and hls.js are then loaded, Safari plays HLS natively, other browsers through hls.js (quality adapts to the connection and is capped to the player size; Data Saver starts at the lowest), and the MP4 is the fallback. Closing the player stops and releases the stream. On an `https` site Cloudinary also notifies `/api/videos/notify` when processing finishes; otherwise the admin checks every few seconds.
- **Image loading:** every photograph sits on a soft placeholder; a thin spinner appears only if an image near the screen takes longer than ~0.3 s; images fade in when ready and appear at once from the cache. A failed image is retried once, then shows *Image unavailable · Retry* instead of a broken icon. The page's main (LCP) image is never covered while it loads.
- **Security:** every admin page and server action checks the session on the server. All input is validated with Zod. Media URLs must come from Cloudinary or the site itself. Passwords are hashed with bcrypt. `/admin` and `/api` are excluded from search engines.
- **SEO:** per-page metadata, Open Graph images, `sitemap.xml` and `robots.txt`.

## 7. Project structure

```
src/
  app/
    (site)/          public pages: home, projects, projects/[slug], about, contact
    admin/           login, dashboard, projects, videos, profile, settings, preview
    api/             auth, upload signing, dev upload, video processing notifications
  actions/           server actions (projects, profile/settings, auth)
  components/site/   header, footer, project cards, gallery, lightbox, film showcase and player
  components/admin/  forms, image manager, sortable lists
  lib/               models, data access, validation, defaults (CV content)
scripts/             seed.ts, seed-portfolio.ts, local-db.mjs
scripts/portfolio/   demo project content and the plan generator (plans/generate.mjs)
tests/e2e/           isolated end-to-end tests (Playwright) and their fixtures
tests/cloudinary/    controlled Cloudinary integration check
tests/perf/          lab performance measurement (run.mjs) and comparison (compare.mjs)
```

## 8. Automated tests

```bash
npm run test:e2e                 # all suites (about 8 minutes)
npm run test:e2e -- hero menu    # selected suites: responsive, menu, lightbox, footer, images, hero, admin, videos
SHOTS=1 npm run test:e2e         # also save screenshots to tests/e2e/output
```

The tests never touch your data or your Cloudinary account. Each run starts its own throwaway in-memory MongoDB, seeds it with the demo projects using small local fixture images (`tests/e2e/fixtures`), and runs Next.js on port 3100 with a separate build folder (`.next-e2e`) whose data cache is cleared first. Uploaded test files are deleted afterwards. Your `.env.local` database, your dev server and its cache are left alone, so `npm run dev` can keep running.

They cover the admin (sign-in, drafts, publishing, uploads, refused SVG, section labels, validation, ordering), the opening (fit at 11 viewports, stepped alignment, explore link and focus, reduced motion, admin text settings, older carousel settings), the project chapters (numbering, links, no repeats, focal points, phone images, unpublished/deleted/missing projects, long names), case-study labels, floor plans (never cropped, deep zoom and panning), the phone menu, the image viewer, the footer, image loading (placeholder, delayed spinner, cached images, failure and retry, reduced motion, a 40-image gallery), films (no section without films, one film, several, admin order, drafts and processing hidden, phone swipe and tap, player open/close and cleanup, hidden-tab pause, playback errors, project links, upload progress, failure, retry and cancel, search, ordering, publishing, poster replacement, no video downloaded before play, uploads refused without a session), and every public page at 15 viewport sizes from 320 px to 1920 px (no horizontal scroll, clipped text, console errors, hydration warnings or layout shift). Playwright's Chromium is needed once: `npx playwright install chromium`.

### Cloudinary check

```bash
npm run test:cloudinary
```

A controlled check against the real Cloudinary account, in the disposable folder `<CLOUDINARY_FOLDER>/e2e-test/`, with a throwaway in-memory database: signed uploads (cover, gallery, portrait, plan PNG), replace (the old upload is deleted), reorder, public ids, optimised and responsive delivery, admin previews, refusal of unsigned, SVG and re-targeted uploads, and deletion of the disposable project's media. For films: a signed, chunked browser upload of an ~18 MB test film (one upload id, Content-Range on every chunk), processing stages, metadata read back from Cloudinary, captions, poster delivery, nothing downloaded before play, HLS playback in Google Chrome, MP4 fallback, no downloads after closing, refused non-video and re-targeted video uploads, custom poster replacement, film replacement (old file removed after the swap) and deletion. The app under test can only delete inside that folder, and everything left in it is removed at the end.

### Performance measurement

```bash
npm run build && npm start                                   # or any production server
PERF_BASE=http://localhost:3000 PERF_LABEL=after node tests/perf/run.mjs
node tests/perf/compare.mjs before after                    # Markdown table → tests/perf/output/compare.md
```

Lab measurements with Playwright and Chrome (phone 390×844 and desktop 1440×900, fast and throttled networks, cold and warm cache): LCP, CLS, interaction latency, initial and after-scroll requests by type, oversized images, and any video request.

## Scripts

`npm run dev` · `npm run build` · `npm start` · `npm run lint` · `npm run typecheck` · `npm run seed` · `npm run seed:portfolio` · `npm run db:local` · `npm run test:e2e` · `npm run test:cloudinary`
#   A j m a l _ P o r t f o l i o  
 