# Releasing Panely

Panely uses sparse milestone releases and strict `vMAJOR.MINOR.PATCH` tags. `v1.0.0` remains reserved for an explicit production-ready decision.

## Prepare the release

1. Choose the next version from Panely's own tag and changelog history.
2. Keep a fresh `## [Unreleased]` section at the top of `CHANGELOG.md` and add exactly one `## [vX.Y.Z] - YYYY-MM-DD - Title` section with the public release notes.
3. Open a pull request and confirm the required CI check passes.
4. Merge the release commit into `main`.

## Tag and publish

From a current, clean `main` checkout:

```sh
git pull --ff-only origin main
git tag -a vX.Y.Z -m "Panely vX.Y.Z"
git push origin vX.Y.Z
```

The release workflow verifies the full repository, requires an annotated SemVer tag reachable from `origin/main`, and requires exactly one non-empty matching changelog section. It then creates the GitHub Release from that section. Rerunning the workflow for the same tag safely updates the existing release instead of failing or creating a duplicate.

The workflow intentionally has no generated-notes fallback. Fix changelog or tag policy failures on `main`; never move a published release tag to bypass a failed release.
