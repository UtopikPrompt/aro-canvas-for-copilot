import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import {
  compareSemver,
  isExactSemver,
  parseSemver,
  patchBump,
} from "../scripts/semver.mjs";

test("strict SemVer parser rejects leading-zero numeric prereleases", () => {
  assert.equal(isExactSemver("1.0.0-0"), true);
  assert.equal(isExactSemver("1.0.0-01"), false);
  assert.throws(
    () => parseSemver("1.0.0-alpha.01"),
    /numeric prerelease identifiers cannot have leading zeroes/,
  );
});

test("SemVer ordering remains exact for arbitrarily large numeric identifiers", () => {
  const smaller = "999999999999999999999999.0.0-99999999999999999999999999999998";
  const larger = "999999999999999999999999.0.0-99999999999999999999999999999999";
  assert.equal(compareSemver(larger, smaller), 1);
  assert.equal(compareSemver(smaller, larger), -1);
  assert.equal(
    compareSemver(
      "100000000000000000000000000000000000000.0.0",
      "99999999999999999999999999999999999999.999999999999999999.999999999999999999",
    ),
    1,
  );
  assert.equal(
    patchBump("1.2.99999999999999999999999999999999999999"),
    "1.2.100000000000000000000000000000000000000",
  );
});

test("release workflow publishes the branch and tag in one atomic push", async () => {
  const workflow = await readFile(
    new URL("../.github/workflows/release.yml", import.meta.url),
    "utf8",
  );
  const pushes = workflow.match(/^[ \t]+git push\b.*$/gm) ?? [];
  assert.equal(pushes.length, 1, "release workflow must contain exactly one git push");
  assert.match(
    pushes[0],
    /^ +git push --atomic origin \\\s*$/m,
  );
  assert.match(
    workflow,
    /git push --atomic origin \\\s*"HEAD:refs\/heads\/\$RELEASE_BRANCH" \\\s*"refs\/tags\/v\$RELEASE_VERSION:refs\/tags\/v\$RELEASE_VERSION"/,
  );
});

test("plugin and canvas advertise discoverable icons", async () => {
  const plugin = JSON.parse(
    await readFile(new URL("../plugin.json", import.meta.url), "utf8"),
  );
  const declaration = JSON.parse(
    await readFile(
      new URL(
        "../com.github.copilot/extensions/aro-agent-monitor/extension.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );

  assert.equal(
    plugin.extensions?.["com.github.copilot"]?.icon,
    "./com.github.copilot/icon.png",
  );
  assert.equal(declaration.canvases?.[0]?.icon, "./icon.png");
  assert.ok((await stat(new URL("../com.github.copilot/icon.png", import.meta.url))).size > 0);
  assert.ok(
    (
      await stat(
        new URL(
          "../com.github.copilot/extensions/aro-agent-monitor/icon.png",
          import.meta.url,
        ),
      )
    ).size > 0,
  );
});
