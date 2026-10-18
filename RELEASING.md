# Releasing Panely

Panely uses sparse milestone releases and strict `vMAJOR.MINOR.PATCH` tags. `v1.0.0` remains reserved for an explicit production-ready decision.

## Prepare the release

1. Choose the next version from Panely's own tag and changelog history.
2. Update the private package metadata to the same version; `package.json`, `package-lock.json`, the changelog heading, tag, and release title must agree.
3. Keep a fresh `## [Unreleased]` section at the top of `CHANGELOG.md` and add exactly one `## [vX.Y.Z] - YYYY-MM-DD - Title` section with the public release notes.
4. Run `node --test scripts/*.test.mjs`, `npm run verify`, and `git diff --check`.
5. Open a pull request and confirm the protected branch's required `Verify` check passes.
6. Merge the release commit into `main`, then confirm the merge commit is green before tagging.

## Tag and publish

From a current, clean `main` checkout:

```sh
git pull --ff-only origin main
git tag -a vX.Y.Z -m "Panely vX.Y.Z"
git push origin vX.Y.Z
```

The release workflow verifies the full repository, requires an annotated SemVer tag reachable from `origin/main`, and requires exactly one non-empty matching changelog section. It then creates the GitHub Release from that section. Rerunning the workflow for the same tag safely updates the existing release instead of failing or creating a duplicate.

Verify the result:

```sh
gh run list --workflow release.yml --limit 3
git cat-file -t refs/tags/vX.Y.Z   # must print: tag
gh release view vX.Y.Z --json tagName,name,isDraft,isPrerelease,url
```

If the tag-triggered workflow fails for an infrastructure reason, rerun the existing tag through **Actions → Release → Run workflow**. The manual input must name an existing annotated tag; it does not create or move tags. A rerun replaces the release title and notes with the canonical changelog content and verifies them afterward, so the operation is idempotent.

The workflow intentionally has no generated-notes fallback. Fix changelog or tag policy failures before tagging; never move a published release tag to bypass a failed release. If a tag points at already-published bad content, ship a new patch version.
