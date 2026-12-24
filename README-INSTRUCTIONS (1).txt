# Word Smart — GitHub Pages deployment files

Copy these files into the root of your existing `Word-Smart` repository, preserving the folders:

- `vite.config.js` → repository root
- `.github/workflows/deploy.yml` → `.github/workflows/deploy.yml`

Then in GitHub:
1. Open the repository → Settings → Pages.
2. Under “Build and deployment”, set Source to **GitHub Actions**.
3. Commit/push the files to the `main` branch.
4. Open the Actions tab and wait for “Deploy Word Smart to GitHub Pages” to succeed.

Expected site URL:
https://jahinsadmanalvee.github.io/Word-Smart/

Note: this assumes the repository is named `Word-Smart`, the default branch is `main`, and `package-lock.json` exists. If there is no `package-lock.json`, change `npm ci` in deploy.yml to `npm install`.

GitHub Pages hosts the frontend only. Supabase must remain configured separately, and any auth redirect/site URL settings may need the GitHub Pages URL added in Supabase.
