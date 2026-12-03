import React, { useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";

interface SolarFarmTwinProps {
  plantName: string;
  capacityMw: number;
  cloudCoverPct: number;
  predictedPowerMw: number;
  lowPerformance?: boolean;
}

const PanelArrays: React.FC<{
  cloudCoverPct: number;
  onSelectPart: (info: { name: string; detail: string }) => void;
}> = ({ cloudCoverPct, onSelectPart }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const rows = 6;
  const cols = 8;
  const count = rows * cols;

  React.useLayoutEffect(() => {
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        dummy.position.set((c - cols / 2 + 0.5) * 1.45, 0.42, (r - rows / 2 + 0.5) * 1.65);
        dummy.rotation.set(-0.42, 0, 0);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(idx++, dummy.matrix);
      }
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [rows, cols]);

  const illumination = Math.max(0.24, 1 - (cloudCoverPct / 100) * 0.68);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, count]}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelectPart({
          name: `PV Array Block #${(e.instanceId ?? 0) + 1}`,
          detail: `Mono-PERC Bifacial String · Illumination ${(illumination * 100).toFixed(0)}% · Cloud Shading ${cloudCoverPct.toFixed(0)}%`,
        });
      }}
    >
      <boxGeometry args={[1.22, 0.05, 0.92]} />
      <meshStandardMaterial
        color={new THREE.Color().setRGB(0.08 * illumination, 0.28 * illumination, 0.58 * illumination)}
        metalness={0.78}
        roughness={0.22}
        emissive="#2474B8"
        emissiveIntensity={0.08 * illumination}
      />
    </instancedMesh>
  );
};

const EnergyFlowPulse: React.FC<{ powerRatio: number }> = ({ powerRatio }) => {
  const pulse1 = useRef<THREE.Mesh>(null);
  const pulse2 = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const speed = 0.6 + powerRatio * 1.4;
    const t = (clock.getElapsedTime() * speed) % 1;
    if (pulse1.current) {
      pulse1.current.position.x = 5.2 + t * 2.1;
    }
    if (pulse2.current) {
      const t2 = (t + 0.5) % 1;
      pulse2.current.position.x = 7.3 + t2 * 3.2;
    }
  });

  if (powerRatio <= 0.02) return null;

  return (
    <>
      <mesh ref={pulse1} position={[5.8, 1.35, -2.5]}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color="#E8A832" />
      </mesh>
      <mesh ref={pulse2} position={[8.5, 2.25, -2.5]}>
        <sphereGeometry args={[0.1, 12, 12]} />
        <meshBasicMaterial color="#008C95" />
      </mesh>
    </>
  );
};

const MovingCloudShadow: React.FC<{ cloudCoverPct: number }> = ({ cloudCoverPct }) => {
  const cloudRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (cloudRef.current) {
      const t = clock.getElapsedTime();
      cloudRef.current.position.x = ((t * 1.05) % 18) - 9;
    }
  });

  if (cloudCoverPct < 8) return null;
  const opacity = Math.min(0.75, 0.16 + (cloudCoverPct / 100) * 0.58);

  return (
    <mesh ref={cloudRef} position={[0, 4.4, 0]} castShadow>
      <boxGeometry args={[5.0, 0.36, 8.8]} />
      <meshStandardMaterial color="#EEF4FA" transparent opacity={opacity} />
    </mesh>
  );
};

