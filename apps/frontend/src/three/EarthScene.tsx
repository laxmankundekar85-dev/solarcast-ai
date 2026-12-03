import React, { Component, ErrorInfo, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";
import { Globe2, Maximize2, Minimize2, RotateCcw, Satellite } from "lucide-react";
import { SolarPlant } from "../types";

export type CameraFocusMode = "space" | "india" | "plant";

export interface EarthLayerState {
  clouds: boolean;
  atmosphere: boolean;
  nightLights: boolean;
  satellites: boolean;
  coverageCones: boolean;
  plants: boolean;
}

export interface SelectedSatelliteInfo {
  name: string;
  lon: number;
  altitudeKm: number;
  status: string;
}

interface EarthSceneProps {
  plants?: SolarPlant[];
  selectedPlant?: SolarPlant | null;
  focusMode?: CameraFocusMode;
  layers?: EarthLayerState;
  lowPerformance?: boolean;
  autoRotate?: boolean;
  onSelectPlant?: (id: number) => void;
  onSelectSatellite?: (sat: SelectedSatelliteInfo | null) => void;
  onFocusModeChange?: (mode: CameraFocusMode) => void;
  showControlsOverlay?: boolean;
  className?: string;
}

const EARTH_RADIUS = 2.0;

function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

class WebGLErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidCatch(_err: Error, _info: ErrorInfo) {}
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const ATMOSPHERE_VERTEX = `
varying vec3 vNormal;
void main() {
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const ATMOSPHERE_FRAGMENT = `
varying vec3 vNormal;
void main() {
  float intensity = pow(0.66 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
  gl_FragColor = vec4(0.18, 0.68, 0.96, 1.0) * intensity * 1.0;
}
`;

/** Educational 3D Geostationary INSAT Satellite Model — fixed-size label shown ONLY on hover/select */
const InsatSatellite: React.FC<{
  name: string;
  lon: number;
  orbitRadius: number;
  showCone: boolean;
  phaseOffset: number;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ name, lon, orbitRadius, showCone, phaseOffset, isSelected, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const pos = useMemo(() => latLonToVector3(0, lon, orbitRadius), [lon, orbitRadius]);
  const indiaTarget = useMemo(() => latLonToVector3(21.0, 78.0, EARTH_RADIUS + 0.02), []);

  useFrame(({ clock }) => {
    if (groupRef.current) {
      const t = clock.getElapsedTime() + phaseOffset;
      groupRef.current.position.y = pos.y + Math.sin(t * 0.55) * 0.035;
      groupRef.current.lookAt(0, 0, 0);
    }
  });

  return (
    <group>
      {/* Thin GEO Orbital Path */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[orbitRadius - 0.004, orbitRadius + 0.004, 112]} />
        <meshBasicMaterial color="#16A6B6" transparent opacity={0.26} side={THREE.DoubleSide} />
      </mesh>

        {/* Subtle Satellite-to-India Observation Beam */}
      {showCone && (
        <Line
          points={[
            [pos.x, pos.y, pos.z],
            [indiaTarget.x, indiaTarget.y, indiaTarget.z],
          ]}
          color="#22B8B0"
          lineWidth={1.0}
          transparent
          opacity={isSelected || hovered ? 0.65 : 0.32}
          dashed
          dashSize={0.14}
          gapSize={0.09}
        />
      )}

      <group
        ref={groupRef}
        position={pos}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "default";
        }}
      >
        {/* Gold MLI Spacecraft Bus */}
        <mesh>
          <boxGeometry args={[0.11, 0.11, 0.15]} />
          <meshStandardMaterial color="#E6B34F" metalness={0.75} roughness={0.28} />
        </mesh>
        {/* Solar Array Wings */}
        <mesh position={[0.23, 0, 0]}>
          <boxGeometry args={[0.29, 0.085, 0.01]} />
          <meshStandardMaterial color="#2878C7" emissive="#2878C7" emissiveIntensity={0.3} metalness={0.6} roughness={0.25} />
        </mesh>
        <mesh position={[-0.23, 0, 0]}>
          <boxGeometry args={[0.29, 0.085, 0.01]} />
          <meshStandardMaterial color="#2878C7" emissive="#2878C7" emissiveIntensity={0.3} metalness={0.6} roughness={0.25} />
        </mesh>
        {/* Earth-facing Dish Antenna */}
        <mesh position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.045, 0.04, 16]} />
          <meshStandardMaterial color="#F5F8FC" metalness={0.85} roughness={0.2} />
        </mesh>

        {/* Subtle Coverage Cone */}
        {showCone && (
          <mesh position={[0, 0, (orbitRadius - EARTH_RADIUS) * 0.45]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.48, (orbitRadius - EARTH_RADIUS) * 0.9, 24, 1, true]} />
            <meshBasicMaterial color="#16A6B6" transparent opacity={isSelected || hovered ? 0.09 : 0.035} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        )}

        {/* Fixed-size label ONLY when hovered or selected (no distanceFactor scaling!) */}
        {(hovered || isSelected) && (
          <Html position={[0, 0.22, 0]} center>
            <div className="px-2 py-0.5 rounded-md bg-white/95 backdrop-blur-md border border-[#D8E1EB] text-[10px] font-mono text-[#172B43] font-semibold whitespace-nowrap shadow-md pointer-events-none">
              {name} · {lon}°E <span className="text-[#E5AD43]">SIM</span>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

const CameraController: React.FC<{
  focusMode: CameraFocusMode;
  selectedPlant?: SolarPlant | null;
  resetTrigger: number;
}> = ({ focusMode, selectedPlant, resetTrigger }) => {
  const { camera } = useThree();

  useEffect(() => {
    // Generous Space View distance so the entire Earth + all 3 GEO orbits are centered and uncropped
    let targetPos = latLonToVector3(16, 74, 8.2);
    if (focusMode === "india") {
      targetPos = latLonToVector3(21.5, 78.5, 4.9);
    } else if (focusMode === "plant" && selectedPlant) {
      targetPos = latLonToVector3(selectedPlant.latitude, selectedPlant.longitude, 3.5);
    }

    gsap.to(camera.position, {
      x: targetPos.x,
      y: targetPos.y,
      z: targetPos.z,
      duration: 1.35,
      ease: "power3.out",
    });
  }, [focusMode, selectedPlant, resetTrigger, camera]);

  return null;
};

const EarthCore: React.FC<{
  plants: SolarPlant[];
  selectedPlant?: SolarPlant | null;
  focusMode: CameraFocusMode;
  layers: EarthLayerState;
  lowPerformance: boolean;
  autoRotate: boolean;
  selectedSatName: string | null;
  onSelectPlant?: (id: number) => void;
  onSelectSat: (sat: SelectedSatelliteInfo) => void;
}> = ({
  plants,
  selectedPlant,
  focusMode,
  layers,
  lowPerformance,
  autoRotate,
  selectedSatName,
  onSelectPlant,
  onSelectSat,
}) => {
  const earthGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const [hoveredPlantId, setHoveredPlantId] = useState<number | null>(null);

  const [dayTex, normalTex, specTex, cloudTex, nightTex] = useTexture([
    "/textures/earth/earth_day.jpg",
    "/textures/earth/earth_normal.jpg",
    "/textures/earth/earth_specular.jpg",
    "/textures/earth/earth_clouds.png",
    "/textures/earth/earth_night.jpg",
  ]);

  useEffect(() => {
    dayTex.colorSpace = THREE.SRGBColorSpace;
    nightTex.colorSpace = THREE.SRGBColorSpace;
    cloudTex.colorSpace = THREE.SRGBColorSpace;
  }, [dayTex, nightTex, cloudTex]);

  useFrame((_, delta) => {
    if (earthGroupRef.current && autoRotate && focusMode === "space") {
      earthGroupRef.current.rotation.y += delta * 0.03;
    }
    if (cloudsRef.current && layers.clouds) {
      cloudsRef.current.rotation.y += delta * 0.016;
    }
  });

  const segments = lowPerformance ? 40 : 72;

  return (
    <group ref={earthGroupRef}>
      {/* Realistic NASA Blue Marble Earth */}
      <mesh receiveShadow castShadow>
        <sphereGeometry args={[EARTH_RADIUS, segments, segments]} />
        <meshPhongMaterial
          map={dayTex}
          normalMap={lowPerformance ? null : normalTex}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          specularMap={lowPerformance ? null : specTex}
          specular={new THREE.Color("#1769AA")}
          shininess={22}
          emissiveMap={layers.nightLights ? nightTex : null}
          emissive={new THREE.Color(layers.nightLights ? "#E5A936" : "#000000")}
          emissiveIntensity={layers.nightLights ? 0.3 : 0}
        />
      </mesh>

      {/* Transparent Rotating Cloud Sphere */}
      {layers.clouds && (
        <mesh ref={cloudsRef}>
          <sphereGeometry args={[EARTH_RADIUS + 0.025, segments, segments]} />
          <meshStandardMaterial
            map={cloudTex}
            transparent
            opacity={0.75}
            depthWrite={false}
            roughness={0.9}
          />
        </mesh>
      )}

      {/* Atmospheric Scattering Blue Rim Glow */}
      {layers.atmosphere && (
        <mesh>
          <sphereGeometry args={[EARTH_RADIUS + 0.11, segments, segments]} />
          <shaderMaterial
            vertexShader={ATMOSPHERE_VERTEX}
            fragmentShader={ATMOSPHERE_FRAGMENT}
            blending={THREE.AdditiveBlending}
            side={THREE.BackSide}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Geostationary INSAT Satellites (Hover or Click to show compact label) */}
      {layers.satellites && (
        <>
          <InsatSatellite
            name="INSAT-3DR"
            lon={74}
            orbitRadius={3.45}
            showCone={layers.coverageCones}
            phaseOffset={0}
            isSelected={selectedSatName === "INSAT-3DR"}
            onSelect={() => onSelectSat({ name: "INSAT-3DR", lon: 74, altitudeKm: 35786, status: "SIMULATED" })}
          />
          <InsatSatellite
            name="INSAT-3D"
            lon={82}
            orbitRadius={3.72}
            showCone={layers.coverageCones}
            phaseOffset={2.1}
            isSelected={selectedSatName === "INSAT-3D"}
            onSelect={() => onSelectSat({ name: "INSAT-3D", lon: 82, altitudeKm: 35786, status: "SIMULATED" })}
          />
          <InsatSatellite
            name="INSAT-3DS"
            lon={88}
            orbitRadius={4.0}
            showCone={false}
            phaseOffset={4.2}
            isSelected={selectedSatName === "INSAT-3DS"}
            onSelect={() => onSelectSat({ name: "INSAT-3DS", lon: 88, altitudeKm: 35786, status: "SIMULATED" })}
          />
        </>
      )}

      {/* Solar Plant Markers — fixed CSS pixel size, never oversized */}
      {layers.plants &&
        plants.map((plant) => {
          const pos = latLonToVector3(plant.latitude, plant.longitude, EARTH_RADIUS + 0.025);
          const isSelected = selectedPlant?.id === plant.id;
          const isHovered = hoveredPlantId === plant.id;
          const showLabel = isHovered || (isSelected && focusMode !== "space");

          return (
            <group key={plant.id} position={pos}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlant?.(plant.id);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredPlantId(plant.id);
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                  setHoveredPlantId(null);
                  document.body.style.cursor = "default";
                }}
              >
                <sphereGeometry args={[isSelected ? 0.042 : 0.03, 16, 16]} />
                <meshBasicMaterial color={isSelected ? "#E5A936" : "#16A6B6"} />
              </mesh>

              {isSelected && (
                <mesh>
                  <sphereGeometry args={[0.068, 16, 16]} />
                  <meshBasicMaterial color="#E5A936" transparent opacity={0.28} />
                </mesh>
              )}

              {showLabel && (
                <Html position={[0, 0.1, 0]} center>
                  <button
                    onClick={() => onSelectPlant?.(plant.id)}
                    className="px-2 py-0.5 rounded-md text-[10px] font-mono whitespace-nowrap border shadow-md bg-white/95 backdrop-blur-md text-[#172B43] border-[#D8E1EB] font-semibold"
                  >
                    {plant.name.split("—")[0].trim()} · {plant.installed_capacity_mw} MW
                  </button>
                </Html>
              )}
            </group>
          );
        })}
    </group>
  );
};

export const EarthScene: React.FC<EarthSceneProps> = ({
  plants = [],
  selectedPlant = null,
  focusMode = "space",
  layers = {
    clouds: true,
    atmosphere: true,
    nightLights: true,
    satellites: true,
    coverageCones: true,
    plants: true,
  },
  lowPerformance = false,
  autoRotate = true,
  onSelectPlant,
  onSelectSatellite,
  onFocusModeChange,
  showControlsOverlay = true,
  className = "h-[540px] w-full",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedSat, setSelectedSat] = useState<SelectedSatelliteInfo | null>(null);

  const sunPosition = useMemo(() => latLonToVector3(22, 76, 12), []);
  const initialCam = useMemo(() => latLonToVector3(16, 74, 8.2), []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleSatSelect = (sat: SelectedSatelliteInfo) => {
    setSelectedSat(sat);
    onSelectSatellite?.(sat);
  };

  const fallbackUI = (
    <div className="h-full w-full flex flex-col items-center justify-center bg-[#091829] text-[#F5F8FC] p-6 text-center gap-2">
      <Globe2 className="w-10 h-10 text-[#16A6B6]" />
      <div className="text-sm font-display font-semibold">3D WebGL View Unavailable</div>
      <p className="text-xs text-[#C1CEDB] max-w-sm">
        Your browser or hardware disabled WebGL. Enable hardware acceleration to interact with the 3D Earth globe.
      </p>
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={`relative rounded-2xl overflow-hidden bg-[#061321] border border-[#D8E1EB] shadow-md ${className}`}
    >
      <WebGLErrorBoundary fallback={fallbackUI}>
        <Canvas camera={{ position: [initialCam.x, initialCam.y, initialCam.z], fov: 38 }} dpr={lowPerformance ? 1 : [1, 2]}>
          <color attach="background" args={["#061321"]} />
          <ambientLight intensity={0.48} color="#d6e6f7" />
          <directionalLight position={sunPosition} intensity={2.5} color="#fff9ed" />
          <pointLight position={[-10, -4, -8]} intensity={0.28} color="#1769AA" />

          {!lowPerformance && <Stars radius={90} depth={45} count={1800} factor={2.5} fade speed={0.25} />}

          <Suspense fallback={null}>
            <EarthCore
              plants={plants}
              selectedPlant={selectedPlant}
              focusMode={focusMode}
              layers={layers}
              lowPerformance={lowPerformance}
              autoRotate={autoRotate}
              selectedSatName={selectedSat?.name || null}
              onSelectPlant={onSelectPlant}
              onSelectSat={handleSatSelect}
            />
          </Suspense>

          <CameraController focusMode={focusMode} selectedPlant={selectedPlant} resetTrigger={resetTrigger} />
          <OrbitControls
            target={[0, 0, 0]}
            enablePan={false}
            enableDamping
            dampingFactor={0.06}
            minDistance={2.85}
            maxDistance={11.5}
            rotateSpeed={0.55}
          />
        </Canvas>
      </WebGLErrorBoundary>

      {showControlsOverlay && (
        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
          {onFocusModeChange && (
            <div className="flex items-center bg-white/88 backdrop-blur-md border border-white/85 rounded-xl p-0.5 text-[10px] font-mono shadow-sm">
              {(["space", "india", "plant"] as CameraFocusMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onFocusModeChange(m)}
                  className={`px-2.5 py-1 rounded-lg uppercase transition ${
                    focusMode === m ? "bg-[#2878C7] text-white font-semibold" : "text-[#536579] hover:text-[#172B43]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={() => setResetTrigger((n) => n + 1)}
            title="Reset Camera"
            className="p-2 rounded-xl bg-white/88 backdrop-blur-md border border-white/85 text-[#536579] hover:text-[#2878C7] shadow-sm transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
            className="p-2 rounded-xl bg-white/88 backdrop-blur-md border border-white/85 text-[#536579] hover:text-[#2878C7] shadow-sm transition"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Compact Selected Satellite Card (non-overlapping corner card) */}
      {selectedSat && (
        <div className="absolute top-3 left-3 max-w-[230px] px-3 py-2 rounded-xl bg-white/92 backdrop-blur-md border border-white/85 text-[11px] shadow-md z-10">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-semibold text-[#2878C7] flex items-center gap-1">
              <Satellite className="w-3 h-3 text-[#20A69A]" /> {selectedSat.name}
            </span>
            <button onClick={() => setSelectedSat(null)} className="text-[#536579] hover:text-[#172B43]">
              ✕
            </button>
          </div>
          <div className="mt-1 font-mono text-[10px] text-[#536579]">
            GEO {selectedSat.lon}°E · {selectedSat.altitudeKm.toLocaleString()} km ·{" "}
            <span className="text-[#9E6E12] font-semibold">{selectedSat.status}</span>
          </div>
        </div>
      )}

      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-white/88 backdrop-blur-md border border-white/85 text-[10px] font-mono text-[#172B43] shadow-sm pointer-events-none">
        NASA Blue Marble 3D · INSAT GEO Educational Simulation (Hover/Click Satellites)
      </div>
    </div>
  );
};
