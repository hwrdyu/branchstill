<h1 align="center"><img src="docs/images/branchstill-cover.png" width="100%" alt="Branchstill — HighLevel workflow and website capture for Chrome"></h1>

<p align="center"><a href="#install">Install</a> &nbsp;·&nbsp; <a href="#capture-guide">Capture guide</a> &nbsp;·&nbsp; <a href="docs/examples/welcome-sequence.svg">Example SVG</a> &nbsp;·&nbsp; <a href="CONTRIBUTING.md">Contribute</a> &nbsp;·&nbsp; <a href="SECURITY.md">Security review</a></p>

Branchstill turns a HighLevel workflow into a diagram you can zoom into, and a website into a full-page image you can save. Start a capture from the Chrome toolbar, switch tabs while it finishes, and reopen Branchstill to preview the result.

## Install

**Chrome 125 or later.** The repository includes the built extension, so you can load it directly.

1. Choose **Code → Download ZIP** on this repository and extract it, or clone the repository.
2. Open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
3. Select the **Workflow Capture** folder inside the extracted repository. It contains `manifest.json`.
4. Pin **Branchstill** from Chrome’s Extensions menu to keep the capture button in the toolbar.

To update an existing installation, replace the files in the folder Chrome loaded, then click **Reload** on the Branchstill card.

## Capture guide

| What you want to save | What to do | Which format to choose |
| --- | --- | --- |
| A HighLevel workflow | Open a demo workflow in Builder, expand the branches you need, and click **Capture workflow only**. Check the card and connector counts in the preview. | **SVG** for zooming in on cards and connectors. **PDF** for a document with vector lines and selectable labels. |
| A website from header to footer | Load any sections that appear as you scroll. Choose **Website page**, pick a resolution, and click **Capture full page**. | **PNG** for sharp text or **JPEG** for a smaller file. Website PDF and SVG exports embed the page image at the displayed resolution. |

Keep the source page open until capture finishes. If the builder has only drawn part of a workflow, **Fit workflow and capture** fits the canvas so Branchstill can check the remaining branches. Very long website captures may use a lower resolution to include the footer.

The cover shows a form submission branching into a welcome email and a follow-up task. Zoom in on the actual three-card export. [View the example SVG](docs/examples/welcome-sequence.svg)

## Privacy and permissions

Branchstill renders locally. Open **History** to revisit or export previous captures after restarting Chrome. Branchstill keeps up to 20 completed captures or 256 MiB in this Chrome profile and removes the oldest first. You can delete one entry or clear the list. Incognito captures stay out of history. Website capture may request assets from the sites that host them. If an image is missing, **Allow blocked image sites and retry** asks for access to the affected hosts. Embedded players and widgets may still appear blank. [Read the security review](SECURITY.md)

## Development

The unpacked extension lives in [Workflow Capture](Workflow%20Capture/). Renderer build scripts, the dependency lockfile, and the Chrome smoke test live in [render-tools](render-tools/).

For build commands, test instructions, and guidance on reporting a capture problem, see [Contributing](CONTRIBUTING.md). Bundled libraries and the brand font have their own notices. [Library notices](Workflow%20Capture/vendor/THIRD-PARTY-NOTICES.txt) · [Font license](Workflow%20Capture/brand/FONT-LICENSE.txt)
