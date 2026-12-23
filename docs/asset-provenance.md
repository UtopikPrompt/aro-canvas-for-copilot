# Asset provenance

This inventory records the provenance and licensing facts for the repository's
binary image assets. Hashes and dimensions were recorded at the check on
2026-12-23 and are preserved unchanged; this update did not recompute them.

UtopikPrompt authored all repository assets identified in this inventory, and
the repository-level MIT License covers the repository's licensable content.
No generator, service, or third-party provenance was supplied for these assets,
so none is recorded here and this document makes no claim about such material.

## Authorship and prompt-generated assets

UtopikPrompt authored all repository assets identified in this inventory: the
23 image files listed below. This authorship was confirmed for this update. The
repository's own evidence of authorship is the copyright line in `LICENSE`
(`Copyright (c) 2026 UtopikPrompt`).

UtopikPrompt remains the author and rights owner of prompt-generated assets.
The repository does not map which files are prompt-generated, so this document
does not classify any file as prompt-generated. The sections below record
authorship for the assets in scope and do not make that classification.

## Repository license declaration

`LICENSE` declares the MIT License (`Copyright (c) 2026 UtopikPrompt`), and
`plugin.json` identifies the plugin license as `MIT`. The repository-level MIT
License covers the repository's licensable content, including the image assets
listed below. No separate asset-specific license, third-party attribution, or
permission record is present, and none is claimed.

## Artwork

| Assets | Verified provenance | Author / license |
| --- | --- | --- |
| `com.github.copilot/icon.png` and `com.github.copilot/extensions/aro-agent-monitor/icon.png` | The files are byte-identical (SHA-256 `ae11bfe1f6637f271f7401a702bd6685bd40d3aa9f26aeea7e1999288ca5aaa8`) and first appear in commit `366a8be` in the local repository history. | UtopikPrompt / MIT (repository-level) |
| `com.github.copilot/extensions/aro-agent-monitor/assets/office-background.png` | First appears in commit `4ea1178` and was updated in later repository commits. SHA-256 at the 2026-12-23 check: `594c26d192ea7317f36a633c8ae227f39a0beab9c6204b4fd75e1a10c384d9fa`. | UtopikPrompt / MIT (repository-level) |
| The six robot source sheets in `com.github.copilot/extensions/aro-agent-monitor/assets`, named in `scripts/robot-sprite-provenance.json` | They are the canonical inputs used by `scripts/sync-robot-sprites.mjs`. Dimensions and SHA-256 values are listed in the source-sheet table below and in that manifest. | UtopikPrompt / MIT (repository-level) |
| Other `robot-*.png` files under `com.github.copilot/extensions/aro-agent-monitor/assets` (12 files) | Derived reproducibly from the six source sheets by `scripts/sync-robot-sprites.mjs`. Frame selection, transforms, output SHA-256 values, and byte lengths are recorded in `scripts/robot-sprite-provenance.json`. | UtopikPrompt / MIT (repository-level), derived from the six source sheets |

Source-sheet records from `scripts/robot-sprite-provenance.json` (files are in
`com.github.copilot/extensions/aro-agent-monitor/assets`; all are RGBA):

| Source id | File | Dimensions (px) | SHA-256 |
| --- | --- | --- | --- |
| `idle` | `robot-idle-sprites.png` | 3072 × 3072 | `b7f870126dd0288dfea5c720dc6efb64002a08f893d1331e877de68e6d914e2a` |
| `task` | `robot-task-executing-sprites.png` | 3072 × 3072 | `0eae0680ea81e4b1201e54ffa6e8cf78c72d414ab03aa7325b2e04c176d557d6` |
| `north` | `robot-walking-north-sprites.png` | 6144 × 3072 | `061fdb00d7f1bf03f1ad40cc2a5bd2b7ec8c7de9106a0b98be0dcfa68401b65e` |
| `south` | `robot-walking-south-sprites.png` | 6144 × 3072 | `6333f38259e70b5aa7f515d241d9b354820ba1806db49770fa7a2da8212b7682` |
| `east` | `robot-walking-east-sprites.png` | 6144 × 3072 | `994fcda4cdcc57959a8b3171ea394c3394173fc9216022a4d8c2fc547a0f1b7b` |
| `west` | `robot-walking-west-sprites.png` | 6144 × 3072 | `4b6c077ab56143b0fad4bf5139f18482d288d98c3888c39fb8d00f43e61c60ac` |

The manifest's derived-output records (for example `robot-idle-sprites.png`,
`pngSha256` `b7f870126dd0288dfea5c720dc6efb64002a08f893d1331e877de68e6d914e2a`)
remain the authoritative record for output hashes and byte lengths.

No PNG textual metadata identifying an author, source, or license was found in
the listed files, and the asset source files contain no such comments.

## Documentation captures

`docs/media/aro-agent-monitor-capacity.png` and
`docs/media/aro-agent-monitor-capacity.gif` were first committed in repository
history and are described by `README.md` as captures of the local, synthetic UI
simulator. They are authored by UtopikPrompt, as stated above, and are covered
by the repository-level MIT License. Their checksums at the 2026-12-23 check
are:

- PNG: `cf4bf635730f4edd5dcbf36f5da7cefbdc0c7131cea29967f8e84ce35ab53288`
- GIF: `193882041b6a1d4e55c1432c5fa50b0981a226426de04f30043f9d9160d93b01`

No third-party source, attribution, or separate license grant is recorded for
these captures.

## Adding or replacing assets

Before adding or replacing an asset, record its author and its license basis in
this document. If an asset comes from a generator, service, or third party,
also record that source's URL, author, exact version, license text, and any
attribution or permission requirements. No such record exists for the current
assets. For locally generated transformations, also update
`scripts/robot-sprite-provenance.json` and run:

```shell
npm run sync:robot-sprites:check
```
