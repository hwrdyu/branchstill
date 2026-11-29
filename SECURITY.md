# Security review

Reviewed Branchstill 1.8.1 on November 29, 2026. The scope was the Chrome extension, its packaged JavaScript, the dependency lockfile, and the files prepared for GitHub.

## Changes verified

- The extension validates workflow dimensions and sanitizes the page-supplied drawing before adding elements to its offscreen renderer. The renderer has a local content security policy that restricts scripts, images, fonts, frames, and network connections.
- The optional image downloader accepts requests from the selected main document during its active website capture. It checks host permission, omits credentials, rejects redirects, and enforces the 16,000,000-byte limit while reading the response.

## Checks and limits

- The npm advisory check of the locked build and test dependencies returned zero known vulnerabilities.
- Gitleaks scanned the publication files for recognizable secrets. A file inventory check excluded captured websites, workflow exports, temporary profiles, and installed dependencies.
- Local Chromium tests covered markup filtering, workflow and website export, and reopening the toolbar after switching tabs. The four JavaScript bundles rebuilt from the repository matched the copies installed on disk.
- Optional image-host access persists for the host the user approves. Chrome manages that grant. Capture output may contain the visible information a user chooses to export.
- This was a source and release review. Windows Defender reported its antivirus engine disabled, so this review includes no Defender malware scan. Findings apply to this version and the advisories available at review time.
