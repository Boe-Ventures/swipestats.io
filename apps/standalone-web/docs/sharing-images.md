# Static sharing images

`bun run og:build` renders the homepage and root fallback images before `next build`.
The script is `scripts/build-homepage-og.tsx`. It uses the same JSX renderer as the
image endpoint and requires no running app, credentials or remote assets.
Rendering failures fail the build.

Generated PNGs in `src/lib/generated/` are checked in for fresh development
checkouts and regenerated during every application build. Run `bun run og:build`
when changing their content, layout or source images, and commit the outputs.

Metadata uses static image imports. Next.js emits content-hashed URLs under
`/_next/static/` and serves them with `Cache-Control: public,
max-age=31536000, immutable`. Changed image bytes receive a new URL; unchanged
images keep their cache across deployments.

Per-record and other dynamic previews continue using their existing routes.
Do not give mutable or access-controlled previews a one-year public cache.
Slack also caches page metadata, so an existing message may take time to pick
up a new image URL after deployment.
