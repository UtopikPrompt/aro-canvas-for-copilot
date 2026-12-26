import {
  AGENT_DOMAINS,
  AGENT_STATUSES,
  isTerminalAgentStatus,
} from './contract.js';

const STATUSES = new Set(AGENT_STATUSES);
export const OFFICE_WIDTH = 1536;
export const OFFICE_HEIGHT = 1024;
export const OFFICE_WORKING_AREA_MIN_DISPLAY_WIDTH = 1024;
export const OFFICE_WORKING_AREA_SCALE =
  OFFICE_WIDTH / OFFICE_WORKING_AREA_MIN_DISPLAY_WIDTH;
const OFFICE_WORKING_AREA_CROP_WIDTH = OFFICE_WORKING_AREA_MIN_DISPLAY_WIDTH;
const OFFICE_WORKING_AREA_CROP_HEIGHT = OFFICE_WORKING_AREA_CROP_WIDTH;
export const OFFICE_WORKING_AREA_CROP = Object.freeze({
  left: (OFFICE_WIDTH - OFFICE_WORKING_AREA_CROP_WIDTH) / 2,
  top: (OFFICE_HEIGHT - OFFICE_WORKING_AREA_CROP_HEIGHT) / 2,
  right: (OFFICE_WIDTH + OFFICE_WORKING_AREA_CROP_WIDTH) / 2,
  bottom: (OFFICE_HEIGHT + OFFICE_WORKING_AREA_CROP_HEIGHT) / 2,
  width: OFFICE_WORKING_AREA_CROP_WIDTH,
  height: OFFICE_WORKING_AREA_CROP_HEIGHT,
});
export function connectorPulseProgress(now = 0) {
  const progress = (Math.max(0, Number(now) || 0) % 1200) / 1200;
  return (1 - Math.cos(progress * Math.PI * 2)) / 2;
}

export function officeViewportFor(
  viewportWidth,
  viewportHeight,
  backingScale = 1,
) {
  const width = Math.max(1, Number(viewportWidth) || 1);
  const height = Math.max(1, Number(viewportHeight) || 1);
  const pixelScale = Math.max(1e-12, Number(backingScale) || 1);
  const content = Object.freeze({
    left: 0,
    top: 0,
    width: width * pixelScale,
    height: height * pixelScale,
  });
  const scale = Math.max(
    content.width / OFFICE_WIDTH,
    content.height / OFFICE_HEIGHT,
  );
  const x = content.left + (content.width - OFFICE_WIDTH * scale) / 2;
  const y = content.top + (content.height - OFFICE_HEIGHT * scale) / 2;
  const cropWidth = Math.min(OFFICE_WIDTH, content.width / scale);
  const cropHeight = Math.min(OFFICE_HEIGHT, content.height / scale);
  const crop = Object.freeze({
    left: (OFFICE_WIDTH - cropWidth) / 2,
    top: (OFFICE_HEIGHT - cropHeight) / 2,
    right: (OFFICE_WIDTH + cropWidth) / 2,
    bottom: (OFFICE_HEIGHT + cropHeight) / 2,
    width: cropWidth,
    height: cropHeight,
  });
  return Object.freeze({
    scale,
    x,
    y,
    content,
    crop,
  });
}

export function officeSourceToViewport(viewport, sourceX, sourceY) {
  return Object.freeze({
    x: sourceX * viewport.scale + viewport.x,
    y: sourceY * viewport.scale + viewport.y,
  });
}

export function officeViewportToSource(viewport, viewportX, viewportY) {
  return Object.freeze({
    x: (viewportX - viewport.x) / viewport.scale,
    y: (viewportY - viewport.y) / viewport.scale,
  });
}
export const IDLE_RETENTION_MS = 30_000;

export const STATUS_PRESENTATION = Object.freeze({
  running: { label: 'Running', color: '#50f6d1', action: 'working' },
  idle: { label: 'Idle', color: '#7da2ff', action: 'thinking' },
  completed: { label: 'Completed', color: '#72ff9d', action: 'approved' },
  failed: { label: 'Failed', color: '#ff668c', action: 'attention needed' },
  cancelled: { label: 'Cancelled', color: '#ffc766', action: 'departing' },
});

export const DOMAIN_PAD_CENTERS = Object.freeze([
  Object.freeze([602, 300]),
  Object.freeze([934, 300]),
  Object.freeze([1096, 482]),
  Object.freeze([438, 482]),
  Object.freeze([592, 686]),
  Object.freeze([938, 686]),
]);
export const DOMAIN_PAD_AGENT_RADIUS = 64;
export const AGENT_DOMAIN_PAD_CENTERS = Object.freeze({
  Code: Object.freeze(DOMAIN_PAD_CENTERS[0]),
  Research: Object.freeze(DOMAIN_PAD_CENTERS[1]),
  Architecture: Object.freeze(DOMAIN_PAD_CENTERS[2]),
  Infrastructure: Object.freeze(DOMAIN_PAD_CENTERS[3]),
  Security: Object.freeze(DOMAIN_PAD_CENTERS[4]),
  Business: Object.freeze(DOMAIN_PAD_CENTERS[5]),
});
export const OFFICE_STATION_GEOMETRY = Object.freeze(
  DOMAIN_PAD_CENTERS.map(([x, y]) => Object.freeze([x, y])),
);
const STATIONS = OFFICE_STATION_GEOMETRY;
export const DOMAIN_PAD_NAMES = Object.freeze(
  AGENT_DOMAINS.slice(0, DOMAIN_PAD_CENTERS.length),
);
export const DOMAIN_OPEN_SPOT_NAMES = Object.freeze(
  AGENT_DOMAINS.slice(DOMAIN_PAD_CENTERS.length),
);
export const DOMAIN_AREA_RADIUS = 75;

export const DOMAIN_PAD_LAYOUTS = Object.freeze(
  DOMAIN_PAD_NAMES.map((domain, index) => Object.freeze({
    domain,
    center: Object.freeze({
      x: DOMAIN_PAD_CENTERS[index][0],
      y: DOMAIN_PAD_CENTERS[index][1],
    }),
    workPoint: Object.freeze({
      x: DOMAIN_PAD_CENTERS[index][0],
      y: DOMAIN_PAD_CENTERS[index][1],
    }),
  })),
);

export const DOMAIN_OPEN_WORK_SPOTS = Object.freeze(
  DOMAIN_OPEN_SPOT_NAMES.map((domain, index) => Object.freeze({
    domain,
    workPoint: Object.freeze([
      Object.freeze({ x: 630, y: 380 }),
      Object.freeze({ x: 906, y: 380 }),
      Object.freeze({ x: 630, y: 850 }),
      Object.freeze({ x: 906, y: 850 }),
    ][index]),
  })),
);

export const DOMAIN_WORK_SPOTS = Object.freeze(
  [...DOMAIN_PAD_LAYOUTS, ...DOMAIN_OPEN_WORK_SPOTS].map((entry) =>
    Object.freeze({
      domain: entry.domain,
      x: entry.workPoint.x,
      y: entry.workPoint.y,
      hasLogo: DOMAIN_PAD_NAMES.includes(entry.domain),
    })),
);

export const COORDINATOR_STAND_POSITION = Object.freeze({ x: OFFICE_WIDTH / 2, y: 475, slot: 0 });
export const DISPATCH_INTERACTION_POINT = Object.freeze({ x: OFFICE_WIDTH / 2, y: 552 });
export const COORDINATOR_INTERACTION_RADIUS = Math.hypot(
  DISPATCH_INTERACTION_POINT.x - COORDINATOR_STAND_POSITION.x,
  DISPATCH_INTERACTION_POINT.y - COORDINATOR_STAND_POSITION.y,
);
export const COORDINATOR_INTERACTION_SLOTS = Object.freeze(
  Array.from({ length: 8 }, (_, slot) => {
    const angle = Math.PI / 2 + slot * Math.PI / 4;
    return Object.freeze({
      x: COORDINATOR_STAND_POSITION.x
        + Math.round(Math.cos(angle) * COORDINATOR_INTERACTION_RADIUS * 1000) / 1000,
      y: COORDINATOR_STAND_POSITION.y
        + Math.round(Math.sin(angle) * COORDINATOR_INTERACTION_RADIUS * 1000) / 1000,
      slot,
    });
  }),
);
export const PERIPHERAL_DIAGNOSTIC_POINTS = Object.freeze([
  Object.freeze({ id: 'north-west-server', x: 118, y: 198 }),
  Object.freeze({ id: 'north-east-server', x: 906, y: 198 }),
  Object.freeze({ id: 'south-west-server', x: 118, y: 824 }),
  Object.freeze({ id: 'south-east-server', x: 906, y: 824 }),
]);
export const AGENT_MOVEMENT_SPEED_PX_PER_SECOND = 180;
export const DISPATCH_VISIT_DURATION_MS = 700;

export const STATION_APPROACH_BOUNDS = Object.freeze(
  OFFICE_STATION_GEOMETRY.map(([x, y], index) => Object.freeze({
    id: `station-approach-${index + 1}`,
    left: x - 70,
    top: y - 45,
    right: x + 70,
    bottom: y + 45,
  })),
);

export const AGENT_WORK_AREAS = Object.freeze({
  search: Object.freeze({
    left: 120,
    top: 130,
    width: 260,
    height: 260,
    label: 'SEARCH ZONE',
  }),
  read: Object.freeze({
    left: 644,
    top: 130,
    width: 260,
    height: 260,
    label: 'READ ZONE',
  }),
  edit: Object.freeze({
    left: 40,
    top: 490,
    width: 260,
    height: 260,
    label: 'EDIT ZONE',
  }),
  terminal: Object.freeze({
    left: 724,
    top: 490,
    width: 260,
    height: 260,
    label: 'RUN ZONE',
  }),
  judge: Object.freeze({
    left: 170,
    top: 710,
    width: 260,
    height: 260,
    label: 'JUDGE ZONE',
  }),
  specialist: Object.freeze({
    left: 594,
    top: 710,
    width: 260,
    height: 260,
    label: 'SPECIALIST ZONE',
  }),
});

export const IDLE_CORNER_POSITIONS = Object.freeze([
  Object.freeze({ x: 140, y: 150, slot: 0 }),
  Object.freeze({ x: 884, y: 350, slot: 1 }),
  Object.freeze({ x: 884, y: 900, slot: 2 }),
  Object.freeze({ x: 140, y: 900, slot: 3 }),
]);

export const TERMINAL_CORNER_POSITIONS = Object.freeze([
  Object.freeze({ x: 140, y: 150, slot: 0 }),
  Object.freeze({ x: 884, y: 350, slot: 1 }),
  Object.freeze({ x: 884, y: 900, slot: 2 }),
  Object.freeze({ x: 140, y: 900, slot: 3 }),
  Object.freeze({ x: 230, y: 110, slot: 4 }),
  Object.freeze({ x: 794, y: 410, slot: 5 }),
  Object.freeze({ x: 794, y: 960, slot: 6 }),
  Object.freeze({ x: 230, y: 960, slot: 7 }),
  Object.freeze({ x: 90, y: 590, slot: 8 }),
  Object.freeze({ x: 934, y: 700, slot: 9 }),
  Object.freeze({ x: 350, y: 940, slot: 10 }),
  Object.freeze({ x: 674, y: 940, slot: 11 }),
]);

export const OFFICE_DEPTH_BANDS = Object.freeze([
  Object.freeze({ name: 'rear', minY: 0, maxY: 340 }),
  Object.freeze({ name: 'middle', minY: 341, maxY: 700 }),
  Object.freeze({ name: 'front', minY: 701, maxY: OFFICE_HEIGHT }),
]);

export const OFFICE_OBJECT_BOUNDS = Object.freeze([]);

const FLOW_STAGES = Object.freeze([
  Object.freeze({ stage: 'route', label: 'ROUTE', color: '#9cb6ff' }),
  Object.freeze({ stage: 'dispatch', label: 'DISPATCH', color: '#55dce9' }),
  Object.freeze({ stage: 'running', label: 'RUNNING', color: '#50f6d1' }),
  Object.freeze({ stage: 'review', label: 'REVIEW', color: '#ff668c' }),
  Object.freeze({ stage: 'done', label: 'DONE', color: '#72ff9d' }),
]);

export function flowTimeline(flow) {
  return FLOW_STAGES.map(({ stage, label, color }) => {
    const value = Number(flow?.[stage]);
    return {
      stage,
      label,
      color,
      count: Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0,
    };
  });
}

export const REVIEW_ROOM_GEOMETRY = Object.freeze({
  floor: Object.freeze([
    Object.freeze([92, 160]),
    Object.freeze([616, 40]),
    Object.freeze([920, 40]),
    Object.freeze([1444, 160]),
    Object.freeze([1444, 860]),
    Object.freeze([1036, 990]),
    Object.freeze([500, 990]),
    Object.freeze([92, 860]),
  ]),
  wallHeight: 32,
  entry: Object.freeze([1412, 800, 1352, 870]),
});

export const REVIEW_ROOM_PAD_GEOMETRY = Object.freeze(
  DOMAIN_PAD_CENTERS.map(([x, y]) => Object.freeze([x, y])),
);

export const ROBOT_FRAME_COUNT = 114;
export const ROBOT_ROW_COUNT = 3;
export const ROBOT_CELL_WIDTH = 768;
export const ROBOT_CELL_HEIGHT = 1024;
export const ROBOT_CANONICAL_FRAME_COUNT = 4;
export const ROBOT_SHEET_WIDTH = ROBOT_CANONICAL_FRAME_COUNT * ROBOT_CELL_WIDTH;
export const ROBOT_SHEET_HEIGHT = ROBOT_ROW_COUNT * ROBOT_CELL_HEIGHT;
export const ROBOT_SPRITE_ASSETS = Object.freeze([
  ...[
    ['robot-idle-sprites.png', 4, 0, 'robot-idle-sprites.png', [0, 1, 2, 3]],
    ['robot-task-executing-sprites.png', 4, 4, 'robot-task-executing-sprites.png', [0, 1, 2, 3]],
    ['robot-walking-north-sprites.png', 8, 8, 'robot-walking-north-sprites.png', [0, 1, 2, 3, 4, 5, 6, 7]],
    ['robot-walking-south-sprites.png', 8, 16, 'robot-walking-south-sprites.png', [0, 1, 2, 3, 4, 5, 6, 7]],
    ['robot-walking-east-sprites.png', 8, 24, 'robot-walking-east-sprites.png', [0, 1, 2, 3, 4, 5, 6, 7]],
    ['robot-walking-west-sprites.png', 8, 32, 'robot-walking-west-sprites.png', [0, 1, 2, 3, 4, 5, 6, 7]],
    ['robot-search-sprites.png', 6, 40, 'robot-task-executing-sprites.png', [0, 1, 2, 3, 2, 1]],
    ['robot-read-inspect-sprites.png', 6, 46, 'robot-task-executing-sprites.png', [1, 2, 3, 2, 1, 0]],
    ['robot-edit-implement-sprites.png', 6, 52, 'robot-task-executing-sprites.png', [2, 3, 2, 1, 0, 1]],
    ['robot-terminal-command-sprites.png', 6, 58, 'robot-task-executing-sprites.png', [0, 2, 1, 3, 2, 3]],
    ['robot-review-assess-sprites.png', 6, 64, 'robot-task-executing-sprites.png', [3, 2, 1, 0, 1, 2]],
    ['robot-attention-sprites.png', 4, 70, 'robot-idle-sprites.png', [0, 1, 2, 3]],
    ['robot-completed-sprites.png', 6, 74, 'robot-idle-sprites.png', [0, 0, 1, 2, 3, 3]],
    ['robot-failed-sprites.png', 6, 80, 'robot-task-executing-sprites.png', [0, 1, 2, 3, 2, 1]],
    ['robot-cancelled-sprites.png', 4, 86, 'robot-idle-sprites.png', [3, 2, 1, 0]],
    ['robot-materialize-sprites.png', 8, 90, 'robot-idle-sprites.png', [0, 0, 0, 0, 0, 0, 0, 0]],
    ['robot-dematerialize-sprites.png', 8, 98, 'robot-idle-sprites.png', [0, 0, 0, 0, 0, 0, 0, 0]],
    ['robot-recover-sprites.png', 8, 106, 'robot-idle-sprites.png', [0, 0, 0, 0, 0, 0, 0, 0]],
  ].map(([asset, columns, firstFrame, sourceAsset, sourceColumns]) => Object.freeze({
    asset,
    columns,
    sourceAsset,
    sourceColumns: Object.freeze(sourceColumns),
    frames: Object.freeze(
      Array.from({ length: columns }, (_, index) => firstFrame + index),
    ),
  })),
]);
export const TOOL_MOVEMENT_COOLDOWN_MS = 900;

const ROBOT_SPRITE_VISIBLE_BOUNDS = Object.freeze({
  walking: Object.freeze({ x: 64, y: 16, width: 632, height: 992 }),
  action: Object.freeze({ x: 152, y: 164, width: 456, height: 692 }),
  idle: Object.freeze({ x: 160, y: 164, width: 424, height: 692 }),
});

