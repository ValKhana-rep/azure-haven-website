# Hosting

## Address

https://valkhana-rep.github.io/azure-haven-website/

The site is plain static files. Every link and asset is relative, so it works from this subpath.

## Pages settings

In the repository, under **Settings → Pages**, the **Source** must be **GitHub Actions**. If it is set to "Deploy from a branch", the workflow in `.github/workflows/pages.yml` cannot publish.

## What gets deployed

The workflow publishes the committed `site/` folder, not a fresh build. Before deploying it builds the site with `node tools/build.mjs --strict` and fails if that build differs from what is committed. So after changing anything in `src/`, `content/` or `tools/`, run `node tools/build.mjs` and commit the changes under `site/`.

## Search indexing is off

Search engines are asked not to list the site:

- `ALLOW_SEARCH_INDEXING` is `false` in `src/lib/seo.mjs`.
- Every page carries `<meta name="robots" content="noindex, nofollow">`, and the 404 page always does.

Do not turn this on without the owner's instruction.

## Redeploying

- **Automatic:** push to `main`. The Pages workflow runs and deploys.
- **Manual:** in the **Actions** tab, open the **Pages** workflow and choose **Run workflow**. It deploys whatever `site/` holds on the default branch.

A deployment takes a few minutes. Runs on `main` are queued, never cancelled, so a newer push waits for the one already deploying.