export const SolarFarmTwin: React.FC<SolarFarmTwinProps> = ({
  plantName,
  capacityMw,
  cloudCoverPct,
  predictedPowerMw,
  lowPerformance = false,
}) => {
  const [selectedPart, setSelectedPart] = useState<{ name: string; detail: string } | null>(null);
  const sunIntensity = Math.max(0.45, 2.5 * (1 - (cloudCoverPct / 100) * 0.65));
  const powerRatio = Math.min(1, Math.max(0, predictedPowerMw / Math.max(1, capacityMw)));

  return (
    <div className="relative h-[300px] sm:h-[380px] w-full rounded-2xl overflow-hidden bg-[#F3F6FA] border border-[#D8E1EB] shadow-sm">
      <Canvas shadows camera={{ position: [9.2, 6.4, 10.2], fov: 42 }} dpr={lowPerformance ? 1 : [1, 2]}>
        <color attach="background" args={["#DCE8F4"]} />
        <ambientLight intensity={0.68} />
        <directionalLight
          position={[8, 11, 6]}
          intensity={sunIntensity}
          color="#fff4db"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        {/* Ground Terrain */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[30, 24]} />
          <meshStandardMaterial color="#C8D3DF" roughness={0.94} />
        </mesh>

        {/* 48 Instanced Solar Panel Arrays */}
        <PanelArrays cloudCoverPct={cloudCoverPct} onSelectPart={setSelectedPart} />

        {/* Inverter Bank & Control Building */}
        <mesh
          position={[6.8, 0.55, -2.5]}
          castShadow
          onClick={(e) => {
            e.stopPropagation();
            setSelectedPart({
              name: "Central Inverter & Pooling Substation",
              detail: `Active Output: ${predictedPowerMw.toFixed(2)} MW / ${capacityMw} MW AvC · Grid Export Active`,
            });
          }}
        >
          <boxGeometry args={[1.6, 1.1, 2.4]} />
          <meshStandardMaterial color="#203A52" metalness={0.45} roughness={0.4} />
        </mesh>

        {/* Control & SCADA Room */}
        <mesh
          position={[6.8, 0.45, 1.8]}
          castShadow
          onClick={(e) => {
            e.stopPropagation();
            setSelectedPart({
              name: "Plant SCADA Control Building",
              detail: "Telemetry Status: SIMULATED · 15-Minute Grid Block Metering",
            });
          }}
        >
          <boxGeometry args={[1.4, 0.9, 1.6]} />
          <meshStandardMaterial color="#F5F8FC" roughness={0.7} />
        </mesh>

        {/* Transmission Pylon */}
        <mesh position={[10.5, 1.4, -2.5]} castShadow>
          <cylinderGeometry args={[0.08, 0.16, 2.8, 6]} />
          <meshStandardMaterial color="#53677C" metalness={0.6} roughness={0.4} />
        </mesh>

        {/* Power Transmission Lines */}
        <Line points={[[5.2, 1.35, -2.5], [7.3, 1.35, -2.5], [10.5, 2.25, -2.5]]} color="#2474B8" lineWidth={1.6} />
        <EnergyFlowPulse powerRatio={powerRatio} />

        {/* Weather Monitoring Mast */}
        <mesh
          position={[-6.8, 1.4, -3.5]}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedPart({
              name: "On-Site Pyranometer & Weather Mast",
              detail: `Measuring GHI, ambient temp & wind speed · Cloud Cover: ${cloudCoverPct.toFixed(0)}%`,
            });
          }}
        >
          <cylinderGeometry args={[0.06, 0.08, 2.8, 12]} />
          <meshStandardMaterial color="#008C95" />
        </mesh>

        <MovingCloudShadow cloudCoverPct={cloudCoverPct} />

        <OrbitControls enableDamping dampingFactor={0.06} maxPolarAngle={Math.PI / 2.15} minDistance={6} maxDistance={19} />
      </Canvas>

      {/* Glassmorphic Top Overlay */}
      <div className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] px-3.5 py-2 rounded-xl bg-white/88 backdrop-blur-md border border-white/85 text-xs shadow-sm">
        <div className="font-display font-semibold text-[#172B43] truncate">{plantName} — 3D Digital Twin</div>
        <div className="font-mono text-[11px] text-[#536579]">
          Est. Output: <span className="text-[#269B70] font-semibold">{predictedPowerMw.toFixed(2)} MW</span> · Cloud Shading:{" "}
          <span className="text-[#20A69A] font-semibold">{cloudCoverPct.toFixed(0)}%</span>
        </div>
      </div>

      {selectedPart && (
        <div className="absolute bottom-3 right-3 max-w-xs px-3.5 py-2.5 rounded-xl bg-white/92 backdrop-blur-md border border-[#2878C7]/40 text-xs shadow-md">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold text-[#0868C5]">{selectedPart.name}</span>
            <button onClick={() => setSelectedPart(null)} className="text-[#536579] hover:text-[#172B43]">
              ✕
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#172B43]">{selectedPart.detail}</p>
        </div>
      )}
    </div>
  );
};
