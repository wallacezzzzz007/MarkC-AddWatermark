# MarkC

MarkC is a macOS desktop app for batch watermarking and creating photo collages.
Use the mode selector beside the app name to switch between **Watermark** and
**Collage**.

## Features

- **Watermark** — Add multiple text layers, adjust their font, thickness,
  opacity, rotation and position, and choose fixed pixel or relative percentage
  sizing. Preview the exported watermark and batch export with configurable
  file naming and description metadata. Optionally expand the canvas with a
  custom-color border and target aspect ratio while keeping the original image
  dimensions and watermark placement.
- **Collage** — Import images or folders, drag photos to reorder, and preview a
  composition. Set the row count, horizontal and vertical gaps, canvas size
  and background, and a centered fixed-ratio area or percentage margins.
  In Auto / Show Entire Image mode, photos keep their aspect ratios and gaps
  are measured between image edges. Crop to Fill is also available.
  Export a single JPG or PNG.
- **Templates** — Save, rename, set a default, and delete templates. Each mode
  has its own template library. Existing watermark templates retain fixed
  sizing and have borders disabled by default.

Both modes accept JPG and PNG images.

## What's new in v1.2.1

- Added watermark borders, relative sizing, and a larger mode selector.
- Improved watermark thickness, preview accuracy, and collage drag sorting
  and spacing.
- Moved watermark export off the UI thread and added live progress and
  cancellation. Optimized watermark rendering, canvas expansion, and
  lossless PNG encoding.

## Install

Download the MarkC DMG for your Mac from Releases. Open it and drag MarkC into
Applications. Choose `x64` for Intel or `aarch64` for Apple Silicon (M series).

## Update MarkC

Quit MarkC, download the newer DMG for your Mac, and replace MarkC in
Applications. Saved Watermark and Collage templates, including their default
selections, are stored locally and carry over when updating on the same Mac
under the same user account.

## Build macOS installers

On a Mac with Node.js, pnpm, Rust via rustup, and Xcode Command Line Tools, run
`pnpm install` from the project root. Choose a build target based on the Mac
that will run the app.

| Installer | Build target |
| --- | --- |
| Intel Mac | `x86_64-apple-darwin` |
| Apple Silicon (M series) | `aarch64-apple-darwin` |

### Intel DMG

```bash
rustup target add x86_64-apple-darwin
pnpm tauri build --target x86_64-apple-darwin --bundles dmg
```

Output: `src-tauri/target/x86_64-apple-darwin/release/bundle/dmg/`.

### Apple Silicon DMG

```bash
rustup target add aarch64-apple-darwin
pnpm tauri build --target aarch64-apple-darwin --bundles dmg
```

Output: `src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/`.

An Intel Mac can cross-compile the Apple Silicon build. Test native launch and
export on an Apple Silicon Mac before distributing it.
[Tauri macOS build documentation](https://v2.tauri.app/distribute/app-store/)

## Development

```bash
pnpm install
pnpm tauri dev
```

Run `pnpm build` for frontend checks and
`cargo test --manifest-path src-tauri/Cargo.toml` for Rust tests.

## License

[MIT](LICENSE)
