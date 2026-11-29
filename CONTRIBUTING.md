# Contributing to Branchstill

## Report a capture problem

Open a GitHub issue and choose **Capture problem**. Include the Branchstill and Chrome versions, capture mode, resolution, output format, and what you expected to see. For a shifted layout, a cropped footer, or a missing branch, identify one element that makes the difference easy to spot.

Use a public test page or a synthetic demo workflow. Remove contact details, client identifiers, private tab URLs, access tokens, and account data from screenshots and exported files before sharing them.

## Build and test

Use Node.js 22 or later. From the repository root, run the following commands.

```sh
cd render-tools
npm ci
npm run build
npm audit
npx playwright-core install chromium
npm test
```

The smoke test opens a temporary Chromium profile, loads the extension, and exports a local test page in four formats. It checks the footer, the original scroll position, and the markup filter. To use an existing Chromium executable, set `BRANCHSTILL_CHROME` to its full path before running the test.

## Submit a change

- Edit toolbar and capture behavior in `Workflow Capture/`. Edit renderer entry points in `render-tools/` and rebuild the bundled files when those inputs change.
- In your pull request, describe the capture case, the change in behavior, and what you tested. For visual changes, include a before-and-after comparison made with demo data.
- Keep generated test captures and browser profiles out of the commit.

[Back to the project](README.md)
