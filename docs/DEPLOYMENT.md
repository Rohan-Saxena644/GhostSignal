# Deploy GhostSignal

GhostSignal serves static files. Build with Node.js 24 and npm. The site uses relative paths so the same output works at a domain root or at a GitHub Pages repository subpath.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run test:protocol-native
npm run test:product-native
npm run build
```

The deployable folder is `dist/`. Serve its contents from an HTTPS origin. Keep `index.html`, `sw.js`, `mic-capture.js`, assets and the manifest at their generated paths. Serve JavaScript with a JavaScript content type. Keep `index.html` and `sw.js` revalidatable so open tabs can discover releases. The app has no server, runtime credentials, environment variables or account requirement.

## GitHub Pages release

The [Pages workflow](../.github/workflows/pages.yml) verifies the source, builds the static site, and uploads only `dist/`. Its deploy job runs for the repository's default branch. Have a repository administrator enable **Settings → Pages → Build and deployment → Source → GitHub Actions**. Push the complete release source including the lockfile and root `.kiro` directory. In **Actions → Deploy GhostSignal to GitHub Pages**, run the workflow on the default branch and open the HTTPS URL shown by the deployment job. [GitHub Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Package for another HTTPS host

Run the production build first. Then run the commands below from the repository root.

```sh
mkdir -p release
(cd dist && zip -q -r -FS ../release/ghostsignal-static.zip .)
unzip -t release/ghostsignal-static.zip
```

The archive places `index.html` and `sw.js` at its root. The `-FS` option synchronizes the archive with `dist/` so assets removed by a rebuild are dropped from the ZIP. Extract it directly into the host's static web root.

## Verify the release URL

1. Open the URL in a signed-out browser with a fresh profile. Check the app opens without an account or a browser certificate warning.
2. Wait for **The Dead Zone** to show a complete cache. Reload normally with networking disabled and run a software loopback.
3. Export and import a handover WAV. Confirm EchoVault keeps its receipt through a reload.
4. Run the [physical trials](CHANNEL_TRIALS.md) on the actual deployment and record observed DATA delivery and ACK outcomes separately.
5. Close all app tabs before checking a later worker update. The new worker waits for the previous version's tabs to close.

The release is locally reproducible. Record the live deployment URL, revision, browser and observed results in [project status](PROJECT_STATUS.md) once the public endpoint is available.