const ROBOT_SPRITE_SOURCE_BODY_BOUNDS = Object.freeze({
  'robot-idle-sprites.png': Object.freeze([
    Object.freeze([[208, 196, 350, 653], [182, 192, 379, 657], [184, 200, 372, 649], [208, 196, 350, 653]]),
    Object.freeze([[196, 189, 383, 645], [174, 188, 393, 646], [181, 195, 382, 639], [196, 189, 383, 645]]),
    Object.freeze([[201, 174, 363, 647], [167, 171, 400, 650], [182, 177, 378, 644], [201, 174, 363, 647]]),
  ]),
  'robot-task-executing-sprites.png': Object.freeze([
    Object.freeze([[208, 195, 344, 654], [232, 198, 330, 651], [199, 199, 364, 650], [221, 195, 336, 654]]),
    Object.freeze([[195, 187, 358, 648], [202, 190, 399, 645], [161, 194, 401, 641], [210, 188, 360, 647]]),
    Object.freeze([[205, 174, 344, 648], [206, 181, 370, 641], [198, 179, 343, 643], [209, 180, 338, 642]]),
  ]),
  'robot-walking-north-sprites.png': Object.freeze([
    Object.freeze([[179, 147, 450, 845], [207, 147, 436, 828], [212, 147, 420, 828], [210, 147, 427, 845], [224, 150, 410, 811], [227, 150, 416, 842], [229, 150, 394, 825], [201, 147, 408, 831]]),
    Object.freeze([[176, 111, 453, 842], [207, 113, 425, 814], [204, 111, 428, 825], [212, 32, 425, 921], [218, 113, 414, 826], [227, 111, 407, 828], [212, 111, 405, 819], [193, 113, 416, 809]]),
    Object.freeze([[170, 74, 459, 836], [210, 74, 416, 805], [207, 74, 416, 805], [210, 80, 422, 802], [215, 77, 414, 800], [212, 77, 420, 805], [212, 77, 405, 797], [193, 80, 416, 802]]),
  ]),
  'robot-walking-south-sprites.png': Object.freeze([
    Object.freeze([[181, 65, 474, 940], [135, 63, 469, 942], [157, 64, 471, 939], [111, 63, 463, 942], [188, 21, 473, 942], [117, 35, 480, 928], [152, 29, 463, 933], [110, 27, 469, 936]]),
    Object.freeze([[236, 53, 419, 932], [155, 100, 446, 883], [179, 57, 430, 930], [109, 57, 438, 930], [244, 46, 428, 919], [157, 68, 429, 899], [179, 31, 431, 934], [99, 31, 435, 932]]),
    Object.freeze([[221, 63, 452, 945], [173, 89, 449, 904], [143, 70, 435, 927], [73, 66, 473, 933], [221, 27, 468, 926], [169, 31, 456, 930], [145, 27, 456, 933], [80, 27, 473, 926]]),
  ]),
  'robot-walking-east-sprites.png': Object.freeze([
    Object.freeze([[222, 188, 366, 755], [161, 191, 452, 752], [164, 188, 475, 747], [183, 188, 439, 754], [193, 188, 399, 753], [188, 188, 416, 754], [203, 188, 397, 750], [224, 188, 350, 753]]),
    Object.freeze([[205, 113, 412, 760], [182, 111, 435, 764], [167, 118, 455, 757], [186, 118, 440, 757], [188, 118, 425, 758], [179, 111, 438, 765], [178, 117, 443, 754], [200, 117, 386, 753]]),
    Object.freeze([[218, 59, 379, 759], [188, 59, 430, 764], [174, 59, 455, 767], [188, 59, 430, 767], [185, 59, 419, 766], [185, 59, 421, 764], [194, 59, 413, 761], [209, 59, 361, 759]]),
  ]),
  'robot-walking-west-sprites.png': Object.freeze([
    Object.freeze([[194, 188, 350, 753], [168, 188, 397, 750], [164, 188, 416, 754], [176, 188, 399, 753], [146, 188, 439, 754], [129, 188, 475, 747], [155, 191, 452, 752], [180, 188, 366, 755]]),
    Object.freeze([[182, 117, 386, 753], [147, 117, 443, 754], [151, 111, 438, 765], [155, 118, 425, 758], [142, 118, 440, 757], [146, 118, 455, 757], [151, 111, 435, 764], [151, 113, 412, 760]]),
    Object.freeze([[198, 59, 361, 759], [161, 59, 413, 761], [162, 59, 421, 764], [164, 59, 419, 766], [150, 59, 430, 767], [139, 59, 455, 767], [150, 59, 430, 764], [171, 59, 379, 759]]),
  ]),
});

function robotSpriteVisibleBoundsFor(specification) {
  const asset = String(specification?.asset || '').toLowerCase();
  const bounds = asset.includes('walking-')
    ? ROBOT_SPRITE_VISIBLE_BOUNDS.walking
    : asset.includes('idle')
      || asset.includes('attention')
      || asset.includes('completed')
      || asset.includes('cancelled')
      || asset.includes('materialize')
      || asset.includes('dematerialize')
      || asset.includes('recover')
      ? ROBOT_SPRITE_VISIBLE_BOUNDS.idle
      : ROBOT_SPRITE_VISIBLE_BOUNDS.action;
  return Array.from(
    { length: ROBOT_ROW_COUNT * Math.max(1, Number(specification?.columns) || 1) },
    () => Object.freeze({ ...bounds }),
  );
}

export function robotSpriteBodyBoundsFor(specification) {
  const columns = Math.max(1, Number(specification?.columns) || 1);
  const sourceRows = ROBOT_SPRITE_SOURCE_BODY_BOUNDS[specification?.sourceAsset];
  const sourceColumns = specification?.sourceColumns;
  if (!sourceRows || !Array.isArray(sourceColumns) || sourceColumns.length !== columns) {
    return robotSpriteVisibleBoundsFor(specification);
  }
  return Array.from({ length: ROBOT_ROW_COUNT * columns }, (_, index) => {
    const [x, y, width, height] = sourceRows[Math.floor(index / columns)][
      sourceColumns[index % columns]
    ];
    return Object.freeze({ x, y, width, height });
  });
}
export const ROBOT_FRAME_DESCRIPTORS = Object.freeze(
  Array.from({ length: ROBOT_FRAME_COUNT }, (_, frame) => {
    const sprite = ROBOT_SPRITE_ASSETS.find(({ frames }) => frames.includes(frame));
    const outputColumn = sprite.frames.indexOf(frame);
    return Object.freeze({
      frame,
      asset: sprite.asset,
      column: outputColumn,
      columns: sprite.columns,
    });
  }),
);
export const ROBOT_BODY_SOURCE_HEIGHT = 880;
export const ROBOT_BODY_DESTINATION_HEIGHT = 92;
// Uniform character-only 18% render increase; scene, pads, and viewport geometry stay fixed.
export const CHARACTER_RENDER_SCALE = 1.18;
export const AGENT_PRESENCE_DURATION_MS = 320;
export const AGENT_PRESENCE_OFFSET_PX = 12;
export const AGENT_PRESENCE_MIN_SCALE = 0.92;
const ROBOT_TASK_EXECUTION_FRAME_STEP_MS = 600;
const ROBOT_WALKING_FRAME_STEP_MS = 425;
export const ROBOT_WALKING_STRIDE_PX = 80;
export const ROBOT_ACTION_FRAME_STEP_MS = 180;
export function walkingFrameIndexForDistance(distance, frameCount = 8) {
  const count = Math.max(1, Math.floor(Number(frameCount) || 1));
  const traveled = Math.max(0, Number(distance) || 0);
  const strideDistance = traveled % ROBOT_WALKING_STRIDE_PX;
  return Math.min(count - 1, Math.floor(strideDistance / ROBOT_WALKING_STRIDE_PX * count));
}
export function horizontalWalkBlendForDistance(distance, frameCount = 8) {
  const count = Math.max(1, Math.floor(Number(frameCount) || 1));
  const traveled = Math.max(0, Number(distance) || 0);
  const strideDistance = traveled % ROBOT_WALKING_STRIDE_PX;
  const exactIndex = strideDistance / ROBOT_WALKING_STRIDE_PX * count;
  return {
    index: Math.min(count - 1, Math.floor(exactIndex)),
    blend: Math.max(0, Math.min(1, exactIndex - Math.floor(exactIndex))),
  };
}
const ROBOT_STATUS_FRAMES = Object.freeze({
  idle: Object.freeze([0, 1, 2, 3]),
  TASK_EXECUTING: Object.freeze([4, 5, 6, 7]),
  thinking: Object.freeze([70, 71, 72, 73]),
  completed: Object.freeze([74, 75, 76, 77, 78, 79]),
  failed: Object.freeze([80, 81, 82, 83, 84, 85]),
  cancelled: Object.freeze([86, 87, 88, 89]),
  recover: Object.freeze([106, 107, 108, 109, 110, 111, 112, 113]),
  WALKING_NORTH: Object.freeze([8, 9, 10, 11, 12, 13, 14, 15]),
  WALKING_SOUTH: Object.freeze([16, 17, 18, 19, 20, 21, 22, 23]),
  WALKING_EAST: Object.freeze([24, 25, 26, 27, 28, 29, 30, 31]),
  WALKING_WEST: Object.freeze([32, 33, 34, 35, 36, 37, 38, 39]),
});
export const ROBOT_ACTION_FRAMES = Object.freeze({
  'task-executing': 4,
  attention: 70,
  search: 40,
  read: 46,
  inspect: 46,
  edit: 52,
  implement: 52,
  terminal: 58,
  command: 58,
  review: 64,
  assess: 64,
});
export const ROBOT_ACTION_FRAME_SEQUENCES = Object.freeze({
  'task-executing': Object.freeze([4, 5, 6, 7]),
  attention: Object.freeze([70, 71, 72, 73]),
  search: Object.freeze([40, 41, 42, 43, 44, 45]),
  read: Object.freeze([46, 47, 48, 49, 50, 51]),
  inspect: Object.freeze([46, 47, 48, 49, 50, 51]),
  edit: Object.freeze([52, 53, 54, 55, 56, 57]),
  implement: Object.freeze([52, 53, 54, 55, 56, 57]),
  terminal: Object.freeze([58, 59, 60, 61, 62, 63]),
  command: Object.freeze([58, 59, 60, 61, 62, 63]),
  review: Object.freeze([64, 65, 66, 67, 68, 69]),
  assess: Object.freeze([64, 65, 66, 67, 68, 69]),
});
export const ACTION_LABEL_DURATION_MS = 5_000;
export const COORDINATOR_CARD_ACTIVITY_LIMIT = 3;
export const CHARACTER_RENDER_MODE = Object.freeze({
  TASK_EXECUTING: 'TASK_EXECUTING',
  CHARACTER_WALKING: 'CHARACTER_WALKING',
});

export const CHARACTER_ROLE_CONFIG = Object.freeze({
  coordinator: Object.freeze({
    spriteRow: 0,
    fixedScale: 1,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 10 }),
  }),
  judge: Object.freeze({
    spriteRow: 1,
    fixedScale: 1,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 10 }),
  }),
  specialist: Object.freeze({
    spriteRow: 2,
    fixedScale: 1,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 0 }),
  }),
});

function isCoordinatorCharacter(role, agentId = '', parentAgentId = '') {
  if (role !== 'coordinator') return false;
  if (typeof parentAgentId === 'string' && parentAgentId.trim()) return false;
  const identity = String(agentId || '').trim().toLowerCase();
  return !identity
    || /^(?:aro|aro[\s._:-]+coordinator|(?:local[\s._:-]+)?coordinator)$/.test(identity);
}

export function characterRoleForAgent(agent) {
  if (agent?.role !== 'coordinator') return agent?.role || 'specialist';
  return isCoordinatorCharacter(agent.role, agent.agentId, agent.parentAgentId)
    ? 'coordinator'
    : 'specialist';
}

function characterRoleConfigFor(role) {
  return Object.hasOwn(CHARACTER_ROLE_CONFIG, role)
    ? CHARACTER_ROLE_CONFIG[role]
    : CHARACTER_ROLE_CONFIG.specialist;
}

export function actionFrameForKind(kind) {
  return ROBOT_ACTION_FRAMES[String(kind || '').toLowerCase()] ?? null;
}

export function actionFrameSequenceForKind(kind) {
  return ROBOT_ACTION_FRAME_SEQUENCES[String(kind || '').toLowerCase()] ?? null;
}

export function characterRenderModeFor(status, moving, actionKind = '') {
  if (moving) return CHARACTER_RENDER_MODE.CHARACTER_WALKING;
  return (status === 'running' || status === CHARACTER_RENDER_MODE.TASK_EXECUTING)
    && actionFrameSequenceForKind(actionKind)
    ? CHARACTER_RENDER_MODE.TASK_EXECUTING
    : '';
}

export function robotFrameFor(
  status,
  moving = false,
  now = 0,
  reducedMotion = false,
  role = '',
  actionKind = '',
  actionStartedAt = 0,
  movement = null,
  agentId = '',
) {
  const mode = characterRenderModeFor(status, moving, actionKind);
  if (mode === CHARACTER_RENDER_MODE.CHARACTER_WALKING) {
    const direction = walkingDirectionForMovement(movement);
    const frames = ROBOT_STATUS_FRAMES[
      `WALKING_${direction}`
    ] || ROBOT_STATUS_FRAMES.WALKING_NORTH;
    if (direction === 'EAST' || direction === 'WEST') {
      return reducedMotion
        ? frames[0]
        : frames[
          Math.floor(Math.max(0, now) / ROBOT_WALKING_FRAME_STEP_MS) % frames.length
        ];
    }
    return reducedMotion
      ? frames[0]
      : frames[walkingFrameIndexForDistance(
        Number(movement?.traveledDistance ?? movement?.gaitPhase ?? 0),
        frames.length,
      )];
  }
  const actionSequence = actionFrameSequenceForKind(actionKind);
  if (mode === CHARACTER_RENDER_MODE.TASK_EXECUTING && actionSequence) {
    if (reducedMotion) return actionSequence[0];
    const elapsed = Math.max(
      0,
      (Number(now) || 0) - (Number(actionStartedAt) || 0),
    );
    return actionSequence[
      Math.floor(elapsed / ROBOT_ACTION_FRAME_STEP_MS) % actionSequence.length
    ];
  }
  if (reducedMotion) {
    if (status === 'cancelled') return 89;
    if (status === 'running' || status === CHARACTER_RENDER_MODE.TASK_EXECUTING) return 4;
    if (status === 'failed') return 80;
    if (status === 'thinking') return 70;
    if (status === 'completed') return 79;
    return 0;
  }
  const renderStatus = status === 'running'
    ? CHARACTER_RENDER_MODE.TASK_EXECUTING
    : status;
  const frames = ROBOT_STATUS_FRAMES[renderStatus] || ROBOT_STATUS_FRAMES.idle;
  const step = renderStatus === CHARACTER_RENDER_MODE.TASK_EXECUTING
    ? ROBOT_TASK_EXECUTION_FRAME_STEP_MS
    : 0;
  return step
    ? frames[Math.floor(Math.max(0, now) / step) % frames.length]
    : frames[0];
}

export function robotLifecycleFrameFor(presence, now = 0, reducedMotion = false) {
  const state = agentPresenceAt(presence, now, reducedMotion);
  const frameIndex = Math.min(
    7,
    Math.max(0, Math.round(state.scanProgress * 7 + 1e-12)),
  );
  if (state.phase === 'exiting') {
    return 98 + (7 - frameIndex);
  }
  if (state.phase === 'entering') {
    if (state.complete) return null;
    return 90 + frameIndex;
  }
  return null;
}

export function robotSpriteFrameFor({
  presence = null,
  status = '',
  moving = false,
  now = 0,
  reducedMotion = false,
  agentId = '',
  role = '',
  actionKind = '',
  actionStartedAt = 0,
  movement = null,
} = {}) {
  return robotLifecycleFrameFor(presence, now, reducedMotion)
    ?? robotFrameFor(
      status,
      moving,
      now,
      reducedMotion,
      role,
      actionKind,
      actionStartedAt,
      movement,
      agentId,
    );
}

export function robotLifecycleFrameBakedAlphaFor(frame) {
  const descriptor = ROBOT_FRAME_DESCRIPTORS[Number(frame)];
  if (descriptor?.asset === 'robot-materialize-sprites.png') {
    return (descriptor.column + 1) / descriptor.columns;
  }
  if (descriptor?.asset === 'robot-dematerialize-sprites.png') {
    return (descriptor.columns - descriptor.column) / descriptor.columns;
  }
  return 1;
}

export function robotRoleRowFor(role) {
  return characterRoleConfigFor(role).spriteRow;
}

export function robotRoleScaleFor(role) {
  return characterRoleConfigFor(role).fixedScale;
}

export function robotCellGeometryFor(role, frame) {
  const normalizedFrame = Number.isInteger(frame)
    ? Math.min(ROBOT_FRAME_COUNT - 1, Math.max(0, frame))
    : 0;
  const descriptor = ROBOT_FRAME_DESCRIPTORS[normalizedFrame];
  return Object.freeze({
    asset: descriptor.asset,
    column: descriptor.column,
    left: descriptor.column * ROBOT_CELL_WIDTH,
    top: robotRoleRowFor(role) * ROBOT_CELL_HEIGHT,
    width: ROBOT_CELL_WIDTH,
    height: ROBOT_CELL_HEIGHT,
  });
}

function easeAgentPresence(progress) {
  const bounded = Math.min(1, Math.max(0, Number(progress) || 0));
  return bounded < 0.5
    ? 4 * bounded ** 3
    : 1 - ((-2 * bounded + 2) ** 3) / 2;
}

export function agentPresenceAt(presence, now = 0, reducedMotion = false) {
  if (!presence || reducedMotion && presence.phase === 'exiting') {
    return Object.freeze({
      phase: presence?.phase || 'present',
      progress: 0,
      opacity: 0,
      scanProgress: 0,
      scanDirection: 'out',
      offsetY: AGENT_PRESENCE_OFFSET_PX,
      scale: AGENT_PRESENCE_MIN_SCALE,
      complete: presence?.phase === 'exiting',
    });
  }
  if (reducedMotion || presence.phase === 'present') {
    return Object.freeze({
      phase: presence?.phase || 'present',
      progress: 1,
      opacity: 1,
      scanProgress: 1,
      scanDirection: 'in',
      offsetY: 0,
      scale: 1,
      complete: true,
    });
  }
  const durationValue = Number(presence.durationMs);
  const duration = Number.isFinite(durationValue)
    ? Math.max(0, durationValue)
    : AGENT_PRESENCE_DURATION_MS;
  const elapsed = Math.max(0, Number(now) - Number(presence.startedAt || 0));
  const linear = duration === 0 ? 1 : Math.min(1, elapsed / duration);
  const complete = linear >= 1 - 1e-12;
  const boundedLinear = complete ? 1 : linear;
  const eased = easeAgentPresence(boundedLinear);
  const from = Math.min(1, Math.max(0, Number(presence.from) || 0));
  const to = Math.min(1, Math.max(0, Number(presence.to) || 0));
  const progress = from + (to - from) * eased;
  return Object.freeze({
    phase: presence.phase,
    progress,
    opacity: progress,
    scanProgress: progress,
    scanDirection: presence.to <= presence.from ? 'out' : 'in',
    offsetY: AGENT_PRESENCE_OFFSET_PX * (1 - progress),
    scale: AGENT_PRESENCE_MIN_SCALE + (1 - AGENT_PRESENCE_MIN_SCALE) * progress,
    complete,
  });
}

export function transitionAgentPresence(
  presence,
  phase,
  now = 0,
  reducedMotion = false,
) {
  const previous = agentPresenceAt(presence, now, reducedMotion);
  if (reducedMotion) {
    return Object.freeze({
      phase: phase === 'exiting' ? 'exiting' : 'present',
      startedAt: Number(now) || 0,
      durationMs: 0,
      from: phase === 'exiting' ? 0 : 1,
      to: phase === 'exiting' ? 0 : 1,
    });
  }
  const target = phase === 'exiting' ? 0 : 1;
  if (presence?.phase === phase && !previous.complete) return presence;
  if (Math.abs(target - previous.progress) <= Number.EPSILON) {
    return Object.freeze({
      phase: target === 1 ? 'present' : 'exiting',
      startedAt: Number(now) || 0,
      durationMs: 0,
      from: target,
      to: target,
    });
  }
  return Object.freeze({
    phase,
    startedAt: Number(now) || 0,
    durationMs: AGENT_PRESENCE_DURATION_MS,
    from: previous.progress,
    to: target,
  });
}

