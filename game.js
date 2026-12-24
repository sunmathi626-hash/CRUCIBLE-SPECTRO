(() => {
  "use strict";

  const WIDTH = 1000;
  const HEIGHT = 600;
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const screenUi = document.getElementById("screen-ui");
  const Collision = window.FoundryCollision;
  if (!Collision) throw new Error("FoundryCollision must be loaded before game.js");

  const PLAYER_SPEED = 210;
  const PLAYER_ACCELERATION = 1500;
  const PLAYER_FRICTION = 1800;
  const LIGHT_EMITTER = { x: 4, y: 376, width: 32, height: 36, interactionRange: 84 };
  const PLAY_AREA = { left: 12, right: WIDTH - 12, top: 232, floor: 430 };
  const EXIT_OPEN_DURATION = 1.2;
  const EXIT_PASSAGE = { x: 882, y: 263, width: 48, height: 152 };
  const LEVEL2_UNLOCK_KEY = "foundry-smelting-halls.level2-unlocked";
  const LEVEL3_UNLOCK_KEY = "foundry-smelting-halls.level3-unlocked";
  const LEVEL2_EXIT_PASSAGE = { x: 870, y: 263, width: 108, height: 152 };
  const FURNACE_POSITIONS = [20, 330, 608];
  const FURNACE_Y = 187;
  const EXIT_DOOR_BOUNDS = { x: 858, y: 247, width: 96, height: 183 };
  const exitDoorState = { openedAt: null };
  let level2Unlocked = false;
  let level3Unlocked = false;
  try {
    level2Unlocked = window.localStorage.getItem(LEVEL2_UNLOCK_KEY) === "true";
    level3Unlocked = window.localStorage.getItem(LEVEL3_UNLOCK_KEY) === "true";
  } catch (error) {
    console.error("Unable to read Foundry Smelting Halls progress from localStorage.", error);
  }

  function unlockLevel3() {
    if (level3Unlocked) return;
    level3Unlocked = true;
    try {
      window.localStorage.setItem(LEVEL3_UNLOCK_KEY, "true");
    } catch (error) {
      console.error("Unable to save Foundry Smelting Halls progress to localStorage.", error);
    }
  }
  const LEVEL_SOLIDS = [
    { x: 0, y: 430, width: WIDTH, height: HEIGHT - 430 },
    ...FURNACE_POSITIONS.map((x) => ({ x, y: FURNACE_Y, width: 208, height: 183 })),
    { x: 72, y: 346, width: 50, height: 12 },
    { x: 554, y: 346, width: 50, height: 12 },
    EXIT_DOOR_BOUNDS
  ];
  const lightBeamStates = {
    position: { x: LIGHT_EMITTER.x + LIGHT_EMITTER.width, y: LIGHT_EMITTER.y + 18 },
    direction: { x: 1, y: 0 },
    color: "#ffd789",
    length: 820,
    thickness: 8,
    active: false,
    animationTime: 0,
    playerDetected: false,
    segments: []
  };

  function isGearRoom() {
    return gameState.screen === "level2" || gameState.screen === "level3";
  }
  const mirrorStates = [
    { id: "mirror-1", position: { x: 280, y: 394 }, rotation: 90, targetRotation: 90, initialRotation: 90, size: { width: 32, height: 12 }, active: true },
    { id: "mirror-2", position: { x: 280, y: 292 }, rotation: 90, targetRotation: 90, initialRotation: 90, size: { width: 32, height: 12 }, active: true },
    { id: "mirror-3", position: { x: 314, y: 292 }, rotation: 0, targetRotation: 0, initialRotation: 0, size: { width: 32, height: 12 }, active: true }
  ];
  const mirrorSystemState = { selectedMirrorId: null, interactionRange: 78 };
  const filterStates = [
    { id: "filter-red", name: "Red Filter", position: { x: 150, y: 394 }, size: { width: 24, height: 34 }, color: "#ff5158", active: true, initialActive: true, beamDetected: false },
    { id: "filter-blue", name: "Blue Filter", position: { x: 280, y: 340 }, size: { width: 34, height: 24 }, color: "#55a9ff", active: false, initialActive: false, beamDetected: false },
    { id: "filter-yellow", name: "Yellow Filter", position: { x: 314, y: 355 }, size: { width: 34, height: 24 }, color: "#ffd447", active: true, initialActive: true, beamDetected: false }
  ];
  const filterSystemState = { selectedFilterId: null, interactionRange: 72 };
  const securityLockStates = [
    { id: "fire-lock", name: "FIRE", position: { x: 210, y: 394 }, size: { width: 32, height: 32 }, orientation: "horizontal", requiredColor: "#ff5158", active: false, beamDetected: false, correctBeamDetected: false, wrongBeamDetected: false, activatedAt: null },
    { id: "water-lock", name: "WATER", position: { x: 280, y: 314 }, size: { width: 32, height: 32 }, orientation: "vertical", requiredColor: "#55a9ff", active: false, beamDetected: false, correctBeamDetected: false, wrongBeamDetected: false, activatedAt: null },
    { id: "earth-lock", name: "EARTH", position: { x: 314, y: 394 }, size: { width: 32, height: 32 }, orientation: "vertical", requiredColor: "#ffd447", active: false, beamDetected: false, correctBeamDetected: false, wrongBeamDetected: false, activatedAt: null }
  ];
  const slagObstacleStates = [
    { id: "slag-1", x: 180, y: 418, width: 26, height: 12, active: true },
    { id: "slag-2", x: 400, y: 418, width: 26, height: 12, active: true },
    { id: "slag-3", x: 700, y: 418, width: 30, height: 12, active: true }
  ];
  const LEVEL2_SLAG_WARNING_DISTANCE = 54;
  const level2SlagObstacleStates = [
    {
      id: "level2-slag-1",
      name: "SLAG A",
      x: 130,
      y: 355,
      width: 32,
      height: 14,
      initialPosition: { x: 130, y: 355 },
      active: true,
      axis: "x",
      minPosition: 130,
      maxPosition: 260,
      speed: 42,
      direction: 1,
      initialDirection: 1,
      phase: "warning",
      warningRemaining: 0.65,
      initialWarning: 0.65,
      warningDuration: 0.85,
      animationPhase: 0.2
    },
    {
      id: "level2-slag-2",
      name: "SLAG B",
      x: 520,
      y: 244,
      width: 24,
      height: 18,
      initialPosition: { x: 520, y: 244 },
      active: true,
      axis: "y",
      minPosition: 244,
      maxPosition: 282,
      speed: 34,
      direction: 1,
      initialDirection: 1,
      phase: "warning",
      warningRemaining: 1.2,
      initialWarning: 1.2,
      warningDuration: 0.8,
      animationPhase: 1.7
    },
    {
      id: "level2-slag-3",
      name: "SLAG C",
      x: 560,
      y: 399,
      width: 34,
      height: 14,
      initialPosition: { x: 560, y: 399 },
      active: true,
      axis: "x",
      minPosition: 560,
      maxPosition: 630,
      speed: 48,
      direction: 1,
      initialDirection: 1,
      phase: "warning",
      warningRemaining: 1.75,
      initialWarning: 1.75,
      warningDuration: 0.95,
      animationPhase: 3.2
    }
  ];
  const level2SlagSystemState = { nearbyObstacleId: null };
  const slagSystemState = {
    nearbyObstacleId: null,
    resetNoticeUntil: 0,
    collidingObstacleIds: new Set()
  };
  const SLAG_WARNING_DISTANCE = 46;
  const soundSystemState = { muted: false, context: null, unsupportedNotified: false };
  const SOUND_PRESETS = {
    ui: { start: 520, end: 760, duration: 0.08, volume: 0.045, type: "triangle" },
    select: { start: 440, end: 620, duration: 0.07, volume: 0.035, type: "sine" },
    emitter: { start: 240, end: 680, duration: 0.18, volume: 0.05, type: "triangle" },
    filter: { start: 760, end: 420, duration: 0.12, volume: 0.045, type: "sine" },
    mirror: { start: 360, end: 520, duration: 0.14, volume: 0.05, type: "triangle" },
    gear: { start: 180, end: 460, duration: 0.2, volume: 0.055, type: "sawtooth" },
    lock: { start: 520, end: 1040, duration: 0.26, volume: 0.06, type: "sine" },
    door: { start: 170, end: 360, duration: 0.42, volume: 0.065, type: "sawtooth" },
    complete: { start: 660, end: 990, duration: 0.38, volume: 0.06, type: "triangle" }
  };
  const LEVEL2_GATE_SOLID = { x: 818, y: 272, width: 28, height: 158 };
  const gearStates = {
    interactionRange: 76,
    stepsToRelease: 8,
    driverSteps: 0,
    mechanismUnlocked: false,
    synchronized: true,
    gateReleasedAt: null,
    feedback: "",
    feedbackUntil: 0,
    gears: [
      {
        id: "gear-a",
        name: "GEAR A",
        role: "driver",
        position: { x: 362, y: 350 },
        radius: 42,
        teeth: 12,
        rotation: 0,
        targetRotation: 0,
        speed: 0,
        active: false,
        phaseOffset: 0
      },
      {
        id: "gear-b",
        name: "GEAR B",
        role: "driven",
        position: { x: 442, y: 350 },
        radius: 28,
        teeth: 8,
        rotation: 22.5,
        targetRotation: 22.5,
        speed: 0,
        active: false,
        phaseOffset: 22.5,
        alignmentRotation: 202.5
      }
    ]
  };
  const GEAR_TURN_ANGLE = 45;
  const GEAR_ROTATION_SPEED = 180;
  const LEVEL2_MIRROR_ROTATION_SPEED = 360;
  const LEVEL2_GATE_OPEN_DURATION = 0.9;
  const RING_A_MIRROR_ORBIT_RADIUS = 46.5;
  const RING_B_MIRROR_ORBIT_RADIUS = 34;
  const RING_A_MIRROR_TOP_ANGLE = -90;
  const RING_A_MIRROR_BOTTOM_ANGLE = 90;
  const RING_B_ALIGNMENT_ROTATION = (
    (gearStates.gears[1].phaseOffset -
      gearStates.gears[0].radius / gearStates.gears[1].radius *
      gearStates.stepsToRelease * GEAR_TURN_ANGLE) % 360 + 360
  ) % 360;
  const RING_B_MIRROR_TOP_ANGLE = (270 - RING_B_ALIGNMENT_ROTATION + 360) % 360;
  const RING_B_MIRROR_BOTTOM_ANGLE = (90 - RING_B_ALIGNMENT_ROTATION + 360) % 360;
  const ringAMirrorTopPosition = {
    x: gearStates.gears[0].position.x + Math.cos(RING_A_MIRROR_TOP_ANGLE * Math.PI / 180) * RING_A_MIRROR_ORBIT_RADIUS,
    y: gearStates.gears[0].position.y + Math.sin(RING_A_MIRROR_TOP_ANGLE * Math.PI / 180) * RING_A_MIRROR_ORBIT_RADIUS
  };
  const ringAMirrorBottomPosition = {
    x: gearStates.gears[0].position.x + Math.cos(RING_A_MIRROR_BOTTOM_ANGLE * Math.PI / 180) * RING_A_MIRROR_ORBIT_RADIUS,
    y: gearStates.gears[0].position.y + Math.sin(RING_A_MIRROR_BOTTOM_ANGLE * Math.PI / 180) * RING_A_MIRROR_ORBIT_RADIUS
  };
  const ringBMirrorTopPosition = {
    x: gearStates.gears[1].position.x + Math.cos(270 * Math.PI / 180) * RING_B_MIRROR_ORBIT_RADIUS,
    y: gearStates.gears[1].position.y + Math.sin(270 * Math.PI / 180) * RING_B_MIRROR_ORBIT_RADIUS
  };
  const ringBMirrorBottomPosition = {
    x: gearStates.gears[1].position.x + Math.cos(90 * Math.PI / 180) * RING_B_MIRROR_ORBIT_RADIUS,
    y: gearStates.gears[1].position.y + Math.sin(90 * Math.PI / 180) * RING_B_MIRROR_ORBIT_RADIUS
  };
  const ringBeamAngleTop = Math.atan2(
    ringBMirrorTopPosition.y - ringAMirrorTopPosition.y,
    ringBMirrorTopPosition.x - ringAMirrorTopPosition.x
  ) * 180 / Math.PI;
  const ringBeamAngleBottom = Math.atan2(
    ringBMirrorBottomPosition.y - ringAMirrorBottomPosition.y,
    ringBMirrorBottomPosition.x - ringAMirrorBottomPosition.x
  ) * 180 / Math.PI;
  const ringMirrorSurfaceAngleTop = ringBeamAngleTop / 2;
  const ringMirrorSurfaceAngleBottom = ringBeamAngleBottom / 2;
  const ringBMirrorTopLocalRotation = ringMirrorSurfaceAngleTop - RING_B_ALIGNMENT_ROTATION;
  const ringBMirrorBottomLocalRotation = ringMirrorSurfaceAngleBottom - RING_B_ALIGNMENT_ROTATION;
  const ringStates = {
    lightAligned: false,
    alignmentStatus: "ROUTE ALL FOUR COLORS",
    selectedMirrorId: null,
    interactionRange: 76,
    animationTime: 0,
    beams: [
      {
        id: "red",
        color: "#ff5b56",
        source: { x: 56, y: ringAMirrorTopPosition.y - 2.5 },
        direction: { x: 1, y: 0 },
        length: 900,
        active: true,
        receiverId: "receiver-red",
        requiredMirrorIds: ["ring-a-mirror-top", "ring-b-mirror-top"],
        segments: [],
        hitMirrorIds: [],
        receiverHit: false,
        routeAligned: false,
        status: "WAITING"
      },
      {
        id: "blue",
        color: "#5da8ff",
        source: { x: 56, y: ringAMirrorTopPosition.y + 2.5 },
        direction: { x: 1, y: 0 },
        length: 900,
        active: true,
        receiverId: "receiver-blue",
        requiredMirrorIds: ["ring-a-mirror-top", "ring-b-mirror-top"],
        segments: [],
        hitMirrorIds: [],
        receiverHit: false,
        routeAligned: false,
        status: "WAITING"
      },
      {
        id: "yellow",
        color: "#ffd45b",
        source: { x: 56, y: ringAMirrorBottomPosition.y + 1.5 },
        direction: { x: 1, y: 0 },
        length: 900,
        active: true,
        receiverId: "receiver-yellow",
        requiredMirrorIds: ["ring-a-mirror-bottom", "ring-b-mirror-bottom"],
        segments: [],
        hitMirrorIds: [],
        receiverHit: false,
        routeAligned: false,
        status: "WAITING"
      },
      {
        id: "green",
        color: "#55df91",
        source: { x: 56, y: ringAMirrorBottomPosition.y - 2.5 },
        direction: { x: 1, y: 0 },
        length: 900,
        active: true,
        receiverId: "receiver-green",
        requiredMirrorIds: ["ring-a-mirror-bottom", "ring-b-mirror-bottom"],
        segments: [],
        hitMirrorIds: [],
        receiverHit: false,
        routeAligned: false,
        status: "WAITING"
      }
    ],
    receivers: [
      {
        id: "receiver-red",
        color: "#ff5b56",
        position: { x: 700, y: ringBMirrorTopPosition.y - 2.5 },
        size: { width: 14, height: 14 },
        beamDetected: false,
        active: false
      },
      {
        id: "receiver-blue",
        color: "#5da8ff",
        position: { x: 760, y: ringBMirrorTopPosition.y + 2.5 },
        size: { width: 14, height: 14 },
        beamDetected: false,
        active: false
      },
      {
        id: "receiver-yellow",
        color: "#ffd45b",
        position: { x: 730, y: ringBMirrorBottomPosition.y + 1.5 },
        size: { width: 14, height: 14 },
        beamDetected: false,
        active: false
      },
      {
        id: "receiver-green",
        color: "#55df91",
        position: { x: 790, y: ringBMirrorBottomPosition.y - 2.5 },
        size: { width: 14, height: 14 },
        beamDetected: false,
        active: false
      }
    ],
    rings: [
      {
        id: "ring-a",
        name: "RING A",
        connectedGearId: "gear-a",
        position: { ...gearStates.gears[0].position },
        radius: 52,
        rotation: 0,
        speed: 0,
        active: false,
        alignmentStatus: "WAITING FOR BEAM",
        mirrors: [
          {
            id: "ring-a-mirror-top",
            orbitRadius: RING_A_MIRROR_ORBIT_RADIUS,
            orbitAngle: RING_A_MIRROR_TOP_ANGLE,
            initialLocalRotation: ringMirrorSurfaceAngleTop - GEAR_TURN_ANGLE,
            localRotation: ringMirrorSurfaceAngleTop - GEAR_TURN_ANGLE,
            targetLocalRotation: ringMirrorSurfaceAngleTop - GEAR_TURN_ANGLE,
            size: { width: 72, height: 6 },
            active: true,
            beamDetected: false
          },
          {
            id: "ring-a-mirror-bottom",
            orbitRadius: RING_A_MIRROR_ORBIT_RADIUS,
            orbitAngle: RING_A_MIRROR_BOTTOM_ANGLE,
            initialLocalRotation: ringMirrorSurfaceAngleBottom - GEAR_TURN_ANGLE,
            localRotation: ringMirrorSurfaceAngleBottom - GEAR_TURN_ANGLE,
            targetLocalRotation: ringMirrorSurfaceAngleBottom - GEAR_TURN_ANGLE,
            size: { width: 72, height: 6 },
            active: true,
            beamDetected: false
          }
        ]
      },
      {
        id: "ring-b",
        name: "RING B",
        connectedGearId: "gear-b",
        position: { ...gearStates.gears[1].position },
        radius: 39,
        rotation: gearStates.gears[1].rotation,
        speed: 0,
        active: false,
        alignmentStatus: "WAITING FOR RING A",
        mirrors: [
          {
            id: "ring-b-mirror-top",
            orbitRadius: RING_B_MIRROR_ORBIT_RADIUS,
            orbitAngle: RING_B_MIRROR_TOP_ANGLE,
            initialLocalRotation: ringBMirrorTopLocalRotation - GEAR_TURN_ANGLE,
            localRotation: ringBMirrorTopLocalRotation - GEAR_TURN_ANGLE,
            targetLocalRotation: ringBMirrorTopLocalRotation - GEAR_TURN_ANGLE,
            size: { width: 72, height: 6 },
            active: true,
            beamDetected: false
          },
          {
            id: "ring-b-mirror-bottom",
            orbitRadius: RING_B_MIRROR_ORBIT_RADIUS,
            orbitAngle: RING_B_MIRROR_BOTTOM_ANGLE,
            initialLocalRotation: ringBMirrorBottomLocalRotation - GEAR_TURN_ANGLE,
            localRotation: ringBMirrorBottomLocalRotation - GEAR_TURN_ANGLE,
            targetLocalRotation: ringBMirrorBottomLocalRotation - GEAR_TURN_ANGLE,
            size: { width: 72, height: 6 },
            active: true,
            beamDetected: false
          }
        ]
      }
    ]
  };
  const LEVEL2_LOCK_CHARGE_DURATION = 0.65;
  const LEVEL2_LOCK_BEAM_THICKNESS = 2;
  const level2ElementalLockStates = [
    {
      id: "level2-fire-lock",
      name: "FIRE LOCK",
      element: "FIRE",
      symbol: "F",
      requiredColor: "#ff5b56",
      receiverId: "receiver-red",
      position: { ...ringStates.receivers[0].position },
      size: { width: 32, height: 32 },
      beamBounds: {
        x: ringStates.receivers[0].position.x - 7,
        y: ringStates.receivers[0].position.y - 1.6,
        width: 14,
        height: 3.2
      },
      active: false,
      beamDetected: false,
      correctBeamDetected: false,
      wrongColorDetected: false,
      wrongColorName: "",
      wrongColorUntil: 0,
      progress: 0,
      activatedAt: null
    },
    {
      id: "level2-water-lock",
      name: "WATER LOCK",
      element: "WATER",
      symbol: "W",
      requiredColor: "#5da8ff",
      receiverId: "receiver-blue",
      position: { ...ringStates.receivers[1].position },
      size: { width: 32, height: 32 },
      beamBounds: {
        x: ringStates.receivers[1].position.x - 7,
        y: ringStates.receivers[1].position.y - 1.6,
        width: 14,
        height: 3.2
      },
      active: false,
      beamDetected: false,
      correctBeamDetected: false,
      wrongColorDetected: false,
      wrongColorName: "",
      wrongColorUntil: 0,
      progress: 0,
      activatedAt: null
    },
    {
      id: "level2-earth-lock",
      name: "EARTH LOCK",
      element: "EARTH",
      symbol: "E",
      requiredColor: "#ffd45b",
      receiverId: "receiver-yellow",
      position: { ...ringStates.receivers[2].position },
      size: { width: 32, height: 32 },
      beamBounds: {
        x: ringStates.receivers[2].position.x - 7,
        y: ringStates.receivers[2].position.y - 1.6,
        width: 14,
        height: 3.2
      },
      active: false,
      beamDetected: false,
      correctBeamDetected: false,
      wrongColorDetected: false,
      wrongColorName: "",
      wrongColorUntil: 0,
      progress: 0,
      activatedAt: null
    },
    {
      id: "level2-air-lock",
      name: "AIR LOCK",
      element: "AIR",
      symbol: "A",
      requiredColor: "#55df91",
      receiverId: "receiver-green",
      position: { ...ringStates.receivers[3].position },
      size: { width: 32, height: 32 },
      beamBounds: {
        x: ringStates.receivers[3].position.x - 7,
        y: ringStates.receivers[3].position.y - 1.6,
        width: 14,
        height: 3.2
      },
      active: false,
      beamDetected: false,
      correctBeamDetected: false,
      wrongColorDetected: false,
      wrongColorName: "",
      wrongColorUntil: 0,
      progress: 0,
      activatedAt: null
    }
  ];
  let emitterInstructionElement = null;

  function playSound(name) {
    if (soundSystemState.muted) return;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      if (!soundSystemState.unsupportedNotified) {
        console.warn("Web Audio is unavailable; Foundry sound effects are disabled.");
        soundSystemState.unsupportedNotified = true;
      }
      return;
    }

    if (!soundSystemState.context) {
      try {
        soundSystemState.context = new AudioContextConstructor();
      } catch (error) {
        console.error("Unable to initialize Foundry sound effects.", error);
        return;
      }
    }

    const audio = soundSystemState.context;
    if (audio.state === "suspended") {
      try {
        const resume = audio.resume();
        if (resume && typeof resume.catch === "function") {
          resume.catch((error) => console.error("Unable to resume Foundry sound effects.", error));
        }
      } catch (error) {
        console.error("Unable to resume Foundry sound effects.", error);
      }
    }

    const preset = SOUND_PRESETS[name];
    if (!preset) throw new Error(`Unknown Foundry sound effect: ${name}`);
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = preset.type;
    oscillator.frequency.setValueAtTime(preset.start, now);
    oscillator.frequency.exponentialRampToValueAtTime(preset.end, now + preset.duration);
    volume.gain.setValueAtTime(0.0001, now);
    volume.gain.exponentialRampToValueAtTime(preset.volume, now + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + preset.duration);
    oscillator.connect(volume);
    volume.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + preset.duration);
  }

  function getSoundToggleMarkup(className = "") {
    const label = soundSystemState.muted ? "Unmute sound effects" : "Mute sound effects";
    return `<button class="sound-toggle ${className}" data-action="toggle-mute"
      aria-label="${label}" aria-pressed="${soundSystemState.muted}" title="${label}">
      ${soundSystemState.muted ? "♫×" : "♫"}
    </button>`;
  }

  function getTouchControlsMarkup() {
    return `
      <div class="touch-controls" aria-label="Game controls">
        <div class="touch-directions" aria-label="Move">
          <button data-move="ArrowLeft" aria-label="Move left">←</button>
          <button data-move="ArrowRight" aria-label="Move right">→</button>
        </div>
        <button class="touch-use" data-action="interact" aria-label="Use nearby object">E</button>
      </div>`;
  }

  function createPlayerState(x = 50, y = PLAY_AREA.floor - 48) {
    return {
      x,
      y,
      width: 30,
      height: 48,
      speed: PLAYER_SPEED,
      direction: "right",
      isMoving: false,
      velocityX: 0,
      velocityY: 0,
      animationTime: 0
    };
  }

  function getMirrorBounds(mirror) {
    return Collision.rotatedRectangleBounds(mirror.position, mirror.size, mirror.rotation);
  }

  function getFilterBounds(filter) {
    return {
      x: filter.position.x - filter.size.width / 2,
      y: filter.position.y - filter.size.height / 2,
      width: filter.size.width,
      height: filter.size.height
    };
  }

  function getLevelCollisionRects() {
    return getEnvironmentSolids().concat(
      mirrorStates.filter((mirror) => mirror.active).map(getMirrorBounds)
    );
  }

  function getGearById(id) {
    return gearStates.gears.find((gear) => gear.id === id);
  }

  function getGearBounds(gear) {
    const extent = gear.radius + 5;
    return {
      x: gear.position.x - extent,
      y: gear.position.y - extent,
      width: extent * 2,
      height: extent * 2
    };
  }

  function getGearRatio() {
    return getGearById("gear-a").radius / getGearById("gear-b").radius;
  }

  function areLevel2LocksActivated() {
    return level2ElementalLockStates.every((lock) => lock.active);
  }

  function isLevel2GateOpen() {
    if (!gearStates.mechanismUnlocked || !areLevel2LocksActivated() ||
        gearStates.gateReleasedAt === null) return false;
    return gameState.elapsed - gearStates.gateReleasedAt >= LEVEL2_GATE_OPEN_DURATION;
  }

  function getLevel2CollisionRects() {
    const solids = [
      { x: 0, y: PLAY_AREA.floor, width: WIDTH, height: HEIGHT - PLAY_AREA.floor }
    ];
    if (!isLevel2GateOpen()) solids.push(LEVEL2_GATE_SOLID);
    return solids;
  }

  function resetLevel2Gears() {
    const driver = getGearById("gear-a");
    const driven = getGearById("gear-b");
    gearStates.driverSteps = 0;
    gearStates.mechanismUnlocked = false;
    gearStates.synchronized = true;
    gearStates.gateReleasedAt = null;
    gearStates.feedback = "";
    gearStates.feedbackUntil = 0;
    driver.rotation = 0;
    driver.targetRotation = 0;
    driver.speed = 0;
    driver.active = false;
    driven.rotation = driven.phaseOffset;
    driven.targetRotation = driven.phaseOffset;
    driven.speed = 0;
    driven.active = false;
    ringStates.lightAligned = false;
    ringStates.alignmentStatus = "ROUTE ALL FOUR COLORS";
    ringStates.selectedMirrorId = null;
    ringStates.animationTime = 0;
    ringStates.beams.forEach((beam) => {
      beam.segments = [];
      beam.hitMirrorIds = [];
      beam.receiverHit = false;
      beam.routeAligned = false;
      beam.status = "WAITING";
    });
    ringStates.receivers.forEach((receiver) => {
      receiver.beamDetected = false;
      receiver.active = false;
    });
    level2ElementalLockStates.forEach((lock) => {
      lock.active = false;
      lock.beamDetected = false;
      lock.correctBeamDetected = false;
      lock.wrongColorDetected = false;
      lock.wrongColorName = "";
      lock.wrongColorUntil = 0;
      lock.progress = 0;
      lock.activatedAt = null;
    });
    ringStates.rings.forEach((ring) => {
      const gear = getGearById(ring.connectedGearId);
      ring.rotation = gear.rotation;
      ring.speed = 0;
      ring.active = false;
      ring.alignmentStatus = ring.id === "ring-a" ? "WAITING FOR BEAM" : "WAITING FOR RING A";
      ring.mirrors.forEach((mirror) => {
        mirror.localRotation = mirror.initialLocalRotation;
        mirror.targetLocalRotation = mirror.initialLocalRotation;
        mirror.beamDetected = false;
      });
    });
  }

  function resetLevel2SlagObstacles() {
    level2SlagObstacleStates.forEach((obstacle) => {
      obstacle.x = obstacle.initialPosition.x;
      obstacle.y = obstacle.initialPosition.y;
      obstacle.active = true;
      obstacle.direction = obstacle.initialDirection;
      obstacle.phase = "warning";
      obstacle.warningRemaining = obstacle.initialWarning;
    });
    level2SlagSystemState.nearbyObstacleId = null;
  }

  function setGearFeedback(message, duration = 2.4) {
    gearStates.feedback = message;
    gearStates.feedbackUntil = gameState.elapsed + duration;
  }

  function getEnvironmentSolids() {
    const levelSolids = isExitOpen()
      ? LEVEL_SOLIDS.filter((solid) => solid !== EXIT_DOOR_BOUNDS)
      : LEVEL_SOLIDS;
    return levelSolids;
  }

  function isExitUnlocked() {
    return securityLockStates.every((lock) => lock.active);
  }

  function getExitOpenProgress() {
    if (!isExitUnlocked() || exitDoorState.openedAt === null) return 0;
    return Math.min((gameState.elapsed - exitDoorState.openedAt) / EXIT_OPEN_DURATION, 1);
  }

  function isExitOpen() {
    return getExitOpenProgress() >= 1;
  }

  function updateExitDoor() {
    if (isExitUnlocked() && exitDoorState.openedAt === null) {
      exitDoorState.openedAt = gameState.elapsed;
      playSound("door");
    }
  }

  function unlockLevel2() {
    if (level2Unlocked) return;
    level2Unlocked = true;
    try {
      window.localStorage.setItem(LEVEL2_UNLOCK_KEY, "true");
    } catch (error) {
      console.error("Unable to save Foundry Smelting Halls progress to localStorage.", error);
    }
  }

  function hasPlayerEnteredExit() {
    const centerX = playerState.x + playerState.width / 2;
    const centerY = playerState.y + playerState.height / 2;
    return centerX >= EXIT_PASSAGE.x && centerX <= EXIT_PASSAGE.x + EXIT_PASSAGE.width &&
      centerY >= EXIT_PASSAGE.y && centerY <= EXIT_PASSAGE.y + EXIT_PASSAGE.height;
  }

  function completeLevel1() {
    if (gameState.screen !== "playing" || !isExitOpen() || !hasPlayerEnteredExit()) return;
    gameState.screen = "complete";
    gameState.keys.clear();
    unlockLevel2();
    playSound("complete");
    renderOverlay();
  }

  function hasPlayerEnteredLevel2Exit() {
    const centerX = playerState.x + playerState.width / 2;
    const centerY = playerState.y + playerState.height / 2;
    return centerX >= LEVEL2_EXIT_PASSAGE.x &&
      centerX <= LEVEL2_EXIT_PASSAGE.x + LEVEL2_EXIT_PASSAGE.width &&
      centerY >= LEVEL2_EXIT_PASSAGE.y &&
      centerY <= LEVEL2_EXIT_PASSAGE.y + LEVEL2_EXIT_PASSAGE.height;
  }

  function completeLevel2() {
    if (gameState.screen !== "level2" || !isLevel2GateOpen() || !hasPlayerEnteredLevel2Exit()) return;
    gameState.screen = "level2-complete";
    gameState.keys.clear();
    unlockLevel3();
    playSound("complete");
    renderOverlay();
  }

  function completeLevel3() {
    if (gameState.screen !== "level3" || !isLevel2GateOpen() || !hasPlayerEnteredLevel2Exit()) return;
    gameState.screen = "level3-complete";
    gameState.keys.clear();
    playSound("complete");
    renderOverlay();
  }

  function resetSecurityLocks() {
    securityLockStates.forEach((lock) => {
      lock.active = false;
      lock.beamDetected = false;
      lock.correctBeamDetected = false;
      lock.wrongBeamDetected = false;
      lock.activatedAt = null;
    });
  }

  function resetLightPuzzle() {
    mirrorStates.forEach((mirror) => {
      mirror.rotation = mirror.initialRotation;
      mirror.targetRotation = mirror.initialRotation;
      mirror.active = true;
    });
    filterStates.forEach((filter) => {
      filter.active = filter.initialActive;
      filter.beamDetected = false;
    });
    mirrorSystemState.selectedMirrorId = null;
    filterSystemState.selectedFilterId = null;
    lightBeamStates.active = false;
    lightBeamStates.segments = [];
    resetSecurityLocks();
  }

  function getNearbyMirrorEntry() {
    const playerBounds = {
      x: playerState.x,
      y: playerState.y,
      width: playerState.width,
      height: playerState.height
    };
    const nearbyMirrors = mirrorStates.map((mirror) => {
      const bounds = getMirrorBounds(mirror);
      return { mirror, distance: Collision.rectangleDistance(playerBounds, bounds) };
    }).filter((entry) => entry.mirror.active && entry.distance <= mirrorSystemState.interactionRange);

    const selected = nearbyMirrors.find((entry) => entry.mirror.id === mirrorSystemState.selectedMirrorId);
    if (selected) return selected;
    nearbyMirrors.sort((first, second) => first.distance - second.distance);
    return nearbyMirrors.length ? nearbyMirrors[0] : null;
  }

  function getNearbyFilterEntry() {
    const playerBounds = {
      x: playerState.x,
      y: playerState.y,
      width: playerState.width,
      height: playerState.height
    };
    const nearbyFilters = filterStates.map((filter) => {
      const bounds = getFilterBounds(filter);
      return {
        filter,
        distance: Collision.rectangleDistance(playerBounds, bounds)
      };
    }).filter((entry) => entry.distance <= filterSystemState.interactionRange);

    const selected = nearbyFilters.find((entry) => entry.filter.id === filterSystemState.selectedFilterId);
    if (selected) return selected;
    nearbyFilters.sort((first, second) => first.distance - second.distance);
    return nearbyFilters.length ? nearbyFilters[0] : null;
  }

  function rotateNearbyMirror(mirror) {
    if (!mirror) return false;
    mirror.targetRotation = Math.abs(mirror.targetRotation - mirror.initialRotation) < 0.1
      ? (mirror.initialRotation + 90) % 360
      : mirror.initialRotation;
    mirror.active = true;
    mirrorSystemState.selectedMirrorId = mirror.id;
    filterSystemState.selectedFilterId = null;
    playSound("mirror");
    return true;
  }

  function updateMirrorAnimations(deltaSeconds) {
    const maxRotation = 240 * deltaSeconds;
    mirrorStates.forEach((mirror) => {
      const difference = ((mirror.targetRotation - mirror.rotation + 540) % 360) - 180;
      if (Math.abs(difference) <= maxRotation) {
        mirror.rotation = mirror.targetRotation;
      } else {
        const nextRotation = mirror.rotation + Math.sign(difference) * maxRotation;
        mirror.rotation = (nextRotation % 360 + 360) % 360;
      }
    });
  }

  function toggleNearbyFilter(filter) {
    if (!filter) return false;
    filter.active = !filter.active;
    filterSystemState.selectedFilterId = filter.id;
    mirrorSystemState.selectedMirrorId = null;
    playSound("filter");
    return true;
  }

  function getMirrorAt(point) {
    return mirrorStates.find((mirror) => {
      return mirror.active && Collision.pointInRotatedRectangle(
        point,
        mirror.position,
        mirror.size,
        mirror.rotation,
        6
      );
    });
  }

  function getFilterAt(point) {
    return filterStates.find((filter) => {
      const bounds = getFilterBounds(filter);
      return point.x >= bounds.x - 6 && point.x <= bounds.x + bounds.width + 6 &&
        point.y >= bounds.y - 6 && point.y <= bounds.y + bounds.height + 6;
    });
  }

  function selectPuzzleObjectAt(point) {
    const filter = getFilterAt(point);
    if (filter) {
      filterSystemState.selectedFilterId = filter.id;
      mirrorSystemState.selectedMirrorId = null;
      playSound("select");
      return;
    }
    const mirror = getMirrorAt(point);
    mirrorSystemState.selectedMirrorId = mirror ? mirror.id : null;
    filterSystemState.selectedFilterId = null;
    if (mirror) playSound("select");
  }

  function getCanvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * HEIGHT / bounds.height
    };
  }

  function getRayBoundaryDistance(origin, direction) {
    const distances = [];
    if (direction.x > 1e-8) distances.push((WIDTH - origin.x) / direction.x);
    if (direction.x < -1e-8) distances.push((0 - origin.x) / direction.x);
    if (direction.y > 1e-8) distances.push((PLAY_AREA.floor - origin.y) / direction.y);
    if (direction.y < -1e-8) distances.push((PLAY_AREA.top - origin.y) / direction.y);
    const forwardDistances = distances.filter((distance) => distance >= -1e-5).map((distance) =>
      Math.max(0, distance)
    );
    return Math.min(...forwardDistances);
  }

  function traceLightBeam() {
    const segments = [];
    let origin = { x: lightBeamStates.position.x, y: lightBeamStates.position.y };
    let direction = { x: lightBeamStates.direction.x, y: lightBeamStates.direction.y };
    let remaining = lightBeamStates.length;
    let reflections = 0;
    let currentColor = lightBeamStates.color;
    filterStates.forEach((filter) => {
      filter.beamDetected = false;
    });

    while (remaining > 0.1 && reflections < mirrorStates.length * 2) {
      let nearestDistance = Math.min(remaining, getRayBoundaryDistance(origin, direction));
      let hitMirror = null;
      let hitFilter = null;
      let blockedAtOrigin = false;
      for (const solid of getEnvironmentSolids()) {
        const distance = Collision.rayRectangleDistance(origin, direction, solid);
        if (distance <= 1e-5) {
          blockedAtOrigin = true;
          break;
        }
        if (distance > 1e-5 && distance < nearestDistance) {
          nearestDistance = distance;
          hitMirror = null;
          hitFilter = null;
        }
      }
      if (blockedAtOrigin) break;
      for (const filter of filterStates) {
        const bounds = getFilterBounds(filter);
        const originInside = origin.x > bounds.x + 1e-5 &&
          origin.x < bounds.x + bounds.width - 1e-5 &&
          origin.y > bounds.y + 1e-5 &&
          origin.y < bounds.y + bounds.height - 1e-5;
        if (originInside) continue;
        const distance = Collision.rayRectangleDistance(origin, direction, bounds);
        if (distance >= 0 && distance < nearestDistance) {
          nearestDistance = distance;
          hitMirror = null;
          hitFilter = filter;
        }
      }
      for (const mirror of mirrorStates) {
        if (!mirror.active) continue;
        const hit = Collision.rayMirrorIntersection(origin, direction, mirror, nearestDistance);
        if (hit && hit.distance < nearestDistance) {
          nearestDistance = hit.distance;
          hitMirror = mirror;
          hitFilter = null;
        }
      }

      const end = {
        x: origin.x + direction.x * nearestDistance,
        y: origin.y + direction.y * nearestDistance
      };
      segments.push({ start: origin, end, color: currentColor });
      remaining -= nearestDistance;
      if (hitFilter) {
        hitFilter.beamDetected = true;
        if (hitFilter.active) currentColor = hitFilter.color;
        origin = {
          x: end.x + direction.x * 0.01,
          y: end.y + direction.y * 0.01
        };
        remaining -= 0.01;
        continue;
      }
      if (!hitMirror) break;

      direction = Collision.reflectDirection(direction, hitMirror.rotation);
      origin = {
        x: end.x + direction.x * 0.01,
        y: end.y + direction.y * 0.01
      };
      remaining -= 0.01;
      reflections += 1;
    }
    return segments;
  }

  function getSecurityLockBounds(lock) {
    return {
      x: lock.position.x - lock.size.width / 2,
      y: lock.position.y - lock.size.height / 2,
      width: lock.size.width,
      height: lock.size.height
    };
  }

  function updateSecurityLocks() {
    securityLockStates.forEach((lock) => {
      const beamSegments = gameState.screen === "playing" && lightBeamStates.active
        ? lightBeamStates.segments.filter((segment) =>
          Collision.segmentIntersectsRectangle(
            segment,
            getSecurityLockBounds(lock),
            lightBeamStates.thickness
          )
        )
        : [];
      lock.beamDetected = beamSegments.length > 0;
      lock.correctBeamDetected = beamSegments.some((segment) =>
        segment.color.toLowerCase() === lock.requiredColor
      );
      lock.wrongBeamDetected = lock.beamDetected && !lock.correctBeamDetected;
      if (lock.correctBeamDetected && !lock.active) {
        lock.active = true;
        lock.activatedAt = gameState.elapsed;
        playSound("lock");
      }
    });
  }

  function isPlayerInLightBeam() {
    return lightBeamStates.active && lightBeamStates.segments.some((segment) =>
      Collision.segmentIntersectsRectangle(segment, playerState, lightBeamStates.thickness)
    );
  }

  function isPlayerNearEmitter() {
    return getEmitterDistance() <= LIGHT_EMITTER.interactionRange;
  }

  function getEmitterDistance() {
    const playerCenterX = playerState.x + playerState.width / 2;
    const playerCenterY = playerState.y + playerState.height / 2;
    const emitterCenterX = LIGHT_EMITTER.x + LIGHT_EMITTER.width / 2;
    const emitterCenterY = LIGHT_EMITTER.y + LIGHT_EMITTER.height / 2;
    return Math.hypot(playerCenterX - emitterCenterX, playerCenterY - emitterCenterY);
  }

  function toggleLightEmitter() {
    if (gameState.screen !== "playing" || !isPlayerNearEmitter()) return false;
    lightBeamStates.active = !lightBeamStates.active;
    playSound("emitter");
    return true;
  }

  function interactWithNearbyObject() {
    if (gameState.screen !== "playing") return false;
    const nearbyMirror = getNearbyMirrorEntry();
    const nearbyFilter = getNearbyFilterEntry();
    const emitterDistance = getEmitterDistance();
    const emitterIsNearby = emitterDistance <= LIGHT_EMITTER.interactionRange;
    if (nearbyFilter && nearbyFilter.filter.id === filterSystemState.selectedFilterId) {
      return toggleNearbyFilter(nearbyFilter.filter);
    }
    if (nearbyMirror && nearbyMirror.mirror.id === mirrorSystemState.selectedMirrorId) {
      return rotateNearbyMirror(nearbyMirror.mirror);
    }
    const filterIsNearest = nearbyFilter &&
      nearbyFilter.distance <= (nearbyMirror ? nearbyMirror.distance : Infinity) &&
      nearbyFilter.distance <= (emitterIsNearby ? emitterDistance : Infinity);
    if (filterIsNearest) {
      return toggleNearbyFilter(nearbyFilter.filter);
    }
    const mirrorIsNearest = nearbyMirror &&
      nearbyMirror.distance <= (emitterIsNearby ? emitterDistance : Infinity);
    if (mirrorIsNearest) return rotateNearbyMirror(nearbyMirror.mirror);
    return toggleLightEmitter();
  }

  function getInteractionInstruction() {
    const nearbyMirror = getNearbyMirrorEntry();
    const nearbyFilter = getNearbyFilterEntry();
    const emitterDistance = getEmitterDistance();
    if (nearbyFilter && nearbyFilter.filter.id === filterSystemState.selectedFilterId) {
      return `Press E to ${nearbyFilter.filter.active ? "turn off" : "turn on"} ${nearbyFilter.filter.name}`;
    }
    if (nearbyMirror && nearbyMirror.mirror.id === mirrorSystemState.selectedMirrorId) {
      return `Press E to turn the mirror`;
    }
    const emitterIsNearest = emitterDistance <= LIGHT_EMITTER.interactionRange &&
      emitterDistance <= (nearbyMirror ? nearbyMirror.distance : Infinity) &&
      emitterDistance <= (nearbyFilter ? nearbyFilter.distance : Infinity);
    if (emitterIsNearest) {
      return lightBeamStates.active
        ? "Press E to turn off the light"
        : "Press E to turn on the light";
    }
    if (nearbyFilter && (!nearbyMirror || nearbyFilter.distance <= nearbyMirror.distance)) {
      return `Press E to ${nearbyFilter.filter.active ? "turn off" : "turn on"} ${nearbyFilter.filter.name}`;
    }
    if (nearbyMirror) return `Press E to turn the mirror`;
    const selectedFilter = filterStates.find((filter) => filter.id === filterSystemState.selectedFilterId);
    if (selectedFilter) return `Selected ${selectedFilter.name} · walk closer, then tap USE`;
    const selectedMirror = mirrorStates.find((mirror) => mirror.id === mirrorSystemState.selectedMirrorId);
    if (selectedMirror) return `Selected mirror · walk closer, then tap USE`;
    return "Tap a colored filter or mirror to choose it";
  }

  function updateInteractionPrompt() {
    if (!emitterInstructionElement) return;
    const nearby = Boolean(getNearbyMirrorEntry()) || Boolean(getNearbyFilterEntry()) || isPlayerNearEmitter();
    const message = getInteractionInstruction();
    if (emitterInstructionElement.textContent !== message) {
      emitterInstructionElement.textContent = message;
    }
    emitterInstructionElement.parentElement.classList.toggle("is-nearby", nearby);
    const selectedFilter = filterStates.find((filter) => filter.id === filterSystemState.selectedFilterId);
    emitterInstructionElement.parentElement.classList.toggle("is-active", lightBeamStates.active || Boolean(selectedFilter && selectedFilter.active));
    emitterInstructionElement.parentElement.classList.toggle(
      "has-selection",
      Boolean(mirrorSystemState.selectedMirrorId || filterSystemState.selectedFilterId)
    );
  }

  function getDrivingGearDistance() {
    const driver = getGearById("gear-a");
    const playerBounds = {
      x: playerState.x,
      y: playerState.y,
      width: playerState.width,
      height: playerState.height
    };
    return Collision.rectangleDistance(playerBounds, getGearBounds(driver));
  }

  function isPlayerNearDrivingGear() {
    return getDrivingGearDistance() <= gearStates.interactionRange;
  }

  function getLevel2InteractionInstruction() {
    const selectedMirror = getSelectedLevel2Mirror();
    if (selectedMirror) {
      const mirrorDistance = Collision.rectangleDistance(
        playerState,
        Collision.rotatedRectangleBounds(selectedMirror.position, selectedMirror.size, selectedMirror.rotation)
      );
      if (mirrorDistance > ringStates.interactionRange) {
        return "Walk closer to the chosen mirror";
      }
      const ring = ringStates.rings.find((item) => item.id === selectedMirror.ringId);
      if (ring && Math.abs(ring.speed) > 0.01) return "Wait for the ring to stop moving";
      if (Math.abs(selectedMirror.targetLocalRotation - selectedMirror.localRotation) > 0.01) {
        return "Wait for the mirror to stop turning";
      }
      return "Press E to turn this mirror";
    }
    if (gearStates.gateReleasedAt !== null) return "EXIT GATE RELEASED / MOVE THROUGH TO THE RIGHT";
    if (!isPlayerNearDrivingGear()) return "Walk to Gear A, or tap a mirror to choose it";
    const driver = getGearById("gear-a");
    if (Math.abs(driver.targetRotation - driver.rotation) > 0.001) {
      return "Gears are moving. Wait for them to stop";
    }
    if (gearStates.mechanismUnlocked) return "Gear A is ready!";
    return gearStates.driverSteps === 0
      ? "Walk to Gear A, then press E once"
      : "The gears are turning!";
  }

  function updateLevel2InteractionPrompt() {
    if (!emitterInstructionElement) return;
    const message = getLevel2InteractionInstruction();
    const selectedMirror = getSelectedLevel2Mirror();
    const selectedMirrorIsNearby = selectedMirror &&
      Collision.rectangleDistance(
        playerState,
        Collision.rotatedRectangleBounds(selectedMirror.position, selectedMirror.size, selectedMirror.rotation)
      ) <= ringStates.interactionRange;
    if (emitterInstructionElement.textContent !== message) {
      emitterInstructionElement.textContent = message;
    }
    emitterInstructionElement.parentElement.classList.toggle(
      "is-nearby",
      isPlayerNearDrivingGear() || selectedMirrorIsNearby
    );
    emitterInstructionElement.parentElement.classList.toggle(
      "is-active",
      gearStates.gears.every((gear) => gear.active) || Boolean(selectedMirror && selectedMirror.beamDetected)
    );
    emitterInstructionElement.parentElement.classList.toggle("has-selection", Boolean(selectedMirror));
  }

  function getSelectedLevel2Mirror() {
    return getRingMirrorWorldStates().find((mirror) => mirror.id === ringStates.selectedMirrorId) || null;
  }

  function getLevel2MirrorAt(point) {
    const mirrors = getRingMirrorWorldStates();
    for (let index = mirrors.length - 1; index >= 0; index -= 1) {
      const mirror = mirrors[index];
      if (Collision.pointInRotatedRectangle(point, mirror.position, mirror.size, mirror.rotation, 5)) {
        return mirror;
      }
    }
    return null;
  }

  function selectLevel2MirrorAt(point) {
    const mirror = getLevel2MirrorAt(point);
    ringStates.selectedMirrorId = mirror ? mirror.id : null;
    if (mirror) playSound("select");
    updateLevel2InteractionPrompt();
  }

  function interactWithLevel2Mirror() {
    const selectedMirror = getSelectedLevel2Mirror();
    if (!selectedMirror) return false;
    const distance = Collision.rectangleDistance(
      playerState,
      Collision.rotatedRectangleBounds(selectedMirror.position, selectedMirror.size, selectedMirror.rotation)
    );
    if (distance > ringStates.interactionRange) {
      setGearFeedback("MOVE CLOSER TO THE SELECTED MIRROR");
      return true;
    }

    const ring = ringStates.rings.find((item) => item.id === selectedMirror.ringId);
    const mirror = ring && ring.mirrors.find((item) => item.id === selectedMirror.id);
    if (!ring || !mirror) return false;
    if (Math.abs(ring.speed) > 0.01) {
      setGearFeedback("WAIT FOR THE ROTATING RING TO SETTLE");
      return true;
    }
    if (Math.abs(mirror.targetLocalRotation - mirror.localRotation) > 0.01) {
      setGearFeedback("WAIT FOR THE MIRROR TO SETTLE");
      return true;
    }

    mirror.targetLocalRotation = Math.abs(mirror.targetLocalRotation - mirror.initialLocalRotation) < 0.1
      ? mirror.initialLocalRotation + 90
      : mirror.initialLocalRotation;
    playSound("mirror");
    setGearFeedback("THE MIRROR FLIPS!");
    return true;
  }

  function interactWithLevel2Object() {
    if (ringStates.selectedMirrorId) return interactWithLevel2Mirror();
    return interactWithLevel2Gear();
  }

  function interactWithLevel2Gear() {
    if (!isGearRoom() || !isPlayerNearDrivingGear()) return false;
    if (gearStates.gateReleasedAt !== null) {
      setGearFeedback("GATE RELEASED / GEAR TRAIN HOLDING");
      return true;
    }

    const driver = getGearById("gear-a");
    const driven = getGearById("gear-b");
    if (Math.abs(driver.targetRotation - driver.rotation) > 0.001) {
      setGearFeedback("WAIT FOR THE GEAR TRAIN TO SETTLE");
      return true;
    }

    driver.active = true;
    driven.active = true;
    const remainingTurns = gearStates.stepsToRelease - gearStates.driverSteps;
    gearStates.driverSteps = gearStates.stepsToRelease;
    driver.targetRotation += GEAR_TURN_ANGLE * remainingTurns;
    driven.targetRotation = driven.phaseOffset - driver.targetRotation * getGearRatio();
    playSound("gear");

    if (gearStates.driverSteps === gearStates.stepsToRelease) {
    }
    setGearFeedback("GREAT! THE GEARS ARE WORKING!");
    return true;
  }

  function updateLevel2Gears(deltaSeconds) {
    const driver = getGearById("gear-a");
    const driven = getGearById("gear-b");
    const remaining = driver.targetRotation - driver.rotation;
    let rotationStep = 0;
    if (deltaSeconds > 0 && Math.abs(remaining) > 0.001) {
      rotationStep = Math.sign(remaining) * Math.min(Math.abs(remaining), GEAR_ROTATION_SPEED * deltaSeconds);
      driver.rotation += rotationStep;
    }

    if (Math.abs(driver.targetRotation - driver.rotation) <= 0.001) {
      driver.rotation = driver.targetRotation;
      driver.speed = 0;
    } else {
      driver.speed = deltaSeconds > 0 ? rotationStep / deltaSeconds : 0;
    }
    driven.rotation = driven.phaseOffset - driver.rotation * getGearRatio();
    driven.targetRotation = driven.phaseOffset - driver.targetRotation * getGearRatio();
    driven.speed = -driver.speed * getGearRatio();
    gearStates.synchronized = Math.abs(
      driven.rotation - (driven.phaseOffset - driver.rotation * getGearRatio())
    ) <= 0.001;

    if (!gearStates.mechanismUnlocked && gearStates.driverSteps === gearStates.stepsToRelease) {
      const targetAngle = ((driven.targetRotation % 360) + 360) % 360;
      const targetDifference = Math.abs(targetAngle - driven.alignmentRotation);
      const alignmentDifference = Math.min(targetDifference, 360 - targetDifference);
      if (gearStates.synchronized && driver.speed === 0 && alignmentDifference <= 0.1 &&
          Math.abs(driven.rotation - driven.targetRotation) <= 0.001) {
        gearStates.mechanismUnlocked = true;
        setGearFeedback("GEARS ALIGNED / NOW ROUTE THE LIGHT", 4);
        playSound("lock");
      }
    }
  }

  function getRingMirrorWorldStates() {
    return ringStates.rings.flatMap((ring) => ring.mirrors.map((mirror) => {
      const orbitAngle = (ring.rotation + mirror.orbitAngle) * Math.PI / 180;
      return {
        ...mirror,
        ringId: ring.id,
        position: {
          x: ring.position.x + Math.cos(orbitAngle) * mirror.orbitRadius,
          y: ring.position.y + Math.sin(orbitAngle) * mirror.orbitRadius
        },
        rotation: ring.rotation + mirror.localRotation
      };
    }));
  }

  function isMirrorRouteAligned(hitMirrorIds, requiredMirrorIds) {
    let expectedIndex = 0;
    hitMirrorIds.forEach((mirrorId) => {
      if (mirrorId === requiredMirrorIds[expectedIndex]) expectedIndex += 1;
    });
    return expectedIndex === requiredMirrorIds.length;
  }

  function traceLevel2Beam(beam, mirrors) {
    const receiver = ringStates.receivers.find((item) => item.id === beam.receiverId);
    beam.segments = [];
    beam.hitMirrorIds = [];
    beam.receiverHit = false;
    beam.routeAligned = false;
    if (!receiver || !beam.active) {
      beam.status = "OFF";
      return;
    }

    const receiverBounds = {
      x: receiver.position.x - receiver.size.width / 2,
      y: receiver.position.y - receiver.size.height / 2,
      width: receiver.size.width,
      height: receiver.size.height
    };
    const hitMirrorIds = [];
    let origin = { ...beam.source };
    let direction = { ...beam.direction };
    let remaining = beam.length;
    let reflections = 0;
    while (remaining > 0.1 && reflections <= mirrors.length) {
      let nearestDistance = Math.min(remaining, getRayBoundaryDistance(origin, direction));
      let hitMirror = null;
      let hitReceiver = false;
      const receiverDistance = Collision.rayRectangleDistance(origin, direction, receiverBounds);
      if (receiverDistance > 1e-5 && receiverDistance < nearestDistance) {
        nearestDistance = receiverDistance;
        hitReceiver = true;
      }

      for (const mirror of mirrors) {
        if (!mirror.active) continue;
        const hit = Collision.rayMirrorIntersection(origin, direction, mirror, nearestDistance);
        if (hit && hit.distance < nearestDistance) {
          nearestDistance = hit.distance;
          hitMirror = mirror;
          hitReceiver = false;
        }
      }

      const end = {
        x: origin.x + direction.x * nearestDistance,
        y: origin.y + direction.y * nearestDistance
      };
      beam.segments.push({ start: origin, end, color: beam.color });
      remaining -= nearestDistance;
      if (hitReceiver) {
        receiver.beamDetected = true;
        break;
      }
      if (!hitMirror) break;

      hitMirrorIds.push(hitMirror.id);
      const ring = ringStates.rings.find((item) => item.id === hitMirror.ringId);
      const mirrorState = ring && ring.mirrors.find((item) => item.id === hitMirror.id);
      if (mirrorState) mirrorState.beamDetected = true;
      direction = Collision.reflectDirection(direction, hitMirror.rotation);
      origin = {
        x: end.x + direction.x * 0.01,
        y: end.y + direction.y * 0.01
      };
      remaining -= 0.01;
      reflections += 1;
    }

    beam.hitMirrorIds = hitMirrorIds;
    beam.receiverHit = receiver.beamDetected;
    beam.routeAligned = receiver.beamDetected &&
      receiver.color === beam.color &&
      isMirrorRouteAligned(hitMirrorIds, beam.requiredMirrorIds);
    receiver.active = beam.routeAligned;
    beam.status = beam.routeAligned
      ? "ALIGNED"
      : receiver.beamDetected
        ? "WRONG ROUTE"
        : hitMirrorIds.length ? "REFLECTING" : "WAITING";
  }

  function traceLevel2LightBeam() {
    const mirrors = getRingMirrorWorldStates();
    ringStates.receivers.forEach((receiver) => {
      receiver.beamDetected = false;
      receiver.active = false;
    });
    ringStates.rings.forEach((ring) => {
      ring.alignmentStatus = "WAITING FOR LIGHT";
      ring.mirrors.forEach((mirror) => {
        mirror.beamDetected = false;
      });
    });
    ringStates.beams.forEach((beam) => traceLevel2Beam(beam, mirrors));
    const alignedBeams = ringStates.beams.filter((beam) => beam.routeAligned).length;
    const ringAAligned = ringStates.beams.every((beam) =>
      beam.hitMirrorIds && beam.hitMirrorIds.includes(beam.requiredMirrorIds[0])
    );
    const ringBAligned = ringStates.beams.every((beam) =>
      beam.hitMirrorIds && beam.hitMirrorIds.includes(beam.requiredMirrorIds[1])
    );
    ringStates.rings[0].alignmentStatus = ringAAligned
      ? "ALL CHANNELS REFLECTED"
      : `${ringStates.beams.filter((beam) =>
        beam.hitMirrorIds && beam.hitMirrorIds.includes(beam.requiredMirrorIds[0])
      ).length}/${ringStates.beams.length} CHANNELS`;
    ringStates.rings[1].alignmentStatus = ringBAligned
      ? "ALL CHANNELS REFLECTED"
      : `${ringStates.beams.filter((beam) =>
        beam.hitMirrorIds && beam.hitMirrorIds.includes(beam.requiredMirrorIds[1])
      ).length}/${ringStates.beams.length} CHANNELS`;
    ringStates.lightAligned = alignedBeams === ringStates.beams.length;
    ringStates.alignmentStatus = ringStates.lightAligned
      ? "ALL FOUR COLOR RECEIVERS ALIGNED"
      : `${alignedBeams}/${ringStates.beams.length} COLOR PATHS ALIGNED`;
  }

  function areLevel2RingsSettled() {
    return ringStates.rings.every((ring) =>
      Math.abs(ring.speed) < 0.01 &&
      ring.mirrors.every((mirror) => Math.abs(mirror.targetLocalRotation - mirror.localRotation) < 0.01)
    );
  }

  function updateLevel2ElementalLocks(deltaSeconds, ringsSettled) {
    level2ElementalLockStates.forEach((lock) => {
      const beamContacts = ringStates.beams.flatMap((beam) =>
        beam.segments
          .filter((segment) => Collision.segmentIntersectsRectangle(
            segment,
            lock.beamBounds,
            LEVEL2_LOCK_BEAM_THICKNESS
          ))
          .map((segment) => ({ beam, segment }))
      );
      const correctContact = beamContacts.some(({ beam }) =>
        beam.receiverId === lock.receiverId &&
        beam.color === lock.requiredColor &&
        beam.routeAligned &&
        beam.receiverHit
      );
      const wrongContact = beamContacts.find(({ beam }) => beam.color !== lock.requiredColor);
      lock.beamDetected = beamContacts.length > 0;
      lock.correctBeamDetected = correctContact;
      lock.wrongColorDetected = Boolean(wrongContact);

      if (wrongContact && !lock.active) {
        lock.wrongColorName = wrongContact.beam.id.toUpperCase();
        lock.wrongColorUntil = gameState.elapsed + 1.1;
      }

      if (lock.active) {
        lock.progress = 1;
        return;
      }

      if (correctContact && gearStates.mechanismUnlocked && ringsSettled) {
        lock.progress = Math.min(1, lock.progress + deltaSeconds / LEVEL2_LOCK_CHARGE_DURATION);
      } else {
        lock.progress = Math.max(0, lock.progress - deltaSeconds / LEVEL2_LOCK_CHARGE_DURATION);
      }

      if (lock.progress >= 1) {
        lock.active = true;
        lock.activatedAt = gameState.elapsed;
        playSound("lock");
        setGearFeedback(`${lock.name} ACTIVATED`, 2.5);
      }
    });
  }

  function updateLevel2Rings(deltaSeconds) {
    ringStates.animationTime += deltaSeconds;
    ringStates.rings.forEach((ring) => {
      const gear = getGearById(ring.connectedGearId);
      ring.rotation = gear.rotation;
      ring.speed = gear.speed;
      ring.active = gear.active;
      ring.mirrors.forEach((mirror) => {
        const remaining = mirror.targetLocalRotation - mirror.localRotation;
        if (Math.abs(remaining) <= 0.01) {
          mirror.localRotation = mirror.targetLocalRotation;
          return;
        }
        const rotationStep = Math.sign(remaining) *
          Math.min(Math.abs(remaining), LEVEL2_MIRROR_ROTATION_SPEED * deltaSeconds);
        mirror.localRotation += rotationStep;
      });
    });
    traceLevel2LightBeam();

    const ringsSettled = areLevel2RingsSettled();
    updateLevel2ElementalLocks(deltaSeconds, ringsSettled);
    if (gearStates.mechanismUnlocked && areLevel2LocksActivated() && ringsSettled &&
        gearStates.gateReleasedAt === null) {
      gearStates.gateReleasedAt = gameState.elapsed;
      setGearFeedback("ALL FOUR ELEMENTAL LOCKS OPEN / GATE RELEASED", 4);
      playSound("door");
    }
  }

  function showSlagResetMessage() {
    if (slagSystemState.resetNoticeUntil > gameState.elapsed) return;
    slagSystemState.resetNoticeUntil = gameState.elapsed + 1.4;
  }

  function updateSlagAwareness() {
    const playerBounds = {
      x: playerState.x,
      y: playerState.y,
      width: playerState.width,
      height: playerState.height
    };
    const nearby = slagObstacleStates.map((obstacle) => ({
      obstacle,
      distance: Collision.rectangleDistance(playerBounds, obstacle)
    })).filter((entry) => entry.obstacle.active && entry.distance <= SLAG_WARNING_DISTANCE);
    nearby.sort((first, second) => first.distance - second.distance);
    slagSystemState.nearbyObstacleId = nearby.length ? nearby[0].obstacle.id : null;
  }

  function updateLevel2SlagObstacles(deltaSeconds) {
    level2SlagObstacleStates.forEach((obstacle) => {
      if (!obstacle.active) return;
      if (obstacle.phase === "warning") {
        obstacle.warningRemaining = Math.max(0, obstacle.warningRemaining - deltaSeconds);
        if (obstacle.warningRemaining === 0) obstacle.phase = "moving";
        return;
      }

      const currentPosition = obstacle[obstacle.axis];
      const proposedPosition = Math.max(
        obstacle.minPosition,
        Math.min(
          obstacle.maxPosition,
          currentPosition + obstacle.direction * obstacle.speed * deltaSeconds
        )
      );
      const nextBounds = {
        x: obstacle.x,
        y: obstacle.y,
        width: obstacle.width,
        height: obstacle.height
      };
      nextBounds[obstacle.axis] = proposedPosition;

      if (Collision.rectanglesOverlap(playerState, nextBounds)) {
        obstacle.direction *= -1;
        obstacle.phase = "warning";
        obstacle.warningRemaining = obstacle.warningDuration;
        return;
      }

      obstacle[obstacle.axis] = proposedPosition;
      const reachedEndpoint = obstacle.direction > 0
        ? proposedPosition >= obstacle.maxPosition
        : proposedPosition <= obstacle.minPosition;
      if (reachedEndpoint) {
        obstacle.direction *= -1;
        obstacle.phase = "warning";
        obstacle.warningRemaining = obstacle.warningDuration;
      }
    });
  }

  function updateLevel2SlagAwareness() {
    const playerBounds = {
      x: playerState.x,
      y: playerState.y,
      width: playerState.width,
      height: playerState.height
    };
    const nearby = level2SlagObstacleStates.map((obstacle) => ({
      obstacle,
      distance: Collision.rectangleDistance(playerBounds, obstacle)
    })).filter((entry) =>
      entry.obstacle.active && entry.distance <= LEVEL2_SLAG_WARNING_DISTANCE
    );
    nearby.sort((first, second) => first.distance - second.distance);
    level2SlagSystemState.nearbyObstacleId = nearby.length ? nearby[0].obstacle.id : null;
  }

  function getCollisionSide(player, solid, axis, amount, alreadyOverlapping) {
    if (!alreadyOverlapping && amount > 0) return -1;
    if (!alreadyOverlapping && amount < 0) return 1;
    const dimension = axis === "x" ? "width" : "height";
    return player[axis] + player[dimension] / 2 < solid[axis] + solid[dimension] / 2 ? -1 : 1;
  }

  function movePlayerAxis(player, amount, axis, solids, slagContacts) {
    const stepCount = Math.max(1, Math.ceil(Math.abs(amount) / 8));
    const step = amount / stepCount;
    for (let index = 0; index < stepCount; index += 1) {
      const previousBounds = {
        x: player.x,
        y: player.y,
        width: player.width,
        height: player.height
      };
      player[axis] += step;
      for (const solid of solids) {
        if (!Collision.rectanglesOverlap(player, solid)) continue;
        const slag = slagObstacleStates.find((obstacle) => obstacle === solid);
        if (slag) slagContacts.add(slag.id);
        const alreadyOverlapping = Collision.rectanglesOverlap(previousBounds, solid);
        if (axis === "x") {
          const side = getCollisionSide(player, solid, axis, amount, alreadyOverlapping);
          player.x = side < 0 ? solid.x - player.width : solid.x + solid.width;
          player.velocityX = 0;
        } else {
          const side = getCollisionSide(player, solid, axis, amount, alreadyOverlapping);
          player.y = side < 0 ? solid.y - player.height : solid.y + solid.height;
          player.velocityY = 0;
        }
        return;
      }
    }
  }

  function updatePlayer(player, keys, deltaSeconds, solids = LEVEL_SOLIDS) {
    const horizontal = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    const vertical = 0;
    const targetX = horizontal * player.speed;
    const targetY = 0;

    function approach(current, target, step) {
      if (current < target) return Math.min(current + step, target);
      if (current > target) return Math.max(current - step, target);
      return current;
    }

    const accelerating = horizontal !== 0 || vertical !== 0;
    const rate = (accelerating ? PLAYER_ACCELERATION : PLAYER_FRICTION) * deltaSeconds;
    player.velocityX = approach(player.velocityX, targetX, rate);
    player.velocityY = approach(player.velocityY, targetY, rate);
    if (Math.abs(player.velocityX) < 0.1) player.velocityX = 0;
    if (Math.abs(player.velocityY) < 0.1) player.velocityY = 0;

    if (horizontal !== 0) player.direction = horizontal < 0 ? "left" : "right";
    const slagContacts = new Set();
    movePlayerAxis(player, player.velocityX * deltaSeconds, "x", solids, slagContacts);
    movePlayerAxis(player, player.velocityY * deltaSeconds, "y", solids, slagContacts);
    slagContacts.forEach((id) => {
      if (!slagSystemState.collidingObstacleIds.has(id)) showSlagResetMessage();
    });
    slagSystemState.collidingObstacleIds = slagContacts;

    const boundedX = Math.max(PLAY_AREA.left, Math.min(PLAY_AREA.right - player.width, player.x));
    const boundedY = Math.max(PLAY_AREA.top, Math.min(PLAY_AREA.floor - player.height, player.y));
    if (boundedX !== player.x) player.velocityX = 0;
    if (boundedY !== player.y) player.velocityY = 0;
    player.x = boundedX;
    player.y = boundedY;
    player.isMoving = Math.hypot(player.velocityX, player.velocityY) > 8;
    if (player.isMoving) player.animationTime += deltaSeconds * Math.hypot(player.velocityX, player.velocityY) / player.speed;
    else player.animationTime += deltaSeconds;
  }

  function drawPlayerSprite(context, player) {
    const { x, y, width, height, direction, isMoving, animationTime } = player;
    const gait = Math.sin(animationTime * 12);
    const stride = isMoving ? gait * 4 : 0;
    const bob = isMoving ? Math.abs(gait) * 1.8 : Math.sin(animationTime * 2.4) * 0.75;
    context.save();
    context.translate(Math.round(x + width / 2), Math.round(y + bob));
    if (direction === "left") context.scale(-1, 1);
    context.translate(-width / 2, 0);

    context.fillStyle = "rgba(0,0,0,.42)";
    context.beginPath();
    context.ellipse(width / 2, height - 1, 13, 3, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#101415";
    context.fillRect(3, height - 9 + stride, 10, 9);
    context.fillRect(width - 13, height - 9 - stride, 10, 9);
    context.fillStyle = "#d7d1bd";
    context.fillRect(2, 16, width - 4, height - 25);
    context.fillStyle = "#8c4930";
    context.fillRect(3, 24, width - 6, 12);
    context.fillStyle = "#e7a847";
    context.fillRect(4, 7 + bob * 0.2, width - 8, 13);
    context.fillStyle = "#242728";
    context.fillRect(6, 3 + bob * 0.2, width - 12, 9);
    context.fillStyle = "#f4d276";
    context.fillRect(width - 11, 12 + bob * 0.2, 4, 3);
    context.fillStyle = "#757c78";
    context.fillRect(0, 24 + stride, 4, 13);
    context.fillRect(width - 4, 24 - stride, 4, 13);
    context.restore();
  }

  const PlayerSystem = Object.freeze({
    createState: createPlayerState,
    update: updatePlayer,
    draw: drawPlayerSprite,
    collides: Collision.rectanglesOverlap
  });
  window.FoundryPlayerSystem = PlayerSystem;
  const playerState = createPlayerState();

  const gameState = {
    screen: "menu",
    pausedScreen: null,
    level2HelpOpen: false,
    goalMessage: "",
    playerState,
    keys: new Set(),
    elapsed: 0,
    lastFrame: 0,
    sparks: Array.from({ length: 22 }, (_, index) => ({
      x: (index * 173 + 71) % WIDTH,
      y: 255 + ((index * 67) % 245),
      phase: index * 0.73,
      size: 1 + (index % 3) * 0.45
    }))
  };

  function drawBackgroundLayer(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#181c1e");
    sky.addColorStop(0.52, "#252728");
    sky.addColorStop(1, "#17191a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    for (let x = 0; x < WIDTH; x += 125) {
      ctx.fillStyle = x % 250 === 0 ? "#292d2e" : "#242829";
      ctx.fillRect(x, 105, 121, 325);
      ctx.fillStyle = "rgba(255,255,255,.035)";
      ctx.fillRect(x + 4, 109, 2, 315);
      ctx.fillStyle = "rgba(0,0,0,.24)";
      ctx.fillRect(x + 118, 105, 3, 325);
      for (let y = 124; y < 415; y += 42) {
        drawRivet(x + 12, y);
        drawRivet(x + 108, y);
      }
    }

    ctx.fillStyle = "#363b3c";
    ctx.fillRect(0, 76, WIDTH, 28);
    ctx.fillStyle = "#171a1b";
    ctx.fillRect(0, 97, WIDTH, 9);
    ctx.fillStyle = "#55595a";
    ctx.fillRect(0, 76, WIDTH, 5);
    for (let x = 35; x < WIDTH; x += 190) {
      ctx.fillStyle = "#414647";
      ctx.fillRect(x, 23, 18, 83);
      ctx.fillStyle = "#111516";
      ctx.fillRect(x + 5, 23, 5, 83);
      ctx.fillStyle = "#697071";
      ctx.fillRect(x - 5, 22, 28, 8);
      ctx.fillRect(x - 5, 98, 28, 8);
    }
    drawPipe(0, 145, 1000, 16, "#4a5151");
    drawPipe(0, 173, 1000, 8, "#343a3b");
    drawPipe(720, 104, 14, 108, "#687071");
    drawPipe(714, 200, 26, 10, "#343a3b");

    ctx.fillStyle = "#151818";
    ctx.fillRect(0, 222, WIDTH, 10);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 222, WIDTH, 10);
    ctx.clip();
    ctx.strokeStyle = "#d7892f";
    ctx.lineWidth = 5;
    for (let x = -20; x < WIDTH + 20; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 232);
      ctx.lineTo(x + 10, 222);
      ctx.stroke();
    }
    ctx.restore();

    FURNACE_POSITIONS.forEach((x, index) => drawFurnace(x, index, time));
    drawLightEmitter(LIGHT_EMITTER.x, LIGHT_EMITTER.y, time);
    drawVent(272, 118, 100, 26);
    drawVent(822, 118, 104, 26);
    drawPlatform(72, 346, 50, 12);
    drawPlatform(554, 346, 50, 12);
    drawPipe(36, 383, 928, 15, "#3d4445");
    drawValve(290, 390, 14);
    drawValve(690, 390, 14);
    [335, 669, 913].forEach((x) => {
      ctx.fillStyle = "#1a1e1f";
      ctx.fillRect(x, 260, 42, 64);
      ctx.strokeStyle = "#555b5c";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 260, 42, 64);
      ctx.fillStyle = "#b94f2f";
      ctx.beginPath();
      ctx.arc(x + 21, 281, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d5a657";
      ctx.fillRect(x + 9, 302, 24, 3);
    });

    const floor = ctx.createLinearGradient(0, 430, 0, HEIGHT);
    floor.addColorStop(0, "#303435");
    floor.addColorStop(1, "#191c1d");
    ctx.fillStyle = floor;
    ctx.fillRect(0, 430, WIDTH, 170);
    ctx.fillStyle = "#555b5c";
    ctx.fillRect(0, 430, WIDTH, 6);
    ctx.fillStyle = "#131617";
    ctx.fillRect(0, 436, WIDTH, 7);
    drawExitDoor(858, 247, time);
    gameState.sparks.forEach((spark) => {
      const pulse = (Math.sin(time * 1.8 + spark.phase) + 1) / 2;
      ctx.globalAlpha = 0.2 + pulse * 0.65;
      ctx.fillStyle = pulse > 0.72 ? "#ffe39b" : "#ef8b3c";
      ctx.beginPath();
      ctx.arc(spark.x + Math.sin(time + spark.phase) * 6, spark.y, spark.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawForegroundLayer(time) {
    for (let x = 20; x < WIDTH; x += 74) {
      ctx.fillStyle = "#3e4445";
      ctx.fillRect(x, 451, 2, 120);
      ctx.fillStyle = "#171a1b";
      ctx.fillRect(x + 38, 451, 2, 120);
    }
    drawMoltenChannel(0, 566, 238, 34, time);
    drawMoltenChannel(768, 566, 232, 34, time);
    ctx.fillStyle = "#4c5354";
    ctx.fillRect(0, 558, WIDTH, 8);
    ctx.fillStyle = "#151819";
    ctx.fillRect(0, 552, WIDTH, 5);
    ctx.fillStyle = "rgba(255,255,255,.09)";
    ctx.fillRect(0, 430, WIDTH, 2);
  }

  function drawRivet(x, y) {
    ctx.fillStyle = "#171b1c";
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#707677";
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPipe(x, y, width, height, color) {
    ctx.fillStyle = "#15191a";
    ctx.fillRect(x, y + height - 3, width, 6);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "rgba(255,255,255,.14)";
    ctx.fillRect(x, y + 2, width, 2);
    const vertical = height > width;
    for (let offset = vertical ? 18 : 54; offset < (vertical ? height : width); offset += vertical ? 44 : 150) {
      ctx.fillStyle = "#252a2b";
      if (vertical) ctx.fillRect(x - 3, y + offset, width + 6, 5);
      else ctx.fillRect(x + offset, y - 3, 7, height + 6);
    }
  }

  function drawFurnace(x, index, time) {
    ctx.save();
    ctx.translate(0, FURNACE_Y - 247);
    const glow = 0.75 + Math.sin(time * 2.4 + index) * 0.08;
    ctx.save();
    ctx.shadowColor = "#ff6726";
    ctx.shadowBlur = 32 * glow;
    const light = ctx.createRadialGradient(x + 104, 345, 10, x + 104, 345, 118);
    light.addColorStop(0, "rgba(255,113,36,.27)");
    light.addColorStop(1, "rgba(255,83,22,0)");
    ctx.fillStyle = light;
    ctx.fillRect(x - 8, 226, 225, 209);
    ctx.restore();

    ctx.fillStyle = "#171a1b";
    ctx.fillRect(x, 247, 208, 183);
    ctx.fillStyle = "#51595a";
    ctx.fillRect(x + 5, 252, 198, 169);
    ctx.fillStyle = "#262b2c";
    ctx.fillRect(x + 14, 261, 180, 151);
    ctx.fillStyle = "#111516";
    ctx.fillRect(x + 26, 275, 156, 125);
    ctx.strokeStyle = "#687071";
    ctx.lineWidth = 5;
    ctx.strokeRect(x + 8, 255, 192, 162);

    const fire = ctx.createLinearGradient(0, 295, 0, 400);
    fire.addColorStop(0, "#ffd469");
    fire.addColorStop(0.35, "#ff892f");
    fire.addColorStop(1, "#a82e1c");
    ctx.fillStyle = fire;
    const flicker = Math.sin(time * 8 + index * 2) * 5;
    ctx.beginPath();
    ctx.moveTo(x + 32, 396);
    ctx.bezierCurveTo(x + 40, 353, x + 66, 371, x + 73 + flicker, 321);
    ctx.bezierCurveTo(x + 104, 347, x + 107 - flicker, 310, x + 128, 292);
    ctx.bezierCurveTo(x + 145, 344, x + 174, 337, x + 178, 396);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,226,137,.8)";
    ctx.beginPath();
    ctx.ellipse(x + 105, 392, 64, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#272c2d";
    ctx.fillRect(x + 76, 222, 56, 24);
    ctx.fillStyle = "#60696a";
    ctx.fillRect(x + 82, 218, 44, 8);
    ctx.fillStyle = "#e9ab4e";
    ctx.font = "700 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`F-${index + 1}`, x + 104, 243);
    for (let bolt = 0; bolt < 3; bolt += 1) {
      drawRivet(x + 20 + bolt * 84, 267);
      drawRivet(x + 20 + bolt * 84, 406);
    }
    ctx.fillStyle = "#d34a2b";
    ctx.fillRect(x + 189, 282, 5, 20);
    ctx.save();
    for (let puff = 0; puff < 3; puff += 1) {
      const progress = (time * 0.2 + index * 0.13 + puff / 3) % 1;
      const radius = 4 + progress * 7;
      ctx.globalAlpha = (1 - progress) * 0.12;
      ctx.fillStyle = "#b0aaa0";
      ctx.beginPath();
      ctx.ellipse(
        x + 104 + Math.sin(time + puff + index) * 6,
        210 - progress * 42,
        radius,
        radius * 0.68,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawMoltenChannel(x, y, width, height, time) {
    ctx.fillStyle = "#101415";
    ctx.fillRect(x, y, width, height);
    ctx.save();
    ctx.shadowColor = "#ff6726";
    ctx.shadowBlur = 20 + Math.sin(time * 3 + x) * 4;
    const lava = ctx.createLinearGradient(0, y, 0, y + height);
    lava.addColorStop(0, "#ffb642");
    lava.addColorStop(0.2, "#f66b28");
    lava.addColorStop(1, "#a62e20");
    ctx.fillStyle = lava;
    ctx.fillRect(x + 7, y + 7, width - 14, height - 7);
    ctx.restore();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#ffe09a";
    for (let i = 0; i < 5; i += 1) {
      const rippleWidth = 15 + (i % 3) * 5;
      const rippleSpan = Math.max(width - 21 - rippleWidth, 1);
      const rippleX = x + 14 + ((i * 43 + time * 18) % rippleSpan);
      ctx.fillRect(rippleX, y + 10 + (i % 2) * 6, rippleWidth, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawLightEmitter(x, y, time) {
    const pulse = 0.82 + Math.sin(time * 2.2) * 0.08;
    ctx.save();
    ctx.shadowColor = "#ffad4b";
    ctx.shadowBlur = 24 * pulse;
    const glow = ctx.createRadialGradient(x + 16, y + 18, 2, x + 16, y + 18, 84);
    glow.addColorStop(0, "rgba(255,183,91,.34)");
    glow.addColorStop(1, "rgba(255,128,45,0)");
    ctx.fillStyle = glow;
    const glowX = Math.max(0, x - 70);
    ctx.fillRect(glowX, y - 64, Math.min(172, WIDTH - glowX), 164);
    ctx.restore();
    ctx.fillStyle = "#171b1c";
    ctx.fillRect(x, y, 32, 36);
    ctx.fillStyle = "#545b5b";
    ctx.fillRect(x + 4, y + 4, 24, 28);
    ctx.fillStyle = "#24292a";
    ctx.fillRect(x + 8, y + 8, 16, 20);
    ctx.fillStyle = lightBeamStates.active ? "#fff0b8" : "#b8793e";
    ctx.shadowColor = lightBeamStates.active ? lightBeamStates.color : "#ffad4b";
    ctx.shadowBlur = lightBeamStates.active ? 18 * pulse : 5;
    ctx.fillRect(x + 12, y + 11, 8, 13);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#c17c37";
    ctx.fillRect(x + 29, y + 13, 5, 10);
    drawRivet(x + 5, y + 5);
    drawRivet(x + 27, y + 5);
  }

  function drawLightBeam(time) {
    if (!lightBeamStates.active) return;
    lightBeamStates.segments.forEach((segment, index) => {
      const { start, end } = segment;
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      if (length <= 0.1) return;
      const pulse = 0.72 + (Math.sin(time * 8 + index * 0.8) + 1) * 0.12;
      const gradient = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
      gradient.addColorStop(0, "rgba(255,255,224,.96)");
      gradient.addColorStop(0.08, segment.color);
      gradient.addColorStop(1, segment.color);

      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.globalAlpha = pulse * 0.42;
      ctx.strokeStyle = segment.color;
      ctx.lineWidth = 19 + pulse * 2;
      ctx.shadowColor = segment.color;
      ctx.shadowBlur = 22 + pulse * 8;
      ctx.stroke();
      ctx.globalAlpha = 0.78 + pulse * 0.2;
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 5;
      ctx.shadowBlur = 10;
      ctx.stroke();

      const glintProgress = (time * 0.72 + index * 0.31) % 1;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "#fff4c9";
      ctx.beginPath();
      ctx.arc(
        start.x + (end.x - start.x) * glintProgress,
        start.y + (end.y - start.y) * glintProgress,
        3,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    });
  }

  function drawFilters(time) {
    filterStates.forEach((filter, index) => {
      const { width, height } = filter.size;
      const selected = filter.id === filterSystemState.selectedFilterId;
      const intensity = filter.beamDetected ? 0.9 + (Math.sin(time * 7 + index) + 1) * 0.1 : 0.48;
      const bounds = getFilterBounds(filter);

      ctx.save();
      ctx.shadowColor = filter.color;
      ctx.shadowBlur = filter.active ? (filter.beamDetected ? 25 : 12) : 3;
      ctx.fillStyle = "#14191b";
      ctx.fillRect(bounds.x - 4, bounds.y - 4, width + 8, height + 8);
      ctx.strokeStyle = selected ? "#fff0bc" : filter.color;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeRect(bounds.x - 4, bounds.y - 4, width + 8, height + 8);

      ctx.globalAlpha = filter.active ? intensity * 0.55 : 0.16;
      ctx.fillStyle = filter.color;
      ctx.fillRect(bounds.x, bounds.y, width, height);
      ctx.globalAlpha = filter.active ? 0.86 : 0.42;
      ctx.strokeStyle = "#f4f3e7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (width < height) {
        ctx.moveTo(filter.position.x - width * 0.27, bounds.y + 4);
        ctx.lineTo(filter.position.x - width * 0.27, bounds.y + height - 4);
        ctx.moveTo(filter.position.x + width * 0.27, bounds.y + 4);
        ctx.lineTo(filter.position.x + width * 0.27, bounds.y + height - 4);
      } else {
        ctx.moveTo(bounds.x + 4, filter.position.y - height * 0.27);
        ctx.lineTo(bounds.x + width - 4, filter.position.y - height * 0.27);
        ctx.moveTo(bounds.x + 4, filter.position.y + height * 0.27);
        ctx.lineTo(bounds.x + width - 4, filter.position.y + height * 0.27);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff8e4";
      ctx.font = "700 10px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(filter.name.charAt(0), filter.position.x, filter.position.y);
      ctx.textBaseline = "alphabetic";
      ctx.restore();

      if (selected) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,240,188,.9)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(bounds.x - 8, bounds.y - 8, width + 16, height + 16);
        ctx.restore();
      }
      ctx.fillStyle = selected ? "#fff0bc" : filter.color;
      ctx.font = "700 8px monospace";
      ctx.textAlign = "center";
      ctx.fillText(filter.name.toUpperCase(), filter.position.x, bounds.y - 9);
    });
  }

  function drawSecurityLocks(time) {
    securityLockStates.forEach((lock, index) => {
      const bounds = getSecurityLockBounds(lock);
      const pulse = (Math.sin(time * 6 + index * 1.7) + 1) / 2;
      const energized = lock.active || lock.beamDetected;
      const feedbackColor = lock.wrongBeamDetected && !lock.active ? "#ff5b50" : lock.requiredColor;
      const indicatorX = lock.orientation === "horizontal"
        ? lock.position.x
        : bounds.x + bounds.width - 3;
      const indicatorY = lock.orientation === "horizontal"
        ? bounds.y + 3
        : lock.position.y;

      ctx.save();
      ctx.shadowColor = feedbackColor;
      ctx.shadowBlur = energized ? 12 + pulse * 14 : 2;
      ctx.fillStyle = "#14191a";
      ctx.fillRect(bounds.x, bounds.y, bounds.width, 5);
      ctx.fillRect(bounds.x, bounds.y + bounds.height - 5, bounds.width, 5);
      ctx.fillRect(bounds.x, bounds.y + 5, 5, bounds.height - 10);
      ctx.fillRect(bounds.x + bounds.width - 5, bounds.y + 5, 5, bounds.height - 10);
      ctx.strokeStyle = energized ? feedbackColor : "#707777";
      ctx.lineWidth = energized ? 2 : 1;
      ctx.strokeRect(bounds.x + 0.5, bounds.y + 0.5, bounds.width - 1, bounds.height - 1);
      ctx.strokeStyle = energized ? feedbackColor : "#394142";
      ctx.lineWidth = 2;
      ctx.strokeRect(bounds.x + 9, bounds.y + 9, bounds.width - 18, bounds.height - 18);

      ctx.fillStyle = lock.active
        ? lock.requiredColor
        : lock.wrongBeamDetected
          ? "#ff5b50"
          : lock.beamDetected
            ? "#fff2d6"
            : "#404849";
      ctx.beginPath();
      ctx.arc(indicatorX, indicatorY, lock.active ? 3 + pulse : 2.5, 0, Math.PI * 2);
      ctx.fill();

      if (lock.activatedAt !== null) {
        const activationProgress = Math.min((time - lock.activatedAt) / 1.1, 1);
        const easedProgress = 1 - Math.pow(1 - activationProgress, 2);
        ctx.globalAlpha = 1 - activationProgress;
        ctx.strokeStyle = feedbackColor;
        ctx.lineWidth = 2.5 - activationProgress * 1.5;
        ctx.beginPath();
        ctx.arc(lock.position.x, lock.position.y, 18 + easedProgress * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = "#9ca4a2";
      [[bounds.x + 3, bounds.y + 3], [bounds.x + bounds.width - 3, bounds.y + 3],
        [bounds.x + 3, bounds.y + bounds.height - 3],
        [bounds.x + bounds.width - 3, bounds.y + bounds.height - 3]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      ctx.fillStyle = lock.active ? lock.requiredColor : "#aeb4b1";
      ctx.font = "700 7px monospace";
      ctx.textAlign = lock.orientation === "horizontal" ? "center" : "left";
      ctx.fillText(
        lock.name,
        lock.orientation === "horizontal" ? lock.position.x : bounds.x + bounds.width + 5,
        lock.orientation === "horizontal" ? bounds.y + bounds.height + 9 : lock.position.y + 3
      );
    });
  }

  function drawSlagObstacles(time) {
    slagObstacleStates.forEach((obstacle, index) => {
      if (!obstacle.active) return;
      const { x, y, width, height } = obstacle;
      const pulse = (Math.sin(time * 4 + index * 1.8) + 1) / 2;

      ctx.save();
      ctx.shadowColor = "#ff7135";
      ctx.shadowBlur = 7 + pulse * 8;
      ctx.fillStyle = "#222523";
      ctx.fillRect(x, y, width, height);
      ctx.strokeStyle = `rgba(255,119,51,${0.68 + pulse * 0.3})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
      ctx.beginPath();
      ctx.moveTo(x + 1, y + height);
      ctx.lineTo(x + 1, y + height * 0.53);
      ctx.lineTo(x + width * 0.12, y + height * 0.18);
      ctx.lineTo(x + width * 0.31, y + height * 0.04);
      ctx.lineTo(x + width * 0.47, y + height * 0.23);
      ctx.lineTo(x + width * 0.67, y + 1);
      ctx.lineTo(x + width * 0.84, y + height * 0.17);
      ctx.lineTo(x + width - 1, y + height * 0.43);
      ctx.lineTo(x + width - 1, y + height);
      ctx.closePath();
      ctx.fillStyle = "#252724";
      ctx.fill();
      ctx.strokeStyle = `rgba(255,119,51,${0.48 + pulse * 0.3})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#4a4b45";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + width * 0.23, y + height * 0.3);
      ctx.lineTo(x + width * 0.37, y + height * 0.53);
      ctx.lineTo(x + width * 0.29, y + height * 0.8);
      ctx.moveTo(x + width * 0.68, y + height * 0.24);
      ctx.lineTo(x + width * 0.57, y + height * 0.49);
      ctx.lineTo(x + width * 0.72, y + height * 0.76);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,151,63,${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + width * 0.47, y + height * 0.23);
      ctx.lineTo(x + width * 0.52, y + height * 0.46);
      ctx.lineTo(x + width * 0.45, y + height * 0.68);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawSlagFeedback() {
    const resetVisible = gameState.elapsed < slagSystemState.resetNoticeUntil;
    const warningVisible = slagSystemState.nearbyObstacleId !== null;
    if (!resetVisible && !warningVisible) return;

    ctx.save();
    ctx.fillStyle = "rgba(12,15,16,.92)";
    ctx.fillRect(337, 18, 326, 34);
    ctx.strokeStyle = resetVisible ? "#ff725b" : "#e5aa54";
    ctx.lineWidth = 1;
    ctx.strokeRect(337.5, 18.5, 325, 33);
    ctx.fillStyle = resetVisible ? "#ff9b80" : "#f2c16d";
    ctx.font = "700 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      resetVisible ? "SLAG CONTACT / POSITION RESTORED" : "CAUTION / COOLING SLAG NEARBY",
      WIDTH / 2,
      39
    );
    ctx.restore();
  }

  function drawMirrors(time) {
    mirrorStates.forEach((mirror, index) => {
      const selected = mirror.id === mirrorSystemState.selectedMirrorId;
      const { width, height } = mirror.size;
      ctx.save();
      ctx.translate(mirror.position.x, mirror.position.y);
      ctx.rotate(mirror.rotation * Math.PI / 180);
      ctx.shadowColor = selected ? "#ffe39b" : mirror.active ? "#71cbd0" : "#394346";
      ctx.shadowBlur = selected ? 20 : 5;
      ctx.fillStyle = "#171c1e";
      ctx.fillRect(-width / 2, -height / 2, width, height);
      ctx.strokeStyle = selected ? "#ffd789" : mirror.active ? "#7c9698" : "#424a4b";
      ctx.lineWidth = selected ? 3 : 2;
      ctx.strokeRect(-width / 2, -height / 2, width, height);

      const glass = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
      glass.addColorStop(0, "#647e85");
      glass.addColorStop(0.45, "#e0f6e8");
      glass.addColorStop(0.58, "#a9e3e3");
      glass.addColorStop(1, "#4c6a73");
      ctx.fillStyle = glass;
      ctx.fillRect(-width / 2 + 3, -height / 2 + 3, width - 6, height - 6);
      ctx.fillStyle = `rgba(255,255,255,${0.46 + (Math.sin(time * 4 + index) + 1) * 0.12})`;
      ctx.fillRect(-width / 2 + 5, -1, width - 10, 2);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#c18a48";
      ctx.fillRect(-width / 2 - 2, -2, 3, 4);
      ctx.fillRect(width / 2 - 1, -2, 3, 4);
      ctx.restore();

      if (selected) {
        ctx.save();
        ctx.translate(mirror.position.x, mirror.position.y);
        ctx.rotate(mirror.rotation * Math.PI / 180);
        ctx.strokeStyle = "rgba(255,215,137,.78)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(-width / 2 - 5, -height / 2 - 5, width + 10, height + 10);
        ctx.restore();
      }

      ctx.fillStyle = selected ? "#ffe2a1" : "#a9b5b3";
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`M${index + 1}  ${mirror.targetRotation}°`, mirror.position.x, mirror.position.y - 16);
    });
  }

  function drawExitDoor(x, y, time) {
    const warning = (Math.sin(time * 3.2) + 1) / 2;
    const unlocked = isExitUnlocked();
    const openProgress = getExitOpenProgress();
    ctx.fillStyle = "#101415";
    ctx.fillRect(x - 8, y - 8, 112, 199);
    ctx.fillStyle = "#4a5050";
    ctx.fillRect(x - 4, y - 4, 104, 191);
    ctx.fillStyle = "#24292a";
    ctx.fillRect(x + 5, y + 5, 86, 175);
    ctx.strokeStyle = "#737979";
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 8, y + 8, 80, 169);
    if (unlocked) {
      const portal = ctx.createLinearGradient(x + 16, y + 16, x + 80, y + 168);
      portal.addColorStop(0, "#b2ff8a");
      portal.addColorStop(0.5, "#2c964b");
      portal.addColorStop(1, "#125a3d");
      ctx.fillStyle = portal;
      ctx.fillRect(x + 16, y + 16, 64, 152);
      ctx.fillStyle = `rgba(255,218,139,${0.08 + warning * 0.1 + openProgress * 0.12})`;
      ctx.fillRect(x + 16, y + 16, 64, 152);
      const panelSlide = openProgress * 24;
      if (openProgress < 1) {
        ctx.fillStyle = "#343a39";
        ctx.fillRect(x + 16 - panelSlide, y + 16, 32, 152);
        ctx.fillRect(x + 48 + panelSlide, y + 16, 32, 152);
        ctx.fillStyle = "#626a68";
        ctx.fillRect(x + 18 - panelSlide, y + 22, 27, 3);
        ctx.fillRect(x + 49 + panelSlide, y + 22, 27, 3);
      }
      ctx.fillStyle = "#eaffd0";
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(openProgress < 1 ? "OPENING" : "OPEN", x + 48, y + 130);
      ctx.fillStyle = `rgba(255, 218, 139, ${0.35 + warning * 0.45})`;
      ctx.save();
      ctx.shadowColor = "#8eff75";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#9aff78";
      ctx.beginPath();
      ctx.moveTo(x - 48, y + 91);
      ctx.lineTo(x - 17, y + 91);
      ctx.lineTo(x - 17, y + 78);
      ctx.lineTo(x + 2, y + 98);
      ctx.lineTo(x - 17, y + 117);
      ctx.lineTo(x - 17, y + 104);
      ctx.lineTo(x - 48, y + 104);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = "#333a3a";
      ctx.fillRect(x + 16, y + 16, 64, 152);
      for (let bar = 0; bar < 5; bar += 1) {
        ctx.fillStyle = bar % 2 === 0 ? "#424949" : "#353b3c";
        ctx.fillRect(x + 19, y + 19 + bar * 28, 58, 24);
        ctx.fillStyle = "rgba(255,255,255,.08)";
        ctx.fillRect(x + 20, y + 20 + bar * 28, 56, 2);
      }
      ctx.fillStyle = "#171b1c";
      ctx.fillRect(x + 40, y + 73, 16, 26);
      ctx.fillStyle = "#e3a34b";
      ctx.fillRect(x + 47, y + 80, 3, 10);
      ctx.fillStyle = "#1b2020";
      ctx.fillRect(x + 25, y + 116, 46, 22);
      ctx.fillStyle = "#e5b15e";
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText("EXIT", x + 48, y + 130);
      ctx.fillStyle = "#8c3328";
      ctx.fillRect(x + 29, y + 146, 38, 8);
      ctx.fillStyle = `rgba(255, 91, 56, ${0.42 + warning * 0.58})`;
    }
    ctx.beginPath();
    ctx.arc(x + 48, y - 1, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d7d1bd";
    ctx.font = "7px monospace";
    ctx.fillText(unlocked ? "UNLOCKED" : "SEALED", x + 48, y + 164);
    drawRivet(x + 4, y + 4);
    drawRivet(x + 92, y + 4);
    drawRivet(x + 4, y + 184);
    drawRivet(x + 92, y + 184);
  }

  function drawVent(x, y, width, height) {
    ctx.fillStyle = "#171b1c";
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "#414849";
    ctx.fillRect(x + 3, y + 3, width - 6, height - 6);
    for (let offset = 0; offset < width - 18; offset += 9) {
      ctx.fillStyle = "#1c2122";
      ctx.fillRect(x + 9 + offset, y + 7, 3, height - 14);
    }
    ctx.fillStyle = "#747a79";
    ctx.fillRect(x + 5, y + 4, width - 10, 2);
    drawRivet(x + 5, y + 5);
    drawRivet(x + width - 5, y + 5);
  }

  function drawValve(x, y, radius) {
    ctx.strokeStyle = "#191d1e";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#687071";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#b76435";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - radius - 5, y);
    ctx.lineTo(x + radius + 5, y);
    ctx.moveTo(x, y - radius - 5);
    ctx.lineTo(x, y + radius + 5);
    ctx.stroke();
    ctx.fillStyle = "#d99143";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlatform(x, y, width, height) {
    ctx.fillStyle = "#111516";
    ctx.fillRect(x - 3, y + height - 2, width + 6, 5);
    ctx.fillStyle = "#4e5556";
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "#929797";
    ctx.fillRect(x + 2, y + 1, width - 4, 2);
    ctx.fillStyle = "#24292a";
    for (let tread = 7; tread < width - 3; tread += 11) {
      ctx.fillRect(x + tread, y + 5, 4, 2);
    }
    drawRivet(x + 5, y + height / 2);
    drawRivet(x + width - 5, y + height / 2);
  }

  function drawSceneTitle(title, subtitle) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,.44)";
    ctx.fillRect(0, 0, WIDTH, 86);
    ctx.fillStyle = "#f4c16a";
    ctx.font = "800 11px monospace";
    ctx.letterSpacing = "4px";
    ctx.fillText("THE ASHEN WORKS  /  SECTOR 09", WIDTH / 2, 25);
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#f3eee1";
    ctx.font = "700 29px Georgia, serif";
    ctx.fillText(title, WIDTH / 2, 58);
    if (subtitle) {
      ctx.fillStyle = "#bdc0b9";
      ctx.font = "12px monospace";
      ctx.fillText(subtitle, WIDTH / 2, 78);
    }
  }

  function getCurrentBeamColor() {
    if (lightBeamStates.active && lightBeamStates.segments.length) {
      return lightBeamStates.segments[lightBeamStates.segments.length - 1].color;
    }
    return lightBeamStates.color;
  }

  function getBeamColorLabel(color) {
    const filter = filterStates.find((item) => item.color.toLowerCase() === color.toLowerCase());
    return filter ? filter.name.replace(" Filter", "").toUpperCase() : "AMBER";
  }

  function getBeamFeedback() {
    const wrongLock = securityLockStates.find((lock) => lock.wrongBeamDetected && !lock.active);
    const alignedLock = securityLockStates.find((lock) => lock.correctBeamDetected);
    if (wrongLock) return { text: `WRONG COLOR / ${wrongLock.name}`, color: "#ff7468" };
    if (isExitUnlocked()) {
      return {
        text: isExitOpen() ? "ALL LOCKS / EXIT OPEN" : "ALL LOCKS / DOOR OPENING",
        color: "#a5df9a"
      };
    }
    if (alignedLock) return { text: `LOCK ALIGNED / ${alignedLock.name}`, color: alignedLock.requiredColor };
    if (lightBeamStates.playerDetected) return { text: "BEAM / PLAYER CONTACT", color: "#ffe5a0" };
    if (lightBeamStates.active) return { text: "ALIGN BEAM / LOCKS", color: "#c7c7bd" };
    return { text: "BEAM / OFF", color: "#c7c7bd" };
  }

  function drawHud() {
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(11,14,15,.8)";
    ctx.fillRect(18, 18, 310, 91);
    ctx.strokeStyle = "rgba(236,174,82,.6)";
    ctx.strokeRect(18.5, 18.5, 309, 90);
    ctx.fillStyle = "#f0bf68";
    ctx.font = "700 10px monospace";
    ctx.fillText("LEVEL 1 / LIGHT ALIGNMENT CHAMBER", 30, 38);

    const activeLocks = securityLockStates.filter((lock) => lock.active).length;
    const locksAligned = isExitUnlocked();
    ctx.fillStyle = locksAligned ? "#a5df9a" : "#d6d3c9";
    ctx.font = "700 8px monospace";
    ctx.fillText(
      locksAligned
        ? isExitOpen() ? "OBJECTIVE / ENTER THE OPEN EXIT" : "OBJECTIVE / EXIT DOOR OPENING"
        : `OBJECTIVE / ALIGN ELEMENTAL LOCKS ${activeLocks}/3`,
      30,
      55
    );

    const beamColor = getCurrentBeamColor();
    ctx.fillStyle = beamColor;
    ctx.fillRect(30, 64, 8, 8);
    ctx.fillStyle = "#aeb7b2";
    ctx.font = "8px monospace";
    ctx.fillText(
      `BEAM COLOR / ${getBeamColorLabel(beamColor)}${lightBeamStates.active ? "" : " (OFF)"}`,
      44,
      72
    );
    securityLockStates.forEach((lock, index) => {
      const x = 30 + index * 96;
      ctx.fillStyle = lock.wrongBeamDetected && !lock.active
        ? "#ff5b50"
        : lock.active
          ? lock.requiredColor
          : "#454b4b";
      ctx.fillRect(x, 82, 8, 8);
      ctx.fillStyle = lock.active ? "#f0eee3" : "#a8aca7";
      ctx.font = "700 8px monospace";
      ctx.fillText(lock.name, x + 12, 90);
    });
    drawSelectedPuzzleObjectInfo();
    drawSlagFeedback();
  }

  function drawSelectedPuzzleObjectInfo() {
    const mirror = mirrorStates.find((item) => item.id === mirrorSystemState.selectedMirrorId);
    const filter = filterStates.find((item) => item.id === filterSystemState.selectedFilterId);
    const feedback = getBeamFeedback();
    const borderColor = mirror ? "#f0d093" : filter ? filter.color : "#747a77";
    ctx.fillStyle = "rgba(11,14,15,.88)";
    ctx.fillRect(775, 72, 207, 66);
    ctx.strokeStyle = borderColor;
    ctx.strokeRect(775.5, 72.5, 206, 65);
    ctx.textAlign = "left";
    ctx.fillStyle = "#d5d4cb";
    ctx.font = "700 8px monospace";
    ctx.fillText(mirror || filter ? "SELECTED PUZZLE OBJECT" : "PUZZLE OBJECT", 787, 88);

    if (mirror) {
      const mirrorNumber = mirrorStates.indexOf(mirror) + 1;
      ctx.save();
      ctx.translate(793, 108);
      ctx.rotate(mirror.targetRotation * Math.PI / 180);
      ctx.strokeStyle = "#d6e5e3";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#f2eee2";
      ctx.font = "700 10px monospace";
      ctx.fillText(`MIRROR ${mirrorNumber} / ${mirror.targetRotation}°`, 808, 108);
      ctx.fillStyle = "#b9bbb3";
      ctx.font = "8px monospace";
      ctx.fillText("E ROTATES 45° WHEN NEAR", 808, 121);
    } else if (filter) {
      ctx.fillStyle = filter.color;
      ctx.fillRect(787, 97, 8, 24);
      ctx.fillStyle = "#f2eee2";
      ctx.font = "700 10px monospace";
      ctx.fillText(filter.name.toUpperCase(), 803, 108);
      ctx.fillStyle = "#b9bbb3";
      ctx.font = "8px monospace";
      ctx.fillText(`${filter.active ? "ACTIVE" : "BYPASSED"} / E TO TOGGLE`, 803, 121);
    } else {
      ctx.fillStyle = "#8b928f";
      ctx.font = "700 9px monospace";
      ctx.fillText("NO MIRROR OR FILTER SELECTED", 787, 108);
      ctx.font = "8px monospace";
      ctx.fillText("CLICK AN OBJECT TO INSPECT", 787, 121);
    }
    ctx.fillStyle = feedback.color;
    ctx.font = "700 7px monospace";
    ctx.fillText(feedback.text, 787, 133);
  }

  function drawLevel2Environment(time) {
    const wall = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    wall.addColorStop(0, "#141b1e");
    wall.addColorStop(0.7, "#252b2d");
    wall.addColorStop(1, "#111617");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    for (let x = 0; x < WIDTH; x += 125) {
      ctx.fillStyle = x % 250 === 0 ? "#293235" : "#222a2c";
      ctx.fillRect(x, 112, 121, 318);
      ctx.fillStyle = "rgba(204,224,220,.045)";
      ctx.fillRect(x + 4, 116, 2, 309);
      ctx.fillStyle = "rgba(0,0,0,.24)";
      ctx.fillRect(x + 118, 116, 3, 309);
      for (let y = 132; y < 414; y += 46) {
        drawRivet(x + 12, y);
        drawRivet(x + 108, y);
      }
    }

    ctx.fillStyle = "#3e4849";
    ctx.fillRect(0, 72, WIDTH, 30);
    ctx.fillStyle = "#171d1f";
    ctx.fillRect(0, 96, WIDTH, 12);
    ctx.fillStyle = "#626a69";
    ctx.fillRect(0, 72, WIDTH, 4);
    ctx.fillStyle = "#111617";
    ctx.fillRect(40, 54, 7, 74);
    ctx.fillRect(40, 54, 180, 7);
    ctx.fillRect(215, 54, 7, 66);
    ctx.fillStyle = "#687270";
    ctx.fillRect(38, 74, 11, 4);
    ctx.fillRect(213, 74, 11, 4);
    ctx.fillRect(0, 424, WIDTH, 18);
    ctx.fillStyle = "#69716d";
    ctx.fillRect(0, 424, WIDTH, 4);
    ctx.fillStyle = "#171c1d";
    ctx.fillRect(0, 442, WIDTH, HEIGHT - 442);

    ctx.fillStyle = "rgba(208,151,72,.72)";
    for (let x = 24; x < WIDTH; x += 72) {
      ctx.fillRect(x, 444, 34, 3);
    }
    ctx.save();
    ctx.globalAlpha = 0.18 + (Math.sin(time * 2.2) + 1) * 0.04;
    ctx.fillStyle = "#e6a14e";
    ctx.fillRect(300, 385, 205, 5);
    ctx.restore();

    ctx.fillStyle = "#d6a75e";
    ctx.font = "700 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText("MECHANICAL SMELTING CORE / SECTOR 02", 390, 52);
    ctx.fillStyle = "#7f8a86";
    ctx.font = "8px monospace";
    ctx.fillText("DRIVE TRAIN 07-B", 390, 65);
  }

  function drawLevel2SlagObstacles(time) {
    level2SlagObstacleStates.forEach((obstacle) => {
      if (!obstacle.active) return;
      const pulse = (Math.sin(time * 5 + obstacle.animationPhase) + 1) / 2;
      const isWarning = obstacle.phase === "warning";
      const playerIsNear = level2SlagSystemState.nearbyObstacleId === obstacle.id;
      ctx.save();
      ctx.strokeStyle = "rgba(151,103,63,.38)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      if (obstacle.axis === "x") {
        const centerY = obstacle.y + obstacle.height / 2;
        ctx.moveTo(obstacle.minPosition, centerY);
        ctx.lineTo(obstacle.maxPosition + obstacle.width, centerY);
      } else {
        const centerX = obstacle.x + obstacle.width / 2;
        ctx.moveTo(centerX, obstacle.minPosition);
        ctx.lineTo(centerX, obstacle.maxPosition + obstacle.height);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.shadowColor = isWarning ? "#ffd078" : "#ff7135";
      ctx.shadowBlur = 7 + pulse * 7;
      ctx.fillStyle = "#252522";
      ctx.fillRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
      ctx.fillStyle = "#403d36";
      ctx.fillRect(
        obstacle.x + obstacle.width * 0.18,
        obstacle.y + obstacle.height * 0.2,
        obstacle.width * 0.28,
        obstacle.height * 0.3
      );
      ctx.fillRect(
        obstacle.x + obstacle.width * 0.58,
        obstacle.y + obstacle.height * 0.5,
        obstacle.width * 0.22,
        obstacle.height * 0.27
      );
      ctx.strokeStyle = isWarning ? "#ffd078" : "#e56d3a";
      ctx.lineWidth = isWarning ? 2 : 1.5;
      ctx.strokeRect(obstacle.x + 0.5, obstacle.y + 0.5, obstacle.width - 1, obstacle.height - 1);
      ctx.fillStyle = isWarning ? "#ffd078" : "#f28a45";
      ctx.globalAlpha = 0.65 + pulse * 0.35;
      ctx.fillRect(obstacle.x + 3, obstacle.y + obstacle.height - 3, obstacle.width - 6, 2);
      ctx.restore();

      if (isWarning || playerIsNear) {
        const arrow = obstacle.axis === "x"
          ? obstacle.direction > 0 ? "→" : "←"
          : obstacle.direction > 0 ? "↓" : "↑";
        const indicator = isWarning
          ? `! ${arrow} ${obstacle.warningRemaining.toFixed(1)}s`
          : `! ${obstacle.name}`;
        ctx.fillStyle = isWarning
          ? `rgba(255,203,112,${0.65 + pulse * 0.35})`
          : "#ffae6b";
        ctx.textAlign = obstacle.axis === "x" ? "center" : "left";
        ctx.font = "700 8px monospace";
        ctx.fillText(
          indicator,
          obstacle.axis === "x" ? obstacle.x + obstacle.width / 2 : obstacle.x + obstacle.width + 5,
          obstacle.axis === "x" ? obstacle.y - 6 : obstacle.y + obstacle.height / 2 + 3
        );
      }
    });
  }

  function drawLevel2Rings(time) {
    ringStates.rings.forEach((ring, index) => {
      const color = index === 0 ? "#e8a653" : "#7adbe2";
      const pulse = (Math.sin(time * 4 + index) + 1) / 2;
      ctx.save();
      ctx.translate(ring.position.x, ring.position.y);
      ctx.rotate(ring.rotation * Math.PI / 180);
      ctx.strokeStyle = ring.active ? color : "rgba(151,166,162,.78)";
      ctx.lineWidth = ring.active ? 3 : 2;
      ctx.shadowColor = color;
      ctx.shadowBlur = ring.active ? 8 + pulse * 8 : 2;
      ctx.setLineDash([11, 6]);
      ctx.lineDashOffset = -ring.rotation * 0.08;
      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ring.mirrors.forEach((mirror) => {
        const markerAngle = mirror.orbitAngle * Math.PI / 180;
        const markerStart = ring.radius - 6;
        const markerEnd = ring.radius + (ring.active ? 5 : 2);
        const markerX = Math.cos(markerAngle);
        const markerY = Math.sin(markerAngle);
        ctx.strokeStyle = ringStates.selectedMirrorId === mirror.id
          ? "#fff0a8"
          : mirror.beamDetected ? "#eaffff" : ring.active ? "#fff0c8" : "#c2cbc5";
        ctx.lineWidth = ringStates.selectedMirrorId === mirror.id ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(markerX * markerStart, markerY * markerStart);
        ctx.lineTo(markerX * markerEnd, markerY * markerEnd);
        ctx.stroke();
      });
      ctx.restore();

      ctx.fillStyle = ring.active ? color : "#a8b2ae";
      ctx.textAlign = "center";
      ctx.font = "700 8px monospace";
      ctx.fillText(ring.name, ring.position.x, ring.position.y - ring.radius - 8);
    });
  }

  function drawLevel2LightBeam() {
    const pulse = (Math.sin(ringStates.animationTime * 8) + 1) / 2;
    ringStates.beams.forEach((beam) => {
      if (!beam.active) return;
      beam.segments.forEach((segment, index) => {
        const deltaX = segment.end.x - segment.start.x;
        const deltaY = segment.end.y - segment.start.y;
        ctx.save();
        ctx.lineCap = "round";
        ctx.globalAlpha = 0.38 + pulse * 0.24;
        ctx.strokeStyle = segment.color;
        ctx.lineWidth = 5 + pulse * 1.5;
        ctx.shadowColor = segment.color;
        ctx.shadowBlur = 9 + pulse * 4;
        ctx.beginPath();
        ctx.moveTo(segment.start.x, segment.start.y);
        ctx.lineTo(segment.end.x, segment.end.y);
        ctx.stroke();
        ctx.globalAlpha = 0.96;
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(segment.start.x, segment.start.y);
        ctx.lineTo(segment.end.x, segment.end.y);
        ctx.stroke();

        const glintPosition = (ringStates.animationTime * 0.42 + index * 0.31 + beam.id.length * 0.1) % 1;
        ctx.globalAlpha = 0.78;
        ctx.fillStyle = "#f4ffff";
        ctx.beginPath();
        ctx.arc(
          segment.start.x + deltaX * glintPosition,
          segment.start.y + deltaY * glintPosition,
          1.8,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
      });
    });
  }

  function drawLevel2RingMirrors() {
    getRingMirrorWorldStates().forEach((mirror) => {
      const selected = ringStates.selectedMirrorId === mirror.id;
      ctx.save();
      ctx.translate(mirror.position.x, mirror.position.y);
      ctx.rotate(mirror.rotation * Math.PI / 180);
      ctx.shadowColor = selected ? "#ffe39b" : mirror.beamDetected ? "#eaffff" : "#82dce2";
      ctx.shadowBlur = selected ? 20 : mirror.beamDetected ? 18 : 7;
      ctx.fillStyle = "#111719";
      ctx.fillRect(-mirror.size.width / 2, -mirror.size.height / 2, mirror.size.width, mirror.size.height);
      ctx.strokeStyle = selected ? "#fff0b0" : mirror.beamDetected ? "#f5ffff" : "#a9e5e5";
      ctx.lineWidth = selected ? 3 : 2;
      ctx.strokeRect(-mirror.size.width / 2, -mirror.size.height / 2, mirror.size.width, mirror.size.height);
      ctx.fillStyle = mirror.beamDetected ? "#ffffff" : "#d3f0e9";
      ctx.fillRect(-mirror.size.width / 2 + 3, -1, mirror.size.width - 6, 2);
      if (selected) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "rgba(255,230,164,.8)";
        ctx.lineWidth = 1;
        ctx.strokeRect(-mirror.size.width / 2 - 5, -mirror.size.height / 2 - 5, mirror.size.width + 10, mirror.size.height + 10);
      }
      ctx.restore();
    });
  }

  function drawLevel2Optics(time) {
    ctx.save();
    ctxfillStyle = "#222a2b";
    ctx.fillRect(32, ringAMirrorTopPosition.y - 17, 26, 30);
    ctx.fillRect(32, ringAMirrorBottomPosition.y - 15, 26, 26);
    ctx.strokeStyle = "#75817e";
    ctx.strokeRect(32.5, ringAMirrorTopPosition.y - 16.5, 25, 29);
    ctx.strokeRect(32.5, ringAMirrorBottomPosition.y - 14.5, 25, 25);
    ctx.fillStyle = "#121719";
    ringStates.beams.forEach((beam) => {
      ctx.fillRect(37, beam.source.y - 3, 10, 6);
    });
    ctx.restore();

    ringStates.beams.forEach((beam) => {
      ctx.save();
      ctx.fillStyle = beam.color;
      ctx.shadowColor = beam.color;
      ctx.shadowBlur = 10 + Math.sin(time * 5 + beam.source.y) * 3;
      ctx.beginPath();
      ctx.arc(beam.source.x, beam.source.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

  }

  function drawLevel2ElementalLocks(time) {
    level2ElementalLockStates.forEach((lock) => {
      const wrongFlash = !lock.active && lock.wrongColorUntil > gameState.elapsed;
      const openingProgress = lock.active
        ? Math.min((time - lock.activatedAt) / 0.45, 1)
        : 0;
      const shackleOffset = openingProgress * 6;
      ctx.save();
      ctx.translate(lock.position.x, lock.position.y);
      ctx.shadowColor = wrongFlash ? "#ff504d" : lock.requiredColor;
      ctx.shadowBlur = lock.active ? 16 : wrongFlash ? 14 : 7;
      ctx.fillStyle = "#182022";
      ctx.fillRect(-lock.size.width / 2, -lock.size.height / 2, lock.size.width, lock.size.height);
      ctx.strokeStyle = lock.active ? "#efffdc" : wrongFlash ? "#ff7369" : lock.requiredColor;
      ctx.lineWidth = lock.active || wrongFlash ? 2 : 1.5;
      ctx.strokeRect(-lock.size.width / 2, -lock.size.height / 2, lock.size.width, lock.size.height);
      ctx.fillStyle = "#75817e";
      [[-11, -11], [11, -11], [-11, 11], [11, 11]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.strokeStyle = lock.active ? "#d9ffd1" : lock.requiredColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-5 + shackleOffset, -5);
      ctx.lineTo(-5 + shackleOffset, -11);
      ctx.arc(shackleOffset, -11, 5, Math.PI, Math.PI * 2);
      ctx.lineTo(5 + shackleOffset, -5);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = lock.active ? "#d9ffd1" : "#e7e4da";
      ctx.textAlign = "center";
      ctx.font = "700 11px monospace";
      ctx.fillText(lock.symbol, 0, 7);

      ctx.fillStyle = "#414a4b";
      ctx.fillRect(-lock.size.width / 2, lock.size.height / 2 + 3, lock.size.width, 4);
      ctx.fillStyle = lock.active ? "#b9ed9a" : wrongFlash ? "#ff554f" : lock.requiredColor;
      ctx.fillRect(
        -lock.size.width / 2,
        lock.size.height / 2 + 3,
        lock.size.width * lock.progress,
        4
      );
      ctx.restore();

      ctx.fillStyle = lock.active ? "#d9ffd1" : wrongFlash ? "#ff9588" : "#d3d8d1";
      ctx.textAlign = "center";
      ctx.font = "700 7px monospace";
      ctx.fillText(lock.element, lock.position.x, lock.position.y + lock.size.height / 2 + 16);
      if (wrongFlash) {
        ctx.fillStyle = "#ff9588";
        ctx.fillText(`WRONG ${lock.wrongColorName}`, lock.position.x, lock.position.y - lock.size.height / 2 - 7);
      }
    });
  }

  function drawGear(gear, time) {
    const teethMoving = Math.abs(gear.speed) > 0.01;
    const pulse = (Math.sin(time * 8 + (gear.role === "driver" ? 0 : 1)) + 1) / 2;
    const outerRadius = gear.radius + 5;
    ctx.save();
    ctx.translate(gear.position.x, gear.position.y);
    ctx.rotate(gear.rotation * Math.PI / 180);
    ctx.shadowColor = gear.active ? "#f5a64f" : "#587078";
    ctx.shadowBlur = gear.active ? 10 + pulse * 12 : 4;
    ctx.beginPath();
    for (let point = 0; point < gear.teeth * 4; point += 1) {
      const toothPhase = point % 4;
      const radius = toothPhase === 1 || toothPhase === 2 ? outerRadius : gear.radius - 3;
      const angle = point / (gear.teeth * 4) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const metal = ctx.createRadialGradient(-gear.radius * 0.24, -gear.radius * 0.3, 2, 0, 0, outerRadius);
    metal.addColorStop(0, gear.active ? "#e5bd78" : "#919a98");
    metal.addColorStop(0.34, gear.active ? "#806a49" : "#596365");
    metal.addColorStop(0.72, "#30393b");
    metal.addColorStop(1, "#151a1c");
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.strokeStyle = gear.active ? "#e0a75c" : "#778283";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#202729";
    for (let hole = 0; hole < gear.teeth; hole += 1) {
      const angle = hole / gear.teeth * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * gear.radius * 0.66, Math.sin(angle) * gear.radius * 0.66, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = gear.active ? "#f0ca85" : "#8d9996";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, gear.radius * 0.39, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = gear.active ? "#d48b43" : "#536063";
    ctx.beginPath();
    ctx.arc(0, 0, gear.radius * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#202729";
    ctx.beginPath();
    ctx.arc(0, 0, gear.radius * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = gear.active ? "#ffe0a2" : "#a5b0ab";
    ctx.lineWidth = 2;
    const markerAngle = (gear.role === "driven" ? -gear.alignmentRotation : -90) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(
      Math.cos(markerAngle) * gear.radius * 0.16,
      Math.sin(markerAngle) * gear.radius * 0.16
    );
    ctx.lineTo(
      Math.cos(markerAngle) * gear.radius * 0.7,
      Math.sin(markerAngle) * gear.radius * 0.7
    );
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = gear.active ? "#f2c77f" : "#a8b2ae";
    ctx.textAlign = "center";
    ctx.font = "700 9px monospace";
    ctx.fillText(`${gear.name} / ${gear.role === "driver" ? "DRIVE" : "DRIVEN"}`, gear.position.x, 414);
    if (teethMoving) {
      const sparkX = gear.position.x + gear.radius * (gear.role === "driver" ? 0.72 : -0.72);
      ctx.save();
      ctx.globalAlpha = 0.55 + pulse * 0.4;
      ctx.fillStyle = "#ffe1a0";
      ctx.shadowColor = "#ffb65c";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(sparkX, gear.position.y + Math.sin(time * 24) * 4, 2 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawLevel2Gate(time) {
    const progress = gearStates.gateReleasedAt === null
      ? 0
      : Math.min((time - gearStates.gateReleasedAt) / LEVEL2_GATE_OPEN_DURATION, 1);
    const gateY = LEVEL2_GATE_SOLID.y - progress * 132;
    ctx.fillStyle = "#121819";
    ctx.fillRect(808, 258, 48, 174);
    ctx.fillStyle = "#586263";
    ctx.fillRect(808, 258, 7, 174);
    ctx.fillRect(849, 258, 7, 174);
    ctx.fillRect(808, 258, 48, 7);
    ctx.fillStyle = gearStates.gateReleasedAt !== null ? "#7ce773" : "#6e7775";
    ctx.fillRect(818, gateY, 28, 158);
    ctx.fillStyle = "#222a2b";
    for (let y = gateY + 9; y < gateY + 150; y += 22) {
      ctx.fillRect(820, y, 24, 5);
    }
    ctx.fillStyle = gearStates.gateReleasedAt !== null ? "#b9ff91" : "#f0784d";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 9 + Math.sin(time * 4) * 2;
    ctx.beginPath();
    ctx.arc(832, 247, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#aeb7b2";
    ctx.textAlign = "center";
    ctx.font = "700 8px monospace";
    ctx.fillText(gearStates.gateReleasedAt !== null ? "RELEASED" : "LOCKED", 832, 240);
    if (gearStates.gateReleasedAt !== null) {
      ctx.save();
      ctx.shadowColor = "#8eff75";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#9aff78";
      ctx.beginPath();
      ctx.moveTo(756, 345);
      ctx.lineTo(785, 345);
      ctx.lineTo(785, 332);
      ctx.lineTo(804, 352);
      ctx.lineTo(785, 371);
      ctx.lineTo(785, 358);
      ctx.lineTo(756, 358);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawLevel2Mechanism(time) {
    const driver = getGearById("gear-a");
    const driven = getGearById("gear-b");
    ctx.fillStyle = "#303839";
    ctx.fillRect(driver.position.x - 56, 382, 112, 48);
    ctx.fillRect(driven.position.x - 37, 374, 74, 56);
    ctx.fillStyle = "#68716f";
    ctx.fillRect(driver.position.x - 56, 382, 112, 5);
    ctx.fillRect(driven.position.x - 37, 374, 74, 5);
    ctx.fillStyle = "#171d1e";
    ctx.fillRect(driver.position.x - 8, 389, 16, 41);
    ctx.fillRect(driven.position.x - 7, 380, 14, 50);
    drawLevel2Gate(time);
    drawGear(driver, time);
    drawGear(driven, time);
    if (Math.abs(driver.speed) > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.strokeStyle = "#ffc777";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(driver.position.x + driver.radius, driver.position.y);
      ctx.lineTo(driven.position.x - driven.radius, driven.position.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawLevel2Hud() {
    const driver = getGearById("gear-a");
    const driven = getGearById("gear-b");
    const stepProgress = gearStates.driverSteps / gearStates.stepsToRelease;
    const selectedMirror = getSelectedLevel2Mirror();
    ctx.fillStyle = "rgba(11,14,15,.86)";
    ctx.fillRect(18, 18, 366, 150);
    ctx.strokeStyle = "rgba(225,165,83,.68)";
    ctx.strokeRect(18.5, 18.5, 365, 149);
    ctx.textAlign = "left";
    ctx.fillStyle = "#f0bf68";
    ctx.font = "700 10px monospace";
    ctx.fillText("LEVEL 2 / THE MECHANICAL SMELTING CORE", 30, 38);
    const gateReleased = gearStates.gateReleasedAt !== null;
    ctx.fillStyle = gateReleased ? "#a5df9a" : "#d6d3c9";
    ctx.font = "700 8px monospace";
    ctx.fillText(
      gateReleased
        ? "OBJECTIVE / EXIT OPEN / MOVE RIGHT"
        : gearStates.mechanismUnlocked
          ? ringStates.lightAligned
            ? "OBJECTIVE / HOLD ALL FOUR COLOR BEAMS ON THEIR LOCKS"
            : "OBJECTIVE / ALIGN FOUR COLOR BEAMS WITH THE LOCKS"
          : `OBJECTIVE / TURN GEAR A TO ALIGN GEAR B ${gearStates.driverSteps}/${gearStates.stepsToRelease}`,
      30,
      56
    );
    ctx.fillStyle = "#394142";
    ctx.fillRect(30, 68, 308, 7);
    ctx.fillStyle = gateReleased ? "#89d79b" : gearStates.mechanismUnlocked ? "#d6bd78" : "#d6934d";
    ctx.fillRect(30, 68, 308 * stepProgress, 7);
    ctx.fillStyle = "#aeb7b2";
    ctx.font = "8px monospace";
    const feedback = gearStates.feedbackUntil > gameState.elapsed
      ? gearStates.feedback
      : ringStates.lightAligned ? "LIGHT ROUTE / ALL FOUR RECEIVERS ALIGNED"
        : gearStates.synchronized ? "MESH STATUS / SYNCHRONIZED" : "MESH STATUS / CHECK ALIGNMENT";
    ctx.fillText(feedback, 30, 93);
    ringStates.beams.forEach((beam, index) => {
      const x = 30 + index * 82;
      const beamStatus = {
        ALIGNED: "ALIGNED",
        "WRONG ROUTE": "WRONG",
        REFLECTING: "REFLECT",
        WAITING: "WAITING",
        OFF: "OFF"
      }[beam.status] || "WAITING";
      ctx.fillStyle = beam.color;
      ctx.beginPath();
      ctx.arc(x + 4, 117, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = beam.routeAligned ? beam.color : beam.status === "WRONG ROUTE" ? "#ff9588" : "#aeb7b2";
      ctx.font = "700 8px monospace";
      ctx.fillText(`${beam.id.toUpperCase()} / ${beamStatus}`, x + 12, 120);
    });
    level2ElementalLockStates.forEach((lock, index) => {
      const x = 30 + index * 82;
      const wrongFlash = !lock.active && lock.wrongColorUntil > gameState.elapsed;
      const status = lock.active
        ? "OPEN"
        : wrongFlash
          ? `WRONG ${lock.wrongColorName}`
          : `${Math.round(lock.progress * 100)}%`;
      ctx.fillStyle = lock.active ? "#b9ed9a" : wrongFlash ? "#ff9588" : "#c1c8c0";
      ctx.font = "700 8px monospace";
      ctx.fillText(`${lock.element} / ${status}`, x, 143);
      ctx.fillStyle = "#394142";
      ctx.fillRect(x, 151, 72, 4);
      ctx.fillStyle = lock.active ? "#b9ed9a" : wrongFlash ? "#ff554f" : lock.requiredColor;
      ctx.fillRect(x, 151, 72 * lock.progress, 4);
    });

    const ringA = ringStates.rings[0];
    const ringB = ringStates.rings[1];
    const driverStatus = Math.abs(driver.speed) > 0.01
      ? "TURNING"
      : gearStates.mechanismUnlocked ? "ALIGNED" : driver.active ? "READY" : "IDLE";
    const drivenStatus = Math.abs(driven.speed) > 0.01
      ? "COUNTER-TURNING"
      : gearStates.mechanismUnlocked ? "ALIGNED" : driven.active ? "MESHED" : "IDLE";
    ctx.fillStyle = "rgba(11,14,15,.84)";
    ctx.fillRect(710, 74, 272, 140);
    ctx.strokeStyle = gearStates.synchronized ? "rgba(120,174,157,.64)" : "rgba(240,110,87,.8)";
    ctx.strokeRect(710.5, 74.5, 271, 139);
    ctx.fillStyle = "#e2d5bd";
    ctx.font = "700 8px monospace";
    ctx.fillText(`GEAR A ↻ ${Math.round(driver.speed)}°/s / RING A ${Math.round((ringA.rotation % 360 + 360) % 360)}°`, 724, 94);
    ctx.fillText(`GEAR B ↺ ${Math.round(driven.speed)}°/s / RING B ${Math.round((ringB.rotation % 360 + 360) % 360)}°`, 724, 112);
    ctx.fillStyle = "#aeb7b2";
    ctx.font = "8px monospace";
    ctx.fillText(
      `A ${driverStatus} / B ${drivenStatus} / RATIO ${driver.teeth}:${driven.teeth} / MESH ${gearStates.synchronized ? "OK" : "ERROR"}`,
      724,
      130
    );
    ctx.fillText(`RING A / ${ringA.alignmentStatus}`, 724, 149);
    ctx.fillText(`RING B / ${ringB.alignmentStatus}`, 724, 165);
    ctx.fillStyle = selectedMirror ? "#ffe39b" : "#aeb7b2";
    ctx.fillText(
      selectedMirror
        ? `SELECTED / ${selectedMirror.id.replace("ring-", "").replace("-mirror", "").toUpperCase()} / ${Math.round((selectedMirror.rotation % 360 + 360) % 360)}°`
        : "SELECT MIRROR / CLICK TO TUNE",
      724,
      187
    );
    const mirrorBeams = selectedMirror
      ? ringStates.beams.filter((beam) => beam.hitMirrorIds.includes(selectedMirror.id))
      : ringStates.beams;
    ctx.fillStyle = "#aeb7b2";
    ctx.fillText(selectedMirror ? "MIRROR BEAMS /" : "BEAM COLORS /", 724, 202);
    if (mirrorBeams.length) {
      mirrorBeams.forEach((beam, index) => {
        const x = 814 + index * 26;
        ctx.fillStyle = beam.color;
        ctx.beginPath();
        ctx.arc(x + 3, 199, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(beam.id[0].toUpperCase(), x + 10, 202);
      });
    } else {
      ctx.fillStyle = "#ff9588";
      ctx.fillText("NO BEAM", 814, 202);
    }
  }

  function renderGame() {
    if (gameState.screen === "level2" ||
        gameState.screen === "level3" ||
        gameState.screen === "level2-complete" ||
        gameState.screen === "level3-complete" ||
        (gameState.screen === "paused" &&
          (gameState.pausedScreen === "level2" || gameState.pausedScreen === "level3"))) {
      drawLevel2Environment(gameState.elapsed);
      drawLevel2SlagObstacles(gameState.elapsed);
      drawLevel2Rings(ringStates.animationTime);
      drawLevel2ElementalLocks(gameState.elapsed);
      drawLevel2LightBeam();
      drawLevel2Mechanism(gameState.elapsed);
      drawLevel2RingMirrors();
      drawLevel2Optics(gameState.elapsed);
      PlayerSystem.draw(ctx, gameState.playerState);
      drawLevel2Hud();
      return;
    }

    drawBackgroundLayer(gameState.elapsed);
    drawLightBeam(lightBeamStates.animationTime);
    drawMirrors(gameState.elapsed);
    drawFilters(gameState.elapsed);
    drawSecurityLocks(gameState.elapsed);
    drawSlagObstacles(gameState.elapsed);
    if (gameState.screen === "menu") {
      drawSceneTitle("FOUNDRY SMELTING HALLS", "A TALE OF IRON, FIRE & SECOND CHANCES");
      PlayerSystem.draw(ctx, gameState.playerState);
    } else if (gameState.screen === "instructions") {
      drawSceneTitle("FIELD NOTES", "A few things to know before entering the works");
      PlayerSystem.draw(ctx, gameState.playerState);
    } else if (gameState.screen === "levels") {
      drawSceneTitle("SELECT A SECTOR", "The foundry opens one hall at a time");
      PlayerSystem.draw(ctx, gameState.playerState);
    } else {
      PlayerSystem.draw(ctx, gameState.playerState);
    }
    drawForegroundLayer(gameState.elapsed);
    if (gameState.screen === "playing") drawHud();
  }

  function updateGame(deltaSeconds) {
    gameState.elapsed += deltaSeconds;
    if (isGearRoom()) {
      updateLevel2Gears(deltaSeconds);
      updateLevel2Rings(deltaSeconds);
      updateLevel2SlagObstacles(deltaSeconds);
      PlayerSystem.update(gameState.playerState, gameState.keys, deltaSeconds, getLevel2CollisionRects());
      updateLevel2SlagAwareness();
      updateLevel2InteractionPrompt();
      if (gameState.screen === "level2") completeLevel2();
      else completeLevel3();
      return;
    }

    updateMirrorAnimations(deltaSeconds);
    lightBeamStates.animationTime += deltaSeconds;
    lightBeamStates.segments = lightBeamStates.active ? traceLightBeam() : [];
    if (!lightBeamStates.active) filterStates.forEach((filter) => {
      filter.beamDetected = false;
    });
    updateSecurityLocks();
    updateExitDoor();
    if (gameState.screen === "playing") {
      PlayerSystem.update(gameState.playerState, gameState.keys, deltaSeconds, getLevelCollisionRects());
      updateSlagAwareness();
      lightBeamStates.playerDetected = isPlayerInLightBeam();
      completeLevel1();
    } else {
      gameState.playerState.animationTime += deltaSeconds;
      slagSystemState.nearbyObstacleId = null;
      lightBeamStates.playerDetected = false;
    }
    updateInteractionPrompt();
  }

  function renderOverlay() {
    screenUi.replaceChildren();
    screenUi.className = `screen-ui screen-${gameState.screen}`;
    emitterInstructionElement = null;
    if (gameState.screen === "menu") {
      screenUi.innerHTML = `
        <div class="menu-panel">
          <div class="eyebrow"><span></span> PHASE 01 &nbsp;·&nbsp; THE FIRST SHIFT <span></span></div>
          <p class="menu-copy">Explore the foundry, guide the colorful lights, and find your way out.</p>
          <div class="menu-actions">
            <button class="ui-button primary" data-action="start">Start Game <span>→</span></button>
            <button class="ui-button" data-action="instructions">Instructions <span>＋</span></button>
            <button class="ui-button" data-action="levels">Choose a Level <span>${level3Unlocked ? "03 / 03" : level2Unlocked ? "02 / 03" : "01 / 03"}</span></button>
          </div>
          <div class="menu-foot"><span>▲</span> A NEW SHIFT AWAITS <span>▲</span></div>
        </div>`;
    } else if (gameState.screen === "instructions") {
      screenUi.innerHTML = `
        <section class="info-panel">
          <p class="panel-kicker">LEVEL 1 / LIGHT ALIGNMENT CHAMBER</p>
          <h2>Route the light.</h2>
          <div class="instruction-list">
            <div class="instruction-step"><span class="instruction-icon">←→</span><p><strong>MOVE</strong><span>Press the left and right arrows. You can also tap the big arrow buttons.</span></p></div>
            <div class="instruction-step"><span class="instruction-icon">E</span><p><strong>USE</strong><span>Walk close to a mirror, light, or gear. Press E once.</span></p></div>
            <div class="instruction-step"><span class="instruction-icon">💡</span><p><strong>NEED HELP?</strong><span>Tap Hint any time to open the locks for you.</span></p></div>
            <div class="instruction-step"><span class="instruction-icon">↻</span><p><strong>START AGAIN</strong><span>Tap Restart Puzzle whenever you want.</span></p></div>
          </div>
          <p class="small-note">Glowing hot spots are obstacles. Take your time, and use Pause whenever you need a break.</p>
          <button class="ui-button primary compact" data-action="back">Back to Menu <span>↩</span></button>
        </section>`;
    } else if (gameState.screen === "levels") {
      const level2Card = level2Unlocked
        ? `<button class="level-card unlocked" data-action="level2" aria-label="Enter Level 2, The Mechanical Smelting Core">
            <span class="level-number">02</span><span class="level-status">● UNLOCKED</span>
            <strong>The Mechanical Smelting Core</strong><small>Turn the gears and follow the lights.</small><span class="card-arrow">PLAY LEVEL →</span>
          </button>`
        : `<div class="level-card locked" aria-label="Level 2 locked">
            <span class="level-number">02</span><span class="level-status">▣ LOCKED</span>
            <strong>The Mechanical Smelting Core</strong><small>Finish Level 1 to unlock.</small><span class="card-arrow">LOCKED</span>
          </div>`;
      const level3Card = level3Unlocked
        ? `<button class="level-card unlocked" data-action="level3" aria-label="Enter Level 3, The Final Smelting Hall">
            <span class="level-number">03</span><span class="level-status">● UNLOCKED</span>
            <strong>The Final Smelting Hall</strong><small>Follow the bright path to the big green exit.</small><span class="card-arrow">PLAY LEVEL →</span>
          </button>`
        : `<div class="level-card locked" aria-label="Level 3 locked">
            <span class="level-number">03</span><span class="level-status">▣ LOCKED</span>
            <strong>The Final Smelting Hall</strong><small>Finish Level 2 to unlock.</small><span class="card-arrow">LOCKED</span>
          </div>`;
      screenUi.innerHTML = `
        <section class="level-panel">
          <p class="panel-kicker">CHOOSE A LEVEL · EARN A STAR FOR EACH ONE</p>
          <div class="level-cards">
            <button class="level-card unlocked" data-action="start" aria-label="Start Level 1, The Light Alignment Chamber">
              <span class="level-number">01</span><span class="level-status">● UNLOCKED</span>
              <strong>The Light Alignment Chamber</strong><small>Align the beam to open the exit.</small><span class="card-arrow">ENTER HALL →</span>
            </button>
            ${level2Card}
            ${level3Card}
          </div>
          <button class="ui-button compact" data-action="back">Back to Menu <span>↩</span></button>
        </section>`;
    } else if (gameState.screen === "complete") {
      screenUi.innerHTML = `
        <section class="completion-panel">
          <div class="completion-seal" aria-hidden="true">✓</div>
          <p class="panel-kicker">SHIFT COMPLETE / LEVEL 1</p>
          <h2>The Light Alignment Chamber</h2>
          <p class="completion-copy">You did it! Level 2 is now open. You earned a star!</p>
          <div class="completion-actions">
            <button class="ui-button primary" data-action="continue-level2">Play Level 2 <span>→</span></button>
            <button class="ui-button" data-action="replay-level1">Replay Level 1 <span>↻</span></button>
            <button class="ui-button" data-action="menu">Return to Menu <span>⌂</span></button>
          </div>
        </section>`;
    } else if (gameState.screen === "level2" || gameState.screen === "level3") {
      screenUi.innerHTML = `
        <div class="game-message">
        <span class="live-dot"></span><span>${gameState.screen === "level2" ? "LEVEL 2 / EASY GEARS" : "LEVEL 3 / FINAL SMELTING HALL"}</span>
          ${getSoundToggleMarkup()}
          <button class="pause-button" data-action="pause" aria-label="Pause game" title="Pause">Ⅱ</button>
        <button class="restart-button" data-action="restart-level" aria-label="Restart Puzzle" title="Restart Puzzle">↻</button>
        </div>
      <div class="goal-message" role="status">${gameState.goalMessage}</div>
      <button class="hint-button" data-action="hint">💡 Hint</button>
      <button class="restart-puzzle-button" data-action="restart-level">↻ Restart Puzzle</button>`;
      screenUi.insertAdjacentHTML("beforeend", `
        <div class="interaction-panel">
          <kbd>E</kbd>
          <span class="emitter-instruction">${getLevel2InteractionInstruction()}</span>
        </div>`);
      screenUi.insertAdjacentHTML("beforeend", getTouchControlsMarkup());
      emitterInstructionElement = screenUi.querySelector(".emitter-instruction");
      updateLevel2InteractionPrompt();
      if (gameState.level2HelpOpen) {
        screenUi.insertAdjacentHTML("beforeend", `
          <div class="level2-help-overlay">
            <section class="level2-help-panel" role="dialog" aria-modal="true" aria-labelledby="level2-help-title">
              <p class="panel-kicker">LEVEL 2 / FIELD GUIDE</p>
              <h2 id="level2-help-title">The Mechanical Smelting Core</h2>
              <div class="instruction-list">
                <div class="instruction-step"><span class="instruction-icon">←→</span><p><strong>MOVE</strong><span>Use the left and right arrow buttons.</span></p></div>
                <div class="instruction-step"><span class="instruction-icon">⚙</span><p><strong>TURN THE GEARS</strong><span>Walk to Gear A and press E once.</span></p></div>
                <div class="instruction-step"><span class="instruction-icon">◇</span><p><strong>TURN MIRRORS</strong><span>Walk close, then press E to flip a mirror.</span></p></div>
                <div class="instruction-step"><span class="instruction-icon">✦</span><p><strong>GUIDE THE LIGHT</strong><span>Send red to Fire, blue to Water, yellow to Earth, and green to Air.</span></p></div>
                <div class="instruction-step"><span class="instruction-icon">●</span><p><strong>FIND THE EXIT</strong><span>When all four locks say OPEN, walk right through the gate.</span></p></div>
              </div>
              <p class="small-note">Press E once by the gears. If you need help, tap Hint.</p>
              <button class="ui-button primary compact" data-action="close-level2-help">Back to game <span>↩</span></button>
            </section>
          </div>`);
      }
    } else if (gameState.screen === "level2-complete") {
      screenUi.innerHTML = `
        <section class="completion-panel">
          <div class="completion-seal" aria-hidden="true">✓</div>
          <p class="panel-kicker">SHIFT COMPLETE / LEVEL 2</p>
          <h2>The Mechanical Smelting Core</h2>
          <p class="completion-copy">Great work! You earned a star. The final room is open!</p>
          <div class="completion-actions">
            <button class="ui-button primary" data-action="continue-level3">Play Level 3 <span>→</span></button>
            <button class="ui-button" data-action="replay-level2">Replay Level 2 <span>↻</span></button>
            <button class="ui-button" data-action="menu">Return to Menu <span>⌂</span></button>
          </div>
        </section>`;
    } else if (gameState.screen === "level3-complete") {
      screenUi.innerHTML = `
        <section class="completion-panel">
          <div class="completion-seal" aria-hidden="true">★</div>
          <p class="panel-kicker">YOU DID IT / ALL 3 LEVELS</p>
          <h2>The Foundry is Smiling!</h2>
          <p class="completion-copy">You opened every door and finished your adventure. You earned three stars!</p>
          <div class="completion-actions">
            <button class="ui-button primary" data-action="replay-level3">Play Again <span>↻</span></button>
            <button class="ui-button" data-action="levels">Choose a Level <span>☆</span></button>
            <button class="ui-button" data-action="menu">Return to Menu <span>⌂</span></button>
          </div>
        </section>`;
    } else if (gameState.screen === "paused") {
      screenUi.innerHTML = `
        <section class="pause-panel">
          <p class="panel-kicker">GAME PAUSED / LEVEL ${gameState.pausedScreen === "level3" ? "3" : gameState.pausedScreen === "level2" ? "2" : "1"}</p>
          <h2>${gameState.pausedScreen === "level3" ? "The Final Smelting Hall" : gameState.pausedScreen === "level2" ? "The Mechanical Smelting Core" : "Light Alignment Chamber"}</h2>
          <p>Resume preserves progress; restarting resets the chamber.</p>
          <div class="pause-actions">
            <button class="ui-button primary" data-action="resume">Resume <span>▶</span></button>
            <button class="ui-button" data-action="restart-level">Restart Puzzle <span>↻</span></button>
            <button class="ui-button" data-action="menu">Return to Menu <span>⌂</span></button>
          </div>
        </section>`;
    } else {
      screenUi.innerHTML = `
        <div class="game-message">
          <span class="live-dot"></span><span>LEVEL 1 / LIGHT AND MIRRORS</span>
          ${getSoundToggleMarkup()}
          <button class="pause-button" data-action="pause" aria-label="Pause game" title="Pause">Ⅱ</button>
          <button class="restart-button" data-action="restart-level" aria-label="Restart Puzzle" title="Restart Puzzle">↻</button>
        </div>
        <div class="goal-message" role="status">${gameState.goalMessage}</div>
        <button class="hint-button" data-action="hint">💡 Hint</button>
        <button class="restart-puzzle-button" data-action="restart-level">↻ Restart Puzzle</button>`;
      screenUi.insertAdjacentHTML("beforeend", `
        <div class="interaction-panel">
          <kbd>E</kbd>
          <span class="emitter-instruction">${getInteractionInstruction()}</span>
        </div>`);
      screenUi.insertAdjacentHTML("beforeend", getTouchControlsMarkup());
      emitterInstructionElement = screenUi.querySelector(".emitter-instruction");
      updateInteractionPrompt();
    }
    if (gameState.screen !== "playing" && gameState.screen !== "level2" && gameState.screen !== "level3") {
      screenUi.insertAdjacentHTML("beforeend", getSoundToggleMarkup("sound-toggle-floating"));
    }
  }

  function startLevel1() {
    gameState.screen = "playing";
    gameState.pausedScreen = null;
    gameState.goalMessage = "Move to the mirror! Press E to turn it.";
    Object.assign(playerState, createPlayerState());
    gameState.keys.clear();
    resetLightPuzzle();
    exitDoorState.openedAt = null;
    slagSystemState.nearbyObstacleId = null;
    slagSystemState.resetNoticeUntil = 0;
    slagSystemState.collidingObstacleIds.clear();
  }

  function startLevel2() {
    gameState.screen = "level2";
    gameState.pausedScreen = null;
    gameState.goalMessage = "Walk to a gear. Press E once to make it turn!";
    gameState.level2HelpOpen = false;
    Object.assign(playerState, createPlayerState(70, PLAY_AREA.floor - 48));
    gameState.keys.clear();
    resetLevel2Gears();
    resetLevel2SlagObstacles();
  }

  function startLevel3() {
    if (!level3Unlocked) return;
    gameState.screen = "level3";
    gameState.pausedScreen = null;
    gameState.level2HelpOpen = false;
    gameState.goalMessage = "Follow the glowing path! Press E for a hint.";
    Object.assign(playerState, createPlayerState(70, PLAY_AREA.floor - 48));
    gameState.keys.clear();
    resetLevel2Gears();
    resetLevel2SlagObstacles();
  }

  function showHint() {
    if (gameState.screen === "playing") {
      lightBeamStates.active = true;
      securityLockStates.forEach((lock) => {
        lock.active = true;
        lock.activatedAt = gameState.elapsed;
      });
      exitDoorState.openedAt = gameState.elapsed - EXIT_OPEN_DURATION;
      gameState.goalMessage = "Great job! The door is open! Walk to the green exit!";
      playSound("lock");
    } else if (isGearRoom()) {
      gearStates.mechanismUnlocked = true;
      gearStates.driverSteps = gearStates.stepsToRelease;
      gearStates.gears.forEach((gear) => {
        gear.active = true;
        gear.speed = 0;
      });
      ringStates.beams.forEach((beam) => {
        const receiver = ringStates.receivers.find((item) => item.id === beam.receiverId);
        if (!receiver) return;
        beam.segments = [{ start: { ...beam.source }, end: { ...receiver.position }, color: beam.color }];
        beam.hitMirrorIds = [...beam.requiredMirrorIds];
        beam.receiverHit = true;
        beam.routeAligned = true;
        beam.status = "ALIGNED";
        receiver.beamDetected = true;
        receiver.active = true;
      });
      ringStates.lightAligned = true;
      level2ElementalLockStates.forEach((lock) => {
        lock.active = true;
        lock.progress = 1;
        lock.activatedAt = gameState.elapsed;
      });
      gearStates.gateReleasedAt = gameState.elapsed - LEVEL2_GATE_OPEN_DURATION;
      level2SlagObstacleStates.forEach((obstacle) => { obstacle.active = false; });
      gameState.goalMessage = "Great job! The door is open! Follow the green arrow!";
      playSound("lock");
    } else {
      return;
    }
    gameState.keys.clear();
    const goalMessage = screenUi.querySelector(".goal-message");
    if (goalMessage) goalMessage.textContent = gameState.goalMessage;
    playSound("door");
  }

  function handleAction(action) {
    if (action === "toggle-mute") {
      soundSystemState.muted = !soundSystemState.muted;
      renderOverlay();
      return;
    }
    if (action === "interact") {
      if (isGearRoom()) interactWithLevel2Object();
      else if (gameState.screen === "playing") interactWithNearbyObject();
      return;
    }
    if (action === "hint") {
      showHint();
      return;
    }
    if (action === "restart-level") {
      if (gameState.screen === "level3" || gameState.pausedScreen === "level3") startLevel3();
      else if (gameState.screen === "level2" || gameState.pausedScreen === "level2") startLevel2();
      else startLevel1();
    } else if (action === "start" || action === "restart" || action === "replay-level1") {
      startLevel1();
    } else if (action === "restart-level2" || action === "replay-level2") {
      startLevel2();
    } else if (action === "level3" || action === "replay-level3") {
      startLevel3();
    } else if (action === "pause" && (gameState.screen === "playing" || isGearRoom())) {
      gameState.pausedScreen = gameState.screen;
      gameState.screen = "paused";
      gameState.keys.clear();
    } else if (action === "resume" && gameState.screen === "paused") {
      gameState.screen = gameState.pausedScreen || "playing";
      gameState.pausedScreen = null;
      gameState.keys.clear();
    } else if (action === "level2-help" && isGearRoom()) {
      gameState.level2HelpOpen = true;
      gameState.keys.clear();
    } else if (action === "close-level2-help") {
      gameState.level2HelpOpen = false;
      gameState.keys.clear();
    } else if (action === "continue-level2" || action === "level2") {
      if (!level2Unlocked) return;
      startLevel2();
    } else if (action === "continue-level3") {
      if (!level3Unlocked) return;
      startLevel3();
    } else if (action === "instructions" || action === "levels") {
      gameState.screen = action;
    } else if (action === "back" || action === "menu") {
      gameState.screen = "menu";
      gameState.pausedScreen = null;
    }
    renderOverlay();
  }

  function gameLoop(timestamp) {
    const deltaSeconds = gameState.lastFrame ? Math.min((timestamp - gameState.lastFrame) / 1000, 0.05) : 0;
    gameState.lastFrame = timestamp;
    if (gameState.screen !== "paused" &&
        gameState.screen !== "level2-complete" &&
        gameState.screen !== "level3-complete" &&
        !gameState.level2HelpOpen) updateGame(deltaSeconds);
    renderGame();
    requestAnimationFrame(gameLoop);
  }

  screenUi.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (button) {
      if (button.dataset.action !== "toggle-mute" && button.dataset.action !== "interact") playSound("ui");
      handleAction(button.dataset.action);
    }
  });
  screenUi.addEventListener("pointerdown", (event) => {
    const button = event.target.closest("[data-move]");
    if (!button || (gameState.screen !== "playing" && !isGearRoom())) return;
    event.preventDefault();
    gameState.keys.add(button.dataset.move);
    button.setPointerCapture(event.pointerId);
  });
  function releaseTouchDirection(event) {
    const button = event.target.closest("[data-move]");
    if (button) gameState.keys.delete(button.dataset.move);
  }
  screenUi.addEventListener("pointerup", releaseTouchDirection);
  screenUi.addEventListener("pointercancel", releaseTouchDirection);
  screenUi.addEventListener("lostpointercapture", releaseTouchDirection);
  canvas.addEventListener("click", (event) => {
    const point = getCanvasPoint(event);
    if (isGearRoom()) {
      selectLevel2MirrorAt(point);
      return;
    }
    if (gameState.screen === "playing") selectPuzzleObjectAt(point);
  });
  canvas.addEventListener("mousemove", (event) => {
    if (isGearRoom()) {
      canvas.style.cursor = getLevel2MirrorAt(getCanvasPoint(event)) ? "pointer" : "default";
      return;
    }
    if (gameState.screen !== "playing") {
      canvas.style.cursor = "default";
      return;
    }
    const point = getCanvasPoint(event);
    canvas.style.cursor = getFilterAt(point) || getMirrorAt(point) ? "pointer" : "default";
  });
  window.addEventListener("keydown", (event) => {
    if (gameState.level2HelpOpen && event.key !== "Escape") {
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) event.preventDefault();
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
      gameState.keys.add(key);
      event.preventDefault();
    }
    if (key === "e" && !event.repeat &&
        (gameState.screen === "playing" || isGearRoom())) {
      const interacted = isGearRoom()
        ? interactWithLevel2Object()
        : interactWithNearbyObject();
      if (interacted) event.preventDefault();
    }
    if (event.key === "Escape") {
      if (gameState.level2HelpOpen) handleAction("close-level2-help");
      else if (gameState.screen === "playing") handleAction("pause");
      else if (isGearRoom()) handleAction("pause");
      else if (gameState.screen === "paused") handleAction("resume");
      else if (gameState.screen !== "menu") handleAction("menu");
    }
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    gameState.keys.delete(key);
  });
  window.addEventListener("blur", () => gameState.keys.clear());

  renderOverlay();
  requestAnimationFrame(gameLoop);
})();