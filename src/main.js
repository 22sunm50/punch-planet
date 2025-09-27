import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { MarchingCubes } from "three/examples/jsm/Addons.js";
import { createNoise3D } from "simplex-noise";
import { GUI } from "dat.gui";
import CustomShaderMaterial from "three-custom-shader-material/vanilla";

// ============================
//  SCENE & CAMERA SETUP
// ============================
const scene = new THREE.Scene();

const rgbeLoader = new RGBELoader();
rgbeLoader.load("warm_restaurant_night_4k.hdr", (texture) => {
  texture.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = texture;
  scene.background = null;
});

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 0, 15);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById("app").appendChild(renderer.domElement);
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
const orbitControls = new OrbitControls(camera, renderer.domElement);

// ============================
//  SETTINGS
// ============================
const settings = {
  planetScale: 10,
  noiseScale: 2,
  noiseAmplitude: 20,
  sphereRadius: 0.5,
  cratersEnabled: true,
  craterCount: 10,
  craterMinRadius: 1,
  craterMaxRadius: 1,
  craterMaxDepth: 30,
  thresholdLow: 0.3,
  thresholdHigh: 0.6,
  colorLow: "#228B22",
  colorMid: "#deb887",
  colorHigh: "#aaaaaa",
  regenerate: () => {
    planet.reset();
    generateNoisySphereField(
      planet,
      center,
      settings.sphereRadius,
      settings.noiseScale,
      settings.noiseAmplitude,
      {
        enabled: settings.cratersEnabled,
        count: settings.craterCount,
        minRadius: settings.craterMinRadius,
        maxRadius: settings.craterMaxRadius,
        maxDepth: settings.craterMaxDepth,
      }
    );
    planet.update();
  },
};

const grassSettings = {
  bladeCount: 2000,
  bladeWidth: 0.2,
  bladeHeight: 0.3,
  bladeHeightVariation: 0.5,
  grassColor: "#7eb566",
  waveSpeed: 1,
  regenerateGrass: () => {
    if (grassMesh) planetGroup.remove(grassMesh);
    grassGeometry = generateGrassOnPlanet(
      grassSettings.bladeCount,
      grassSettings.bladeWidth,
      grassSettings.bladeHeight,
      grassSettings.bladeHeightVariation
    );
    grassMesh = new THREE.Mesh(grassGeometry, grassMaterial);

    planetGroup.add(grassMesh);
  },
};
// ============================
//  LIGHTING
// ============================
const ambientLight = new THREE.AmbientLight(0xffffff, 0.1);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 1);
keyLight.position.set(5, 10, 7.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.width = 2048;
keyLight.shadow.mapSize.height = 2048;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 50;
keyLight.shadow.bias = -0.0005;

scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
fillLight.position.set(-5, 5, 5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 0.3);
rimLight.position.set(-10, 10, -10);
scene.add(rimLight);

// ============================
//  APPLE SETUP
// ============================
const apples = [];
let fallingApples = [];

function createApple(position, planetRadius) {
  const appleLoader = new GLTFLoader();
  appleLoader.load(
    "apple.glb",
    (gltf) => {
      const apple = gltf.scene;
      apple.scale.set(0.5, 0.5, 0.5);
      const normal = position.clone().normalize();
      apple.position.copy(normal.multiplyScalar(planetRadius + 3));
      console.log("Apple spawned at:", apple.position);
      apple.visible = true;
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        normal
      );
      apple.quaternion.copy(quaternion);

      const hitbox = new THREE.Mesh(
        new THREE.SphereGeometry(1.5, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitbox.position.set(0, 0, 0);
      hitbox.userData.clickable = true;
      apple.add(hitbox);

      apple.traverse((child) => {
        if (child.isMesh) {
          child.userData.clickable = true;
        }
      });
      apples.push(apple);

      planetViz.add(apple);
    },
    undefined,
    (error) => console.error("Error loading apple:", error)
  );
}

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
document.addEventListener("click", (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(scene.children, true);
  if (intersects.length > 0) {
    let clickedApple = intersects.find((obj) => obj.object.userData.clickable);
    if (clickedApple) {
      let appleObject = clickedApple.object;
      while (appleObject.parent && appleObject.parent !== planetViz) {
        appleObject = appleObject.parent;
      }
      const isAlreadyFalling = fallingApples.some(
        (entry) => entry.apple === appleObject
      );
      if (!isAlreadyFalling) {
        console.log("Apple clicked!", appleObject.position);
        fallingApples.push({ apple: appleObject, progress: 0 });
      }
    }
  }
});

function updateFallingApples() {
  for (let i = fallingApples.length - 1; i >= 0; i--) {
    const entry = fallingApples[i];
    const apple = entry.apple;
    if (!entry.velocity) entry.velocity = new THREE.Vector3();
    if (!entry.bounceFactor) entry.bounceFactor = 0.8;
    const gravityDirection = apple.position.clone().negate().normalize();
    const gravityStrength = 0.01;
    entry.velocity.add(gravityDirection.multiplyScalar(gravityStrength));
    apple.position.add(entry.velocity);
    if (apple.position.length() <= 4.9) {
      entry.velocity.multiplyScalar(-entry.bounceFactor);
      entry.bounceFactor *= 0.8;
      apple.position.setLength(4.9);
      if (entry.velocity.length() < 0.01) {
        console.log("Apple settled on surface");
        fallingApples.splice(i, 1);
      }
    }
  }
}

// ============================
//  DRAG AND DROP APPLE
// ============================
let draggedApple = null;
let dragOffset = new THREE.Vector3();
let isDragging = false;

document.addEventListener("mousedown", (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(scene.children, true);

  if (intersects.length > 0) {
    let clickedApple = intersects.find((obj) => obj.object.userData.clickable);

    if (clickedApple) {
      let appleObject = clickedApple.object;

      while (appleObject.parent && appleObject.parent !== planetViz) {
        appleObject = appleObject.parent;
      }

      // check if this apple is **not currently falling**
      const isAlreadyFalling = fallingApples.some(
        (entry) => entry.apple === appleObject
      );
      if (!isAlreadyFalling) {
        console.log("Apple picked up!", appleObject.position);

        draggedApple = appleObject;
        isDragging = true;

        // offset b/w apple and camera-mouse ray intersection
        const applePosition = appleObject.position.clone();
        const intersectionPoint = intersects[0].point; // exact point of click
        dragOffset.copy(applePosition).sub(intersectionPoint);
      }
    }
  }
});

const dragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
const planeNormal = new THREE.Vector3();

document.addEventListener("mousedown", (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(scene.children, true);

  if (intersects.length > 0) {
    let clickedApple = intersects.find((obj) => obj.object.userData.clickable);
    if (clickedApple) {
      let appleObject = clickedApple.object;

      // find the top-level apple object
      while (appleObject.parent && appleObject.parent !== planetViz) {
        appleObject = appleObject.parent;
      }

      const isAlreadyFalling = fallingApples.some(
        (entry) => entry.apple === appleObject
      );
      if (!isAlreadyFalling) {
        console.log("Apple picked up!", appleObject.position);

        orbitControls.enabled = false; // don't move camera while dragging

        draggedApple = appleObject; // store dragged apple
        isDragging = true;

        // set up the plane at the apple's location
        camera.getWorldDirection(planeNormal);
        dragPlane.setFromNormalAndCoplanarPoint(
          planeNormal,
          draggedApple.position
        );

        // offset from the intersection point
        if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
          dragOffset.copy(draggedApple.position).sub(dragPoint);
        }
      }
    }
  }
});

document.addEventListener("mousemove", (event) => {
  if (isDragging && draggedApple) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // plane facing the camera at the apple's current position
    camera.getWorldDirection(planeNormal);
    dragPlane.setFromNormalAndCoplanarPoint(planeNormal, draggedApple.position);

    // raycast to get the intersection point with the plane
    raycaster.setFromCamera(mouse, camera);
    if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
      let newPosition = dragPoint.add(dragOffset);

      let distanceFromCenter = newPosition.length();
      const minRadius = 5;
      const maxRadius = 10;
      if (distanceFromCenter < minRadius) {
        newPosition.setLength(minRadius);
      } else if (distanceFromCenter > maxRadius) {
        newPosition.setLength(maxRadius);
      }

      draggedApple.position.lerp(newPosition, 0.2); // apply the constrained position
    }
  }
});

