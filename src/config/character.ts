/**
 * The player character: body, movement feel, animation and the target marker. Plain data
 * (metres, seconds, degrees); `src/three/movement` and `src/three/character` read it. The shape of
 * the body itself is in `adventurer.ts`.
 * Speeds and turn rates are starting values, tuned by walking the square.
 */
/** The top walking speed: the stride and the swing of the limbs are largest at this speed. */
const MAX_SPEED_MPS = 4.5;

export const CHARACTER = {
  /** Which way the character faces at the start: 180 = north, away from the camera. */
  spawnYawDeg: 180,

  input: {
    /** A right click whose ray meets the ground farther than this is ignored (near the horizon). */
    maxPickDistanceM: 300,
    /** Where `requestIdleCallback` is missing (Safari), the grid is built after this delay. */
    idleFallbackMs: 500,
  },

  /**
   * The height of the body: the adventurer is this tall (hat included). Its width comes from the
   * builder (`config/adventurer.ts`); the navigation agent (`NAV.agent`) and the pick volumes have
   * their own numbers.
   */
  body: {
    heightM: 1.8,
  },

  motion: {
    maxSpeedMps: MAX_SPEED_MPS,
    accelerationMps2: 14,
    decelerationMps2: 12,
    /** Closer than this to the end of the path counts as arrived. */
    arriveEpsilonM: 0.02,
    /** While braking never slow below this, so the last metre is reached in finite time. */
    minApproachSpeedMps: 0.4,
    /**
     * Running (stage 12A, docs/adr/0019): a walk whose route is at least `minPathM` long is run at
     * `speedMps`, back to walking for its last `endWalkM`. With Shift held the keys run too.
     */
    run: { speedMps: 7.5, minPathM: 25, endWalkM: 5 },
    /** Walking with the keys outdoors: how fast the character picks up and loses speed. */
    keys: { accelerationMps2: 16, decelerationMps2: 22 },
    turn: {
      /** Exponential smoothing of the facing (per second); higher = snappier. */
      smoothingPerS: 10,
      /** The facing never turns faster than this. */
      maxRateDegPerS: 540,
      /** At this heading error the character is slowed to `minSpeedFactor`; none below ~0. */
      slowdownAngleDeg: 70,
      minSpeedFactor: 0.35,
    },
  },

  animation: {
    /** The idle and walk poses are mixed over this long (0 under reduced motion). */
    crossfadeS: 0.25,
    /** Walking starts above `enter` and stops below `exit` (hysteresis: no flicker). */
    walkEnterMps: 0.35,
    walkExitMps: 0.15,
    /** Turning on the spot (towards a door) is finished when the heading is this close. */
    turnDoneDeg: 1,
  },

  /**
   * The pose of the joints (`src/three/character/pose.ts`), angles in degrees. The walk cycle
   * advances with the distance walked, so the planted foot stays put on the ground: the swing of the
   * thigh follows from the stride, which grows with the speed from `strideMinM` to `strideMaxM`.
   */
  pose: {
    idle: {
      breathPeriodS: 3.4,
      breathTorsoDeg: 0.8,
      breathArmDeg: 1.2,
      /** The arms hang a little away from the body, the elbows slightly bent. */
      armOutDeg: 5,
      elbowDeg: 8,
      /** Weight shift from one foot to the other: the hips slide and roll. */
      shiftPeriodS: 7,
      shiftM: 0.012,
      shiftRollDeg: 1,
      headPeriodS: 9,
      headYawDeg: 4,
      headPitchDeg: 1.5,
      headRollDeg: 1,
      tailDeg: 1.5,
    },
    walk: {
      /** Distance covered per full cycle (two steps), at the slowest walk and at the top speed. */
      strideMinM: 1,
      strideMaxM: 1.7,
      /** Below 1 the swing is a little smaller than the exact no-slide angle: less hip bob. */
      amplitudeScale: 0.9,
      kneeBendDeg: 48,
      /** The ankle turns the sole back towards the ground by this share of the leg's angle. */
      ankleLevel: 0.85,
      armSwingDeg: 26,
      elbowBaseDeg: 14,
      elbowPaceDeg: 28,
      hipYawDeg: 4,
      torsoYawDeg: 6,
      /** The head cancels this share of the shoulders' twist. */
      headCounter: 0.6,
      leanBaseDeg: 3,
      leanPaceDeg: 6,
      tailTrailDeg: 14,
      tailFlapDeg: 7,
      swordSwingDeg: 6,
      satchelSwingDeg: 5,
    },
    /**
     * Running: between the top walking speed and the running speed the stride grows to
     * `strideMaxM` and the knees, the lean and the arms add these angles.
     */
    run: { strideMaxM: 2.5, kneeExtraDeg: 28, leanExtraDeg: 7, armExtraDeg: 18, elbowExtraDeg: 45 },
    /**
     * `prefers-reduced-motion`: no idle sway, no hip twist or lean, and the limbs swing only this
     * much (nothing walks under reduced motion in practice: routes are placed, not walked).
     */
    reduced: { limbScale: 0.3 },
    gestures: {
      /** Pushing a door shut with the right hand, as fractions of the gesture's length. */
      closeDoor: {
        raiseUntil: 0.3,
        /** The hand is about at its farthest here; the door starts to swing shut from this moment. */
        pushAt: 0.45,
        releaseFrom: 0.7,
        armReachDeg: 80,
        armPushDeg: 14,
        elbowDeg: 12,
        offArmDeg: 22,
        leanDeg: 12,
        pushLeanDeg: 8,
        nodDeg: 5,
        lungeFrontDeg: 14,
        lungeBackDeg: 8,
        lungeKneeDeg: 12,
      },
      /** Throwing a dart with the right hand: the arm is drawn back, then snaps out at the board. */
      throw: {
        durationMs: 480,
        /** The arm is drawn back by here and out by `releaseAt`, as fractions of the gesture's length. */
        drawnAt: 0.22,
        releaseAt: 0.45,
        armRaiseDeg: 78,
        elbowDrawnDeg: 105,
        elbowOutDeg: 8,
        leanDeg: 7,
      },
    },
    /**
     * Postures (stage 11): sitting on a bench or a swing, crouching to pet an animal. The pose eases
     * into them at `blendPerS` (smoothing per second; at once under reduced motion). Thigh angles
     * are negative forward, as in the walk; the hips sink as far as the legs need.
     */
    postures: {
      blendPerS: 7,
      sit: { thighDeg: -88, shinDeg: 88, upperArmDeg: -30, forearmDeg: -40 },
      /**
       * Sitting down on a machine of the gym: the torso leans forwards on the way (`headCounter` of
       * it is held back by the head), the hands end on the lap.
       */
      takeSeat: { leanDeg: 30, headCounter: 0.5, upperArmDeg: -26, forearmDeg: -40 },
      /** On a swing the hands hold the chains, about at the shoulders. */
      swingArms: { upperArmDeg: -70, forearmDeg: -95, armOutDeg: 4 },
      crouch: {
        thighDeg: -95,
        shinDeg: 125,
        torsoDeg: 28,
        headDeg: 18,
        reachDeg: 55,
        patDeg: 16,
        patSpeed: 9,
      },
      /** On a seesaw the hands hold the handle, a little lower and wider than on a swing. */
      seesawArms: { upperArmDeg: -50, forearmDeg: -55, armOutDeg: 6 },
      /**
       * On a seesaw the seat comes down to about 0.4 m: the knees come up (the thighs point a little
       * above level, the shins down to the ground) and the legs open to straddle the plank.
       */
      seesawLegs: { thighDeg: -115, shinDeg: 125, spreadDeg: 16 },
      /**
       * Fun-fair postures (stage 12F). Astride a carousel horse: the thighs open to either side of the
       * horse and a little forward, the knees bend so the feet hang by its flanks, the hands hold the
       * pole in front. On the swinging ship the legs are as sitting and the hands hold the bar (the
       * seesaw's arms, `sitHold`).
       */
      astride: {
        thighDeg: -22,
        shinDeg: 40,
        spreadDeg: 34,
        upperArmDeg: -48,
        forearmDeg: -42,
        armOutDeg: 6,
      },
      /**
       * The sword on the low seats (stage 15E'): on a seesaw the rider sits a few decimetres over the
       * ground and on a chute the legs lie along the surface, so the sword that hangs from the hip
       * would stand in the plank, the ground and the chute's wall. It is swung back by `backDeg`
       * (its rest pose is already tilted back by 40 degrees, so 50 more lays it level, pointing back), turned in by `yawDeg`
       * (its rest pose is splayed out by 8 degrees, so it then points straight back) and rolled by
       * `rollDeg` about its own axis (the cross guard, 0.18 m wide, then stands upright and no
       * longer reaches the chute's wall). The sword joint turns in the order Z, Y, X (`findRig`), so
       * the pitch comes first. Unit-tested on the real skeleton (`swordClearance.test.ts`).
       */
      lowSeatSword: { backDeg: 50, yawDeg: 8, rollDeg: 90 },
      /**
       * Apparatus postures (stage 12C). Climbing: the arms reach up and the knees come up in turn
       * (`swingDeg` each way, `speed` radians per second of the free clock). Hanging from a bar:
       * the arms are nearly straight up (-180 is up), the hands change over, the legs dangle and
       * sway. Sliding: seated with the legs straight out in front, the arms up. Under reduced
       * motion nothing alternates.
       */
      climb: {
        upperArmDeg: -150,
        forearmDeg: -20,
        armSwingDeg: 22,
        thighDeg: -45,
        thighSwingDeg: 25,
        shinDeg: 70,
        torsoDeg: 6,
        speed: 7,
      },
      hang: {
        upperArmDeg: -172,
        forearmDeg: -4,
        handSwingDeg: 7,
        thighDeg: -6,
        shinDeg: 12,
        legSwingDeg: 7,
        speed: 5,
      },
      slide: {
        thighDeg: -84,
        shinDeg: 4,
        upperArmDeg: -150,
        forearmDeg: -8,
        armOutDeg: 18,
        torsoDeg: -6,
      },
      /**
       * The gym's exercises (stage 12D). Each angle that changes with the repetition is a `rest` and
       * a `peak` value, mixed by how far the rep has got (0 = the start of a rep, 1 = its hardest
       * point: chin over the bar, the bar on the chest, the torso curled up). Pull-up: hanging with
       * the arms nearly straight, then the elbows bend and the knees come up. Bench press: lying
       * on the back (the mount lays the body down; the thighs run along the bench and the shins hang
       * off its end, so the foot angle is set outright), the arms straight up over the shoulders,
       * then lowered with the elbows bent; the chin is tucked (`headDeg` nods forward) so the hat's brim
       * is off the pad, and in the pull-up the head tips back so the brim passes the bar (both are
       * unit-tested against the real skeleton). Sit-up: knees bent with the shins into the pad, the hands
       * behind the head, the torso curling up.
       */
      pullup: {
        upperArmDeg: { rest: -172, peak: -25 },
        forearmDeg: { rest: -4, peak: -135 },
        thighDeg: { rest: -6, peak: -32 },
        shinDeg: { rest: 12, peak: 70 },
        headDeg: { rest: 0, peak: -24 },
      },
      benchPress: {
        /**
         * The hands on the bar, from the shoulder joints (model metres): `outM` out from the
         * shoulder, `downM` towards the feet, `frontM` off the chest, from straight arms over the
         * shoulders to the bar on the chest. The elbows go out and down (`elbow`, a direction in
         * the torso's frame).
         */
        grip: { outM: 0.09, downM: { rest: 0.02, peak: 0.14 }, frontM: { rest: 0.6, peak: 0.19 } },
        elbow: { x: 0.8, y: -0.55, z: -0.45 },
        thighDeg: 10,
        shinDeg: 90,
        footDeg: 0,
        thighSpreadDeg: 6,
        headDeg: 22,
      },
      situp: {
        torsoDeg: { rest: 0, peak: 70 },
        headDeg: { rest: 0, peak: -15 },
        thighDeg: -42,
        shinDeg: 132,
        footDeg: 0,
        thighSpreadDeg: 8,
        upperArmDeg: -155,
        forearmDeg: -135,
        armOutDeg: 40,
      },
      /**
       * The real gym's exercises (stage 16D), with the same `{ rest, peak }` ranges (peak: the
       * hardest point). `armOutDeg` spreads the arms sideways (upper arm `z`). Free weights and
       * standing work: a back squat (the bar on the upper back, the hips sink and go back, the
       * feet stay planted), a shoulder press seated upright, a lateral raise, dumbbell and EZ-bar
       * curls. The seated machines float like the bench (the mount sets the seat) with the legs
       * posed outright: the pec deck (forearms up, the arms swing in), the lat pulldown, the
       * seated row, the leg press (reclined), the leg extension and the leg curl. Cardio cycles on
       * the exercise's own clock (`cycleS` a turn), still under reduced motion: walking in place on the treadmill,
       * pedalling the air bike with the hands on its grips.
       */
      squat: {
        thighDeg: { rest: -6, peak: -92 },
        shinDeg: { rest: 10, peak: 112 },
        torsoDeg: { rest: 4, peak: 34 },
        headDeg: { rest: 0, peak: -22 },
        /**
         * A back squat's grip: the elbows down and back, the forearms folded up and in, so the hands
         * hold the bar just outside the shoulders (0.86 m apart before the 1.3 scale) on the upper
         * back, behind the collar (fitted on the skeleton, `life/exercise/hands.ts`).
         */
        upperArmDeg: 52,
        armOutDeg: 4,
        forearmDeg: -36,
        forearmUpDeg: 154,
      },
      shoulderPress: {
        upperArmDeg: { rest: -62, peak: -168 },
        forearmDeg: { rest: -112, peak: -8 },
        armOutDeg: 14,
        thighDeg: -90,
        shinDeg: 100,
        thighSpreadDeg: 10,
      },
      lateralRaise: {
        armOutDeg: { rest: 8, peak: 84 },
        upperArmDeg: -10,
        forearmDeg: -18,
      },
      dumbbellCurl: {
        forearmDeg: { rest: -8, peak: -132 },
        upperArmDeg: 2,
        armOutDeg: 9,
      },
      ezCurl: {
        forearmDeg: { rest: -12, peak: -128 },
        upperArmDeg: -16,
        armOutDeg: 2,
      },
      /**
       * On the machines the hands, the ankles or the shins follow the moving part
       * (`config/gym/linkage.ts`); `elbow` is the way the elbows point (the torso's frame).
       */
      pecDeck: {
        elbow: { x: 0.35, y: -1, z: 0 },
        thighDeg: -86,
        shinDeg: 86,
        thighSpreadDeg: 12,
      },
      latPulldown: {
        /**
         * The hands on the bar, in the torso's frame (model metres): each this far out from the
         * body's middle and in front of the shoulders, at these heights over the shoulder joints
         * (the start: the arms nearly straight overhead; the peak: the bar at the upper chest). The
         * arms reach them (`gymPostures.ts`), so the hands go down a straight line.
         */
        grip: { halfWidthM: 0.5, forwardM: 0.34, heightM: { rest: 0.44, peak: 0.04 } },
        torsoDeg: -10,
        /**
         * The thighs slope down under the knee pad and the shins stand upright, so the feet rest
         * flat on the floor below the seat.
         */
        thighDeg: -67,
        shinDeg: 67,
        thighSpreadDeg: 8,
      },
      seatedRow: {
        elbow: { x: 0.35, y: -1, z: -0.4 },
        torsoDeg: { rest: 10, peak: 2 },
        /** The feet stand on the floor at either side of the seat's post. */
        thighDeg: -36,
        shinDeg: 40,
        thighSpreadDeg: 15,
      },
      legPress: {
        elbow: { x: 0.5, y: 0, z: -1 },
        headDeg: 16,
        thighSpreadDeg: 10,
      },
      legExtension: {
        /** The hands hold the seat's side grips. */
        upperArmDeg: 8,
        forearmDeg: -22,
        armOutDeg: 8,
        footDeg: -12,
      },
      legCurl: {
        upperArmDeg: 8,
        forearmDeg: -30,
        armOutDeg: 14,
        footDeg: -4,
      },
      treadmill: {
        cycleS: 1.1,
        thighSwingDeg: 22,
        kneeDeg: 34,
        armSwingDeg: 20,
        elbowDeg: 32,
        torsoDeg: 4,
      },
      bike: {
        cycleS: 1.25,
        elbow: { x: 0.6, y: -1, z: 0 },
        /** The thighs turn out a little: the pedals are wider apart than the hips. */
        thighSpreadDeg: 5,
        torsoDeg: 14,
        /** The torso rocks this much with the pedals. */
        torsoRockDeg: 2.5,
      },
    },
  },

  /**
   * How much larger the adventurer is drawn than the model (about 2.3 m with the hat, still under
   * the 2.4 m door): from the follow camera it is small, and the concept art shows it prominently.
   * The walk cycle runs in model space (distance and speed divided by this), so the feet still do
   * not slide; the navigation clearance (`NAV.agent`: radius + skin, 0.5 m) still exceeds the wider body (shoulders and arms about 0.46 m).
   */
  scale: 1.3,

  /** The static shadow map does not follow a moving object, so the character gets a blob. */
  shadow: {
    radiusM: 0.55,
    opacity: 0.35,
    y: 0.02,
    segments: 24,
    color: "#000000",
    renderOrder: 1,
  },

  /** Flat discs on the ground (shadow, marker) are pulled towards the camera by this offset. */
  decal: { polygonOffset: -1 },

  /**
   * The beacon that marks the character when the camera is far (a phone held upright shows it only
   * about 25 px tall, docs/adr/0012): a ring and a chevron of constant size on the screen, drawn
   * through walls. It appears below `showBelowPx` of character height and is fully there
   * `fadePx` lower. Sizes are screen pixels. Static under reduced motion (no pulse).
   */
  beacon: {
    showBelowPx: 64,
    fadePx: 24,
    ringRadiusPx: 30,
    ringWidthPx: 3.5,
    ringSegments: 48,
    chevronRadiusPx: 12,
    chevronGapPx: 6,
    color: "#f2c14e",
    opacity: 0.92,
    renderOrder: 10,
    /**
     * A dark outline behind the ring and the chevron (the page background colour, translucent) so
     * the amber keeps a 3:1 contrast over the pale paving (WCAG 1.4.11). It is drawn `widthPx`
     * wider than the shapes on every side, just below them (`renderOrder`), and fades with them.
     */
    outline: { color: "#0b1220", opacity: 0.85, widthPx: 3, renderOrder: 9 },
    /** The ring breathes by this share of its size, once per period. */
    pulseAmplitude: 0.07,
    pulsePeriodS: 1.6,
    /**
     * Once the character has stopped the beacon is less intrusive (it would cover the scenery it
     * stands in front of): it fades to this share of its opacity and shrinks to this share of its
     * size over `fadeS`, and is full again as it moves. Under reduced motion it jumps to the end state.
     */
    idle: { opacity: 0.35, scale: 0.75, fadeS: 0.5 },
    /**
     * At night the faint idle beacon all but vanished on the dark ground (contrast 1.3 to 2.6,
     * stages 17 and 19C): by the share of night it keeps more of its opacity, ring and dark outline.
     */
    night: { idleOpacity: 0.8, outlineOpacity: 1 },
    /**
     * Behind a thing that hides it (`OCCLUDERS`: the coaster's posts, a stall, a house) the walking
     * character is marked at any size, coming and going over `fadeS`. `lookAt` are the heights
     * looked at, as shares of its own: shins, waist and head.
     */
    hidden: { fadeS: 0.3, lookAt: [0.2, 0.55, 0.9] },
  },

  /** The ring that appears where the visitor clicked (the snapped target). */
  marker: {
    innerRadiusM: 0.35,
    outerRadiusM: 0.5,
    segments: 40,
    y: 0.04,
    color: "#f2c14e",
    /** Sort order of the ring (the character's blob shadow, `shadow.renderOrder`, is below it). */
    renderOrder: 2,
    durationS: 1.1,
    /** The ring grows to this multiple of its size while it fades (not under reduced motion). */
    endScale: 2.2,
    startOpacity: 0.95,
  },
} as const;