export function agentConnectorOpacity(
  first,
  second,
  now = 0,
  reducedMotion = false,
) {
  if (!first || !second) return 0;
  return Math.min(
    agentPresenceAt(first.presence, now, reducedMotion).opacity,
    agentPresenceAt(second.presence, now, reducedMotion).opacity,
  );
}

export function parentChildAgentConnections(records) {
  const byId = new Map(
    (Array.isArray(records) ? records : [])
      .filter(({ agent }) => agent?.agentId)
      .map((record) => [record.agent.agentId, record]),
  );
  return [...byId.values()].flatMap((child) => {
    const parentAgentId = child.agent?.parentAgentId;
    const parent = typeof parentAgentId === 'string'
      ? byId.get(parentAgentId)
      : undefined;
    return parent && parent !== child ? [{ parent, child }] : [];
  });
}

export function activeToolActivityFor(agent) {
  const history = Array.isArray(agent?.activityHistory) ? agent.activityHistory : [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (!['search', 'read', 'open', 'edit', 'terminal', 'review', 'assess'].includes(
      String(entry?.kind || '').toLowerCase(),
    )) continue;
    if (entry.completed === true || entry.failed === true || entry.success === false) continue;
    return {
      ...entry,
      key: String(
        entry.correlationId
        || `${entry.kind}:${entry.text}:${index}`,
      ),
    };
  }
  return null;
}

export function sharedCollaborationWaypoint(parent, child, homeTarget) {
  const parentX = Number(parent?.x);
  const parentY = Number(parent?.y);
  const homeX = Number(homeTarget?.x ?? child?.x);
  const homeY = Number(homeTarget?.y ?? child?.y);
  if (![parentX, parentY, homeX, homeY].every(Number.isFinite)) return null;
  const towardHomeX = homeX - parentX;
  const towardHomeY = homeY - parentY;
  const magnitude = Math.hypot(towardHomeX, towardHomeY);
  const fallbackDirection = hashAgentId(child?.agent?.agentId || '') % 360 * Math.PI / 180;
  const distance = 76;
  return Object.freeze({
    x: parentX + (magnitude > 1
      ? towardHomeX / magnitude
      : Math.cos(fallbackDirection)) * distance,
    y: parentY + (magnitude > 1
      ? towardHomeY / magnitude
      : Math.sin(fallbackDirection)) * distance,
  });
}

export function toolStationTargetFor(agent, homeTarget) {
  const center = domainCenterFor(agent?.domain);
  if (!center) return homeTarget;
  return Object.freeze({
    x: center.x,
    y: center.y,
    domain: center.domain,
  });
}

export function characterFeetAnchorFor(role, x, y, renderScale = 1) {
  const offset = characterRoleConfigFor(role).renderOffset;
  return Object.freeze({
    x: x + offset.x * renderScale,
    y: y + offset.y * renderScale,
  });
}

export function perspectiveScaleForY(y, role) {
  return characterRoleConfigFor(role).fixedScale;
}

export function depthSortedAgents(records) {
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) =>
      a.record.y - b.record.y
      || a.record.x - b.record.x
      || String(a.record.agent?.agentId || '').localeCompare(
        String(b.record.agent?.agentId || ''),
      )
      || a.index - b.index)
    .map(({ record }) => record);
}

export function depthBandForY(y) {
  const numericY = Number(y);
  const safeY = Number.isFinite(numericY) ? numericY : 280;
  return OFFICE_DEPTH_BANDS.find(({ minY, maxY }) => safeY >= minY && safeY <= maxY)?.name
    ?? 'front';
}

export function labelScaleForAgent(role, y) {
  return Math.min(1.05, Math.max(0.92, perspectiveScaleForY(y, role)));
}

export function agentHitAreaFor(
  x,
  y,
  role,
  spriteBounds = null,
  renderedScale = perspectiveScaleForY(y, role),
) {
  const numericScale = Number(renderedScale);
  const renderScale = Number.isFinite(numericScale) && numericScale > 0
    ? numericScale
    : perspectiveScaleForY(y, role);
  const labelScale = labelScaleForAgent(role, y);
  const renderedSprite = agentSpriteObstacleFor(spriteBounds);
  const labelLeft = x - 57 * labelScale;
  const labelRight = x + 57 * labelScale;
  const labelBottom = y + 50 * labelScale;
  const halfWidth = Math.max(60 * renderScale, 57 * labelScale);
  const left = renderedSprite
    ? Math.min(renderedSprite.left, labelLeft)
    : x - halfWidth;
  const right = renderedSprite
    ? Math.max(renderedSprite.right, labelRight)
    : x + halfWidth;
  const top = renderedSprite
    ? renderedSprite.top
    : y - 95 * renderScale;
  const bottom = renderedSprite
    ? Math.max(renderedSprite.bottom, labelBottom)
    : labelBottom;
  return Object.freeze({
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  });
}

export function agentSpriteObstacleFor(spriteBounds) {
  if (
    !Number.isFinite(spriteBounds?.left)
    || !Number.isFinite(spriteBounds?.top)
    || !Number.isFinite(spriteBounds?.right)
    || !Number.isFinite(spriteBounds?.bottom)
  ) return null;
  return Object.freeze({
    left: spriteBounds.left,
    top: spriteBounds.top,
    right: spriteBounds.right,
    bottom: spriteBounds.bottom,
  });
}

export function visibleSpriteBounds(
  imageData,
  frameCount = ROBOT_FRAME_COUNT,
  rowCount = 1,
  threshold = 16,
) {
  const { data, width, height } = imageData;
  const bounds = [];

  for (let row = 0; row < rowCount; row += 1) {
    const cellTop = Math.floor(row * height / rowCount);
    const cellBottom = Math.floor((row + 1) * height / rowCount);
    for (let frame = 0; frame < frameCount; frame += 1) {
      const cellLeft = Math.floor(frame * width / frameCount);
      const cellRight = Math.floor((frame + 1) * width / frameCount);
      const bound = {
        x: cellRight - cellLeft,
        y: cellBottom - cellTop,
        right: -1,
        bottom: -1,
      };
      for (let y = cellTop; y < cellBottom; y += 1) {
        for (let x = cellLeft; x < cellRight; x += 1) {
          if (data[(y * width + x) * 4 + 3] < threshold) continue;
          bound.x = Math.min(bound.x, x - cellLeft);
          bound.y = Math.min(bound.y, y - cellTop);
          bound.right = Math.max(bound.right, x - cellLeft);
          bound.bottom = Math.max(bound.bottom, y - cellTop);
        }
      }
      bounds.push(
        bound.right < bound.x || bound.bottom < bound.y
          ? null
          : {
            x: bound.x,
            y: bound.y,
            width: bound.right - bound.x + 1,
            height: bound.bottom - bound.y + 1,
          },
      );
    }
  }

  return bounds;
}

export function isRobotActionEffectPixel(red, green, blue, alpha, threshold = 16) {
  if (alpha < threshold) return false;
  const cyan = green >= 145 && blue >= 145 && green > red * 1.2;
  const magenta = red >= 145 && blue >= 135 && blue > green * 1.2;
  const blueEffect = blue >= 150 && blue > green * 1.35 && blue > red * 1.35;
  return cyan || magenta || blueEffect;
}

export function robotBodySpriteBounds(
  imageData,
  frameCount = ROBOT_FRAME_COUNT,
  rowCount = 1,
  threshold = 16,
) {
  const visible = visibleSpriteBounds(imageData, frameCount, rowCount, threshold);
  const { data, width, height } = imageData;
  const bounds = [];

  for (let row = 0; row < rowCount; row += 1) {
    const cellTop = Math.floor(row * height / rowCount);
    const cellBottom = Math.floor((row + 1) * height / rowCount);
    for (let frame = 0; frame < frameCount; frame += 1) {
      const cellLeft = Math.floor(frame * width / frameCount);
      const cellRight = Math.floor((frame + 1) * width / frameCount);
      const bound = {
        x: cellRight - cellLeft,
        y: cellBottom - cellTop,
        right: -1,
        bottom: -1,
      };
      for (let y = cellTop; y < cellBottom; y += 1) {
        for (let x = cellLeft; x < cellRight; x += 1) {
          const offset = (y * width + x) * 4;
          if (
            data[offset + 3] < threshold
            || isRobotActionEffectPixel(
              data[offset],
              data[offset + 1],
              data[offset + 2],
              data[offset + 3],
              threshold,
            )
          ) continue;
          const localX = x - cellLeft;
          const localY = y - cellTop;
          bound.x = Math.min(bound.x, localX);
          bound.y = Math.min(bound.y, localY);
          bound.right = Math.max(bound.right, localX);
          bound.bottom = Math.max(bound.bottom, localY);
        }
      }
      const body = bound.right < bound.x || bound.bottom < bound.y
        ? null
        : {
          x: bound.x,
          y: bound.y,
          width: bound.right - bound.x + 1,
          height: bound.bottom - bound.y + 1,
        };
      bounds.push(body || visible[row * frameCount + frame]);
    }
  }

  return bounds;
}

export function spriteBodyDestinationFor(
  visibleBounds,
  bodyBounds,
  anchorX,
  feetY,
  bodyDestinationHeight = ROBOT_BODY_DESTINATION_HEIGHT,
  bodySourceHeight = null,
  roleScale = 1,
) {
  if (
    !Number.isFinite(visibleBounds?.width)
    || !Number.isFinite(visibleBounds?.height)
    || !Number.isFinite(bodyBounds?.width)
    || !Number.isFinite(bodyBounds?.height)
    || visibleBounds.width <= 0
    || visibleBounds.height <= 0
    || bodyBounds.width <= 0
    || bodyBounds.height <= 0
  ) return null;
  const normalizedBodyHeight = Math.max(1, Number(bodyDestinationHeight) || 1);
  const normalizedSourceHeight = Math.max(
    1,
    Number(bodySourceHeight) || bodyBounds.height,
  );
  const scale = normalizedBodyHeight / normalizedSourceHeight
    * Math.max(0.01, Number(roleScale) || 1);
  const bodyCenterX = bodyBounds.x + bodyBounds.width / 2;
  const bodyBottom = bodyBounds.y + bodyBounds.height;
  const left = Number(anchorX) + (visibleBounds.x - bodyCenterX) * scale;
  const top = Number(feetY) + (visibleBounds.y - bodyBottom) * scale;
  const destination = Object.freeze({
    left,
    top,
    width: visibleBounds.width * scale,
    height: visibleBounds.height * scale,
    scale,
    body: Object.freeze({
      left: Number(anchorX) - bodyBounds.width * scale / 2,
      top: Number(feetY) - bodyBounds.height * scale,
      width: bodyBounds.width * scale,
      height: bodyBounds.height * scale,
    }),
  });
  return destination;
}

export function spriteDestinationFor(
  sourceBounds,
  anchorX,
  bottom,
  destinationHeight = 92,
  cellWidth = sourceBounds?.width,
  cellHeight = sourceBounds?.height,
) {
  if (
    !Number.isFinite(sourceBounds?.width)
    || !Number.isFinite(sourceBounds?.height)
    || sourceBounds.width <= 0
    || sourceBounds.height <= 0
  ) return null;
  const height = Math.max(1, Number(destinationHeight) || 1);
  const normalizedCellWidth = Math.max(1, Number(cellWidth) || sourceBounds.width);
  const normalizedCellHeight = Math.max(1, Number(cellHeight) || sourceBounds.height);
  const cellRenderWidth = height * normalizedCellWidth / normalizedCellHeight;
  const cellRenderHeight = height;
  const left = Number(anchorX) - cellRenderWidth / 2
    + (Number(sourceBounds.x) || 0) / normalizedCellWidth * cellRenderWidth;
  const top = Number(bottom) - cellRenderHeight
    + (Number(sourceBounds.y) || 0) / normalizedCellHeight * cellRenderHeight;
  return Object.freeze({
    left,
    top,
    width: sourceBounds.width / normalizedCellWidth * cellRenderWidth,
    height: sourceBounds.height / normalizedCellHeight * cellRenderHeight,
  });
}

export function stripOfficeAgentNamePrefix(value) {
  return typeof value === 'string'
    ? value.replace(/^Aro · /, '')
    : value;
}

export function normalizeOfficeAgentName(value, fallback = 'Unknown') {
  if (typeof value !== 'string') return fallback;
  return stripOfficeAgentNamePrefix(value)
    .trim()
    .slice(0, 120) || fallback;
}

function officeDisplayText(value, maxLength) {
  const text = stripOfficeAgentNamePrefix(String(value || '')).trim();
  return maxLength === undefined ? text : text.slice(0, maxLength);
}

export function statusPresentation(status) {
  return STATUS_PRESENTATION[STATUSES.has(status) ? status : 'idle'];
}

export function agentLabelSecondaryText(agent, presentation = statusPresentation(agent?.status)) {
  if (characterRoleForAgent(agent) !== 'coordinator') return 'Open subagent chat';
  return officeDisplayText(agent.task || agent.detail || presentation.action);
}