document.addEventListener("mouseup", () => {
  if (isDragging && draggedApple) {
    console.log("Apple dropped!", draggedApple.position);

    fallingApples.push({ apple: draggedApple, velocity: new THREE.Vector3() }); // add apple back to fallingApples list
    orbitControls.enabled = true; // re-enable OrbitControls after dragging

    // reset dragging state
    draggedApple = null;
    isDragging = false;
  }
});

// ============================
//  PLANET VISUALIZER
// ============================
const planetViz = new THREE.Group();
scene.add(planetViz);

const loader = new GLTFLoader();
loader.load(
  "planet.glb",
  (gltf) => {
    const planet = gltf.scene;
    planetViz.add(planet);
  },
  undefined,
  (error) => {
    console.error("Error loading GLB file:", error);
  }
);
planetViz.position.set(0, 0, 0);

const treeLoader = new GLTFLoader();
treeLoader.load(
  "tree1.glb",
  (gltf) => {
    const tree = gltf.scene;
    const planetRadius = 4;

    const azimuth = THREE.MathUtils.degToRad(110);
    const elevation = THREE.MathUtils.degToRad(-60);

    const phi = Math.PI / 2 - elevation;

    const spherical = new THREE.Spherical(planetRadius, phi, azimuth);

    const pos = new THREE.Vector3().setFromSpherical(spherical);
    tree.position.copy(pos);

    const normal = pos.clone().normalize();
    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      normal
    );
    tree.quaternion.copy(quaternion);

    tree.scale.set(0.5, 0.5, 0.5);

    planetViz.add(tree);

    const applePosition = pos.clone().add(new THREE.Vector3(3, -2, 0)); // 🍎 🍏 (hardcoded) offset from the position of the tree
    createApple(applePosition, planetRadius);
  },
  undefined,
  (error) => {
    console.error("Error loading tree.glb:", error);
  }
);
const moonOrbit = new THREE.Group();
planetViz.add(moonOrbit);

const orbitGroup = new THREE.Group();
scene.add(orbitGroup);

planetViz.position.set(15, 0, 0);
planetViz.scale.set(0.5, 0.5, 0.5);
orbitGroup.add(planetViz);

const moonGeometry = new THREE.SphereGeometry(0.5, 4, 4);
const moonMaterial = new THREE.MeshStandardMaterial({ color: 0xe4e4e4 });
const moon = new THREE.Mesh(moonGeometry, moonMaterial);
moon.castShadow = true;
moon.receiveShadow = true;
moon.position.set(6, 0, 0);
moonOrbit.add(moon);

const ROTATION_SPEED = { x: 0.0005, y: 0.001 };
const AUDIO_SCALE_MULTIPLIER = 0.5;
const MOON_ORBIT_SPEED = 0.001;

const customMaterial = new CustomShaderMaterial({
  baseMaterial: THREE.MeshToonMaterial,
  uniforms: {
    thresholdLow: { value: settings.thresholdLow },
    thresholdHigh: { value: settings.thresholdHigh },
    colorLow: { value: new THREE.Color(settings.colorLow) },
    colorMid: { value: new THREE.Color(settings.colorMid) },
    colorHigh: { value: new THREE.Color(settings.colorHigh) },
    hatchSpacing: { value: 10.0 },
    hatchIntensity: { value: 0.1 },
    uDirLightPos: { type: "v3", value: fillLight.position },
    uDirLightColor: { type: "c", value: new THREE.Color(0xeeeeee) },
    uAmbientLightColor: { type: "c", value: new THREE.Color(0x050505) },
    uBaseColor: { type: "c", value: new THREE.Color(0xffffff) },
    uLineColor1: { type: "c", value: new THREE.Color(0x000000) },
    uLineColor2: { type: "c", value: new THREE.Color(0x000000) },
    uLineColor3: { type: "c", value: new THREE.Color(0x000000) },
    uLineColor4: { type: "c", value: new THREE.Color(0x000000) },
  },
  vertexShader: `
    varying float vSteepnessV;
    void main() {
      vec3 worldPos = (modelMatrix * vec4(position, 1.0)).xyz;
      vec3 worldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
      vec3 radial = normalize(worldPos);
      vSteepnessV = 1.0 - dot(worldNormal, radial);
      vNormal = normalize(normalMatrix * normal);
    }
  `,
  fragmentShader: `
    varying float vSteepnessV;
    uniform float thresholdLow;
    uniform float thresholdHigh;
    uniform vec3 colorLow;
    uniform vec3 colorMid;
    uniform vec3 colorHigh;
    uniform float hatchSpacing;
    uniform float hatchIntensity;
    uniform vec3 uDirLightPos;
    uniform vec3 uDirLightColor;
    uniform vec3 uAmbientLightColor;
    uniform vec3 uBaseColor;
    uniform vec3 uLineColor1;
    uniform vec3 uLineColor2;
    uniform vec3 uLineColor3;
    uniform vec3 uLineColor4;
    vec3 adjustSaturation(vec3 color, float saturation) {
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      vec3 gray = vec3(luma);
      return mix(gray, color, saturation);
    }
    void main() {
      float directionalLightWeighting = max(dot(normalize(vNormal), uDirLightPos), 0.0);
      vec3 lightWeighting = uAmbientLightColor + uDirLightColor * directionalLightWeighting;
      vec3 finalColor;
      if(vSteepnessV < thresholdLow) {
        finalColor = colorLow;
      } else if(vSteepnessV < thresholdHigh) {
        finalColor = colorMid;
      } else {
        finalColor = colorHigh;
      }
      vec3 fullColor = finalColor;
      finalColor = mix(uBaseColor, finalColor, 0.5);
      if(length(lightWeighting) < 1.00) {
        if(mod(gl_FragCoord.x + gl_FragCoord.y, hatchSpacing) == 0.0) {
          finalColor = uLineColor1;
        }
      }
      if(length(lightWeighting) < 0.75) {
        if(mod(gl_FragCoord.x - gl_FragCoord.y, hatchSpacing) == 0.0) {
          finalColor = uLineColor2;
        }
      }
      if(length(lightWeighting) < 0.50) {
        if(mod(gl_FragCoord.x + gl_FragCoord.y - (hatchSpacing * 0.5), hatchSpacing) == 0.0) {
          finalColor = uLineColor3;
        }
      }
      if(length(lightWeighting) < 0.3465) {
        if(mod(gl_FragCoord.x - gl_FragCoord.y - (hatchSpacing * 0.5), hatchSpacing) == 0.0) {
          finalColor = uLineColor4;
        }
      }
      vec2 hatchCoord1 = gl_FragCoord.xy / hatchSpacing;
      vec2 hatchCoord2 = (gl_FragCoord.xy + vec2(0.0, hatchSpacing * 0.5)) / hatchSpacing;
      float line1 = abs(fract(hatchCoord1.x + hatchCoord1.y) - 0.5);
      float line2 = abs(fract(hatchCoord2.x - hatchCoord2.y) - 0.5);
      float hatchPattern = step(0.4, line1) * step(0.4, line2);
      finalColor = mix(finalColor, finalColor * 0.9, hatchPattern * hatchIntensity);
      finalColor = mix(fullColor, finalColor, 0.3);
      finalColor = adjustSaturation(finalColor, 1.6);
      csm_DiffuseColor = vec4(finalColor, 1.0);
    }
  `,
});

