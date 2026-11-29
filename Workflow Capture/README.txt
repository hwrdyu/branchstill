Branchstill 1.9.0 — Workflow and website capture

Open a demo workflow in Builder and expand the branches you want. Click the
Branchstill toolbar icon and choose Capture workflow only. Chrome may ask once
for access to the LeadConnector workflow builder inside your selected tab.
The extension reads the graph when you click capture. The capture runs locally in the background. Keep the source page open until
capture finishes. You can click away or switch tabs. Reopen Branchstill from
any tab in the same Chrome profile to preview and save the latest capture.
Click Capture again to start another capture. Open History to revisit and export
previous captures in all four formats, even after restarting Chrome. History
stores up to 20 completed captures or 256 MiB locally, removing the oldest
first. Delete individual entries or use Clear all. Incognito captures are
excluded. Captures made before version 1.9 are not imported.

Branchstill checks the cards and connectors against the builder's full graph
when it is available. It can temporarily draw offscreen cards at their real
positions while preserving your zoom and pan. If the full graph cannot be
confirmed, the panel offers Fit workflow and capture. This uses the builder's
Fit to Screen control and leaves the canvas fitted. A partial diagram fails
the completeness check. The preview shows the card and connector counts.

SVG stays sharp as you zoom. PDF keeps vector lines and selectable labels.
PNG and JPEG use the selected 1x, 2x or 4x resolution. Choose the format and
click Save. Each format is prepared on demand from the same snapshot.
Bitmap icons retain their original detail. System font availability and the
format's drawing support can affect the appearance of labels and effects.
PNG supports 180 megapixels and 120,000 pixels per side. JPEG supports
80 megapixels and 32,767 pixels per side. Choose a lower resolution if needed.

Website page capture
Open a website, click Branchstill, select Website page and choose the resolution.
Click Capture full page. Reopen the panel at any time to preview and save. Website mode
renders the loaded main document locally without scrolling the source tab.
Load any on-demand sections first. Embedded frames and objects may appear blank. When external images fail,
click Allow blocked image sites and retry to grant Chrome access to those
specific image hosts and capture the original page again.
Image-based PNG, JPEG, PDF and SVG use the selected resolution. Site images
retain their original detail. Page capture supports up to 80 megapixels and
32,767 pixels per side. Oversized pages automatically use a lower resolution
to include the whole document. The result shows the exported pixel dimensions.

Installation
Extract the ZIP and open chrome://extensions. Enable Developer mode, choose
Load unpacked, and select the folder containing manifest.json. For an existing
unpacked installation, update that folder and click Reload on its extension card.