export function hashAgentId(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function assignStationSlots(agentIds, capacity = STATIONS.length) {
  const ids = [...new Set(agentIds)].sort((a, b) => {
    const difference = hashAgentId(a) - hashAgentId(b);
    return difference || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
  });
  const assignments = new Map();
  const available = Math.max(1, capacity | 0);
  const occupied = new Set();

  for (const id of ids) {
    let slot = hashAgentId(id) % available;
    for (let attempt = 0; attempt < available && occupied.has(slot); attempt += 1) {
      slot = (slot + 1) % available;
    }
    if (occupied.has(slot)) slot = assignments.size % available;
    assignments.set(id, slot);
    occupied.add(slot);
  }
  return assignments;
}

export function normalizeDomain(value) {
  return AGENT_DOMAINS.find((domain) => domain.toLowerCase() === String(value).toLowerCase())
    ?? 'General';
}

export function domainPadCenterFor(domain) {
  const normalized = normalizeDomain(domain);
  const center = AGENT_DOMAIN_PAD_CENTERS[normalized];
  return center
    ? Object.freeze({ x: center[0], y: center[1], domain: normalized })
    : null;
}

export function domainWorkPointFor(domain) {
  const normalized = normalizeDomain(domain);
  const padCenter = domainPadCenterFor(normalized);
  if (padCenter) return padCenter;
  const point = DOMAIN_WORK_SPOTS.find((entry) => entry.domain === normalized);
  return Object.freeze({ x: point.x, y: point.y, domain: point.domain });
}

export function domainCenterFor(domain) {
  return domainPadCenterFor(domain) ?? domainWorkPointFor(domain);
}

export function clampDomainAgentPosition(position, domain, radius = DOMAIN_PAD_AGENT_RADIUS) {
  const center = domainPadCenterFor(domain) ?? domainWorkPointFor(domain);
  const boundedRadius = Math.max(0, Math.min(DOMAIN_AREA_RADIUS, Number(radius) || 0));
  const x = Number(position?.x);
  const y = Number(position?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return Object.freeze({ x: center.x, y: center.y, slot: position?.slot ?? 0 });
  }
  let dx = x - center.x;
  let dy = y - center.y;
  const distance = Math.hypot(dx, dy);
  if (distance > boundedRadius && distance > 0) {
    const scale = (boundedRadius - 1) / distance;
    dx *= scale;
    dy *= scale;
  }
  return Object.freeze({
    x: Math.round(center.x + dx),
    y: Math.round(center.y + dy),
    ...(position && Object.hasOwn(position, 'slot') ? { slot: position.slot } : {}),
  });
}

export function agentTargetsCollide(
  left,
  right,
  { horizontal = 48, vertical = 44 } = {},
) {
  return Boolean(
    left
    && right
    && Math.abs(Number(left.x) - Number(right.x)) < horizontal
    && Math.abs(Number(left.y) - Number(right.y)) < vertical,
  );
}

export function coordinatorInteractionSlotFor(approach, occupied = []) {
  const approachX = Number.isFinite(Number(approach?.x))
    ? Number(approach.x)
    : DISPATCH_INTERACTION_POINT.x;
  const approachY = Number.isFinite(Number(approach?.y))
    ? Number(approach.y)
    : DISPATCH_INTERACTION_POINT.y;
  const blockers = [...occupied].filter((target) =>
    Number.isFinite(Number(target?.x)) && Number.isFinite(Number(target?.y)));
  return [...COORDINATOR_INTERACTION_SLOTS]
    .sort((left, right) => {
      const leftDistance = Math.hypot(left.x - approachX, left.y - approachY);
      const rightDistance = Math.hypot(right.x - approachX, right.y - approachY);
      return leftDistance - rightDistance || left.slot - right.slot;
    })
    .find((slot) => blockers.every((target) => !agentTargetsCollide(slot, target)))
    ?? null;
}

const ACTIVE_DISPATCH_RESERVATION_PHASES = Object.freeze([
  'dispatch-outbound',
  'dispatch-attention',
  'dispatch-return',
]);

export function allocateCoordinatorInteractionSlots(records) {
  const stableRecords = [...records].sort((left, right) =>
    String(left.agentId).localeCompare(String(right.agentId)));
  const allocations = new Map();
  const occupied = [];
  const coordinators = new Set(
    stableRecords
      .filter((record) => record.role === 'coordinator')
      .map((record) => record.agentId),
  );

  for (const record of stableRecords) {
    if (coordinators.has(record.agentId)) continue;
    const movement = record.movement;
    const reservation = movement?.dispatchReservation;
    if (
      reservation
      && ACTIVE_DISPATCH_RESERVATION_PHASES.includes(movement.phase)
    ) {
      const stableReservation = Object.freeze({
        x: reservation.x,
        y: reservation.y,
        slot: reservation.slot,
      });
      allocations.set(record.agentId, stableReservation);
      occupied.push(stableReservation);
    }
  }

  for (const record of stableRecords) {
    if (coordinators.has(record.agentId) || allocations.has(record.agentId)) continue;
    const movement = record.movement;
    const requestingDispatchSlot = (
      record.stage === 'dispatch'
      && !['failed', 'cancelled'].includes(record.status)
      && (
        !movement
        || movement.lastStage !== 'dispatch'
        || movement.phase === 'dispatch-deferred'
      )
    );
    if (!requestingDispatchSlot) continue;
    const blockers = [
      ...occupied,
      ...stableRecords
        .filter((other) => other.agentId !== record.agentId)
        .flatMap((other) => [
          other.movement ?? other,
          other.target,
        ])
        .filter(Boolean),
    ];
    const approach = movement ?? record;
    const slot = coordinatorInteractionSlotFor(approach, blockers);
    allocations.set(record.agentId, slot);
    if (slot) occupied.push(slot);
  }
  return allocations;
}

function clampTarget(target, slot) {
  return Object.freeze({
    x: Math.max(64, Math.min(OFFICE_WIDTH - 64, target.x)),
    y: Math.max(96, Math.min(OFFICE_HEIGHT - 64, target.y)),
    slot,
  });
}

function activityTargetFor(role, activity, slot = 0) {
  if (role !== 'judge' && role !== 'specialist') return null;
  const stationKind = activity === 'terminal' ? 'terminal'
    : ['search', 'read', 'edit'].includes(activity) ? activity
      : 'specialist';
  const stationIndex = {
    search: 0,
    read: 1,
    edit: 2,
    terminal: 3,
    specialist: 5,
    judge: 4,
  }[role === 'judge' ? 'judge' : stationKind];
  const [stationX, stationY] = STATIONS[stationIndex];
  const activityOffsets = {
    search: [-18, 0],
    read: [0, 0],
    edit: [18, 0],
    terminal: [0, 18],
  };
  const [offsetX, offsetY] = activityOffsets[activity] || activityOffsets.edit;
  return Object.freeze({ x: stationX + offsetX, y: stationY + offsetY, slot });
}

export function activityKindForAgent(agent) {
  const history = Array.isArray(agent?.activityHistory) ? agent.activityHistory : [];
  const latestKind = String(history.at(-1)?.kind || '').toLowerCase();
  if (['open', 'inspect'].includes(latestKind)) return 'read';
  if (latestKind === 'implement') return 'edit';
  if (latestKind === 'command') return 'terminal';
  if (latestKind === 'assess') return 'review';
  if (['search', 'read', 'edit', 'terminal', 'review', 'attention'].includes(latestKind)) {
    return latestKind;
  }
  if (['idle', 'complete', 'completed', 'error', 'cancelled'].includes(latestKind)) return '';
  if (agent?.status === 'idle' || isTerminalAgentStatus(agent?.status)) return '';
  const value = `${agent?.task || ''} ${agent?.detail || ''}`.toLowerCase();
  if (
    characterRoleForAgent(agent) === 'coordinator'
    && (
      ['agent', 'dispatch', 'delegate', 'route', 'routing', 'management'].includes(latestKind)
      || /\b(dispatch|delegate|route|routing|manage|management)\w*\b/.test(value)
    )
  ) return 'task-executing';
  if (/\b(review|evaluate|assess|audit|verify|judge)\w*\b/.test(value)) return 'review';
  if (/\b(search|find|lookup|inspect)\w*\b/.test(value)) return 'search';
  if (/\b(read|review|open|view|document)\w*\b/.test(value)) return 'read';
  if (/\b(command|terminal|run|test|build|lint)\w*\b/.test(value)) return 'terminal';
  if (/\b(edit|implement|write|fix|update|patch)\w*\b/.test(value)) return 'edit';
  return 'edit';
}

export function separateAgentTargets(records) {
  const stableRecords = [...records].sort((left, right) => {
    const leftAro = left.role === 'coordinator'
      && /^aro(?:$|[\s._:-])/.test(String(left.agentId).toLowerCase());
    const rightAro = right.role === 'coordinator'
      && /^aro(?:$|[\s._:-])/.test(String(right.agentId).toLowerCase());
    return Number(rightAro) - Number(leftAro)
      || Number(right.role === 'coordinator') - Number(left.role === 'coordinator')
      || String(left.agentId).localeCompare(String(right.agentId));
  });
  const offsets = [
    [0, 0],
    [-116, 0],
    [116, 0],
    [0, -76],
    [0, 76],
    [-116, -76],
    [116, -76],
    [-116, 76],
    [116, 76],
  ];
  const occupied = [];
  const targets = new Map();
  for (const record of stableRecords) {
    const base = record.target ?? record;
    const candidates = [...offsets];
    for (let ring = 2; ring <= 5; ring += 1) {
      candidates.push(
        [-116 * ring, 0],
        [116 * ring, 0],
        [0, -76 * ring],
        [0, 76 * ring],
      );
    }
    const target = candidates
      .map(([x, y]) => {
        const candidate = clampTarget({
          x: Number(base.x) + x,
          y: Number(base.y) + y,
        }, base.slot ?? record.slot ?? 0);
        return record.role === 'specialist'
          ? clampDomainAgentPosition(candidate, base.domain ?? record.domain)
          : candidate;
      })
      .find((candidate) => {
        const domainCenter = domainPadCenterFor(base.domain ?? record.domain)
          ?? domainWorkPointFor(base.domain ?? record.domain);
        const distance = Math.hypot(candidate.x - domainCenter.x, candidate.y - domainCenter.y);
        const staysInRoleArea = record.role === 'specialist'
          ? distance <= DOMAIN_AREA_RADIUS
          : record.role === 'judge'
            ? distance >= DOMAIN_AREA_RADIUS
            : true;
        return occupied.every((other) => !agentTargetsCollide(candidate, other))
          && stationSafePosition(candidate)
          && staysInRoleArea;
      });
    const resolved = target
      ?? (record.role === 'specialist'
        ? clampDomainAgentPosition(
          clampTarget(base, base.slot ?? record.slot ?? 0),
          base.domain ?? record.domain,
        )
        : clampTarget(base, base.slot ?? record.slot ?? 0));
    targets.set(record.agentId, resolved);
    occupied.push(resolved);
  }
  return targets;
}

function stationPosition(slot) {
  const [x, y] = STATIONS[slot % STATIONS.length];
  const overflow = Math.floor(slot / STATIONS.length);
  return {
    x: x + (overflow % 2 ? 18 : -18),
    y: y - overflow * 8,
    slot,
  };
}

export function agentPositionFor(
  role,
  stage,
  slot = 0,
  status = '',
  activity = '',
  domain = 'General',
) {
  if (role === 'coordinator') {
    return Object.freeze({
      x: COORDINATOR_STAND_POSITION.x,
      y: COORDINATOR_STAND_POSITION.y,
      slot,
    });
  }
  const normalizedDomain = normalizeDomain(domain);
  const workPoint = domainWorkPointFor(normalizedDomain);
  const slotNumber = Math.max(0, Math.floor(Number(slot) || 0));
  const direction = (slotNumber * 137.5 + 22.5) * Math.PI / 180;
  const distance = role === 'judge'
    ? DOMAIN_AREA_RADIUS + 28
    : 28 + (slotNumber % 3) * 12;
  const position = Object.freeze({
    x: Math.round(workPoint.x + Math.cos(direction) * distance),
    y: Math.round(workPoint.y + Math.sin(direction) * distance),
    domain: workPoint.domain,
    slot,
  });
  if (role === 'specialist') {
    const bounded = clampDomainAgentPosition(position, normalizedDomain);
    return Object.freeze({
      ...bounded,
      domain: workPoint.domain,
      slot,
    });
  }
  return position;
}

export function nearestDiagnosticPointFor(position) {
  const x = Number(position?.x) || 0;
  const y = Number(position?.y) || 0;
  const reachable = PERIPHERAL_DIAGNOSTIC_POINTS.filter(stationSafePosition);
  return (reachable.length ? reachable : PERIPHERAL_DIAGNOSTIC_POINTS).reduce((nearest, point) => {
    if (!nearest) return point;
    const distance = Math.hypot(point.x - x, point.y - y);
    const nearestDistance = Math.hypot(nearest.x - x, nearest.y - y);
    return distance < nearestDistance
      || (distance === nearestDistance && point.id < nearest.id)
      ? point
      : nearest;
  }, null);
}

function movementTarget(point, phase, holdMs = 0) {
  return Object.freeze({
    x: Number(point.x),
    y: Number(point.y),
    phase,
    holdMs,
  });
}

export function createAgentMovementState(agent, homeTarget, position = homeTarget, now = 0) {
  return {
    phase: 'domain',
    target: Object.freeze({ x: homeTarget.x, y: homeTarget.y }),
    homeTarget: Object.freeze({ x: homeTarget.x, y: homeTarget.y }),
    queue: [],
    phaseStartedAt: Number(now) || 0,
    lastStage: undefined,
    lastStatus: undefined,
    lastToolKey: '',
    toolCooldownUntil: 0,
    actionStartedAt: 0,
    dispatchReservation: null,
    x: Number(position?.x ?? homeTarget.x),
    y: Number(position?.y ?? homeTarget.y),
    traveledDistance: 0,
    gaitPhase: 0,
    gaitMoving: false,
    direction: 'north',
    routeKey: '',
  };
}

function restartGait(state, routeKey) {
  state.routeKey = routeKey;
  state.traveledDistance = 0;
  state.gaitPhase = 0;
}

export function transitionAgentMovement(
  movement,
  agent,
  homeTarget,
  now = 0,
  {
    parent = null,
    parentPresent = true,
    dispatchTarget = DISPATCH_INTERACTION_POINT,
  } = {},
) {
  const state = movement ?? createAgentMovementState(agent, homeTarget, homeTarget, now);
  const nextStage = agent?.stage;
  const nextStatus = agent?.status;
  const stageEntered = nextStage === 'dispatch' && state.lastStage !== 'dispatch';
  const failureEntered = nextStatus === 'failed' && state.lastStatus !== 'failed';
  const stopped = nextStatus === 'cancelled';
  const activeTool = activeToolActivityFor(agent);
  const toolKey = activeTool?.key || '';
  const toolEntered = Boolean(
    toolKey
    && toolKey !== state.lastToolKey
    && Number(now) >= Number(state.toolCooldownUntil || 0),
  );
  const childRunning = Boolean(
    agent?.parentAgentId
    && nextStatus === 'running'
    && parent
    && parentPresent
    && !isTerminalAgentStatus(parent.agent?.status),
  );
  const childReturning = Boolean(
    agent?.parentAgentId
    && !stopped
    && (
      (
        (!parentPresent || !parent)
        && (
          state.phase === 'parent-follow'
          || state.phase === 'parent-return'
          || nextStatus !== 'running'
        )
      )
      || (
        ['parent-follow', 'parent-return'].includes(state.phase)
        && isTerminalAgentStatus(nextStatus)
      )
    ),
  );
  state.homeTarget = Object.freeze({ x: homeTarget.x, y: homeTarget.y });

  if (stopped) {
    state.target = movementTarget({ x: state.x, y: state.y }, 'frozen');
    state.phase = 'frozen';
    state.queue = [];
  } else if (failureEntered) {
    const diagnostic = nearestDiagnosticPointFor(state);
    restartGait(state, 'diagnostic');
    state.phase = 'diagnostic-outbound';
    state.target = movementTarget(diagnostic, 'diagnostic-outbound');
    state.queue = [movementTarget(diagnostic, 'diagnostic', 0)];
    state.phaseStartedAt = Number(now) || 0;
  } else if (
    nextStatus === 'failed'
    && ['diagnostic-outbound', 'diagnostic'].includes(state.phase)
  ) {
    // A repeated failed snapshot is intentionally a no-op until retention removes it.
  } else if (
    (stageEntered || state.phase === 'dispatch-deferred')
    && nextStatus !== 'failed'
  ) {
    if (
      dispatchTarget
      && Number.isFinite(Number(dispatchTarget.x))
      && Number.isFinite(Number(dispatchTarget.y))
    ) {
      restartGait(state, 'dispatch');
      state.phase = 'dispatch-outbound';
      state.target = movementTarget(dispatchTarget, 'dispatch-outbound');
      state.queue = [
        movementTarget(dispatchTarget, 'dispatch-attention', DISPATCH_VISIT_DURATION_MS),
        movementTarget(homeTarget, 'dispatch-return'),
        movementTarget(homeTarget, 'domain', 0),
      ];
      state.dispatchReservation = Object.freeze({
        x: Number(dispatchTarget.x),
        y: Number(dispatchTarget.y),
        slot: Number.isFinite(Number(dispatchTarget.slot))
          ? Number(dispatchTarget.slot)
          : 0,
      });
    } else {
      state.target = movementTarget(homeTarget, 'dispatch-deferred');
      state.phase = 'dispatch-deferred';
      state.queue = [];
      state.dispatchReservation = null;
    }
    state.phaseStartedAt = Number(now) || 0;
  } else if (childReturning) {
    state.phase = 'parent-return';
    state.target = movementTarget(homeTarget, 'parent-return');
    state.queue = [movementTarget(homeTarget, 'domain')];
  } else if (childRunning) {
    const waypoint = sharedCollaborationWaypoint(parent, state, homeTarget);
    if (waypoint) {
      const routeKey = `parent:${agent.parentAgentId}`;
      if (state.routeKey !== routeKey) restartGait(state, routeKey);
      state.phase = 'parent-follow';
      state.target = movementTarget(waypoint, 'parent-follow');
      state.queue = [];
    }
  } else if (toolEntered) {
    const station = toolStationTargetFor(agent, homeTarget);
    state.lastToolKey = toolKey;
    state.actionStartedAt = Number(now) || 0;
    restartGait(state, `tool:${toolKey}`);
    state.phase = 'tool-outbound';
    state.target = movementTarget(station, 'tool-active');
    state.queue = [];
  } else if (
    state.lastToolKey
    && !toolKey
    && ['tool-outbound', 'tool-active'].includes(state.phase)
  ) {
    state.toolCooldownUntil = Number(now) + TOOL_MOVEMENT_COOLDOWN_MS;
    state.phase = 'tool-return';
    state.target = movementTarget(homeTarget, 'domain');
    state.queue = [];
  } else if (nextStatus === 'idle') {
    state.target = movementTarget({ x: state.x, y: state.y }, 'domain');
    state.phase = 'idle';
    state.queue = [];
  } else if (state.phase === 'dispatch-deferred') {
    state.target = movementTarget(homeTarget, 'domain');
    state.phase = 'domain';
    state.queue = [];
  } else if (state.phase === 'dispatch-return' || state.phase === 'domain') {
    state.target = movementTarget(homeTarget, state.phase);
  } else {
    for (let index = state.queue.length - 1; index >= 0; index -= 1) {
      if (!state.queue[index].phase.startsWith('dispatch-return')
        && state.queue[index].phase !== 'domain') continue;
      state.queue[index] = movementTarget(homeTarget, state.queue[index].phase);
      break;
    }
  }

  state.lastStage = nextStage;
  state.lastStatus = nextStatus;
  if (!ACTIVE_DISPATCH_RESERVATION_PHASES.includes(state.phase)) {
    state.dispatchReservation = null;
  }
  return state;
}

export function advanceAgentMovement(movement, now, deltaMs) {
  const state = movement;
  if (!state) return movement;
  const elapsed = Math.max(0, Number(deltaMs) || 0);
  const timestamp = Number(now) || 0;
  const target = state.target;

  if (state.phase === 'dispatch-attention') {
    state.gaitMoving = false;
    const holdMs = Number(state.target?.holdMs) || DISPATCH_VISIT_DURATION_MS;
    if (timestamp - state.phaseStartedAt >= holdMs) {
      state.target = state.queue.shift() || movementTarget(state.homeTarget, 'domain');
      state.phase = state.target.phase;
      state.phaseStartedAt = timestamp;
    }
    return state;
  }
  if (
    ['diagnostic', 'tool-active', 'idle', 'frozen', 'dispatch-deferred']
      .includes(state.phase)
  ) {
    state.gaitMoving = false;
    return state;
  }

  // Derive the heading before moving; arrival collapses the movement vector.
  state.direction = walkingDirectionForMovement(state);
  state.gaitMoving = [
    'dispatch-outbound',
    'dispatch-return',
    'diagnostic-outbound',
    'parent-follow',
    'parent-return',
    'tool-outbound',
    'tool-return',
  ].includes(state.phase);

  const distance = Math.hypot(target.x - state.x, target.y - state.y);
  const step = AGENT_MOVEMENT_SPEED_PX_PER_SECOND * elapsed / 1000;
  if (distance <= Math.max(0.5, step)) {
    const actualDelta = Math.hypot(target.x - state.x, target.y - state.y);
    state.x = target.x;
    state.y = target.y;
    state.traveledDistance = Number(state.traveledDistance || 0) + actualDelta;
    state.gaitPhase = state.traveledDistance % ROBOT_WALKING_STRIDE_PX;
    state.target = state.queue.shift()
      || movementTarget(
        state.target,
        target.phase === 'tool-active' ? 'tool-active' : 'domain',
      );
    state.phase = state.target.phase;
    state.phaseStartedAt = timestamp;
    if (state.phase === 'domain') {
      state.target = movementTarget(state.homeTarget, 'domain');
      state.queue = [];
      state.dispatchReservation = null;
    } else if (state.phase === 'diagnostic') {
      state.queue = [];
    }
    state.gaitMoving = [
      'dispatch-outbound',
      'dispatch-return',
      'diagnostic-outbound',
      'parent-follow',
      'parent-return',
      'tool-outbound',
      'tool-return',
    ].includes(state.phase);
    return state;
  }
  if (step > 0) {
    const oldX = state.x;
    const oldY = state.y;
    state.x += (target.x - state.x) / distance * step;
    state.y += (target.y - state.y) / distance * step;
    const actualDelta = Math.hypot(state.x - oldX, state.y - oldY);
    state.traveledDistance = Number(state.traveledDistance || 0) + actualDelta;
    state.gaitPhase = state.traveledDistance % ROBOT_WALKING_STRIDE_PX;
  }
  return state;
}

export function movementPoseFor(state) {
  if (state?.phase === 'dispatch-attention') return 'attention';
  if (state?.phase === 'diagnostic' || state?.phase === 'diagnostic-outbound') return 'read';
  if (state?.phase === 'parent-follow' || state?.phase === 'parent-return') return 'attention';
  return '';
}

export function walkingDirectionForMovement(state) {
  const dx = Number.isFinite(Number(state?.dx))
    ? Number(state.dx)
    : Number(state?.target?.x) - Number(state?.x);
  const dy = Number.isFinite(Number(state?.dy))
    ? Number(state.dy)
    : Number(state?.target?.y) - Number(state?.y);
  if (Number.isFinite(dx) && Number.isFinite(dy) && (dx || dy)) {
    if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'WEST' : 'EAST';
    return dy < 0 ? 'NORTH' : 'SOUTH';
  }
  const stored = String(
    state?.direction || state?.movementDirection || '',
  ).toUpperCase();
  return ['NORTH', 'SOUTH', 'EAST', 'WEST'].includes(stored) ? stored : 'NORTH';
}

export function facingDirectionFor(currentX, targetX, previousDirection = 1) {
  const delta = Number(targetX) - Number(currentX);
  if (Math.abs(delta) < 0.5 || !Number.isFinite(delta)) {
    return previousDirection < 0 ? -1 : 1;
  }
  return delta < 0 ? -1 : 1;
}

export function judgeReviewTargetFor(specialists) {
  const specialist = specialists.find(
    (agent) => agent.status === 'running' || agent.stage === 'running' || agent.stage === 'review',
  );
  if (!specialist) return null;
  return Object.freeze({
    x: specialist.x - 34,
    y: specialist.y - 22,
  });
}

function segmentIntersectsBounds(start, end, bounds, clearance = 0) {
  const minX = bounds.left - clearance;
  const maxX = bounds.right + clearance;
  const minY = bounds.top - clearance;
  const maxY = bounds.bottom + clearance;
  let near = 0;
  let far = 1;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  for (const [origin, direction, minimum, maximum] of [
    [start.x, dx, minX, maxX],
    [start.y, dy, minY, maxY],
  ]) {
    if (direction === 0) {
      if (origin < minimum || origin > maximum) return false;
      continue;
    }
    let first = (minimum - origin) / direction;
    let last = (maximum - origin) / direction;
    if (first > last) [first, last] = [last, first];
    near = Math.max(near, first);
    far = Math.min(far, last);
    if (near > far) return false;
  }
  return far >= 0 && near <= 1;
}

export function stationSafePosition(position) {
  if (!position) return false;
  const point = { x: Number(position.x), y: Number(position.y) };
  return Number.isFinite(point.x)
    && Number.isFinite(point.y)
    && point.x >= 0
    && point.x <= OFFICE_WIDTH
    && point.y >= 0
    && point.y <= OFFICE_HEIGHT
    && !OFFICE_OBJECT_BOUNDS.some(({ bounds }) =>
      point.x >= bounds.left
      && point.x <= bounds.right
      && point.y >= bounds.top
      && point.y <= bounds.bottom);
}

export function agentRouteFor(start, target) {
  return Object.freeze([]);
}

export function agentRoutePointFor(start, target) {
  const targetX = Number(target?.x);
  const targetY = Number(target?.y);
  const safeTargetX = Number.isFinite(targetX) ? targetX : COORDINATOR_STAND_POSITION.x;
  const safeTargetY = Number.isFinite(targetY) ? targetY : COORDINATOR_STAND_POSITION.y;
  return Object.freeze({ x: safeTargetX, y: safeTargetY, direct: true });
}

function polygon(context, points, fill, stroke) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1.5;
    context.stroke();
  }
}