function createMoonMaterial() {
  const randomLow = new THREE.Color(
    Math.random(),
    Math.random(),
    Math.random()
  );
  const randomMid = new THREE.Color(
    Math.random(),
    Math.random(),
    Math.random()
  );
  const randomHigh = new THREE.Color(
    Math.random(),
    Math.random(),
    Math.random()
  );
  return new CustomShaderMaterial({
    baseMaterial: THREE.MeshToonMaterial,
    uniforms: {
      thresholdLow: { value: settings.thresholdLow },
      thresholdHigh: { value: settings.thresholdHigh },
      colorLow: { value: randomLow },
      colorMid: { value: randomMid },
      colorHigh: { value: randomHigh },
      hatchSpacing: { value: 10.0 },
      hatchIntensity: { value: 0.1 },
      uDirLightPos: { type: "v3", value: fillLight.position },
      uDirLightColor: { type: "c", value: new THREE.Color(0xeeeeee) },
      uAmbientLightColor: { type: "c", value: new THREE.Color(0x050505) },
      uBaseColor: { type: "c", value: new THREE.Color(0xffffff) },
      uLineColor1: { type: "c", value: new THREE.Color(0x000000) },
      uLineColor2: { type: "c", value: new THREE.Color(0x000000) },
      uLineColor3: { type: "c", value: new THREE.Color(0x000000) },
      uLineColor4: { type: "c", value: new THREE.Color(0x000000) },
    },
    vertexShader: customMaterial.vertexShader,
    fragmentShader: customMaterial.fragmentShader,
  });
}

const moons = [];
function generateMoons(count) {
  for (let i = 0; i < moons.length; i++) {
    orbitGroup.remove(moons[i].mesh);
  }
  moons.length = 0;

  for (let i = 0; i < count; i++) {
    const res = THREE.MathUtils.randInt(20, 30);
    const moonMaterial = createMoonMaterial();

    const moonMC = new MarchingCubes(res, moonMaterial);
    moonMC.reset();

    const moonSphereRadius = THREE.MathUtils.randFloat(0.2, 0.6);
    const noiseScale = THREE.MathUtils.randFloat(1, 10);
    const noiseAmplitude = THREE.MathUtils.randFloat(5, 50);
    const craterSettings = {
      enabled: Math.random() > 0.5,
      count: THREE.MathUtils.randInt(1, 5),
      minRadius: THREE.MathUtils.randFloat(0.1, 0.5),
      maxRadius: THREE.MathUtils.randFloat(0.5, 1.0),
      maxDepth: THREE.MathUtils.randFloat(1, 5),
    };

    generateNoisySphereField(
      moonMC,
      new THREE.Vector3(0, 0, 0),
      moonSphereRadius,
      noiseScale,
      noiseAmplitude,
      craterSettings
    );
    moonMC.update();
    moonMC.scale.set(1, 1, 1);

    const orbitRadius = THREE.MathUtils.randFloat(10, 18);
    const orbitSpeed = THREE.MathUtils.randFloat(0.0005, 0.005);
    const angle = Math.random() * Math.PI * 2;

    const orbitAxis = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5
    ).normalize();

    const initialOffset = new THREE.Vector3(
      orbitRadius * Math.cos(angle),
      0,
      orbitRadius * Math.sin(angle)
    );

    const randomTilt = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(
        Math.random(),
        Math.random(),
        Math.random()
      ).normalize(),
      THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(0, 90))
    );
    initialOffset.applyQuaternion(randomTilt);

    moonMC.userData.initialOffset = initialOffset.clone();
    moonMC.userData.orbitAxis = orbitAxis.clone();
    moonMC.userData.orbitSpeed = orbitSpeed;
    const verticalOsc = THREE.MathUtils.randFloat(-0.5, 0.5);
    moonMC.userData.verticalOsc = verticalOsc;

    moonMC.position.copy(initialOffset);
    orbitGroup.add(moonMC);
    const primaryMoon = {
      mesh: moonMC,
      orbitRadius,
      angle,
      orbitAxis,
      orbitSpeed,
      verticalOsc,
      initialOffset: initialOffset.clone(),
    };
    moons.push(primaryMoon);

    const subCount = THREE.MathUtils.randInt(1, 3);
    generateSubMoons(moonMC, subCount);
  }
}

