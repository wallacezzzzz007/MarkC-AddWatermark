# MarkC

MarkC is a macOS desktop app for batch watermarking and creating photo collages.
Use the mode selector beside the app name to switch between **Watermark** and
**Collage**.

## Features

- **Watermark** — Add multiple text layers, preview their placement, and batch
  export with configurable file naming and description metadata.
- **Collage** — Import images or folders, drag images to reorder them, and
  preview a single composition. Set the number of rows, horizontal and vertical
  gaps, and a canvas color and size. Use percentage margins or a centered
  fixed-ratio layout area. Photos display in full by default, with an optional
  crop-to-fill mode. Export a single JPG or PNG.
- **Templates** — Save, rename, set a default, and delete templates. Watermark
  and collage each have their own template library.

Both modes accept JPG and PNG images.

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
