import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { decodePngRgba } from '../scripts/sync-robot-sprites.mjs';

import {
  advanceAgentMovement,
  connectorPulseProgress,
  createAgentMovementState,
  horizontalWalkBlendForDistance,
  robotFrameFor,
  ROBOT_WALKING_STRIDE_PX,
  robotSpriteBodyBoundsFor,
  spriteBodyDestinationFor,
  walkingFrameIndexForDistance,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';

test('connector pulse completes a smooth 1200ms cosine loop', () => {
  assert.equal(connectorPulseProgress(0), 0);
  assert.ok(Math.abs(connectorPulseProgress(300) - 0.5) < 1e-12);
  assert.equal(connectorPulseProgress(600), 1);
  assert.ok(Math.abs(connectorPulseProgress(900) - 0.5) < 1e-12);
  assert.ok(Math.abs(connectorPulseProgress(1200)) < 1e-12);
  assert.ok(
    Math.abs(connectorPulseProgress(1200 - 1) - connectorPulseProgress(1)) < 0.001,
  );
});

test('desktop preview clearance and mobile behavior remain delivered', async () => {
  const styles = await readFile(
    new URL(
      '../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css',
      import.meta.url,
    ),
    'utf8',
  );

  assert.match(
    styles,
    /@media \(min-width: 32\.0625rem\)[\s\S]*body:has\(> #aro-preview-controls\) \.agent-list\s*\{\s*margin-bottom: 6rem;\s*\}/,
  );
  const clearanceMatch = styles.match(
    /body:has\(> #aro-preview-controls\) \.agent-list\s*\{\s*margin-bottom:\s*([.\d]+)rem;\s*\}/,
  );
  assert.ok(clearanceMatch, 'desktop preview clearance should use rem units');
  assert.equal(Number(clearanceMatch[1]) * 16, 96);

  const mobileMatch = styles.match(
    /@media \(max-width: 32rem\)\s*\{([\s\S]*?)\}\s*@media \(min-width:/,
  );
  assert.ok(mobileMatch, 'mobile media rule should exist');
  assert.doesNotMatch(
    mobileMatch[1],
    /aro-preview-controls|margin-bottom/,
    'mobile layout should not override preview clearance',
  );
});

test('walking frame selection follows cumulative distance modulo stride', () => {
  assert.equal(ROBOT_WALKING_STRIDE_PX, 80);
  assert.equal(walkingFrameIndexForDistance(0), 0);
  assert.equal(walkingFrameIndexForDistance(10), 1);
  assert.equal(walkingFrameIndexForDistance(79), 7);
  assert.equal(walkingFrameIndexForDistance(80), 0);
  assert.equal(walkingFrameIndexForDistance(170), 1);
});

test('horizontal walk blend transitions continuously between adjacent poses', () => {
  assert.deepEqual(horizontalWalkBlendForDistance(0), { index: 0, blend: 0 });
  assert.deepEqual(horizontalWalkBlendForDistance(5), { index: 0, blend: 0.5 });
  assert.deepEqual(horizontalWalkBlendForDistance(10), { index: 1, blend: 0 });
  assert.deepEqual(horizontalWalkBlendForDistance(75), { index: 7, blend: 0.5 });
  assert.deepEqual(horizontalWalkBlendForDistance(80), { index: 0, blend: 0 });
});

test('ordinary walking renderer uses one selected frame and one shadow pass', async () => {
  const source = await readFile(
    new URL(
      '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js',
      import.meta.url,
    ),
    'utf8',
  );
  const methodStart = source.indexOf('  #drawRobotSprite(\n');
  const methodEnd = source.indexOf('\n  #', methodStart + 1);
  assert.notEqual(methodStart, -1, 'robot renderer should be present');
  assert.notEqual(methodEnd, -1, 'robot renderer should have a following method');
  const renderer = source.slice(methodStart, methodEnd);

  assert.match(renderer, /\bdrawFrame\(frame\);/);
  assert.equal((renderer.match(/\bcontext\.drawImage\(/g) || []).length, 1);
  assert.equal((renderer.match(/\bcontext\.shadowColor\s*=/g) || []).length, 1);
  assert.doesNotMatch(renderer, /horizontalWalkBlendForDistance|nextFrame/);
});

test('stopped and frozen movement hold gait distance', () => {
  const home = { x: 100, y: 100 };
  const movement = createAgentMovementState({}, home, { x: 0, y: 0 }, 0);
  movement.phase = 'dispatch-outbound';
  movement.target = Object.freeze({ x: 100, y: 100, phase: 'dispatch-outbound' });

  advanceAgentMovement(movement, 100, 100);
  assert.ok(movement.traveledDistance > 0);
  const stoppedDistance = movement.traveledDistance;
  movement.phase = 'frozen';
  advanceAgentMovement(movement, 1000, 100);
  assert.equal(movement.traveledDistance, stoppedDistance);
  assert.equal(movement.gaitMoving, false);

  movement.phase = 'idle';
  advanceAgentMovement(movement, 2000, 100);
  assert.equal(movement.traveledDistance, stoppedDistance);
});

// The workspace mirror is git-ignored, so it is only covered where installed.
const gaitTargets = [
  ['canonical', '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js'],
  ['mirror', '../.github/extensions/aro-agent-monitor/assets/office.js'],
].map(([name, path]) => [name, new URL(path, import.meta.url)]);

for (const [name, url] of gaitTargets) {
  const skip = existsSync(url) ? false : 'workspace mirror is not installed';
  const home = { x: 100, y: 100 };
  const parent = { x: 700, y: 500, agent: { agentId: 'p', status: 'running' } };
  const child = { agentId: 'c', parentAgentId: 'p', status: 'running' };

  test(`${name}: heading follows the movement vector with stored fallback`, { skip }, async () => {
    const office = await import(url.href);
    for (const [x, y, expected] of [
      [200, 100, 'EAST'], [0, 100, 'WEST'], [100, 0, 'NORTH'], [100, 200, 'SOUTH'],
      [200, 200, 'EAST'], [0, 0, 'WEST'], [200, 0, 'EAST'], [0, 200, 'WEST'],
      [150, 200, 'SOUTH'], [200, 50, 'EAST'],
    ]) {
      const movement = office.createAgentMovementState({}, { x, y }, home);
      movement.phase = 'tool-outbound';
      assert.equal(office.walkingDirectionForMovement(movement), expected);
      office.advanceAgentMovement(movement, 10_000, 10_000);
      assert.deepEqual([movement.x, movement.y], [x, y]);
      assert.equal(office.walkingDirectionForMovement(movement), expected);
    }
  });

  test(`${name}: gait survives pause, stop, retargets and queued legs`, { skip }, async () => {
    const office = await import(url.href);
    const follow = (state, agent = child) => office.transitionAgentMovement(
      state, agent, home, 0, { parent },
    );
    const movement = follow(null);
    office.advanceAgentMovement(movement, 100, 100);
    const distance = movement.traveledDistance;
    assert.ok(distance > 0);

    for (const status of ['idle', 'cancelled']) {
      follow(movement, { ...child, status });
      office.advanceAgentMovement(movement, 1000, 500);
      assert.equal(movement.traveledDistance, distance, status);
      follow(movement);
      assert.equal(movement.traveledDistance, distance, `resume after ${status}`);
    }

    office.advanceAgentMovement(movement, 60_000, 60_000);
    const arrived = movement.traveledDistance;
    assert.ok(arrived > distance);
    follow(movement);
    assert.equal(movement.traveledDistance, arrived, 'same parent retarget');

    office.transitionAgentMovement(
      movement, { agentId: 'c', stage: 'dispatch', status: 'running' }, home, 0,
      { dispatchTarget: { x: 300, y: 100 } },
    );
    assert.equal(movement.traveledDistance, 0, 'new route');
    let previous = 0;
    for (let now = 0; movement.phase !== 'domain' && now < 120_000; now += 1000) {
      office.advanceAgentMovement(movement, now, 1000);
      assert.ok(movement.traveledDistance >= previous, movement.phase);
      previous = movement.traveledDistance;
    }
    assert.equal(movement.phase, 'domain');
    assert.ok(previous > 0);
  });

}

test('west walking asset columns reverse-mirror east chronological columns exactly', async () => {
  const assetRoot = new URL(
    '../com.github.copilot/extensions/aro-agent-monitor/assets/',
    import.meta.url,
  );
  const [eastBytes, westBytes] = await Promise.all([
    readFile(new URL('robot-walking-east-sprites.png', assetRoot)),
    readFile(new URL('robot-walking-west-sprites.png', assetRoot)),
  ]);
  const east = decodePngRgba(eastBytes);
  const west = decodePngRgba(westBytes);
  const cellWidth = 768;
  const cellHeight = 1024;
  assert.equal(east.width, 8 * cellWidth);
  assert.equal(west.width, east.width);
  assert.equal(west.height, east.height);

  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const eastColumn = 7 - column;
      for (let y = 0; y < cellHeight; y += 1) {
        for (let x = 0; x < cellWidth; x += 1) {
          const eastOffset = (
            (row * cellHeight + y) * east.width + eastColumn * cellWidth + x
          ) * 4;
          const westOffset = (
            (row * cellHeight + y) * west.width + column * cellWidth
              + (cellWidth - 1 - x)
          ) * 4;
          for (let channel = 0; channel < 4; channel += 1) {
            assert.equal(west.pixels[westOffset + channel], east.pixels[eastOffset + channel]);
          }
        }
      }
    }
  }
});

test('west walking playback reverse-matches the east chronological frame order', () => {
  for (let column = 0; column < 8; column += 1) {
    const eastColumn = 7 - column;
    const east = robotFrameFor(
      'running', true, eastColumn * 425, false, '', '', 0,
      { traveledDistance: eastColumn * 10, direction: 'east' },
    );
    const west = robotFrameFor(
      'running', true, column * 425, false, '', '', 0,
      { traveledDistance: column * 10, direction: 'west' },
    );
    assert.equal(east, 24 + eastColumn);
    assert.equal(west, 32 + column);
  }
});

test('west walking body bounds mirror east bounds at every role and frame', () => {
  const columns = [0, 1, 2, 3, 4, 5, 6, 7];
  const east = robotSpriteBodyBoundsFor({
    sourceAsset: 'robot-walking-east-sprites.png',
    sourceColumns: columns,
    columns: 8,
  });
  const west = robotSpriteBodyBoundsFor({
    sourceAsset: 'robot-walking-west-sprites.png',
    sourceColumns: columns,
    columns: 8,
  });

  for (let role = 0; role < 3; role += 1) {
    for (let column = 0; column < 8; column += 1) {
      const westBounds = west[role * 8 + column];
      const eastColumn = 7 - column;
      const eastMirrorBounds = east[role * 8 + eastColumn];
      assert.equal(westBounds.x, 768 - (eastMirrorBounds.x + eastMirrorBounds.width));
      assert.equal(westBounds.y, eastMirrorBounds.y);
      assert.equal(westBounds.width, eastMirrorBounds.width);
      assert.equal(westBounds.height, eastMirrorBounds.height);
    }
  }
});