function generateSubMoons(parentMoon, count) {
  if (parentMoon.subMoons) {
    for (let sub of parentMoon.subMoons) {
      parentMoon.remove(sub.mesh);
    }
  }
  parentMoon.subMoons = [];

  for (let i = 0; i < count; i++) {
    const res = THREE.MathUtils.randInt(10, 20);
    const subMoonMaterial = createMoonMaterial();

    const subMoonMC = new MarchingCubes(res, subMoonMaterial);
    subMoonMC.reset();

    const subMoonSphereRadius = THREE.MathUtils.randFloat(0.05, 0.2);
    const noiseScale = THREE.MathUtils.randFloat(1, 5);
    const noiseAmplitude = THREE.MathUtils.randFloat(1, 20);
    const craterSettings = {
      enabled: Math.random() > 0.5,
      count: THREE.MathUtils.randInt(0, 2),
      minRadius: THREE.MathUtils.randFloat(0.05, 0.2),
      maxRadius: THREE.MathUtils.randFloat(0.2, 0.5),
      maxDepth: THREE.MathUtils.randFloat(0.5, 2),
    };

    generateNoisySphereField(
      subMoonMC,
      new THREE.Vector3(0, 0, 0),
      subMoonSphereRadius,
      noiseScale,
      noiseAmplitude,
      craterSettings
    );
    subMoonMC.update();
    subMoonMC.scale.set(1, 1, 1);

    const orbitRadius = THREE.MathUtils.randFloat(1, 3);
    const orbitSpeed = THREE.MathUtils.randFloat(0.001, 0.01);
    const angle = Math.random() * Math.PI * 2;

    const orbitAxis = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5
    ).normalize();
    const initialOffset = new THREE.Vector3(
      orbitRadius * Math.cos(angle),
      0,
      orbitRadius * Math.sin(angle)
    );
    const randomTilt = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(
        Math.random(),
        Math.random(),
        Math.random()
      ).normalize(),
      THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(0, 45))
    );
    initialOffset.applyQuaternion(randomTilt);

    subMoonMC.userData.initialOffset = initialOffset.clone();
    subMoonMC.userData.orbitAxis = orbitAxis.clone();
    subMoonMC.userData.orbitSpeed = orbitSpeed;
    const verticalOsc = THREE.MathUtils.randFloat(-0.2, 0.2);
    subMoonMC.userData.verticalOsc = verticalOsc;

    subMoonMC.position.copy(initialOffset);
    parentMoon.add(subMoonMC);
    parentMoon.subMoons.push({
      mesh: subMoonMC,
      orbitRadius,
      angle,
      orbitAxis,
      orbitSpeed,
      verticalOsc,
      initialOffset: initialOffset.clone(),
    });
  }
}
generateMoons(5);

const resolution = 40;

const planet = new MarchingCubes(resolution, customMaterial);
planet.position.set(0, 0, 0);
planet.reset();

const center = new THREE.Vector3(0, 0, 0);
planet.size = resolution;
planet.halfsize = resolution / 2;
planet.receiveShadow = true;
planet.castShadow = true;

function randomPointOnSphere() {
  const u = Math.random();
  const v = Math.random();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);
  return new THREE.Vector3(
    Math.sin(phi) * Math.cos(theta),
    Math.sin(phi) * Math.sin(theta),
    Math.cos(phi)
  );
}

function craterDepression(distance, craterRadius, craterDepth) {
  if (distance > craterRadius) return 0;
  let t = 1 - distance / craterRadius;
  let depression = craterDepth * Math.pow(t, 3);
  const rimWidth = 0.2 * craterRadius;
  if (distance > craterRadius - rimWidth) {
    const rimT = (distance - (craterRadius - rimWidth)) / rimWidth;
    depression -= 0.5 * craterDepth * (1 - rimT);
  }
  return depression;
}

function generateCraters(count, minRadius, maxRadius, maxDepth) {
  const craters = [];
  for (let i = 0; i < count; i++) {
    const dir = randomPointOnSphere();
    const craterRadius = THREE.MathUtils.lerp(
      minRadius,
      maxRadius,
      Math.random()
    );
    const craterDepth = THREE.MathUtils.lerp(0, maxDepth, Math.random());
    craters.push({
      center: dir.clone(),
      radius: craterRadius,
      depth: craterDepth,
    });
  }
  return craters;
}

function generateNoisySphereField(
  cubes,
  center,
  radius,
  noiseScale,
  noiseAmplitude,
  craterSettings
) {
  const size = cubes.size;
  const field = cubes.field;
  const noise3D = createNoise3D();
  let craters = [];
  if (craterSettings.enabled) {
    craters = generateCraters(
      craterSettings.count,
      craterSettings.minRadius,
      craterSettings.maxRadius,
      craterSettings.maxDepth
    );
  }
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = x + y * size + z * size * size;
        const nx = (x - cubes.halfsize) / cubes.halfsize;
        const ny = (y - cubes.halfsize) / cubes.halfsize;
        const nz = (z - cubes.halfsize) / cubes.halfsize;
        const d = Math.sqrt(
          (nx - center.x) ** 2 + (ny - center.y) ** 2 + (nz - center.z) ** 2
        );
        const scalingFactor = 100;
        let value = 80 + (radius - d) * scalingFactor;
        value +=
          noiseAmplitude *
          noise3D(nx * noiseScale, ny * noiseScale, nz * noiseScale);
        if (craterSettings.enabled) {
          craters.forEach((crater) => {
            const craterDist = Math.sqrt(
              (nx - crater.center.x) ** 2 +
                (ny - crater.center.y) ** 2 +
                (nz - crater.center.z) ** 2
            );
            value -= craterDepression(craterDist, crater.radius, crater.depth);
          });
        }
        field[index] = value;
      }
    }
  }

  const heightMap = [];
  const isovalue = 80;
  for (let y = 0; y < size; y++) {
    heightMap[y] = [];
    for (let x = 0; x < size; x++) {
      let foundZ = size - 1;
      for (let z = 0; z < size; z++) {
        const index = x + y * size + z * size * size;
        if (field[index] < isovalue) {
          foundZ = z;
          break;
        }
      }
      heightMap[y][x] = foundZ / (size - 1);
    }
  }
  cubes.heightMap = heightMap;
}

function buildHeightMapFromField(isovalue = 80) {
  const size = planet.size;
  const heightMap = [];
  for (let y = 0; y < size; y++) {
    heightMap[y] = [];
    for (let x = 0; x < size; x++) {
      let zSurface = 0;
      for (let z = 0; z < size; z++) {
        const idx = x + y * size + z * size * size;
        if (planet.field[idx] < isovalue) {
          zSurface = z;
          break;
        }
      }
      heightMap[y][x] = zSurface / (size - 1);
    }
  }
  return heightMap;
}

generateNoisySphereField(
  planet,
  center,
  settings.sphereRadius,
  settings.noiseScale,
  settings.noiseAmplitude,
  {
    enabled: settings.cratersEnabled,
    count: settings.craterCount,
    minRadius: settings.craterMinRadius,
    maxRadius: settings.craterMaxRadius,
    maxDepth: settings.craterMaxDepth,
  }
);
planet.update();
planet.scale.set(
  settings.planetScale,
  settings.planetScale,
  settings.planetScale
);
scene.add(planet);

orbitGroup.position.copy(planet.position);

// ============================
//  GUI SETUP
// ============================
const gui = new GUI();

// make gui on the left side
gui.domElement.style.setProperty("left", "0");
gui.domElement.style.setProperty("right", "auto");
gui.domElement.style.setProperty("position", "absolute");

gui.add(settings, "planetScale", 0, 1000, 0.1).onChange(() => {
  planet.scale.set(
    settings.planetScale,
    settings.planetScale,
    settings.planetScale
  );
});
gui.add(settings, "noiseScale", 0, 10, 0.1).onChange(settings.regenerate);
gui.add(settings, "noiseAmplitude", 0, 100, 0.1).onChange(settings.regenerate);
gui.add(settings, "sphereRadius", 0, 1, 0.01).onChange(settings.regenerate);
gui.add(settings, "cratersEnabled").onChange(settings.regenerate);
gui.add(settings, "craterCount", 0, 50, 1).onChange(settings.regenerate);
gui.add(settings, "craterMinRadius", 0, 5, 0.01).onChange(settings.regenerate);
gui.add(settings, "craterMaxRadius", 0, 5, 0.01).onChange(settings.regenerate);
gui.add(settings, "craterMaxDepth", 0, 100, 1).onChange(settings.regenerate);
gui
  .add(customMaterial.uniforms.thresholdLow, "value", 0, 1, 0.01)
  .name("Threshold Low");
