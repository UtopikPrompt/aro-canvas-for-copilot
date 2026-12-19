const exactSemverPattern =
  /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

function compareNumericIdentifiers(left, right) {
  if (left.length !== right.length) return left.length > right.length ? 1 : -1;
  if (left === right) return 0;
  return left > right ? 1 : -1;
}

export function parseSemver(value) {
  const match = typeof value === "string" ? exactSemverPattern.exec(value) : null;
  if (!match) throw new Error(`Invalid exact SemVer: ${value ?? "(missing)"}`);

  const prerelease = match[4]?.split(".") ?? null;
  if (
    prerelease?.some(
      (identifier) => /^[0-9]+$/.test(identifier) && identifier.length > 1 && identifier[0] === "0",
    )
  ) {
    throw new Error(`Invalid exact SemVer: numeric prerelease identifiers cannot have leading zeroes: ${value}`);
  }

  return {
    value,
    core: match.slice(1, 4),
    prerelease,
    build: match[5]?.split(".") ?? null,
  };
}

export function isExactSemver(value) {
  try {
    parseSemver(value);
    return true;
  } catch {
    return false;
  }
}

export function compareSemver(left, right) {
  const parsedLeft = typeof left === "string" ? parseSemver(left) : left;
  const parsedRight = typeof right === "string" ? parseSemver(right) : right;

  for (let index = 0; index < 3; index += 1) {
    const comparison = compareNumericIdentifiers(parsedLeft.core[index], parsedRight.core[index]);
    if (comparison !== 0) return comparison;
  }
  if (!parsedLeft.prerelease && !parsedRight.prerelease) return 0;
  if (!parsedLeft.prerelease) return 1;
  if (!parsedRight.prerelease) return -1;

  for (
    let index = 0;
    index < Math.max(parsedLeft.prerelease.length, parsedRight.prerelease.length);
    index += 1
  ) {
    const a = parsedLeft.prerelease[index];
    const b = parsedRight.prerelease[index];
    if (a === b) continue;
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    const aNumeric = /^[0-9]+$/.test(a);
    const bNumeric = /^[0-9]+$/.test(b);
    if (aNumeric && bNumeric) return compareNumericIdentifiers(a, b);
    if (aNumeric) return -1;
    if (bNumeric) return 1;
    return a > b ? 1 : -1;
  }
  return 0;
}

export function patchBump(value) {
  const parsed = parseSemver(value);
  if (parsed.prerelease || parsed.build) {
    throw new Error(`Cannot patch-bump non-plain SemVer version: ${value}`);
  }
  return `${parsed.core[0]}.${parsed.core[1]}.${BigInt(parsed.core[2]) + 1n}`;
}
