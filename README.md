# Branchstill

A personal Chrome extension for capturing a HighLevel workflow or a full website page. Choose the source tab and capture mode in the toolbar, then save as SVG, PNG, JPEG or PDF.

## Install

1. Download or clone this repository and open `chrome://extensions` in Chrome 125 or later.
2. Enable **Developer mode**, choose **Load unpacked**, and select the **Workflow Capture** folder.
3. Open a website or a demo workflow and click Branchstill. You can switch tabs during capture and reopen the toolbar to save the result.

Workflow SVG and PDF exports preserve vector text and lines. Website exports contain a page image at the displayed resolution. Lazy sections must be loaded before capture. Embedded widgets may appear blank.

## Permissions and data

Capture starts from a toolbar action on a selected tab. The offscreen document holds the latest capture in memory until you replace it, reload the extension, or close Chrome. The image retry button can request access to individual image hosts. Cross-origin image retries omit credentials and reject redirects. Use a demo account for reusable HighLevel tutorials.

## Build and check

The unpacked extension includes its local renderer bundles. To rebuild or run the synthetic Chrome test, use Node.js 22 or later in the `render-tools` directory.

```sh
npm ci
npm run build
npm audit
npx playwright-core install chromium
npm test
```

For an existing Chromium installation, set `BRANCHSTILL_CHROME` to the executable path. The test uses a temporary browser profile and a local fixture. Third-party notices are in the extension's `vendor` and `brand` folders.