gui
  .add(customMaterial.uniforms.thresholdHigh, "value", 0, 1, 0.01)
  .name("Threshold High");
gui
  .addColor({ color: settings.colorLow }, "color")
  .name("Low Color")
  .onChange((val) => customMaterial.uniforms.colorLow.value.set(val));
gui
  .addColor({ color: settings.colorMid }, "color")
  .name("Mid Color")
  .onChange((val) => customMaterial.uniforms.colorMid.value.set(val));
gui
  .addColor({ color: settings.colorHigh }, "color")
  .name("High Color")
  .onChange((val) => customMaterial.uniforms.colorHigh.value.set(val));
gui.add(settings, "regenerate");

// ============================
//  AUDIO SETUP & RESPONSIVENESS
// ============================
let audioContext;
let micAnalyser = null;
let micDataArray = null;

function setupMicInput() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    console.error("getUserMedia not supported.");
    return;
  }
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((stream) => {
      const source = audioContext.createMediaStreamSource(stream);
      micAnalyser = audioContext.createAnalyser();
      micAnalyser.fftSize = 2048;
      source.connect(micAnalyser);
      micDataArray = new Uint8Array(micAnalyser.frequencyBinCount);
    })
    .catch((err) => {
      console.error("Error accessing mic:", err);
    });
}

document.body.addEventListener("click", () => {
  if (audioContext) {
    if (audioContext.state === "suspended") {
      audioContext.resume();
    }
  } else {
    setupMicInput();
  }
});

// ============================
//  CAMERA TRANSITION TOGGLE
// ============================
const normalTarget = new THREE.Vector3(0, 0, 0);
const shiftedTarget = new THREE.Vector3(-10, 10, 0);
let currentTarget = normalTarget.clone();
let isShifted = false;
let isTransitioning = false;
let transitionStartTime = null;
const transitionDuration = 2000;

function animateCameraTransition(timestamp, startTarget, endTarget) {
  if (!transitionStartTime) transitionStartTime = timestamp;
  const elapsed = timestamp - transitionStartTime;
  const t = Math.min(elapsed / transitionDuration, 1);
  const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
  const newTarget = new THREE.Vector3().lerpVectors(
    startTarget,
    endTarget,
    ease
  );
  camera.lookAt(newTarget);
  if (t < 1) {
    requestAnimationFrame((ts) =>
      animateCameraTransition(ts, startTarget, endTarget)
    );
  } else {
    currentTarget.copy(endTarget);
    isTransitioning = false;
    transitionStartTime = null;
  }
}

document.querySelector("#CLICKME").addEventListener("click", () => {
  if (!isTransitioning) {
    isTransitioning = true;
    const startTarget = currentTarget.clone();
    const endTarget = isShifted ? normalTarget : shiftedTarget;
    isShifted = !isShifted;
    transitionStartTime = null;
    requestAnimationFrame((timestamp) =>
      animateCameraTransition(timestamp, startTarget, endTarget)
    );
  }
});

