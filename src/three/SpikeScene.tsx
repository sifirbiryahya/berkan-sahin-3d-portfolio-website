import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh } from "three";

import { MAX_FRAME_DT_S, SPIKE } from "@/config/scene";

/**
 * Stage 0C spike content: a spinning cube with a drei <Html> label. It exists only to prove the
 * architecture (lazy chunk, persistent canvas, frameloop gate) and is replaced by the real square.
 * The spin uses our own accumulated time: R3F resets `clock.elapsedTime` on every frameloop switch.
 */
export function SpikeScene() {
  const cube = useRef<Mesh>(null);
  const time = useRef(0);

  useFrame((_, delta) => {
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    if (cube.current) cube.current.rotation.y = time.current * SPIKE.spinRadPerS;
  });

  return (
    <>
      <color attach="background" args={[SPIKE.background]} />
      <ambientLight intensity={SPIKE.ambient} />
      <directionalLight position={[SPIKE.sunX, SPIKE.sunY, SPIKE.sunZ]} intensity={SPIKE.sun} />
      <mesh ref={cube}>
        <boxGeometry args={[SPIKE.cubeSize, SPIKE.cubeSize, SPIKE.cubeSize]} />
        <meshStandardMaterial color={SPIKE.cubeColor} />
      </mesh>
      <Html center position={[0, SPIKE.labelY, 0]}>
        <span>spike</span>
      </Html>
    </>
  );
}
