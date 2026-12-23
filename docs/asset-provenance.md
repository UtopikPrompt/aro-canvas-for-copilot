# Asset provenance

This inventory records only provenance and licensing facts evidenced by the
repository. It was checked on 2026-12-23. `UNKNOWN` means the repository does
not establish the requested origin or license; it is not a claim that the asset
is unlicensed.

## Prompt-generated assets

The repository owner/user confirms that they authored the prompts for
prompt-generated assets. The prompt history is UNKNOWN; the generator or
service, including its applicable terms, is UNKNOWN; and whether prompts or
outputs incorporated third-party or reference material is UNKNOWN unless
separately evidenced.

This authorship attestation is not a claim that any prompt, output, or asset is
free from third-party or reference material. No copyright, ownership, license,
permission, or clearance is claimed beyond the repository owner/user's
confirmed prompt authorship, and the repository license does not expand that
claim.

## Repository license declaration

`LICENSE` declares the MIT License, and `plugin.json` identifies the plugin
license as `MIT`. No separate binary-asset license, third-party attribution, or
permission record is present. The repository-level declaration therefore must
not be treated as proof that every binary has an independently verified
external origin or clearance.

## Artwork

| Assets | Verified provenance | Original source / license |
| --- | --- | --- |
| `com.github.copilot/icon.png` and `com.github.copilot/extensions/aro-agent-monitor/icon.png` | The files are byte-identical (SHA-256 `ae11bfe1f6637f271f7401a702bd6685bd40d3aa9f26aeea7e1999288ca5aaa8`) and first appear in commit `366a8be` in the local repository history. | `UNKNOWN` / `UNKNOWN` beyond the repository-level MIT declaration |
| `com.github.copilot/extensions/aro-agent-monitor/assets/office-background.png` | First appears in commit `4ea1178` and was updated in later repository commits. SHA-256 at this check: `594c26d192ea7317f36a633c8ae227f39a0beab9c6204b4fd75e1a10c384d9fa`. | `UNKNOWN` / `UNKNOWN` beyond the repository-level MIT declaration |
| The six robot source sheets named in `scripts/robot-sprite-provenance.json` | They are the canonical inputs used by `scripts/sync-robot-sprites.mjs`; their dimensions, hashes, and repository paths are recorded in that manifest. | `UNKNOWN` / `UNKNOWN` beyond the repository-level MIT declaration |
| Other `robot-*.png` files under `com.github.copilot/extensions/aro-agent-monitor/assets` | Derived reproducibly from the six source sheets by `scripts/sync-robot-sprites.mjs`. Frame selection, transforms, output hashes, and sizes are recorded in `scripts/robot-sprite-provenance.json`. This establishes internal derivation and integrity, not the source sheets' external origin. | The six sheets above / no asset-specific license evidence |

No PNG textual metadata identifying an author, source, or license was found in
the listed files, and the asset source files contain no such comments.

## Documentation captures

`docs/media/aro-agent-monitor-capacity.png` and
`docs/media/aro-agent-monitor-capacity.gif` were first committed in repository
history and are described by `README.md` as captures of the local, synthetic UI
simulator. Their checksums at this check are:

- PNG: `cf4bf635730f4edd5dcbf36f5da7cefbdc0c7131cea29967f8e84ce35ab53288`
- GIF: `193882041b6a1d4e55c1432c5fa50b0981a226426de04f30043f9d9160d93b01`

The repository does not contain a separate attribution or asset-specific
license grant for these captures. Their source outside the stated local
simulator workflow and their independent license are therefore `UNKNOWN`.

## Adding or replacing assets

Record external source URLs, authors, exact versions, license texts, and the
applicable permission or attribution requirements before replacing `UNKNOWN`.
For locally generated transformations, also update
`scripts/robot-sprite-provenance.json` and run:

```shell
npm run sync:robot-sprites:check
```