// ============================
//  STAR FIELD
// ============================
const START_COUNT = 500;
const starGeometry = new THREE.BufferGeometry();
const starPositions = new Float32Array(START_COUNT * 3);
const starOffsets = new Float32Array(START_COUNT);
for (let i = 0; i < START_COUNT; i++) {
  starPositions[i * 3] = (Math.random() - 0.5) * 100;
  starPositions[i * 3 + 1] = (Math.random() - 0.5) * 100;
  starPositions[i * 3 + 2] = (Math.random() - 0.5) * 100;
  starOffsets[i] = Math.random() * Math.PI * 2;
}
starGeometry.setAttribute(
  "position",
  new THREE.BufferAttribute(starPositions, 3)
);
starGeometry.setAttribute("aOffset", new THREE.BufferAttribute(starOffsets, 1));
const starMaterial = new THREE.ShaderMaterial({
  uniforms: { iTime: { value: 0.0 } },
  vertexShader: `
    attribute float aOffset;
    varying float vOffset;
    void main() {
      vOffset = aOffset;
      gl_PointSize = 2.5;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float iTime;
    varying float vOffset;
    void main() {
      float flicker = 0.5 + 0.5 * sin(iTime + vOffset);
      vec2 center = vec2(0.5);
      float dist = distance(gl_PointCoord, center);
      float mask = smoothstep(1.0, 0.45, dist);
      gl_FragColor = vec4(vec3(1.0), flicker * mask);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
});
const starField = new THREE.Points(starGeometry, starMaterial);
scene.add(starField);

function generateBlade(
  center,
  vArrOffset,
  uv,
  bladeWidth,
  bladeHeight,
  bladeHeightVariation
) {
  const MID_WIDTH = bladeWidth * 0.5;
  const TIP_OFFSET = 0.1;
  const height = bladeHeight + Math.random() * bladeHeightVariation;

  const yaw = Math.random() * Math.PI * 2;
  const yawUnitVec = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
  const tipBend = Math.random() * Math.PI * 2;
  const tipBendUnitVec = new THREE.Vector3(
    Math.sin(tipBend),
    0,
    -Math.cos(tipBend)
  );

  const bl = new THREE.Vector3().addVectors(
    center,
    yawUnitVec.clone().multiplyScalar(bladeWidth / 2)
  );
  const br = new THREE.Vector3().addVectors(
    center,
    yawUnitVec.clone().multiplyScalar(-bladeWidth / 2)
  );
  const tl = new THREE.Vector3().addVectors(
    center,
    yawUnitVec.clone().multiplyScalar(MID_WIDTH / 2)
  );
  const tr = new THREE.Vector3().addVectors(
    center,
    yawUnitVec.clone().multiplyScalar(-MID_WIDTH / 2)
  );
  const tc = new THREE.Vector3().addVectors(
    center,
    tipBendUnitVec.clone().multiplyScalar(TIP_OFFSET)
  );

  // Raise the top vertices
  tl.y += height / 2;
  tr.y += height / 2;
  tc.y += height;

  // Vertex Colors (can be modified if desired)
  const black = [0, 0, 0];
  const gray = [0.5, 0.5, 0.5];
  const white = [1.0, 1.0, 1.0];

  const verts = [
    { pos: bl.toArray(), uv: uv, color: black },
    { pos: br.toArray(), uv: uv, color: black },
    { pos: tr.toArray(), uv: uv, color: gray },
    { pos: tl.toArray(), uv: uv, color: gray },
    { pos: tc.toArray(), uv: uv, color: white },
  ];

  const indices = [
    vArrOffset,
    vArrOffset + 1,
    vArrOffset + 2,
    vArrOffset + 2,
    vArrOffset + 4,
    vArrOffset + 3,
    vArrOffset + 3,
    vArrOffset,
    vArrOffset + 2,
  ];

  return { verts, indices };
}

function generateGrassOnPlanet(
  numBlades,
  bladeWidth,
  bladeHeight,
  bladeHeightVariation
) {
  planet.updateMatrixWorld(true);
  const positions = [];
  const uvs = [];
  const indices = [];
  const colors = [];
  let vertexCount = 0;
  const raycaster = new THREE.Raycaster();

  const threshold = customMaterial.uniforms.thresholdLow.value;

  for (let i = 0; i < numBlades; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const direction = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi)
    );

    const rayOrigin = direction
      .clone()
      .multiplyScalar(settings.planetScale * 1.1);

    const rayDirection = direction.clone().negate().normalize();

    raycaster.set(rayOrigin, rayDirection);
    const intersects = raycaster.intersectObject(planet);
    if (intersects.length > 0) {
      const hit = intersects[0];

      const normalMatrix = new THREE.Matrix3().getNormalMatrix(
        hit.object.matrixWorld
      );
      const hitNormal = hit.face.normal
        .clone()
        .applyMatrix3(normalMatrix)
        .normalize();

      const radial = hit.point.clone().normalize();
      const steepness = 1 - hitNormal.dot(radial);
      if (steepness < threshold) {
        const pos = hit.point;

        const u = theta / (2 * Math.PI);
        const v = phi / Math.PI;
        const uv = [u, v];

        const blade = generateBlade(
          pos,
          vertexCount,
          uv,
          bladeWidth,
          bladeHeight,
          bladeHeightVariation
        );

        const up = new THREE.Vector3(0, 1, 0);
        const quat = new THREE.Quaternion().setFromUnitVectors(up, radial);

        blade.verts.forEach((vert) => {
          const localPos = new THREE.Vector3().fromArray(vert.pos).sub(pos);
          localPos.applyQuaternion(quat);
          const rotatedPos = localPos.add(pos);
          vert.pos = rotatedPos.toArray();
        });

        blade.verts.forEach((vert) => {
          positions.push(...vert.pos);
          uvs.push(...vert.uv);
          colors.push(...vert.color);
        });
        blade.indices.forEach((index) => indices.push(index));
        vertexCount += blade.verts.length;
      }
    }
  }
  console.log("Grass blades generated:", vertexCount / 5);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(positions), 3)
  );
  geom.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geom.setAttribute(
    "color",
    new THREE.BufferAttribute(new Float32Array(colors), 3)
  );
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

let GRASS_BLADE_COUNT = 10000;
let grassGeometry = generateGrassOnPlanet(GRASS_BLADE_COUNT, 0.2, 0.3, 0.5);

let grassMaterial = new CustomShaderMaterial({
  baseMaterial: THREE.MeshToonMaterial,
  uniforms: {
    uTime: { value: 0.0 },
    waveSpeed: { value: 1.0 },
    swayStrength: { value: 0.1 },
    planetRadius: { value: 4.0 },
    grassBladeHeight: { value: 0.3 },
  },
  vertexShader: `
uniform float uTime;
uniform float waveSpeed;
uniform float swayStrength;
uniform float planetRadius;      // e.g., 4.0 if your planet's surface is at radius 4
uniform float grassBladeHeight;  // e.g., 0.3 (the average height of a blade)

void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    
    float currentRadius = length(worldPos.xyz);
    float heightAboveSurface = currentRadius - planetRadius;
    float heightFactor = clamp(heightAboveSurface / grassBladeHeight, 0.0, 1.0);
    
    vec3 radial = normalize(worldPos.xyz);
    
    vec3 worldUp = vec3(0.0, 1.0, 0.0);
    vec3 tangent = normalize(cross(radial, abs(dot(radial, worldUp)) < 0.99 ? worldUp : vec3(1.0, 0.0, 0.0)));
    
    float swayOffsetAmount = sin(uTime * waveSpeed + heightAboveSurface * 10.0)
                             * swayStrength * heightFactor;
    vec3 offset = tangent * swayOffsetAmount;
    
    vec4 displacedWorldPos = vec4(worldPos.xyz + offset, 1.0);
    
    gl_Position = projectionMatrix * viewMatrix * displacedWorldPos;
}
`,
  color: new THREE.Color(grassSettings.grassColor),
  vertexColors: true,
  side: THREE.DoubleSide,
});

let grassMesh = new THREE.Mesh(grassGeometry, grassMaterial);
const planetGroup = new THREE.Group();
planetGroup.add(planet);
planetGroup.add(grassMesh);
scene.add(planetGroup);

const grassFolder = gui.addFolder("Grass");
grassFolder
  .add(grassSettings, "bladeCount", 100, 50000, 1)
  .name("Blade Count")
  .onFinishChange(grassSettings.regenerateGrass);
grassFolder
  .add(grassSettings, "bladeWidth", 0.01, 1, 0.01)
  .name("Blade Width")
  .onFinishChange(grassSettings.regenerateGrass);
grassFolder
  .add(grassSettings, "bladeHeight", 0.1, 2, 0.1)
  .name("Blade Height")
  .onFinishChange(grassSettings.regenerateGrass);
grassFolder
  .add(grassSettings, "bladeHeightVariation", 0, 1, 0.1)
  .name("Height Variation")
  .onFinishChange(grassSettings.regenerateGrass);
grassFolder
  .addColor(grassSettings, "grassColor")
  .name("Grass Color")
  .onFinishChange(grassSettings.regenerateGrass);
grassFolder.add(grassSettings, "waveSpeed", 0, 5, 0.1).name("Wave Speed");
grassFolder.add(grassSettings, "regenerateGrass").name("Regenerate Grass");
grassFolder.open();

grassSettings.regenerateGrass();

// ============================
//  WATER SHADER SETUP
// ============================
const textureLoader = new THREE.TextureLoader();

const causticsTexture = textureLoader.load("caustics.png");
causticsTexture.magFilter = THREE.NearestFilter;
causticsTexture.minFilter = THREE.NearestFilter;
causticsTexture.generateMipmaps = false;
causticsTexture.wrapS = THREE.RepeatWrapping;
causticsTexture.wrapT = THREE.RepeatWrapping;
causticsTexture.repeat.set(10, 10);

const causticsHighlightTexture = textureLoader.load("caustic_highlights.png");
causticsHighlightTexture.magFilter = THREE.NearestFilter;
causticsHighlightTexture.minFilter = THREE.NearestFilter;
causticsHighlightTexture.generateMipmaps = false;
causticsHighlightTexture.wrapS = THREE.RepeatWrapping;
causticsHighlightTexture.wrapT = THREE.RepeatWrapping;

const waterUniforms = {
  uTime: { value: 0.0 },
  uCameraNear: { value: camera.near },
  uCameraFar: { value: camera.far },
  uWaterColorShallow: { value: new THREE.Color(0x1e90ff) },
  uWaterColorDeep: { value: new THREE.Color(0x001e0f) },
  uCausticsMap: { value: causticsTexture },
  uCausticsIntensity: { value: 0.1 },
  uCausticsSpeed: { value: 0.2 },
  uCausticsScale: { value: new THREE.Vector2(2, 2) },
  uCausticsHighlightMap: { value: causticsHighlightTexture },
  uCausticsHighlightIntensity: { value: 0.7 },
  uCausticsHighlightSpeed: { value: 0.2 },
  uCausticsHighlightScale: { value: new THREE.Vector2(2, 2) },
};

const waterShaderMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  vertexShader: `
    varying vec3 vWorldPosition;
    varying vec3 vViewPosition;
    varying vec2 vUv;
    void main() {
      vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      vUv = uv * 2.0;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform vec3 uWaterColorShallow;
    uniform vec3 uWaterColorDeep;
    uniform sampler2D uCausticsMap;
    uniform float uCausticsIntensity;
    uniform float uCausticsSpeed;
    uniform vec2 uCausticsScale;
    
    uniform sampler2D uCausticsHighlightMap;
    uniform float uCausticsHighlightIntensity;
    uniform float uCausticsHighlightSpeed;
    uniform vec2 uCausticsHighlightScale;
    
    varying vec3 vWorldPosition;
    varying vec3 vViewPosition;
    varying vec2 vUv;

    void main() {
      // Compute a simple depth factor based on view-space length.
      float depth = length(vViewPosition);
      float depthFactor = clamp(depth / 50.0, 0.0, 1.0);
      
      // Blend water colors based on depth.
      vec3 waterColor = mix(uWaterColorShallow, uWaterColorDeep, depthFactor);
      
      // Apply a Fresnel effect.
      vec3 viewDir = normalize(vViewPosition);
      float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
      waterColor = mix(waterColor, vec3(1.0), fresnel * 0.2);
      
      // --- Main Caustics Effect ---
      vec2 causticsUV = vUv;
      causticsUV.x += sin(causticsUV.y * 10.0 + uTime * uCausticsSpeed) * 0.02;
      causticsUV.y += cos(causticsUV.x * 10.0 + uTime * uCausticsSpeed) * 0.02;
      causticsUV *= uCausticsScale;
      vec4 causticSample = texture2D(uCausticsMap, causticsUV);
      vec3 causticsColor = causticSample.rgb;
      vec3 combinedColor = mix(waterColor, waterColor + causticsColor, causticSample.a * uCausticsIntensity);
      
      // --- Caustics Highlight Overlay ---
      vec2 highlightUV = vUv;
      highlightUV.x += sin(highlightUV.y * 12.0 + uTime * uCausticsHighlightSpeed) * 0.03;
      highlightUV.y += cos(highlightUV.x * 12.0 + uTime * uCausticsHighlightSpeed) * 0.03;
      highlightUV *= uCausticsHighlightScale;
      vec4 highlightSample = texture2D(uCausticsHighlightMap, highlightUV);
      vec3 finalColor = mix(combinedColor, combinedColor + highlightSample.rgb, highlightSample.a * uCausticsHighlightIntensity);
      
      gl_FragColor = vec4(finalColor, 0.7);
    }
  `,
  transparent: true,
});

const waterGeometry = new THREE.SphereGeometry(
  settings.sphereRadius * 1.05,
  64,
  64
);
const waterMesh = new THREE.Mesh(waterGeometry, waterShaderMaterial);
waterMesh.scale.set(
  settings.planetScale,
  settings.planetScale,
  settings.planetScale
);
waterMesh.position.copy(planet.position);
scene.add(waterMesh);

const waterSettings = {
  waterColorShallow: "#1e90ff",
  waterColorDeep: "#001e0f",
  causticsIntensity: 0.1,
  causticsSpeed: 0.2,
  causticsScaleX: 2,
  causticsScaleY: 2,
  causticsHighlightIntensity: 0.7,
  causticsHighlightSpeed: 0.2,
  causticsHighlightScaleX: 2,
  causticsHighlightScaleY: 2,
  waterOpacity: 0.7,
};

const waterFolder = gui.addFolder("Water Shader");
waterFolder
  .addColor(waterSettings, "waterColorShallow")
  .name("Shallow Color")
  .onChange((val) => {
    waterUniforms.uWaterColorShallow.value.set(val);
  });
waterFolder
  .addColor(waterSettings, "waterColorDeep")
  .name("Deep Color")
  .onChange((val) => {
    waterUniforms.uWaterColorDeep.value.set(val);
  });
waterFolder
  .add(waterSettings, "causticsIntensity", 0, 1, 0.01)
  .name("Caustics Intensity")
  .onChange((val) => {
    waterUniforms.uCausticsIntensity.value = val;
  });
waterFolder
  .add(waterSettings, "causticsSpeed", 0, 1, 0.01)
  .name("Caustics Speed")
  .onChange((val) => {
    waterUniforms.uCausticsSpeed.value = val;
  });
waterFolder
  .add(waterSettings, "causticsScaleX", 1, 20, 0.1)
  .name("Caustics Scale X")
  .onChange((val) => {
    waterUniforms.uCausticsScale.value.x = val;
  });
waterFolder
  .add(waterSettings, "causticsScaleY", 1, 20, 0.1)
  .name("Caustics Scale Y")
  .onChange((val) => {
    waterUniforms.uCausticsScale.value.y = val;
  });
waterFolder
  .add(waterSettings, "causticsHighlightIntensity", 0, 1, 0.01)
  .name("Highlight Intensity")
  .onChange((val) => {
    waterUniforms.uCausticsHighlightIntensity.value = val;
  });
waterFolder
  .add(waterSettings, "causticsHighlightSpeed", 0, 1, 0.01)
  .name("Highlight Speed")
  .onChange((val) => {
    waterUniforms.uCausticsHighlightSpeed.value = val;
  });
waterFolder
  .add(waterSettings, "causticsHighlightScaleX", 1, 20, 0.1)
  .name("Highlight Scale X")
  .onChange((val) => {
    waterUniforms.uCausticsHighlightScale.value.x = val;
  });
waterFolder
  .add(waterSettings, "causticsHighlightScaleY", 1, 20, 0.1)
  .name("Highlight Scale Y")
  .onChange((val) => {
    waterUniforms.uCausticsHighlightScale.value.y = val;
  });
waterFolder
  .add(waterSettings, "waterOpacity", 0, 1, 0.01)
  .name("Water Opacity")
  .onChange((val) => {
    waterShaderMaterial.opacity = val;
  });
waterFolder.open();

const treeModels = [];
function loadTreeModels(callback) {
  const loader = new GLTFLoader();
  let loadedCount = 0;
  const treeURLs = ["tree1.glb", "tree2.glb"];
  treeURLs.forEach((url, i) => {
    loader.load(
      url,
      (gltf) => {
        treeModels[i] = gltf.scene;

        // enable shadows
        treeModels[i].traverse((child) => {
          if (child.isMesh) {
            child.geometry.computeVertexNormals();
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        loadedCount++;
        if (loadedCount === treeURLs.length) {
          callback();
        }
      },
      undefined,
      (error) => console.error("Error loading tree:", error)
    );
  });
}

const treeGroup = new THREE.Group();
planetGroup.add(treeGroup);

function placeTreesOnPlanet(count, minScale, maxScale) {
  planet.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const direction = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi)
    );

    const rayOrigin = direction
      .clone()
      .multiplyScalar(settings.planetScale * 1.1);
    const rayDirection = direction.clone().negate().normalize();
    raycaster.set(rayOrigin, rayDirection);

    const intersects = raycaster.intersectObject(planet);
    if (intersects.length > 0) {
      const hit = intersects[0];
      const position = hit.point.clone();
      const radial = position.clone().normalize();

      if (treeModels.length > 0) {
        const randomIndex = Math.floor(Math.random() * treeModels.length);
        const treeClone = treeModels[randomIndex].clone();

        const scale = THREE.MathUtils.lerp(minScale, maxScale, Math.random());
        treeClone.scale.set(scale, scale, scale);

        treeClone.position.copy(position);
        treeClone.userData.initialPosition = treeClone.position.clone();

        const quaternion = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          radial
        );
        treeClone.quaternion.copy(quaternion);

        treeClone.position.add(radial.clone().multiplyScalar(scale * -0.5));

        treeGroup.add(treeClone);
      }
    }
  }
}

const treeSettings = {
  count: 20,
  minScale: 0.1,
  maxScale: 0.3,
  regenerateTrees: () => {
    while (treeGroup.children.length > 0) {
      treeGroup.remove(treeGroup.children[0]);
    }
    placeTreesOnPlanet(
      treeSettings.count,
      treeSettings.minScale,
      treeSettings.maxScale
    );
  },
};

loadTreeModels(() => {
  treeSettings.regenerateTrees();
});

const treeFolder = gui.addFolder("Tree Placement");
treeFolder
  .add(treeSettings, "count", 0, 100, 1)
  .name("Tree Count")
  .onFinishChange(treeSettings.regenerateTrees);
treeFolder
  .add(treeSettings, "minScale", 0.05, 1, 0.01)
  .name("Min Scale")
  .onFinishChange(treeSettings.regenerateTrees);
treeFolder
  .add(treeSettings, "maxScale", 0.05, 1, 0.01)
  .name("Max Scale")
  .onFinishChange(treeSettings.regenerateTrees);
treeFolder.add(treeSettings, "regenerateTrees").name("Regenerate Trees");
treeFolder.open();

// ============================
//  ANIMATION LOOP
// ============================
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  updateFallingApples();
  starMaterial.uniforms.iTime.value = clock.getElapsedTime();
  // grassInstancedMesh.material.uniforms.uTime.value =
  //   clock.getElapsedTime() * grassSettings.waveSpeed;
  // grassInstancedMesh.material.uniforms.waveSpeed.value =
  //   grassSettings.waveSpeed;
  waterUniforms.uTime.value = clock.getElapsedTime();

  planetViz.rotation.y += ROTATION_SPEED.y;
  planetViz.rotation.x += ROTATION_SPEED.x;

  if (micAnalyser) {
    micAnalyser.getByteFrequencyData(micDataArray);

    const highStart = Math.floor(micDataArray.length * 0.8);
    let highSum = 0;
    for (let i = highStart; i < micDataArray.length; i++) {
      highSum += micDataArray[i];
    }
    const highAvg = highSum / (micDataArray.length - highStart);
    const planetHighMultiplier = 1.5; // tweak as desired
    const highScaleFactor = 1 + (highAvg / 255) * planetHighMultiplier;
    let bassSum = 0;
    const bassBins = 8;
    for (let i = 0; i < bassBins; i++) {
      bassSum += micDataArray[i];
    }
    const bassAvg = bassSum / bassBins;
    const bassScaleFactor = 1 + (bassAvg / 255) * AUDIO_SCALE_MULTIPLIER;
    planetViz.scale.set(bassScaleFactor, bassScaleFactor, bassScaleFactor);

    const midStart = Math.floor(micDataArray.length * 0.3);
    const midEnd = Math.floor(micDataArray.length * 0.6);
    let midSum = 0;
    for (let i = midStart; i < midEnd; i++) {
      midSum += micDataArray[i];
    }
    const midAvg = midSum / (midEnd - midStart);

    const newHue = midAvg / 255;
    const newMoonColor = new THREE.Color().setHSL(newHue, 1.0, 0.5);

    const newColorLow = new THREE.Color().setHSL(newHue, 1.0, 0.3);
    const newColorMid = new THREE.Color().setHSL(newHue, 1.0, 0.5);
    const newColorHigh = new THREE.Color().setHSL(newHue, 1.0, 0.7);

    for (let moon of moons) {
      if (moon.mesh.material && moon.mesh.material.uniforms) {
        moon.mesh.material.uniforms.colorLow.value.copy(newColorLow);
        moon.mesh.material.uniforms.colorMid.value.copy(newColorMid);
        moon.mesh.material.uniforms.colorHigh.value.copy(newColorHigh);
      }
    }

    const jumpMultiplier = 8.0;
    const jumpFrequency = 4.0;
    const time = clock.getElapsedTime();
    const jumpAmplitude = (midAvg / 255) * jumpMultiplier;
    const jumpOffset = Math.abs(Math.sin(time * jumpFrequency)) * jumpAmplitude;

    treeGroup.children.forEach((tree) => {
      if (!tree.userData.initialPosition) {
        tree.userData.initialPosition = tree.position.clone();
      }
      const basePos = tree.userData.initialPosition.clone();
      const outwardDirection = basePos.clone().normalize();
      const newPos = basePos.add(outwardDirection.multiplyScalar(jumpOffset));
      tree.position.copy(newPos);
    });
  }

  for (let moon of moons) {
    const quat = new THREE.Quaternion().setFromAxisAngle(
      moon.orbitAxis,
      moon.orbitSpeed
    );
    moon.initialOffset.applyQuaternion(quat);
    let osc = moon.verticalOsc * Math.sin(clock.getElapsedTime() * 2);
    let pos = moon.initialOffset.clone();
    pos.y += osc;
    moon.mesh.position.copy(pos);

    if (moon.mesh.subMoons) {
      for (let sub of moon.mesh.subMoons) {
        const quatSub = new THREE.Quaternion().setFromAxisAngle(
          sub.orbitAxis,
          sub.orbitSpeed
        );
        sub.initialOffset.applyQuaternion(quatSub);
        let subOsc = sub.verticalOsc * Math.sin(clock.getElapsedTime() * 2);
        let subPos = sub.initialOffset.clone();
        subPos.y += subOsc;
        sub.mesh.position.copy(subPos);
      }
    }
  }

  // orbitGroup.rotation.y += 0.001;
  // orbitGroup.rotation.x += 0.001;

  // rotate generated planet
  // planetGroup.rotation.y += 0.0005;
  // planetGroup.rotation.x += 0.0005;

  // rotate water shader
  // waterMesh.rotation.y += 0.0005;
  // waterMesh.rotation.x += 0.0005;

  orbitControls.update();

  moonOrbit.rotation.z += MOON_ORBIT_SPEED;
  renderer.render(scene, camera);
}
animate();

// ============================
//  RESPONSIVENESS
// ============================
window.addEventListener("resize", () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
});

console.log(planet.field);

orbitControls.autoRotate = true;
orbitControls.autoRotateSpeed = 0.1;
