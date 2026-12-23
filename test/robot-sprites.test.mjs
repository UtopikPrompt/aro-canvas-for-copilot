import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildRobotSpriteOutputs,
  decodePngRgba,
} from '../scripts/sync-robot-sprites.mjs';
import {
  CHARACTER_RENDER_SCALE,
  ROBOT_BODY_DESTINATION_HEIGHT,
  ROBOT_CELL_HEIGHT,
  ROBOT_CELL_WIDTH,
  ROBOT_FRAME_COUNT,
  ROBOT_FRAME_DESCRIPTORS,
  ROBOT_ROW_COUNT,
  ROBOT_SPRITE_ASSETS,
  robotBodySpriteBounds,
  robotFrameFor,
  robotSpriteBodyBoundsFor,
  spriteBodyDestinationFor,
  walkingDirectionForMovement,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';

const ROOTS = [
  '../com.github.copilot/extensions/aro-agent-monitor/assets/',
  '../.github/extensions/aro-agent-monitor/assets/',
];
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const manifest = JSON.parse(await readFile(
  new URL('../scripts/robot-sprite-provenance.json', import.meta.url),
  'utf8',
));

function rawCell(decoded, row, column) {
  const cell = Buffer.alloc(ROBOT_CELL_WIDTH * ROBOT_CELL_HEIGHT * 4);
  for (let y = 0; y < ROBOT_CELL_HEIGHT; y += 1) {
    const source = (
      (row * ROBOT_CELL_HEIGHT + y) * decoded.width
      + column * ROBOT_CELL_WIDTH
    ) * 4;
    decoded.pixels.copy(
      cell,
      y * ROBOT_CELL_WIDTH * 4,
      source,
      source + ROBOT_CELL_WIDTH * 4,
    );
  }
  return cell;
}

function alphaBounds(pixels, threshold = 16) {
  let left = ROBOT_CELL_WIDTH;
  let right = -1;
  let top = ROBOT_CELL_HEIGHT;
  let bottom = -1;
  for (let y = 0; y < ROBOT_CELL_HEIGHT; y += 1) {
    for (let x = 0; x < ROBOT_CELL_WIDTH; x += 1) {
      if (pixels[(y * ROBOT_CELL_WIDTH + x) * 4 + 3] < threshold) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return { left, right, top, bottom };
}

test('approved detailed references retain immutable provenance and 768x1024 geometry', async () => {
  assert.deepEqual(manifest.geometry, {
    cellWidth: ROBOT_CELL_WIDTH,
    cellHeight: ROBOT_CELL_HEIGHT,
    roleRows: ROBOT_ROW_COUNT,
  });
  assert.equal(manifest.sources.length, 6);
  for (const source of manifest.sources) {
    const bytes = await readFile(new URL(
      `../com.github.copilot/extensions/aro-agent-monitor/assets/${source.file}`,
      import.meta.url,
    ));
    assert.equal(sha256(bytes), source.sha256);
    const decoded = decodePngRgba(bytes);
    assert.deepEqual(
      [decoded.width, decoded.height],
      [source.columns * ROBOT_CELL_WIDTH, ROBOT_ROW_COUNT * ROBOT_CELL_HEIGHT],
    );
  }
});

test('production sheets exactly match generated RGBA pixels, hashes, mirrors, and borders', async () => {
  const expectedAssets = manifest.outputs.map(({ asset }) => asset);
  for (const root of ROOTS) {
    const robotAssets = (await readdir(fileURLToPath(new URL(root, import.meta.url))))
      .filter((asset) => asset.startsWith('robot-') && asset.endsWith('.png'))
      .sort();
    assert.deepEqual(robotAssets, [...expectedAssets].sort());
  }

  const generated = buildRobotSpriteOutputs(manifest);
  for (const specification of manifest.outputs) {
    const expected = generated.get(specification.asset);
    const decoded = decodePngRgba(expected);
    assert.equal(decoded.width, specification.columns * ROBOT_CELL_WIDTH);
    assert.equal(decoded.height, ROBOT_ROW_COUNT * ROBOT_CELL_HEIGHT);
    assert.equal(sha256(expected), specification.pngSha256);
    assert.equal(sha256(decoded.pixels), specification.rawRgbaSha256);
    for (const root of ROOTS) {
      const bytes = await readFile(new URL(`${root}${specification.asset}`, import.meta.url));
      assert.deepEqual(bytes, expected, `${root}${specification.asset}`);
    }
    for (let row = 0; row < ROBOT_ROW_COUNT; row += 1) {
      for (let column = 0; column < specification.columns; column += 1) {
        const bounds = alphaBounds(rawCell(decoded, row, column));
        assert.ok(bounds.left > 0, `${specification.asset} clips left`);
        assert.ok(bounds.right < ROBOT_CELL_WIDTH - 1, `${specification.asset} clips right`);
        assert.ok(bounds.top > 0, `${specification.asset} clips top`);
        assert.ok(bounds.bottom < ROBOT_CELL_HEIGHT - 1, `${specification.asset} clips bottom`);
        const horizontalCenter = (bounds.left + bounds.right) / 2;
        assert.ok(
          Math.abs(horizontalCenter - ROBOT_CELL_WIDTH / 2) <= ROBOT_CELL_WIDTH * 0.1,
          `${specification.asset} r${row + 1}c${column + 1} is not centered`,
        );
      }
    }
  }
});

test('every required action is a separate production PNG with the requested frame count', () => {
  const requirements = {
    idle: 4,
    'task-executing': 4,
    'walking-north': 8,
    'walking-south': 8,
    'walking-east': 8,
    'walking-west': 8,
    search: 6,
    'read-inspect': 6,
    'edit-implement': 6,
    'terminal-command': 6,
    'review-assess': 6,
    attention: 4,
    completed: 6,
    failed: 6,
    cancelled: 4,
    materialize: 8,
    dematerialize: 8,
    recover: 8,
  };
  assert.deepEqual(
    Object.fromEntries(manifest.outputs.map(({ asset, columns }) => [
      asset.slice('robot-'.length, -'-sprites.png'.length),
      columns,
    ])),
    requirements,
  );
});

test('per-frame role body metadata normalizes action and walking sheets at one foot anchor', async () => {
  const selectedAssets = [
    'robot-task-executing-sprites.png',
    'robot-search-sprites.png',
    'robot-read-inspect-sprites.png',
    'robot-walking-north-sprites.png',
    'robot-walking-east-sprites.png',
  ];
  const renderedHeights = [];
  const renderedWidths = [];
  for (const specification of ROBOT_SPRITE_ASSETS) {
    const output = manifest.outputs.find(({ asset }) => asset === specification.asset);
    const source = manifest.sources.find(({ id }) => id === output.source);
    assert.equal(specification.sourceAsset, source.file);
    assert.deepEqual(
      specification.sourceColumns,
      output.frames.map(({ column }) => column),
    );
  }

  for (const asset of selectedAssets) {
    const specification = ROBOT_SPRITE_ASSETS.find((entry) => entry.asset === asset);
    const decoded = decodePngRgba(await readFile(new URL(
      `../com.github.copilot/extensions/aro-agent-monitor/assets/${asset}`,
      import.meta.url,
    )));
    const actual = robotBodySpriteBounds(
      { data: decoded.pixels, width: decoded.width, height: decoded.height },
      specification.columns,
      ROBOT_ROW_COUNT,
    );
    const metadata = robotSpriteBodyBoundsFor(specification);
    assert.deepEqual(metadata, actual, `${asset} body metadata`);

    const role = 2;
    for (let column = 0; column < specification.columns; column += 1) {
      const body = metadata[role * specification.columns + column];
      const destination = spriteBodyDestinationFor(
        body,
        body,
        700,
        800,
        ROBOT_BODY_DESTINATION_HEIGHT,
        body.height,
        CHARACTER_RENDER_SCALE,
      );
      assert.ok(Math.abs(
        destination.body.height
        - ROBOT_BODY_DESTINATION_HEIGHT * CHARACTER_RENDER_SCALE
      ) < 1e-12);
      assert.equal(destination.body.top + destination.body.height, 800);
      assert.equal(destination.body.left + destination.body.width / 2, 700);
      assert.ok(Math.abs(
        destination.width / destination.height - body.width / body.height
      ) < 1e-12);
      renderedHeights.push(destination.body.height);
      renderedWidths.push(destination.body.width);
    }
  }

  assert.equal(new Set(renderedHeights.map((height) => height.toFixed(12))).size, 1);
  assert.ok(new Set(renderedWidths.map((width) => width.toFixed(6))).size > 1);
});

test('materialization lifecycle uses the approved idle raster with reversible alpha', async () => {
  const materialize = manifest.outputs.find(({ asset }) => asset === 'robot-materialize-sprites.png');
  const dematerialize = manifest.outputs.find(({ asset }) => asset === 'robot-dematerialize-sprites.png');
  const recover = manifest.outputs.find(({ asset }) => asset === 'robot-recover-sprites.png');
  assert.deepEqual(materialize.frames.map(({ alphaNumerator }) => alphaNumerator), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(dematerialize.frames.map(({ alphaNumerator }) => alphaNumerator), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.ok(recover.frames.every(({ column, source }) => column === 0 && source === undefined));
  const output = decodePngRgba((await buildRobotSpriteOutputs(manifest)).get(materialize.asset));
  assert.equal(alphaBounds(rawCell(output, 0, 0), 1).right > 0, true);
});

test('runtime maps aliases, directional movement, and stationary task actions', async () => {
  assert.equal(walkingDirectionForMovement({ x: 10, y: 10, target: { x: 10, y: 0 } }), 'NORTH');
  assert.equal(walkingDirectionForMovement({ x: 10, y: 10, target: { x: 10, y: 20 } }), 'SOUTH');
  assert.equal(walkingDirectionForMovement({ x: 10, y: 10, target: { x: 20, y: 10 } }), 'EAST');
  assert.equal(walkingDirectionForMovement({ x: 10, y: 10, target: { x: 0, y: 10 } }), 'WEST');
  assert.equal(robotFrameFor('running', true, 0, false, '', '', 0, { dx: 0, dy: -1 }), 8);
  assert.equal(robotFrameFor('running', true, 0, false, '', '', 0, { dx: 0, dy: 1 }), 16);
  assert.equal(robotFrameFor('running', true, 0, false, '', '', 0, { dx: 1, dy: 0 }), 24);
  assert.equal(robotFrameFor('running', true, 0, false, '', '', 0, { dx: -1, dy: 0 }), 32);
  assert.equal(robotFrameFor('running', false, 0, false, '', 'inspect', 0), 46);
  assert.equal(robotFrameFor('running', false, 0, false, '', 'implement', 0), 52);
  assert.equal(robotFrameFor('running', false, 0, false, '', 'command', 0), 58);
  assert.equal(robotFrameFor('running', false, 0, false, '', 'assess', 0), 64);
});

test('logical descriptors and server allowlist expose only the 18 detailed raster sheets', async () => {
  assert.equal(ROBOT_FRAME_COUNT, 114);
  assert.equal(ROBOT_FRAME_DESCRIPTORS.length, ROBOT_FRAME_COUNT);
  assert.equal(ROBOT_SPRITE_ASSETS.length, 18);
  assert.deepEqual(
    ROBOT_SPRITE_ASSETS.map(({ asset }) => asset),
    manifest.outputs.map(({ asset }) => asset),
  );
  for (const descriptor of ROBOT_FRAME_DESCRIPTORS) {
    assert.ok(descriptor.column >= 0 && descriptor.column < descriptor.columns);
  }
  const [monitor, mirror] = await Promise.all([
    readFile(new URL('../com.github.copilot/extensions/aro-agent-monitor/monitor.js', import.meta.url)),
    readFile(new URL('../.github/extensions/aro-agent-monitor/monitor.js', import.meta.url)),
  ]);
  assert.deepEqual(monitor, mirror);
  for (const { asset } of ROBOT_SPRITE_ASSETS) {
    assert.ok(monitor.includes(`['${asset}', '${asset}']`));
  }
  assert.doesNotMatch(monitor.toString(), /robot-(?:sprites|action-sprites|status-sprites|task-sprites|walking-sprites|lifecycle-sprites)\.png/);
});

test('canonical and mirror sprite rendering implementations stay synchronized', async () => {
  const [canonical, mirror] = await Promise.all([
    readFile(new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url)),
    readFile(new URL('../.github/extensions/aro-agent-monitor/assets/office.js', import.meta.url)),
  ]);
  assert.deepEqual(canonical, mirror);
  assert.equal(CHARACTER_RENDER_SCALE, 1.18);
});

test('sprite synchronization remains raster-only and reproducible', async () => {
  const [source, packageJson] = await Promise.all([
    readFile(new URL('../scripts/sync-robot-sprites.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
  ]);
  assert.doesNotMatch(
    source,
    /<svg|xmlns|data:image|\.svg\b|OffscreenCanvas|beginPath|Path2D|moveTo|lineTo/i,
  );
  assert.match(packageJson, /sync:robot-sprites:check/);
  execFileSync('node', ['scripts/sync-robot-sprites.mjs', '--check'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'pipe',
  });
});