function line(context, points, color, width = 2) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke();
}

function text(context, value, x, y, options = {}) {
  context.font = `${options.bold ? '700 ' : ''}${options.size || 13}px ui-monospace, monospace`;
  context.textAlign = options.align || 'center';
  context.textBaseline = 'middle';
  context.fillStyle = options.color || '#dceaf4';
  const transform = context.getTransform?.();
  const xScale = Math.abs(transform?.a || 1);
  const yScale = Math.abs(transform?.d || 1);
  const crispX = Number.isFinite(xScale)
    ? Math.round(x * xScale) / xScale
    : Math.round(x);
  const crispY = Number.isFinite(yScale)
    ? Math.round(y * yScale) / yScale
    : Math.round(y);
  context.fillText(String(value), crispX, crispY);
}

function rect(context, x, y, width, height, color, radius = 0) {
  context.fillStyle = color;
  if (!radius) {
    context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    return;
  }
  context.beginPath();
  context.roundRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height), radius);
  context.fill();
}

function truncate(value, max = 20) {
  const string = String(value || '');
  return string.length > max ? `${string.slice(0, max - 1)}…` : string;
}

function drawActivityIcon(context, icon, x, y, scale, color) {
  context.save();
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 1.25 * scale;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  if (icon === 'search') {
    context.arc(x - 1 * scale, y - 1 * scale, 3.5 * scale, 0, Math.PI * 2);
    context.moveTo(x + 1.8 * scale, y + 1.8 * scale);
    context.lineTo(x + 5.2 * scale, y + 5.2 * scale);
  } else if (icon === 'read' || icon === 'open') {
    context.roundRect(x - 5 * scale, y - 5 * scale, 10 * scale, 11 * scale, 1.2 * scale);
    context.moveTo(x - 2.5 * scale, y - 1.5 * scale);
    context.lineTo(x + 2.5 * scale, y - 1.5 * scale);
    context.moveTo(x - 2.5 * scale, y + 1.5 * scale);
    context.lineTo(x + 2.5 * scale, y + 1.5 * scale);
  } else if (icon === 'edit') {
    context.moveTo(x - 4.5 * scale, y + 4.5 * scale);
    context.lineTo(x + 3.5 * scale, y - 3.5 * scale);
    context.lineTo(x + 5 * scale, y - 2 * scale);
    context.lineTo(x - 3 * scale, y + 6 * scale);
    context.closePath();
  } else if (icon === 'terminal') {
    context.moveTo(x - 4 * scale, y - 3.5 * scale);
    context.lineTo(x, y);
    context.lineTo(x - 4 * scale, y + 3.5 * scale);
    context.moveTo(x + 1 * scale, y + 3.5 * scale);
    context.lineTo(x + 5 * scale, y + 3.5 * scale);
  } else if (icon === 'agent') {
    context.arc(x, y - 3 * scale, 2.2 * scale, 0, Math.PI * 2);
    context.moveTo(x - 4.5 * scale, y + 5 * scale);
    context.arc(x, y + 2 * scale, 4.5 * scale, Math.PI, Math.PI * 2);
  } else if (icon === 'complete') {
    context.moveTo(x - 4.5 * scale, y);
    context.lineTo(x - 1 * scale, y + 3.5 * scale);
    context.lineTo(x + 5 * scale, y - 4 * scale);
  } else if (icon === 'error') {
    context.moveTo(x - 4 * scale, y - 4 * scale);
    context.lineTo(x + 4 * scale, y + 4 * scale);
    context.moveTo(x + 4 * scale, y - 4 * scale);
    context.lineTo(x - 4 * scale, y + 4 * scale);
  } else {
    context.arc(x, y, 3.5 * scale, 0, Math.PI * 2);
    context.moveTo(x - 3.5 * scale, y);
    context.lineTo(x + 3.5 * scale, y);
  }
  context.stroke();
  context.restore();
}

function rightEllipsisCanvasText(string, availableWidth, widthOf) {
  const ellipsis = ['…', '...'].find((candidate) => widthOf(candidate) <= availableWidth) || '';
  const characters = Array.from(string);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = `${characters.slice(0, middle).join('')}${ellipsis}`;
    if (widthOf(candidate) <= availableWidth) low = middle;
    else high = middle - 1;
  }
  return `${characters.slice(0, low).join('')}${ellipsis}`;
}

function pathSpanInText(value) {
  const string = String(value || '');
  const tokenPattern = /[^\s|]+/g;
  for (const match of string.matchAll(tokenPattern)) {
    let start = match.index;
    let end = start + match[0].length;
    while (/^["'([{`]/.test(string.slice(start, end))) start += 1;
    while (/[,;)\]}'"`.]$/.test(string.slice(start, end))) end -= 1;
    const path = string.slice(start, end);
    if (!/[\\/]/.test(path) || /^[a-z][a-z0-9+.-]*:\/\/|^mailto:/i.test(path)) continue;
    return { start, end, path };
  }
  return null;
}

export function truncatePathFromLeft(value, maxWidth, measureWidth) {
  const string = String(value || '');
  const widthOf = typeof measureWidth === 'function'
    ? measureWidth
    : (candidate) => Array.from(candidate).length;
  const availableWidth = Math.max(0, Number(maxWidth) || 0);
  if (widthOf(string) <= availableWidth) return string;
  if (!/[\\/]/.test(string) || /^[a-z][a-z0-9+.-]*:\/\/|^mailto:/i.test(string)) {
    return rightEllipsisCanvasText(string, availableWidth, widthOf);
  }

  const separator = (string.match(/\\/g)?.length || 0) >= (string.match(/\//g)?.length || 0)
    ? '\\'
    : '/';
  const segments = Array.from(string.split(/[\\/]+/)).filter(Boolean);
  const ellipses = ['…', '...'];
  const lastSegment = segments.at(-1) || string;

  for (const ellipsis of ellipses) {
    if (widthOf(ellipsis) > availableWidth) continue;
    if (segments.length >= 2) {
      const twoSegments = segments.slice(-2).join(separator);
      const candidate = `${ellipsis}${separator}${twoSegments}`;
      if (widthOf(candidate) <= availableWidth) return candidate;
    }
    const oneSegment = `${ellipsis}${separator}${lastSegment}`;
    if (widthOf(oneSegment) <= availableWidth) return oneSegment;

    const characters = Array.from(lastSegment);
    let low = 0;
    let high = characters.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      const candidate = `${ellipsis}${separator}${characters.slice(-middle).join('')}`;
      if (widthOf(candidate) <= availableWidth) low = middle;
      else high = middle - 1;
    }
    if (low > 0) {
      return `${ellipsis}${separator}${characters.slice(-low).join('')}`;
    }
    if (widthOf(ellipsis) <= availableWidth) return ellipsis;
  }
  return '';
}

export function fitCanvasText(value, maxWidth, measureWidth) {
  const string = String(value || '');
  const widthOf = typeof measureWidth === 'function'
    ? measureWidth
    : (candidate) => Array.from(candidate).length;
  const availableWidth = Math.max(0, Number(maxWidth) || 0);
  if (widthOf(string) <= availableWidth) return string;

  const pathSpan = pathSpanInText(string);
  if (pathSpan) {
    const prefix = string.slice(0, pathSpan.start);
    const suffix = string.slice(pathSpan.end);
    const remainingWidth = Math.max(
      0,
      availableWidth - widthOf(prefix) - widthOf(suffix),
    );
    const candidate = `${prefix}${truncatePathFromLeft(pathSpan.path, remainingWidth, widthOf)}${suffix}`;
    if (widthOf(candidate) <= availableWidth) return candidate;
  }
  return rightEllipsisCanvasText(string, availableWidth, widthOf);
}

export function activityIconForEntry(entry) {
  const explicit = String(entry?.icon || entry?.kind || '').toLowerCase();
  if (['search', 'read', 'open', 'edit', 'terminal', 'agent', 'complete', 'error'].includes(explicit)) {
    return explicit;
  }
  const text = String(entry?.text || entry || '').toLowerCase();
  if (text.startsWith('failed:') || text.startsWith('stopped')) return 'error';
  if (text.startsWith('finished:') || text.startsWith('completed ')) return 'complete';
  if (text.startsWith('search')) return 'search';
  if (text.startsWith('read')) return 'read';
  if (text.startsWith('open')) return 'open';
  if (text.startsWith('edit')) return 'edit';
  if (
    text.startsWith('run')
    || /^(?:gh|git|npm|pnpm|yarn|dotnet|node|python)\b/.test(text)
  ) return 'terminal';
  if (
    text.startsWith('route')
    || text.startsWith('routing')
    || text.startsWith('select ')
    || text.startsWith('choos')
  ) return 'agent';
  if (text.startsWith('dispatch') || text.startsWith('delegate')) return 'agent';
  return 'activity';
}

function agentActivityHistoryEntries(agent) {
  return Array.isArray(agent?.activityHistory)
    ? agent.activityHistory
      .map((value) => {
        const raw = typeof value === 'string'
          ? { text: value }
          : value;
        const activityText = officeDisplayText(raw?.text, 500);
        if (!activityText) return null;
        return Object.freeze({
          text: activityText,
          icon: activityIconForEntry(raw),
          ...(raw?.completed === true ? { completed: true } : {}),
        });
      })
      .filter(Boolean)
    : [];
}

export function selectedAgentBubbleEntries(agent) {
  if (!agent) return [];
  const history = agentActivityHistoryEntries(agent);
  const hasActiveHistoryEntry = history.some((entry) => entry.completed !== true);
  if (history.length && (agent.status !== 'running' || hasActiveHistoryEntry)) {
    return history;
  }
  const activity = agent.status === 'running'
    ? [agent.detail, agent.task, 'Working']
      .map((value) => officeDisplayText(value, 500))
      .find(Boolean)
    : agentChatText(agent);
  if (!activity) return history;
  return [
    ...history,
    {
      text: activity,
      icon: activityIconForEntry({ text: activity }),
      ...(agent.status === 'completed' ? { completed: true } : {}),
    },
  ];
}

export function selectedAgentBubbleLines(agent) {
  return selectedAgentBubbleEntries(agent).map(({ text }) => text);
}

export function actionNameForEntry(entry) {
  const icon = activityIconForEntry(entry);
  return Object.freeze({
    search: 'Search',
    read: 'Read',
    open: 'Open',
    edit: 'Edit',
    terminal: 'Run',
    agent: 'Agent',
    complete: 'Done',
    error: 'Failed',
  })[icon] || 'Action';
}

function sameActivityEntries(left, right) {
  return left?.text === right?.text
    && left?.icon === right?.icon
    && left?.completed === right?.completed;
}

function sameActivityOccurrence(left, right) {
  return left?.text === right?.text
    && left?.icon === right?.icon;
}

export function appendAgentActionLog(existingLog, previousEntries, nextEntries, now) {
  const before = Array.isArray(previousEntries) ? previousEntries : [];
  const after = Array.isArray(nextEntries) ? nextEntries : [];
  const updatedLog = Array.isArray(existingLog) ? [...existingLog] : [];
  let overlap = Math.min(before.length, after.length);
  while (overlap > 0) {
    const oldTail = before.slice(before.length - overlap);
    const newHead = after.slice(0, overlap);
    if (oldTail.every((entry, index) => sameActivityOccurrence(entry, newHead[index]))) break;
    overlap -= 1;
  }
  let searchBefore = updatedLog.length;
  const previousLogIndexes = new Array(before.length);
  for (let index = before.length - 1; index >= 0; index -= 1) {
    const loggedIndex = updatedLog.findLastIndex(
      (candidate, candidateIndex) =>
        candidateIndex < searchBefore
        && sameActivityEntries(candidate, before[index]),
    );
    if (loggedIndex >= 0) {
      previousLogIndexes[index] = loggedIndex;
      searchBefore = loggedIndex;
    }
  }
  const additions = [];
  let changeIndex = 0;
  after.forEach((entry, index) => {
    const previousIndex = index < overlap
      ? before.length - overlap + index
      : -1;
    const previous = previousIndex >= 0 ? before[previousIndex] : null;
    if (previous && sameActivityEntries(previous, entry)) return;
    const next = Object.freeze({
      ...entry,
      name: actionNameForEntry(entry),
      observedAt: Number(now) + changeIndex,
    });
    changeIndex += 1;
    const loggedIndex = previousLogIndexes[previousIndex];
    if (Number.isInteger(loggedIndex)) updatedLog[loggedIndex] = next;
    else additions.push(next);
  });
  return Object.freeze([
    ...updatedLog,
    ...additions,
  ]);
}

export function activeAgentActionLog(log, now, durationMs = ACTION_LABEL_DURATION_MS) {
  return (Array.isArray(log) ? log : [])
    .filter((entry) =>
      Number.isFinite(entry?.observedAt)
      && Number(now) - entry.observedAt < durationMs);
}

function agentActionIsRunning(agent, entry) {
  return !agentActionIsSettled(entry)
    && entry?.icon !== 'error'
    && (!agent?.status || agent.status === 'running');
}

function agentActionHasKnownFailure(entry) {
  return entry?.icon === 'error' && /^failed:\s*/i.test(String(entry?.text || ''));
}

function agentActionIsSettled(entry) {
  return entry?.completed === true || agentActionHasKnownFailure(entry);
}

function runningAgentFallbackEntry(agent) {
  if (agent?.status !== 'running') return null;
  const latestHistory = Array.isArray(agent?.activityHistory)
    ? agent.activityHistory.at(-1)
    : null;
  if (
    latestHistory
    && agentActionHasKnownFailure({
      ...latestHistory,
      icon: activityIconForEntry(latestHistory),
    })
  ) return null;
  const text = [agent?.detail, agent?.task, 'Working']
    .map((value) => String(value || '').trim().slice(0, 500))
    .find(Boolean);
  if (!text) return null;
  return Object.freeze({
    text,
    icon: activityIconForEntry({ text }),
  });
}

function aggregateCompletedActivityText(entries) {
  const counts = new Map();
  for (const entry of entries) {
    const withoutFailurePrefix = String(entry?.text || '').replace(/^failed:\s*/i, '');
    const category = entry?.icon === 'error'
      ? activityIconForEntry({ text: withoutFailurePrefix })
      : entry?.icon;
    const aggregateCategory = {
      terminal: 'command',
      read: 'file-read',
      search: 'phrase',
      edit: 'file-edit',
      open: 'file-open',
    }[category] || 'other-step';
    counts.set(aggregateCategory, (counts.get(aggregateCategory) || 0) + 1);
  }
  const quantity = (count, singular, plural = `${singular}s`) =>
    `${count} ${count === 1 ? singular : plural}`;
  const failures = entries.filter(agentActionHasKnownFailure).length;
  const summaries = [
    failures > 0 ? `${failures} failed` : '',
    counts.has('command')
      ? `Ran ${quantity(counts.get('command'), 'command')}`
      : '',
    counts.has('file-read')
      ? `Read ${quantity(counts.get('file-read'), 'file')}`
      : '',
    counts.has('phrase')
      ? `Searched ${quantity(counts.get('phrase'), 'phrase')}`
      : '',
    counts.has('file-edit')
      ? `Edited ${quantity(counts.get('file-edit'), 'file')}`
      : '',
    counts.has('file-open')
      ? `Opened ${quantity(counts.get('file-open'), 'file')}`
      : '',
    counts.has('other-step')
      ? `Other steps ${counts.get('other-step')}`
      : '',
  ].filter(Boolean);
  return summaries.join(' · ');
}

function safeOverheadEntry(entry) {
  const text = String(entry?.text || '');
  const withoutFailurePrefix = text.replace(/^failed:\s*/i, '');
  const looksLikeTerminalPayload =
    /^running command\s*(?:—|$)/i.test(withoutFailurePrefix)
    || /^(?:gh|git|npm|pnpm|yarn|dotnet|node|python\d*|pip|cargo|go|curl|wget|pwsh|powershell|bash|sh|cmd)\b/i.test(
      withoutFailurePrefix,
    );
  const terminalEntry =
    entry?.icon === 'terminal'
    || looksLikeTerminalPayload;
  if (terminalEntry && entry?.icon !== 'error') {
    return Object.freeze({
      ...entry,
      text: 'Running command',
      icon: 'terminal',
    });
  }
  if (terminalEntry && entry?.icon === 'error') {
    return Object.freeze({
      ...entry,
      text: 'Command failed',
      icon: 'error',
    });
  }
  return entry;
}


export function overheadAgentActionEntries(
  agent,
  log = [],
  now = 0,
  durationMs = ACTION_LABEL_DURATION_MS,
) {
  const entries = selectedAgentBubbleEntries(agent);
  const logged = Array.isArray(log) ? log : [];
  let searchBefore = logged.length;
  const matches = new Array(entries.length);
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const loggedIndex = logged.findLastIndex(
      (candidate, candidateIndex) =>
        candidateIndex < searchBefore
        && sameActivityEntries(candidate, entries[index]),
    );
    if (loggedIndex >= 0) {
      matches[index] = logged[loggedIndex];
      searchBefore = loggedIndex;
    }
  }
  const enrichedEntries = entries.map((entry, index) => {
    const match = matches[index];
    return Object.freeze({
      ...entry,
      name: actionNameForEntry(entry),
      observedAt: Number.isFinite(match?.observedAt) ? match.observedAt : Number(now),
    });
  });
  const visibleEntries = enrichedEntries.filter((entry) =>
    agentActionIsRunning(agent, entry)
    || !Number.isFinite(entry.observedAt)
    || Number(now) - entry.observedAt < durationMs);
  const completedEntries = visibleEntries.filter(agentActionIsSettled);
  const aggregate = completedEntries.length > 0
    ? Object.freeze({
      text: aggregateCompletedActivityText(completedEntries),
      icon: 'complete',
      completed: true,
      name: 'Done',
      observedAt: Math.max(...completedEntries.map(({ observedAt }) => observedAt)),
      expiresAt: Math.min(
        ...completedEntries.map(({ observedAt }) => observedAt + durationMs),
      ),
    })
    : null;
  const latestCandidate = enrichedEntries.at(-1);
  let latest = latestCandidate && !agentActionIsSettled(latestCandidate) && (
    agentActionIsRunning(agent, latestCandidate)
    || !Number.isFinite(latestCandidate.observedAt)
    || Number(now) - latestCandidate.observedAt < durationMs
  ) ? latestCandidate : null;
  if (!latest && agent?.status === 'running') {
    const fallback = runningAgentFallbackEntry(agent);
    if (fallback) {
      latest = Object.freeze({
        ...fallback,
        name: actionNameForEntry(fallback),
        observedAt: Number(now),
      });
    }
  }
  const safeLatest = latest ? safeOverheadEntry(latest) : null;
  return Object.freeze(
    [aggregate, safeLatest].filter(Boolean),
  );
}

function presentationActionForStatus(status) {
  return STATUS_PRESENTATION[status]?.action || 'Waiting';
}

const AGENT_CHAT_BUBBLE_BASE_ANCHOR_OFFSET = Object.freeze({ x: 0, y: -72 });
export const AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS = Object.freeze(
  Object.fromEntries(
    Object.entries(CHARACTER_ROLE_CONFIG).map(([role, config]) => [
      role,
      config.bubbleOffset,
    ]),
  ),
);

export function agentChatBubbleAnchorOffsetFor(role) {
  return characterRoleConfigFor(role).bubbleOffset;
}

export function agentChatBubbleAnchorFor(role, x, y, renderScale = 1) {
  const roleOffset = agentChatBubbleAnchorOffsetFor(role);
  return Object.freeze({
    x: x + (AGENT_CHAT_BUBBLE_BASE_ANCHOR_OFFSET.x + roleOffset.x) * renderScale,
    y: y + (AGENT_CHAT_BUBBLE_BASE_ANCHOR_OFFSET.y - roleOffset.y) * renderScale,
  });
}

export function agentChatBubbleBottomFor(role, y, renderScale = 1) {
  return agentChatBubbleAnchorFor(role, 0, y, renderScale).y;
}

function normalizeActivityText(value) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function isGenericActivityText(value) {
  return /^(?:working|waiting|idle|running|completed|failed|cancelled|thinking|approved|attention needed|departing|local coordinator|using tool|finished agent)$/i.test(value);
}

function compactCoordinatorCardEntries(entries) {
  const seen = new Set();
  const compact = [];
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    const normalized = normalizeActivityText(entry.text);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    compact.push(entry);
    if (compact.length === COORDINATOR_CARD_ACTIVITY_LIMIT) break;
  }
  return compact.reverse();
}

