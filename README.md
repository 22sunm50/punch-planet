# 🌍 Punch Planet

**Punch Planet** is an interactive **3D audio-reactive visualization** built with **Three.js** and **WebGL**, combining **real-time physics**, **procedural generation**, and **stylized rendering** to create a living world that responds dynamically to sound.

---

## Overview

Punch Planet transforms sound into motion. As music plays, planetary and environmental elements pulse, deform, and animate in sync with audio frequencies.  
Users can explore the world, interact with its objects, and watch a physically simulated environment come alive in real time.

This project explores the intersection of **art, physics, and code** — blending aesthetic rendering with computational design.

![Punch Planet Screenshot](public/punchPlanetFrame.png)

---

## Core Features

### 🎧 Real-Time Audio Visualization
- Captures live audio input and analyzes frequency bands.  
- Animates terrain, planetary surfaces, and particle effects in response to sound amplitude and pitch.

### 🌳 Interactive World
- Users can explore and click on elements in the environment.  
- Example: clicking a tree drops **apples** that fall, bounce, and roll with **realistic physics simulation**.

### 🍎 Physics Simulation
- Custom implementation of **gravity**, **sphere collision detection**, and **elastic bouncing** for natural-feeling interactions.  
- Lightweight physics engine integrated directly into the render loop for smooth real-time performance.

### 🪐 Procedural Terrain & Moons
- Uses the **Marching Cubes algorithm** to generate dynamic planetary landscapes.  
- Includes recursively generated moons that orbit and respond to the main planet’s rotation and sound frequencies.

### 🖌️ Stylized Rendering
- Shader-based visual effects inspired by hand-drawn textures.  
- Implements **steepness-based shading**, **cross-hatching**, and **adaptive line hatching** to give the planet a unique artistic look.

---

## Tech Stack

| Category | Tools & Frameworks |
|-----------|--------------------|
| 3D Graphics | Three.js, WebGL |
| Audio Processing | Web Audio API |
| Shaders | GLSL |
| Physics | Custom gravity and collision engine |
| Procedural Generation | Marching Cubes |
| Collaboration | GitHub, Figma, VS Code Live Share |

---

## Setup & Run

Clone the repository and run:

```bash
npm i
npm run dev
```

---

## Inspiration

Punch Planet was inspired by the idea of **making music tangible**! A world where every sound wave shapes the landscape.  
The goal was to merge generative art with playful physics to create a space that feels both algorithmic and alive.

Developed collaboratively by **Michelle Sun**, **Andy Lewis**, and **Yugo Imanishi**. *Originally developed in a private repository, now open to the public for educational and portfolio sharing purposes.*