export function agentCardSummary(agent) {
  if (!agent) return Object.freeze({ task: '', entries: [] });
  const task = officeDisplayText(agent.task);
  const history = agentActivityHistoryEntries(agent);
  const normalizedTask = normalizeActivityText(task);
  // An unfinished row that only restates the task adds nothing to the card;
  // completed rows stay because their checkmark records progress.
  const detailedEntries = history.filter((entry) =>
    entry.completed === true
    || !normalizedTask
    || normalizeActivityText(entry.text) !== normalizedTask);
  const entries = agent.role === 'coordinator'
    ? compactCoordinatorCardEntries(detailedEntries)
    : detailedEntries;
  return Object.freeze({
    task,
    entries,
  });
}

export function agentChatText(agent) {
  if (!agent) return '';
  const task = officeDisplayText(agent.task);
  const detail = officeDisplayText(agent.detail);
  const normalize = normalizeActivityText;
  const generic = isGenericActivityText;
  if (!detail) return generic(task) ? '' : task;
  if (!task) return generic(detail) ? '' : detail;
  if (normalize(task) === normalize(detail)) return generic(detail) ? '' : detail;
  if (generic(detail)) return generic(task) ? '' : task;
  if (generic(task)) return detail;
  if (normalize(detail).includes(normalize(task))) return detail;
  return detail;
}

export function agentChatBubbleDimensionsFor(lines, renderScale = 1) {
  const scale = Math.max(0.5, Number(renderScale) || 1);
  const lineCount = Math.max(1, Array.isArray(lines) ? lines.length : 0);
  return Object.freeze({
    width: 255 * scale,
    height: lineCount * 18 * scale,
  });
}

export function placeAgentChatBubble(
  anchor,
  width,
  height,
  obstacles = [],
  occupied = [],
  { left = 8, top = 8, right = OFFICE_WIDTH - 8, bottom = OFFICE_HEIGHT - 8 } = {},
) {
  const numericWidth = Math.max(1, Number(width) || 1);
  const numericHeight = Math.max(1, Number(height) || 1);
  const gap = 12;
  const normalizeBounds = (value) => {
    if (Number.isFinite(value?.x) && Number.isFinite(value?.width)) {
      return {
        left: Number(value.x),
        top: Number(value.y),
        right: Number(value.x) + Number(value.width),
        bottom: Number(value.y) + Number(value.height),
      };
    }
    if (
      Number.isFinite(value?.left)
      && Number.isFinite(value?.top)
      && Number.isFinite(value?.right)
      && Number.isFinite(value?.bottom)
    ) {
      return {
        left: value.left,
        top: value.top,
        right: value.right,
        bottom: value.bottom,
      };
    }
    return null;
  };
  const agentBlockers = obstacles.map(normalizeBounds).filter(Boolean);
  const bubbleBlockers = occupied.map(normalizeBounds).filter(Boolean);
  const blockers = [...agentBlockers, ...bubbleBlockers];
  const baseX = Number(anchor?.x) || 0;
  const baseBottom = Number(anchor?.bottom ?? anchor?.y) || 0;
  const candidateLefts = [
    baseX - numericWidth / 2,
    left,
    right - numericWidth,
  ];
  const candidateBottoms = [
    baseBottom,
    top + numericHeight,
    bottom,
  ];
  for (const blocker of blockers) {
    candidateLefts.push(
      blocker.left - numericWidth - gap,
      blocker.right + gap,
    );
    candidateBottoms.push(
      blocker.top - gap,
      blocker.bottom + numericHeight + gap,
    );
  }
  const intersects = (box, other) =>
    box.left < other.right
    && box.right > other.left
    && box.top < other.bottom
    && box.bottom > other.top;
  const boxesByPosition = new Map();
  for (const candidateLeft of candidateLefts) {
    const bubbleLeft = Math.max(left, Math.min(right - numericWidth, candidateLeft));
    for (const candidateBottom of candidateBottoms) {
      const safeBottom = Math.max(
        top + numericHeight,
        Math.min(bottom, candidateBottom),
      );
      const key = `${bubbleLeft}:${safeBottom}`;
      if (boxesByPosition.has(key)) continue;
      boxesByPosition.set(key, Object.freeze({
        left: bubbleLeft,
        top: safeBottom - numericHeight,
        right: bubbleLeft + numericWidth,
        bottom: safeBottom,
        x: bubbleLeft + numericWidth / 2,
      }));
    }
  }
  const boxes = [...boxesByPosition.values()].sort((first, second) =>
    Math.hypot(first.x - baseX, first.bottom - baseBottom)
    - Math.hypot(second.x - baseX, second.bottom - baseBottom)
    || first.top - second.top
    || first.left - second.left);
  const clearOfBubbles = (box) =>
    bubbleBlockers.every((blocker) => !intersects(box, blocker));
  return boxes.find((box) =>
    clearOfBubbles(box)
    && agentBlockers.every((blocker) => !intersects(box, blocker)))
    ?? boxes.find(clearOfBubbles)
    ?? null;
}

export function agentChatBubbleTailXFor(
  characterX,
  placement,
  renderScale = 1,
  tailHalfWidth = 7,
) {
  const left = Number(placement?.left);
  const right = Number(placement?.right);
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    return Number.isFinite(Number(characterX)) ? Number(characterX) : 0;
  }
  const scale = Math.max(0, Number(renderScale) || 1);
  const bubbleHalfWidth = Math.max(0, (right - left) / 2);
  const inset = Math.min(
    bubbleHalfWidth,
    Math.max(8 * scale, Math.max(0, Number(tailHalfWidth) || 0) * scale),
  );
  const safeLeft = left + inset;
  const safeRight = Math.max(safeLeft, right - inset);
  const x = Number(characterX);
  return Math.max(safeLeft, Math.min(safeRight, Number.isFinite(x) ? x : (left + right) / 2));
}

export function wrapChatLines(value, maxChars = 48, maxLines = 3) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = '';
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      let remainder = word;
      while (remainder.length > maxChars) {
        lines.push(remainder.slice(0, maxChars));
        remainder = remainder.slice(maxChars);
      }
      line = remainder;
      continue;
    }
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxChars - 1)}…`;
  }
  return lines;
}

export function agentChatBubbleRows(entries, maxChars = 48) {
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => ({
      ...entry,
      lines: wrapChatLines(entry.text, maxChars, 100),
    }))
    .filter((entry) => entry.lines.length > 0);
}

export function agentChatOpacity(
  now,
  chatAt,
  durationMs = ACTION_LABEL_DURATION_MS,
  reducedMotion = false,
  expanded = false,
) {
  if (!Number.isFinite(chatAt)) return 0;
  if (expanded) return 1;
  const elapsed = Math.max(0, Number(now) - chatAt);
  if (elapsed >= durationMs) return 0;
  if (reducedMotion) return elapsed < durationMs ? 1 : 0;
  if (elapsed < 250) return elapsed / 250;
  if (elapsed > durationMs - 1400) return (durationMs - elapsed) / 1400;
  return 1;
}

export class WorkflowOffice {
  constructor(canvas, { onSelect, debugDomains } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.onSelect = onSelect;
    this.debugDomains = debugDomains === undefined
      ? new URLSearchParams(window.location?.search || '').get('debugDomains') === '1'
      : debugDomains === true;
    this.agents = new Map();
    this.expiredIdleAgentIds = new Set();
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.selectedId = '';
    this.frame = 0;
    this.expiryTimer = 0;
    this.hitAreas = [];
    this.bubbleAreas = [];
    this.renderViewport = null;
    this.robotSprite = null;
    this.robotSpriteAssets = new Map();
    this.robotSpritePromises = new Map();
    this.robotSpriteSettled = false;
    this.backgroundImage = null;
    this.backgroundSettled = false;
    this.loadingOverlay =
      canvas.parentElement?.querySelector?.('.office-loading') || null;
    this.flow = undefined;
    this.sessionState = '';
    this.#syncLoadingState();
    this.canvas.addEventListener('click', (event) => this.#handleClick(event));
    this.motionQuery.addEventListener?.('change', (event) => {
      this.reducedMotion = event.matches;
      this.#snapMotion();
      this.draw(performance.now());
      if (!this.reducedMotion) this.#loop();
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.#loadRobotSprite();
    this.#loadBackground();
  }

  update(agents, flow, sessionState = '') {
    const observedAt = performance.now();
    this.flow = flow;
    const rawSessionState = String(sessionState || '').trim().toLowerCase();
    this.sessionState = ['stopped', 'stop', 'cancelled', 'canceled', 'cancel'].includes(rawSessionState)
      ? 'cancelled'
      : rawSessionState;
    const authoritativeState = ['idle', 'completed', 'cancelled'].includes(this.sessionState)
      ? this.sessionState
      : '';
    const incomingAgents = agents.map((agent) => {
      if (
        !authoritativeState
        || (agent.status !== 'running' && agent.status !== 'idle')
      ) return agent;
      return Object.freeze({
        ...agent,
        status: authoritativeState,
        stage: authoritativeState === 'completed'
          ? 'done'
          : authoritativeState === 'cancelled'
            ? 'review'
            : 'dispatch',
      });
    });
    const incomingIds = new Set(incomingAgents.map((agent) => agent.agentId));
    for (const id of this.expiredIdleAgentIds) {
      if (!incomingIds.has(id)) this.expiredIdleAgentIds.delete(id);
    }
    const visibleAgents = incomingAgents.filter((agent) => {
      if (!this.expiredIdleAgentIds.has(agent.agentId)) return true;
      if (agent.status === 'idle') return false;
      this.expiredIdleAgentIds.delete(agent.agentId);
      return true;
    });
    const capacity = Math.max(STATIONS.length, visibleAgents.length);
    const slots = assignStationSlots(
      visibleAgents.map((agent) => agent.agentId),
      capacity,
    );
    const currentIds = new Set(visibleAgents.map((agent) => agent.agentId));
    const newIds = new Set();
    for (const [id] of this.agents) {
      if (currentIds.has(id)) continue;
      const record = this.agents.get(id);
      this.#cancelIdleEpisode(record);
      if (this.reducedMotion) {
        this.agents.delete(id);
        if (this.selectedId === id) this.selectedId = '';
      } else if (record.presence.phase !== 'exiting') {
        record.presence = transitionAgentPresence(
          record.presence,
          'exiting',
          observedAt,
          this.reducedMotion,
        );
      }
    }
    for (const agent of visibleAgents) {
      const role = characterRoleForAgent(agent);
      const target = agentPositionFor(
        role,
        agent.stage,
        slots.get(agent.agentId),
        agent.status,
        activityKindForAgent(agent),
        agent.domain,
      );
      const previous = this.agents.get(agent.agentId);
      const baseName = normalizeOfficeAgentName(agent.name);
      const agentLabel = baseName;
      if (previous) {
        previous.presence = role === 'coordinator' && agent.status === 'cancelled'
          ? transitionAgentPresence(null, 'present', observedAt, true)
          : transitionAgentPresence(
            previous.presence,
            agent.status === 'cancelled' ? 'exiting' : 'entering',
            observedAt,
            this.reducedMotion,
          );
        const previousStage = previous.agent.stage;
        const previousSignature = [
          previous.agent.status,
          previous.agent.stage,
          previous.agent.task,
          previous.agent.detail,
          previous.agent.model,
          JSON.stringify(previous.agent.activityHistory || []),
        ].join('|');
        const nextSignature = [
          agent.status,
          agent.stage,
          agent.task,
          agent.detail,
          agent.model,
          JSON.stringify(agent.activityHistory || []),
        ].join('|');
        previous.agent = agent;
        previous.agentLabel = agentLabel;
        previous.target = target;
        if (role === 'coordinator') {
          previous.x = target.x;
          previous.y = target.y;
          previous.routeVia = [];
        }
        if (previousSignature !== nextSignature) {
          previous.chatAt = observedAt;
          previous.chatText = agentChatText(agent);
          previous.chatLines = selectedAgentBubbleLines(agent);
          const nextEntries = selectedAgentBubbleEntries(agent);
          previous.actionLog = appendAgentActionLog(
            previous.actionLog,
            previous.chatEntries,
            nextEntries,
            observedAt,
          );
          previous.chatEntries = nextEntries;
          previous.actionKind = activityKindForAgent(agent);
          previous.actionStartedAt = observedAt;
        }
        if (role !== 'coordinator') {
          previous.routeVia = [...agentRouteFor(previous, target)];
        }
        if (previousStage !== agent.stage) {
          previous.stageChangedAt = observedAt;
        }
        if (
          previous.status !== agent.status
          && agent.status !== 'cancelled'
          && this.reducedMotion
        ) {
          previous.x = target.x;
          previous.y = target.y;
        }
        previous.status = agent.status;
        this.#observeIdleEpisode(previous, observedAt);
      } else {
        newIds.add(agent.agentId);
        const record = {
          agent,
          agentLabel,
          status: agent.status,
          target,
          x: target.x,
          y: target.y,
          accent: `hsl(${hashAgentId(agent.agentId) % 360} 72% 62%)`,
          stageChangedAt: 0,
          chatAt: 0,
          chatText: '',
          chatLines: [],
          chatEntries: [],
          actionLog: [],
          actionKind: activityKindForAgent(agent),
          actionStartedAt: observedAt,
          routeVia: [],
          movement: null,
          facingDirection: 1,
          presence: transitionAgentPresence(
            null,
            role === 'coordinator' && agent.status === 'cancelled'
              ? 'present'
              : (
                agent.status === 'cancelled'
                  ? 'exiting'
                  : (this.reducedMotion ? 'present' : 'entering')
              ),
            observedAt,
            this.reducedMotion
            || (role === 'coordinator' && agent.status === 'cancelled'),
          ),
          idleStartedAt: null,
          idleDeadline: null,
          idleTimer: null,
        };
        this.agents.set(agent.agentId, record);
        this.#observeIdleEpisode(record, observedAt);
      }
    }
    const separatedTargets = separateAgentTargets(
      [...this.agents.values()].map((record) => ({
        agentId: record.agent.agentId,
        role: characterRoleForAgent(record.agent),
        domain: record.agent.domain,
        stage: record.agent.stage,
        target: record.target,
      })),
    );
    const dispatchSlotAllocations = allocateCoordinatorInteractionSlots(
      [...this.agents.values()].map((record) => ({
        agentId: record.agent.agentId,
        role: characterRoleForAgent(record.agent),
        stage: record.agent.stage,
        status: record.agent.status,
        x: record.movement?.x ?? record.x,
        y: record.movement?.y ?? record.y,
        target: separatedTargets.get(record.agent.agentId) ?? record.target,
        movement: record.movement,
      })),
    );
    for (const record of this.agents.values()) {
      const separated = separatedTargets.get(record.agent.agentId);
      if (!separated) continue;
      const targetChanged =
        record.target.x !== separated.x || record.target.y !== separated.y;
      record.target = separated;
      if (
        newIds.has(record.agent.agentId)
        || this.reducedMotion
        || characterRoleForAgent(record.agent) === 'coordinator'
      ) {
        record.x = separated.x;
        record.y = separated.y;
      } else if (
        targetChanged
        && characterRoleForAgent(record.agent) !== 'coordinator'
      ) {
        record.routeVia = [...agentRouteFor(record, separated)];
      }
      if (characterRoleForAgent(record.agent) === 'coordinator') {
        record.routeVia = [];
      } else {
        if (!record.movement) {
          record.movement = createAgentMovementState(
            record.agent,
            separated,
            { x: record.x, y: record.y },
            observedAt,
          );
        } else {
          record.movement.x = record.x;
          record.movement.y = record.y;
        }
        const parentAgentId = record.agent.parentAgentId;
        const parent = parentAgentId ? this.agents.get(parentAgentId) : null;
        record.parentPresent = Boolean(parentAgentId && currentIds.has(parentAgentId));
        transitionAgentMovement(
          record.movement,
          record.agent,
          separated,
          observedAt,
          {
            parent,
            parentPresent: record.parentPresent,
            ...(dispatchSlotAllocations.has(record.agent.agentId)
              ? { dispatchTarget: dispatchSlotAllocations.get(record.agent.agentId) }
              : {}),
          },
        );
      }
      if (newIds.has(record.agent.agentId)) {
        record.chatAt = observedAt;
        record.chatText = agentChatText(record.agent);
        record.chatLines = selectedAgentBubbleLines(record.agent);
        record.chatEntries = selectedAgentBubbleEntries(record.agent);
        record.actionLog = appendAgentActionLog(
          [],
          [],
          record.chatEntries,
          observedAt,
        );
      }
    }
    this.draw(observedAt);
  }

  select(agentId) {
    this.selectedId = agentId;
    this.draw(performance.now());
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const bounds = this.canvas.getBoundingClientRect();
    const cssWidth = bounds.width || OFFICE_WIDTH;
    const cssHeight = bounds.height || cssWidth;
    // Viewport sizing never changes the scene's logical coordinates.
    this.canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    this.canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    const viewport = officeViewportFor(this.canvas.width, this.canvas.height);
    this.renderViewport = viewport;
    this.context.setTransform(
      viewport.scale,
      0,
      0,
      viewport.scale,
      viewport.x,
      viewport.y,
    );
    this.context.imageSmoothingEnabled = true;
    this.context.imageSmoothingQuality = 'high';
    this.draw(performance.now());
  }

  draw(now) {
    if (!this.context) return;
    this.#pruneFinishedPresences(now);
    const assetsReady = this.#assetsReady();
    this.#syncLoadingState(assetsReady);
    const context = this.context;
    const viewport = this.renderViewport;
    if (!viewport) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect?.(0, 0, this.canvas.width, this.canvas.height);
    context.beginPath?.();
    context.rect?.(
      viewport.content.left,
      viewport.content.top,
      viewport.content.width,
      viewport.content.height,
    );
    context.clip?.();
    context.setTransform(
      viewport.scale,
      0,
      0,
      viewport.scale,
      viewport.x,
      viewport.y,
    );
    this.#drawScene(now);
    this.hitAreas = [];
    this.bubbleAreas = [];
    if (!assetsReady) {
      context.restore();
      return;
    }
    const records = [...this.agents.values()];
    this.#drawDomainDebugOverlay();
    const movementByRecord = new Map(
      records.map((record) => [record, this.#advanceAgent(record, now)]),
    );
    this.#drawActivityInteractions(now);
    const depthRecords = depthSortedAgents(records);
    for (const record of depthRecords) {
      this.#drawAgent(record, now, movementByRecord.get(record) === true);
    }
    for (const record of depthRecords) this.#drawAgentLabel(record);
    for (const record of depthRecords) this.#drawAgentChatBubbleFor(record, now);
    if (this.agents.size === 0) this.#drawEmpty();
    context.restore();
    this.#scheduleActivityExpiryRedraw(now);
  }

  #assetsReady() {
    return Boolean(
      (this.backgroundImage || this.backgroundSettled)
      && (this.robotSprite || this.robotSpriteSettled),
    );
  }

  #syncLoadingState(assetsReady = this.#assetsReady()) {
    if (this.loadingOverlay) this.loadingOverlay.hidden = assetsReady;
    this.canvas.setAttribute?.('aria-busy', String(!assetsReady));
  }

  #loop() {
    if (!this.#assetsReady()) return;
    globalThis.cancelAnimationFrame?.(this.frame);
    const tick = (now) => {
      this.draw(now);
      if (!this.reducedMotion) this.frame = globalThis.requestAnimationFrame?.(tick) ?? 0;
    };
    this.frame = globalThis.requestAnimationFrame?.(tick) ?? 0;
  }

  #scheduleActivityExpiryRedraw(now) {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = 0;
    }
    if (!this.reducedMotion) return;
    const drawnAt = Number.isFinite(Number(now)) ? Number(now) : performance.now();
    let expiresAt = Infinity;
    for (const record of this.agents.values()) {
      const entries = overheadAgentActionEntries(
        record.agent,
        record.actionLog,
        drawnAt,
      );
      for (const entry of entries) {
        if (agentActionIsRunning(record.agent, entry)) continue;
        if (Number.isFinite(entry.expiresAt)) {
          expiresAt = Math.min(expiresAt, entry.expiresAt);
        } else if (Number.isFinite(entry.observedAt)) {
          expiresAt = Math.min(
            expiresAt,
            entry.observedAt + ACTION_LABEL_DURATION_MS,
          );
        }
      }
    }
    if (!Number.isFinite(expiresAt)) return;
    this.expiryTimer = setTimeout(() => {
      this.expiryTimer = 0;
      this.draw(Math.max(expiresAt, performance.now()));
    }, Math.max(0, expiresAt - drawnAt));
  }

  #observeIdleEpisode(record, observedAt) {
    if (
      record.status !== 'idle'
      || characterRoleForAgent(record.agent) === 'coordinator'
    ) {
      this.#cancelIdleEpisode(record);
      return;
    }
    if (record.idleStartedAt !== null) return;

    const idleStartedAt = observedAt;
    const idleDeadline = idleStartedAt + IDLE_RETENTION_MS;
    record.idleStartedAt = idleStartedAt;
    record.idleDeadline = idleDeadline;
    const idleTimer = setTimeout(() => {
      const current = this.agents.get(record.agent.agentId);
      if (
        !current
        || current.status !== 'idle'
        || current.idleStartedAt !== idleStartedAt
        || current.idleTimer !== idleTimer
      ) {
        return;
      }
      current.idleTimer = null;
      current.idleDeadline = null;
      this.expiredIdleAgentIds.add(current.agent.agentId);
      const observedAt = performance.now();
      if (this.reducedMotion) {
        this.agents.delete(current.agent.agentId);
        if (this.selectedId === current.agent.agentId) this.selectedId = '';
      } else {
        current.presence = transitionAgentPresence(
          current.presence,
          'exiting',
          observedAt,
          false,
        );
      }
      this.draw(observedAt);
    }, Math.max(0, idleDeadline - observedAt));
    idleTimer.unref?.();
    record.idleTimer = idleTimer;
  }

  #cancelIdleEpisode(record) {
    if (record.idleTimer !== null) clearTimeout(record.idleTimer);
    record.idleStartedAt = null;
    record.idleDeadline = null;
    record.idleTimer = null;
  }

  #pruneFinishedPresences(now) {
    for (const [id, record] of this.agents) {
      const cancelledCoordinator =
        record.status === 'cancelled'
        && characterRoleForAgent(record.agent) === 'coordinator';
      if (cancelledCoordinator) {
        if (record.presence.phase !== 'present') {
          record.presence = transitionAgentPresence(null, 'present', now, true);
        }
        record.x = record.target.x;
        record.y = record.target.y;
        record.routeVia = [];
        continue;
      }
      const presence = agentPresenceAt(record.presence, now, this.reducedMotion);
      if (presence.phase !== 'exiting' || !presence.complete) continue;
      this.#cancelIdleEpisode(record);
      this.agents.delete(id);
      if (this.selectedId === id) this.selectedId = '';
    }
  }

  #snapMotion() {
    for (const record of this.agents.values()) {
      const coordinator = characterRoleForAgent(record.agent) === 'coordinator';
      const failed = !coordinator && record.status === 'failed';
      const endpoint = failed
        ? record.movement?.target
        : record.target;
      record.x = !coordinator && record.status === 'cancelled'
        ? record.x
        : endpoint?.x ?? record.x;
      record.y = !coordinator && record.status === 'cancelled'
        ? record.y
        : endpoint?.y ?? record.y;
      record.routeVia = [];
      if (record.movement) {
        record.movement.x = record.x;
        record.movement.y = record.y;
        record.movement.lastAdvancedAt = performance.now();
        if (record.movement.phase === 'dispatch-deferred') {
          record.movement.target = movementTarget(record.target, 'dispatch-deferred');
          record.movement.queue = [];
        } else if (failed) {
          record.movement.phase = 'diagnostic';
          record.movement.queue = [];
        } else {
          record.movement.phase = 'domain';
          record.movement.target = movementTarget(record.target, 'domain');
          record.movement.queue = [];
        }
      }
    }
  }

  #drawScene(now) {
    const context = this.context;
    if (this.backgroundImage) {
      context.drawImage(this.backgroundImage, 0, 0, OFFICE_WIDTH, OFFICE_HEIGHT);
    } else {
      const gradient = context.createLinearGradient(0, 0, OFFICE_WIDTH, OFFICE_HEIGHT);
      gradient.addColorStop(0, '#45525a');
      gradient.addColorStop(1, '#69757c');
      context.fillStyle = gradient;
      context.fillRect(0, 0, OFFICE_WIDTH, OFFICE_HEIGHT);
    }
    this.#drawCoordinatorInteractionArea();
    if (!this.#assetsReady()) this.#drawLoadingSkeleton();
  }

  #drawCoordinatorInteractionArea() {
    const context = this.context;
    context.save();
    context.fillStyle = '#55e7d51a';
    context.strokeStyle = '#65fff0a8';
    context.lineWidth = 2;
    context.setLineDash([6, 8]);
    context.beginPath();
    context.arc(
      COORDINATOR_STAND_POSITION.x,
      COORDINATOR_STAND_POSITION.y,
      COORDINATOR_INTERACTION_RADIUS,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.stroke();
    context.restore();
  }

  #drawDomainDebugOverlay() {
    if (!this.debugDomains) return;
    const context = this.context;
    const viewport = this.renderViewport;
    if (!viewport) return;
    const scale = viewport.scale;
    const radius = DOMAIN_AREA_RADIUS * scale;
    context.save();
    context.globalAlpha = 0.68;
    context.strokeStyle = '#ffd166';
    context.lineWidth = 2;
    context.setLineDash([8, 6]);
    for (let index = 0; index < DOMAIN_PAD_CENTERS.length; index += 1) {
      const [x, y] = DOMAIN_PAD_CENTERS[index];
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.beginPath();
      context.ellipse(
        viewport.x + x * scale,
        viewport.y + y * scale,
        radius,
        radius,
        0,
        0,
        Math.PI * 2,
      );
      context.stroke();
      context.setTransform(scale, 0, 0, scale, viewport.x, viewport.y);
      text(context, DOMAIN_PAD_NAMES[index], x, y - DOMAIN_AREA_RADIUS + 18, {
        bold: true,
        size: 14,
        color: '#ffe9ad',
      });
    }
    context.restore();
  }

  #drawLoadingSkeleton() {
    const context = this.context;
    context.save();
    context.globalAlpha = 0.22;
    context.strokeStyle = '#7ff5e7';
    context.lineWidth = 1;
    context.setLineDash([3, 11]);
    for (let x = 192; x < OFFICE_WIDTH; x += 96) {
      line(context, [[x, 96], [x, OFFICE_HEIGHT - 96]], '#7ff5e7', 1);
    }
    for (let y = 128; y < OFFICE_HEIGHT; y += 96) {
      line(context, [[96, y], [OFFICE_WIDTH - 96, y]], '#7ff5e7', 1);
    }
    context.setLineDash([]);
    for (const radius of [76, 152, 228]) {
      context.beginPath();
      context.arc(OFFICE_WIDTH / 2, 494, radius, 0, Math.PI * 2);
      context.stroke();
    }
    for (const [x, y] of DOMAIN_PAD_CENTERS) {
      context.beginPath();
      context.arc(x, y, 66, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(x, y, 5, 0, Math.PI * 2);
      context.fillStyle = '#a8fff5';
      context.fill();
    }
    context.restore();
  }

  #drawActivityInteractions(now) {
    const context = this.context;
    const records = [...this.agents.values()];
    for (const { parent, child } of parentChildAgentConnections(records)) {
      const opacity = agentConnectorOpacity(
        parent,
        child,
        now,
        this.reducedMotion,
      );
      if (opacity <= 0) continue;
      context.save();
      context.globalAlpha = opacity;
      context.setLineDash([4, 6]);
      context.lineDashOffset = this.reducedMotion ? 0 : -now / 50;
      line(
        context,
        [[parent.x, parent.y - 22], [child.x, child.y - 22]],
        '#7fdcff',
        1.75,
      );
      if (
        !this.reducedMotion
        && child.agent.status === 'running'
        && parent.agent.status === 'running'
      ) this.#drawConnectorPulse(
        { x: parent.x, y: parent.y - 22 },
        { x: child.x, y: child.y - 22 },
        now,
        '#b8ffff',
      );
      context.restore();
    }
  }

  #drawConnectorPulse(start, end, now, color) {
    const outward = connectorPulseProgress(now);
    const x = start.x + (end.x - start.x) * outward;
    const y = start.y + (end.y - start.y) * outward;
    const context = this.context;
    context.save();
    context.setLineDash([]);
    context.shadowColor = color;
    context.shadowBlur = 12;
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  #advanceAgent(record, now) {
    const coordinator = characterRoleForAgent(record.agent) === 'coordinator';
    const terminalExit = !coordinator && record.status === 'cancelled';
    let targetX = terminalExit ? record.x : record.target.x;
    let targetY = terminalExit ? record.y : record.target.y;
    let moving = false;
    if (
      record.movement
      && !coordinator
      && !terminalExit
      && record.movement.phase === 'parent-follow'
    ) {
      const parent = this.agents.get(record.agent.parentAgentId);
      const waypoint = record.parentPresent
        ? sharedCollaborationWaypoint(parent, record, record.movement.homeTarget)
        : record.movement.homeTarget;
      if (waypoint) {
        record.movement.target = movementTarget(
          waypoint,
          record.parentPresent ? 'parent-follow' : 'domain',
        );
        record.movement.phase = record.parentPresent ? 'parent-follow' : 'parent-return';
      }
    }
    if (record.movement && !coordinator && !terminalExit) {
      const lastAdvancedAt = Number(record.movement.lastAdvancedAt ?? now);
      if (!this.reducedMotion) {
        advanceAgentMovement(record.movement, now, now - lastAdvancedAt);
      } else if (record.movement.phase === 'dispatch-deferred') {
        record.movement.x = record.movement.homeTarget.x;
        record.movement.y = record.movement.homeTarget.y;
        record.movement.target = movementTarget(
          record.movement.homeTarget,
          'dispatch-deferred',
        );
        record.movement.queue = [];
      } else if (record.status === 'failed') {
        record.movement.x = record.movement.target.x;
        record.movement.y = record.movement.target.y;
        record.movement.phase = 'diagnostic';
        record.movement.queue = [];
      } else {
        record.movement.x = record.movement.homeTarget.x;
        record.movement.y = record.movement.homeTarget.y;
        record.movement.phase = 'domain';
        record.movement.target = movementTarget(record.movement.homeTarget, 'domain');
        record.movement.queue = [];
      }
      record.movement.lastAdvancedAt = now;
      record.x = record.movement.x;
      record.y = record.movement.y;
      targetX = record.movement.target.x;
      targetY = record.movement.target.y;
      moving = [
        'dispatch-outbound',
        'dispatch-return',
        'diagnostic-outbound',
        'parent-follow',
        'parent-return',
        'tool-outbound',
        'tool-return',
      ]
        .includes(record.movement.phase)
        && Math.hypot(targetX - record.x, targetY - record.y) > 0.5;
    } else if (!terminalExit && record.routeVia?.length) {
      targetX = record.routeVia[0].x;
      targetY = record.routeVia[0].y;
    }
    if (coordinator) record.routeVia = [];
    const linkedChild = coordinator
      ? [...this.agents.values()].find((candidate) =>
        candidate.agent.parentAgentId === record.agent.agentId
        && candidate.agent.status === 'running')
      : null;
    const dispatchTarget = coordinator
      ? [...this.agents.values()].find((candidate) =>
        candidate.agent.status === 'running'
        && candidate.agent.stage === 'dispatch'
        && candidate !== record)
      : null;
    let activeTargetX = linkedChild?.x ?? dispatchTarget?.x ?? targetX;
    let activeTargetY = linkedChild?.y ?? dispatchTarget?.y ?? targetY;
    if (
      record.agent.parentAgentId
      && record.agent.status === 'running'
      && record.parentPresent
    ) {
      activeTargetX = this.agents.get(record.agent.parentAgentId)?.x ?? activeTargetX;
      activeTargetY = this.agents.get(record.agent.parentAgentId)?.y ?? activeTargetY;
    }
    record.facingDirection = facingDirectionFor(
      record.x,
      activeTargetX,
      record.facingDirection,
    );
    if (!terminalExit && !this.reducedMotion && (!record.movement || coordinator)) {
      const distance = Math.hypot(targetX - record.x, targetY - record.y);
      if (distance > 0.5) {
        const step = Math.min(distance, 2.5);
        record.x += ((targetX - record.x) / distance) * step;
        record.y += ((targetY - record.y) / distance) * step;
      }
    }
    if (!this.reducedMotion && record.routeVia?.length) {
      if (Math.hypot(record.routeVia[0].x - record.x, record.routeVia[0].y - record.y) <= 3) {
        record.routeVia.shift();
      }
    }
    moving ||= Math.hypot(targetX - record.x, targetY - record.y) > 7;
    return moving;
  }

  #drawAgent(record, now, moving) {
    const context = this.context;
    const presentation = statusPresentation(record.status);
    const presence = agentPresenceAt(record.presence, now, this.reducedMotion);
    const role = characterRoleForAgent(record.agent);
    const walkingDirection = moving
      ? walkingDirectionForMovement(record.movement)
      : '';
    const horizontalWalking = walkingDirection === 'EAST' || walkingDirection === 'WEST';
    context.save();
    context.globalAlpha = presence.opacity;
    const x = record.x;
    const y = record.y
      + presence.offsetY
      + (moving && !horizontalWalking && !this.reducedMotion ? Math.sin(now / 90) * 2 : 0);
    const renderScale = perspectiveScaleForY(y, role) * presence.scale;
    const spriteRenderScale = renderScale * CHARACTER_RENDER_SCALE;
    const labelScale = labelScaleForAgent(role, y);
    const selected = record.agent.agentId === this.selectedId;
    const coordinator = role === 'coordinator';
    this.#drawAgentTeleportEffect(
      x,
      y,
      renderScale,
      presence,
      coordinator ? '#65fff0' : presentation.color,
    );
    if (selected && !coordinator) {
      context.save();
      context.strokeStyle = `${presentation.color}cc`;
      context.lineWidth = 1.5;
      context.setLineDash([4, 5]);
      context.beginPath();
      context.ellipse(x, y + 9 * renderScale, 31 * renderScale, 10 * renderScale, 0, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    if (!coordinator && !this.reducedMotion && record.stageChangedAt) {
      const elapsed = now - record.stageChangedAt;
      if (elapsed >= 0 && elapsed < 900) {
        const progress = elapsed / 900;
        context.save();
        context.strokeStyle = `rgba(97, 255, 232, ${1 - progress})`;
        context.lineWidth = 2;
        context.beginPath();
        context.ellipse(
          x,
          y + 10 * renderScale,
          28 * renderScale + progress * 18,
          9 * renderScale + progress * 6,
          0,
          0,
          Math.PI * 2,
        );
        context.stroke();
        context.restore();
      }
    }
    const calmStatus = !coordinator
      && (record.status === 'idle' || record.status === 'completed');
    const bob = 0;
    // this.reducedMotion || calmStatus
    //   ? 0
    //   : Math.round(Math.sin(now / 220 + hashAgentId(record.agent.agentId)) * 2);
    const drawnSprite = this.#drawRobotSprite(
      record,
      x,
      y,
      now,
      moving,
      bob,
      presentation,
      spriteRenderScale,
    );
    const spriteBounds = typeof drawnSprite === 'object'
      ? drawnSprite
      : null;
    record.renderFrame = Object.freeze({
      x,
      y,
      renderScale,
      spriteRenderScale,
      labelScale,
      presentation,
      opacity: presence.opacity,
      spriteObstacle: agentSpriteObstacleFor(spriteBounds),
    });
    if (presence.opacity > 0) {
      this.hitAreas.push({
        id: record.agent.agentId,
        ...agentHitAreaFor(x, y, role, spriteBounds, renderScale),
      });
    }
    context.restore();
  }

  #drawAgentLabel(record) {
    const frame = record.renderFrame;
    if (!frame) return;
    const { x, y, labelScale, presentation } = frame;
    const context = this.context;
    context.save();
    context.globalAlpha = frame.opacity;
    const labelWidth = 114;
    const statusAccentWidth = 4;
    const leftPadding = 7;
    const rightPadding = 5;
    const availableTextWidth = (
      labelWidth - statusAccentWidth - leftPadding - rightPadding
    ) * labelScale;
    const fitLine = (value, fontSize, bold = false) => {
      context.font = `${bold ? '700 ' : ''}${fontSize}px ui-monospace, monospace`;
      const measureWidth = typeof context.measureText === 'function'
        ? (candidate) => context.measureText(candidate).width
        : undefined;
      return fitCanvasText(value, availableTextWidth, measureWidth);
    };
    const nameSize = Math.round(9 * labelScale);
    const statusSize = Math.round(7 * labelScale);
    const agentName = record.agentLabel
      || normalizeOfficeAgentName(record.agent.name);
    const statusText = agentLabelSecondaryText(record.agent, presentation);
    rect(context, x - 57 * labelScale, y + 20 * labelScale, labelWidth * labelScale, 30 * labelScale, '#07121adf', 5);
    rect(context, x - 57 * labelScale, y + 20 * labelScale, statusAccentWidth * labelScale, 30 * labelScale, presentation.color);
    text(context, fitLine(agentName, nameSize, true), x + 3 * labelScale, y + 31 * labelScale, {
      size: nameSize,
      bold: true,
      color: '#effcff',
    });
    text(context, fitLine(statusText, statusSize), x + 3 * labelScale, y + 43 * labelScale, {
      size: statusSize,
      color: presentation.color,
    });
    const model = typeof record.agent.model === 'string' && record.agent.model.trim()
      ? record.agent.model
      : '';
    if (model) {
      const fontSize = Math.max(1, Math.round(7 * labelScale));
      context.font = `${fontSize}px ui-monospace, monospace`;
      const width = context.measureText(model).width + 12 * labelScale;
      const height = 14 * labelScale;
      rect(context, x - width / 2, y + 3 * labelScale, width, height, '#07121adf', 5);
      text(context, model, x, y + 10 * labelScale, {
        size: fontSize,
        color: presentation.color,
      });
    }
    context.restore();
  }

  #drawAgentChatBubbleFor(record, now) {
    const frame = record.renderFrame;
    if (!frame) return;
    if (frame.opacity <= 0) return;
    this.#drawAgentChatBubble(
      record,
      frame.x,
      frame.y,
      frame.presentation,
      frame.renderScale,
      now,
    );
  }

  #drawAgentTeleportEffect(x, y, scale, presence, accent) {
    const context = this.context;
    if (
      this.reducedMotion
      || !['entering', 'exiting'].includes(presence.phase)
      || presence.complete
    ) {
      return;
    }
    const progress = Math.min(1, Math.max(0, presence.progress));
    const pulse = Math.sin(progress * Math.PI);
    if (pulse <= 0.001) return;
    const beamHeight = 108 * scale;
    const beamTop = y - beamHeight + 6 * scale;
    const spread = 1 - progress;
    const particles = Object.freeze([
      [-24, -14],
      [22, -24],
      [-28, -42],
      [27, -54],
      [-20, -70],
      [21, -84],
      [-9, -99],
      [10, -106],
    ]);
    context.save();
    context.shadowColor = accent;
    context.shadowBlur = 12 * scale;
    context.globalAlpha = pulse * 0.1;
    rect(context, x - 17 * scale, beamTop, 34 * scale, beamHeight, accent);
    context.shadowBlur = 6 * scale;
    context.globalAlpha = pulse * 0.22;
    rect(
      context,
      x - 7 * scale,
      beamTop + 5 * scale,
      14 * scale,
      beamHeight - 5 * scale,
      accent,
    );
    context.globalAlpha = pulse * 0.42;
    line(
      context,
      [[x, beamTop + 8 * scale], [x, y + 2 * scale]],
      accent,
      1.2 * scale,
    );
    for (const [index, [offsetX, offsetY]] of particles.entries()) {
      const distance = (0.42 + spread * 0.58) * scale;
      const particleX = x + offsetX * distance;
      const particleY = y + offsetY * distance;
      const size = (index % 3 === 0 ? 1 : 2) * scale;
      context.globalAlpha = pulse * (0.32 + index % 2 * 0.16);
      rect(
        context,
        particleX - size / 2,
        particleY - size / 2,
        size,
        size,
        accent,
      );
    }
    context.restore();
  }

  #drawAgentChatBubble(record, x, y, presentation, renderScale, now) {
    const entries = overheadAgentActionEntries(record.agent, record.actionLog, now);
    if (entries.length === 0) return;
    const context = this.context;
    const rows = entries;
    const rowStep = Math.min(18, Math.max(6, (OFFICE_HEIGHT - 32) / rows.length));
    const rowScale = rowStep / 18;
    const width = 255 * renderScale;
    const height = rows.length * rowStep * renderScale;
    const bubbleAnchor = agentChatBubbleAnchorFor(
      characterRoleForAgent(record.agent),
      x,
      y,
      renderScale,
    );
    const agentObstacles = [...this.agents.values()]
      .map((other) => other.renderFrame
        ? (other.renderFrame.opacity > 0 ? other.renderFrame.spriteObstacle : null)
        : null)
      .filter(Boolean);
    const crop = this.renderViewport?.crop ?? Object.freeze({
      left: 0,
      top: 0,
      right: OFFICE_WIDTH,
      bottom: OFFICE_HEIGHT,
    });
    const placement = placeAgentChatBubble(
      { x: bubbleAnchor.x, bottom: bubbleAnchor.y },
      width,
      height,
      agentObstacles,
      this.bubbleAreas,
      {
        left: crop.left + 8,
        top: crop.top + 8,
        right: crop.right - 8,
        bottom: crop.bottom - 8,
      },
    );
    if (!placement) return;
    this.bubbleAreas.push(Object.freeze({
      ...placement,
    }));
    const bubbleX = placement.x;
    const bubbleY = placement.top;

    context.save();
    context.globalAlpha = record.renderFrame?.opacity ?? 1;
    context.shadowColor = 'rgba(1, 7, 11, 0.95)';
    context.shadowBlur = 6 * renderScale;
    context.shadowOffsetY = 1 * renderScale;
    rows.forEach((row, index) => {
      const rowY = bubbleY + (rowStep / 2 + index * rowStep) * renderScale;
      context.globalAlpha = (record.renderFrame?.opacity ?? 1) * agentChatOpacity(
        now,
        row.observedAt,
        ACTION_LABEL_DURATION_MS,
        this.reducedMotion,
        agentActionIsRunning(record.agent, row),
      );
      rect(
        context,
        bubbleX - width / 2 + 2 * renderScale,
        rowY - 8 * renderScale * rowScale,
        width - 4 * renderScale,
        16 * renderScale * rowScale,
        'rgba(4, 13, 20, 0.94)',
        4 * renderScale,
      );
      drawActivityIcon(
        context,
        row.icon,
        bubbleX - width / 2 + 12 * renderScale,
        rowY,
        renderScale * 0.7 * rowScale,
        presentation.color,
      );
      text(
        context,
        fitCanvasText(
          row.text,
          width - (row.completed ? 50 : 34) * renderScale,
          (value) => {
            context.font = `600 ${Math.max(6, Math.round(11 * renderScale * rowScale))}px ui-monospace, monospace`;
            return context.measureText?.(value).width ?? Array.from(value).length * 6;
          },
        ),
        bubbleX - width / 2 + 24 * renderScale,
        rowY,
        {
          size: Math.max(6, Math.round(11 * renderScale * rowScale)),
          bold: true,
          align: 'left',
          color: '#ffffff',
        },
      );
      if (row.completed) {
        drawActivityIcon(
          context,
          'complete',
          bubbleX + width / 2 - 12 * renderScale,
          rowY,
          renderScale * 0.62 * rowScale,
          '#72ff9d',
        );
      }
    });
    context.restore();
  }

  #drawRobotSprite(
    record,
    x,
    y,
    now,
    moving,
    bob,
    presentation,
    perspectiveScale,
  ) {
    if (!this.robotSprite) return false;
    const movementPose = movementPoseFor(record.movement);
    const frame = robotSpriteFrameFor({
      presence: record.presence,
      status: record.status,
      moving,
      now,
      reducedMotion: this.reducedMotion,
      agentId: record.agent.agentId,
      role: record.agent.role,
      actionKind: movementPose || record.actionKind,
      actionStartedAt: record.actionStartedAt,
      movement: record.movement,
    });
    const role = characterRoleForAgent(record.agent);
    const row = robotRoleRowFor(role);
    const context = this.context;
    const coordinator = role === 'coordinator';
    const anchor = characterFeetAnchorFor(
      role,
      x,
      y,
      perspectiveScale,
    );
    const cell = robotCellGeometryFor(role, frame);
    const cellLeft = cell.left;
    const cellTop = cell.top;
    const sprite = this.robotSpriteAssets.get(cell.asset);
    if (!sprite) {
      this.#loadRobotSpriteAsset(cell.asset);
      return false;
    }
    const columnCount = sprite.columns;
    const visible = sprite.bounds[row * columnCount + cell.column];
    const body = sprite.bodyBounds[row * columnCount + cell.column];
    if (!visible || !body) return false;
    const destination = spriteBodyDestinationFor(
      visible,
      body,
      anchor.x,
      anchor.y + bob * perspectiveScale,
      ROBOT_BODY_DESTINATION_HEIGHT,
      body.height,
      perspectiveScale,
    );
    if (!destination) return false;
    context.save();
    const facing = moving ? 1 : (record.facingDirection < 0 ? -1 : 1);
    const drawFrame = (spriteFrame) => {
      const nextCell = robotCellGeometryFor(role, spriteFrame);
      const nextSprite = this.robotSpriteAssets.get(nextCell.asset);
      if (!nextSprite) {
        this.#loadRobotSpriteAsset(nextCell.asset);
        return null;
      }
      const nextColumnCount = nextSprite.columns;
      const nextVisible = nextSprite.bounds[row * nextColumnCount + nextCell.column];
      const nextBody = nextSprite.bodyBounds[row * nextColumnCount + nextCell.column];
      if (!nextVisible || !nextBody) return null;
      const nextDestination = spriteBodyDestinationFor(
        nextVisible,
        nextBody,
        anchor.x,
        anchor.y + bob * perspectiveScale,
        ROBOT_BODY_DESTINATION_HEIGHT,
        nextBody.height,
        perspectiveScale,
      );
      if (!nextDestination) return null;

      context.save();
      const inheritedAlpha = context.globalAlpha;
      const bakedAlpha = robotLifecycleFrameBakedAlphaFor(spriteFrame);
      context.globalAlpha = inheritedAlpha / bakedAlpha;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.shadowColor = coordinator ? '#65fff0' : presentation.color;
      context.shadowBlur = coordinator
        ? (record.agent.agentId === this.selectedId ? 26 : 16)
        : (record.agent.agentId === this.selectedId ? 18 : 8);
      context.translate(
        facing < 0 ? nextDestination.left + nextDestination.width : nextDestination.left,
        nextDestination.top,
      );
      context.scale(facing, 1);
      context.drawImage(
        nextSprite.image,
        nextCell.left + nextVisible.x,
        nextCell.top + nextVisible.y,
        nextVisible.width,
        nextVisible.height,
        0,
        0,
        nextDestination.width,
        nextDestination.height,
      );
      context.restore();
      return nextDestination;
    };

    drawFrame(frame);
    context.restore();
    return {
      left: destination.left,
      top: destination.top,
      right: destination.left + destination.width,
      bottom: destination.top + destination.height,
      bodyDestination: {
        left: destination.body.left,
        top: destination.body.top,
        right: destination.body.left + destination.body.width,
        bottom: destination.body.top + destination.body.height,
      },
      imageData: sprite.imageData,
      source: {
        left: cellLeft + visible.x,
        top: cellTop + visible.y,
        width: visible.width,
        height: visible.height,
      },
      destination,
      facingDirection: facing,
    };
  }

  #loadBackground() {
    if (typeof Image === 'undefined') {
      this.backgroundSettled = true;
      this.#assetsDidSettle();
      return;
    }
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth === OFFICE_WIDTH && image.naturalHeight === OFFICE_HEIGHT) {
        this.backgroundImage = image;
      } else {
        this.backgroundImage = null;
      }
      this.backgroundSettled = true;
      this.#assetsDidSettle();
      this.draw(performance.now());
    };
    image.onerror = () => {
      this.backgroundImage = null;
      this.backgroundSettled = true;
      this.#assetsDidSettle();
      this.draw(performance.now());
    };
    image.src = '/office-background.png';
  }

  #loadRobotSprite() {
    Promise.all(
      ROBOT_SPRITE_ASSETS.map(({ asset }) => this.#loadRobotSpriteAsset(asset)),
    ).finally(() => {
      this.robotSpriteSettled = true;
      this.robotSprite ||= { assets: this.robotSpriteAssets };
      this.#assetsDidSettle();
      this.draw(performance.now());
    });
  }

  #assetsDidSettle() {
    if (this.#assetsReady()) this.#loop();
  }

  #loadRobotSpriteAsset(asset) {
    const specification = ROBOT_SPRITE_ASSETS.find((entry) => entry.asset === asset);
    if (!specification) return Promise.resolve(null);
    const existing = this.robotSpritePromises.get(asset);
    if (existing) return existing;
    const promise = new Promise((resolve) => {
      if (typeof Image === 'undefined') {
        resolve(null);
        return;
      }
      const image = new Image();
      let settled = false;
      const finish = (loaded) => {
        if (settled) return;
        settled = true;
        if (loaded) {
          this.robotSpriteAssets.set(asset, {
            image,
            imageData: null,
            bounds: robotSpriteVisibleBoundsFor(specification),
            bodyBounds: robotSpriteBodyBoundsFor(specification),
            width: specification.columns * ROBOT_CELL_WIDTH,
            height: ROBOT_SHEET_HEIGHT,
            columns: specification.columns,
            cellWidth: ROBOT_CELL_WIDTH,
            cellHeight: ROBOT_CELL_HEIGHT,
          });
          this.robotSprite ||= { assets: this.robotSpriteAssets };
          this.draw(performance.now());
          resolve(this.robotSpriteAssets.get(asset));
          return;
        }
        resolve(null);
      };
      image.onload = () => finish(
        image.naturalWidth === specification.columns * ROBOT_CELL_WIDTH
        && image.naturalHeight === ROBOT_SHEET_HEIGHT,
      );
      image.onerror = () => finish(false);
      image.src = `/${asset}`;
    });
    this.robotSpritePromises.set(asset, promise);
    return promise;
  }

  #drawHologramScan(destination, progress, role) {
    const context = this.context;
    const inheritedAlpha = context.globalAlpha;
    const scanY = destination.top + destination.height * (1 - progress);
    const accent = {
      coordinator: '#8ffff4',
      judge: '#ef8db0',
      specialist: '#a7ff8f',
    }[role] || '#8ffff4';
    context.save();
    context.globalAlpha = inheritedAlpha * Math.sin(progress * Math.PI);
    line(
      context,
      [[destination.left, scanY], [destination.left + destination.width, scanY]],
      accent,
      2,
    );
    const particleY = scanY + (progress < 0.5 ? 2 : -2);
    rect(context, destination.left + 3, particleY, 2, 2, accent, 1);
    rect(context, destination.left + destination.width - 5, particleY, 2, 2, accent, 1);
    context.restore();
  }

  #drawEmpty() {
    const centerX = OFFICE_WIDTH / 2;
    rect(this.context, centerX - 176, 654, 352, 72, '#07121ae6', 8);
    text(this.context, 'NETWORK READY', centerX, 676, {
      size: 15,
      bold: true,
      color: '#a8fbef',
    });
    text(this.context, 'Agent activity zones appear when real events arrive.', centerX, 900, {
      size: 10,
      color: '#829ba6',
    });
  }

  #handleClick(event) {
    const bounds = this.canvas.getBoundingClientRect();
    const viewport = this.renderViewport;
    if (!viewport || !bounds.width || !bounds.height) return;
    const localX = event.clientX - bounds.left;
    const localY = event.clientY - bounds.top;
    const viewportPoint = {
      x: localX * viewport.content.width / bounds.width,
      y: localY * viewport.content.height / bounds.height,
    };
    if (
      viewportPoint.x < viewport.content.left
      || viewportPoint.x > viewport.content.left + viewport.content.width
      || viewportPoint.y < viewport.content.top
      || viewportPoint.y > viewport.content.top + viewport.content.height
    ) return;
    const { x, y } = officeViewportToSource(
      viewport,
      viewportPoint.x,
      viewportPoint.y,
    );
    const area = [...this.hitAreas].reverse().find(
      (item) =>
        x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height,
    );
    if (area) this.onSelect?.(area.id);
  }
}
