import * as THREE from "./vendor/three.module.min.js";
import * as CANNON from "./vendor/cannon-es.js";
import { RoundedBoxGeometry } from "./vendor/RoundedBoxGeometry.js";

const FIXED_STEP = 1 / 60;
const BALL = 1;
const CUBE = 2;
const FRAME = 4;
const CLAW = 16;
const clamp = THREE.MathUtils.clamp;
const palette = [0xb69ce9, 0x9fd7f4, 0xedabc5, 0xfbf1df, 0xacb9f1, 0xffc7a7, 0xe5d2f8];
const designs = {
  cargo: {shell:"#fda268", face:"#ffd088", mark:"#a63a37", ink:"#44233e", pattern:"arrows"},
  backoffice: {shell:"#61c5cf", face:"#b5f1d9", mark:"#247483", ink:"#153747", pattern:"dots"},
  uninorte: {shell:"#ec718d", face:"#ffb7c0", mark:"#aa3d68", ink:"#552043", pattern:"pages"},
  profile: {shell:"#9278db", face:"#c3a6fb", mark:"#6034a4", ink:"#311d5d", pattern:"stars"},
};

function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function surfaceTexture(renderer, brushed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(256, 256);
  const noise = random(brushed ? 107 : 437);
  for (let y = 0; y < 256; y++) {
    const band = noise() * 22;
    for (let x = 0; x < 256; x++) {
      const offset = (y * 256 + x) * 4;
      const value = 159 + (brushed ? band + noise() * 14 : noise() * 72);
      pixels.data.set([value, value, value, 255], offset);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(brushed ? 2 : 3, brushed ? 1 : 3);
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return map;
}

function lightbox(renderer) {
  const enclosure = new THREE.Scene();
  enclosure.background = new THREE.Color(0x838d88);
  const panels = [
    [0xfff4df, 3.3, 0, 4, 3, 8, 3],
    [0xd5f1ed, 2, -5, 3, 1, 2, 7],
    [0xb4d6d1, 1.4, 5, 1, -2, 3, 6],
  ];
  for (const [color, strength, x, y, z, width, height] of panels) {
    const material = new THREE.MeshBasicMaterial({
      color:new THREE.Color(color).multiplyScalar(strength), side:THREE.DoubleSide
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    enclosure.add(panel);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(enclosure, .08);
  generator.dispose();
  enclosure.traverse(node => {node.geometry?.dispose(); node.material?.dispose();});
  return target;
}

function backdropTexture() {
  const canvas = document.createElement("canvas");
  canvas.width=1536;
  canvas.height=1024;
  const ctx=canvas.getContext("2d");
  const fluid=ctx.createLinearGradient(60,100,1490,920);
  fluid.addColorStop(0,"#b5a3e9");
  fluid.addColorStop(.43,"#eee4ff");
  fluid.addColorStop(.7,"#ebd5f6");
  fluid.addColorStop(1,"#ccace4");
  ctx.fillStyle=fluid;
  ctx.fillRect(0,0,1536,1024);
  for (const [x,y,r,color] of [[1130,230,620,"#ffc4d9"],[190,710,570,"#9fd9f5"],[710,260,490,"#fff8fa"]]) {
    const glow=ctx.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);
    glow.addColorStop(1,color+"00");
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,1536,1024);
  }
  for (let y=0;y<1024;y+=13) for (let x=0;x<1536;x+=13) {
    ctx.globalAlpha=.15*(.36+.64*Math.abs(x/768-1));
    ctx.fillStyle="#65459d";
    ctx.beginPath();
    ctx.arc(x,y,1.35,0,Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha=1;
  const rng=random(214);
  for(let i=0;i<78000;i++) {
    ctx.fillStyle=rng()>.50?"#fff7f60e":"#4827780b";
    ctx.fillRect(rng()*1536,rng()*1024,1.6,1.6);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function emblem(ctx, style, side) {
  ctx.save();
  ctx.strokeStyle=ctx.fillStyle=style.mark;
  ctx.globalAlpha=side ? .53 : .8;
  ctx.lineWidth=6;
  ctx.lineJoin="round";
  ctx.lineCap="round";
  if (style.pattern === "arrows") {
    for(let i=0;i<3;i++) {
      ctx.beginPath();
      ctx.moveTo(35+i*23,117);
      ctx.lineTo(63+i*23,145);
      ctx.lineTo(35+i*23,173);
      ctx.stroke();
    }
  } else if (style.pattern === "dots") {
    for(let row=0;row<3;row++) for(let column=0;column<5;column++) {
      ctx.beginPath();
      ctx.arc(333+column*25,54+row*22,6-row,0,Math.PI*2);
      ctx.fill();
    }
  } else if (style.pattern === "pages") {
    for(let i=0;i<3;i++) {
      ctx.beginPath();
      ctx.roundRect(343-i*14,88+i*22,109,48,8);
      ctx.stroke();
    }
  } else {
    for(const [x,y,s] of [[397,104,36],[445,165,14],[100,399,30]]) {
      ctx.beginPath();
      ctx.moveTo(x,y-s); ctx.quadraticCurveTo(x+4,y-4,x+s,y);
      ctx.quadraticCurveTo(x+4,y+4,x,y+s); ctx.quadraticCurveTo(x-4,y+4,x-s,y);
      ctx.quadraticCurveTo(x-4,y-4,x,y-s); ctx.fill();
    }
  }
  ctx.restore();
}

function faceTexture(link, logo) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const style=designs[link.id];
  const color=ctx.createLinearGradient(0,0,470,512);
  color.addColorStop(0,style.face);
  color.addColorStop(1,style.shell);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 512);
  const rng = random(203);
  for (let index = 0; index < 32000; index++) {
    ctx.fillStyle = rng() > .5 ? "#fff2d20b" : "#141d220c";
    ctx.fillRect(rng()*512, rng()*512, 1+rng()*2, 1+rng()*2);
  }
  ctx.strokeStyle = "#fff5f6b0";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(19,19,474,474,52);
  ctx.stroke();
  ctx.strokeStyle = style.mark+"85";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(29,29,454,454,43);
  ctx.stroke();
  emblem(ctx,style,false);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = style.ink;
  if (logo?.naturalWidth) {
    const ratio = Math.min(366 / logo.naturalWidth, 150 / logo.naturalHeight);
    const width = logo.naturalWidth * ratio;
    const height = logo.naturalHeight * ratio;
    const y = link.id === "cargo" ? 256 : 208;
    ctx.fillStyle = "#fff8f3";
    ctx.beginPath();
    ctx.roundRect(238-width/2, y-height/2-17, width+36, height+34, 18);
    ctx.fill();
    ctx.drawImage(logo, 256-width/2, y-height/2, width, height);
    if (link.id !== "cargo") {
      ctx.fillStyle = style.ink;
      ctx.font = "700 36px Geist, sans-serif";
      ctx.fillText(link.dataset.title, 256, 350, 409);
    }
  } else {
    const lines = link.querySelector("strong")?.innerHTML.split(/<br\s*\/?\s*>/i) ?? [link.dataset.title];
    ctx.font = "800 66px Bricolage, sans-serif";
    lines.forEach((line, index) => ctx.fillText(line, 256, 256+(index-(lines.length-1)/2)*69, 410));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function sideTexture(style) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext("2d");
  const tint=ctx.createLinearGradient(0,0,512,512);
  tint.addColorStop(0,style.face);
  tint.addColorStop(.55,style.shell);
  tint.addColorStop(1,style.mark);
  ctx.fillStyle=tint;
  ctx.fillRect(0,0,512,512);
  ctx.strokeStyle="#fffaf288";
  ctx.lineWidth=7;
  ctx.beginPath();
  ctx.roundRect(25,25,462,462,52);
  ctx.stroke();
  ctx.save();
  ctx.translate(-93,-65);
  ctx.scale(1.3,1.3);
  emblem(ctx,style,true);
  ctx.restore();
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

export async function createCabinet(chamber, links, { lost, settled } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "cabinet-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:"low-power"});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = backdropTexture();
  const reflection = lightbox(renderer);
  scene.environment = reflection.texture;
  scene.environmentIntensity = .68;
  scene.add(new THREE.HemisphereLight(0xffecff, 0x9fa7ee, 1.18));

  const key = new THREE.DirectionalLight(0xffefd9, 1.35);
  key.position.set(-5, 8.5, 7);
  key.target.position.set(0, 1, -.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1536,1536);
  Object.assign(key.shadow.camera,{left:-11,right:11,top:9,bottom:-8,near:.5,far:26});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.0002;
  key.shadow.normalBias = .018;
  key.shadow.intensity=.53;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xcaccff, .87);
  rim.position.set(5, 4, -2);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffc8e2, .49);
  fill.position.set(5, 3, 6);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(37, 1, .1, 50);
  const plasticBump = surfaceTexture(renderer, false);
  const steelGrain = surfaceTexture(renderer, true);
  const imported = await Promise.all(links.map(async link => {
    const img = link.querySelector(".cube-logo");
    try { await img?.decode(); } catch { /* The readable project name remains on the cube. */ }
    return img;
  }));
  await Promise.allSettled([
    document.fonts.load("800 66px Bricolage"),
    document.fonts.load("700 36px Geist")
  ]);
  const decals = links.map((link,index) => faceTexture(link, imported[index]));
  const trims = links.map(link => sideTexture(designs[link.id]));
  const metal = new THREE.MeshStandardMaterial({color:0xc5ccc1, metalness:.94, roughness:.24,
    bumpMap:steelGrain, bumpScale:.018, envMapIntensity:1.37});
  const blackMetal = new THREE.MeshStandardMaterial({color:0x34433d, metalness:.78, roughness:.38});
  const rubber = new THREE.MeshStandardMaterial({color:0x171f1c, roughness:.84});
  const plush = new THREE.MeshStandardMaterial({color:0xe6bce4,roughness:.99,bumpMap:plasticBump,bumpScale:.058});
  const innerEar = new THREE.MeshStandardMaterial({color:0xfae6e8,roughness:.96,bumpMap:plasticBump,bumpScale:.039});
  const duckSkin = new THREE.MeshPhysicalMaterial({color:0xffc65a,roughness:.4,clearcoat:.46,clearcoatRoughness:.33});
  const duckBill = new THREE.MeshStandardMaterial({color:0xff8157,roughness:.51});
  const eyes = new THREE.MeshStandardMaterial({color:0x342048,roughness:.47});
  const rig = new THREE.Group();
  scene.add(rig);
  function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(geometry,material);
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  mesh(new THREE.CylinderGeometry(.22,.235,.45,24),metal,rig,0,.10);
  mesh(new THREE.CylinderGeometry(.238,.238,.055,24),blackMetal,rig,0,-.055);
  mesh(new THREE.CylinderGeometry(.255,.244,.073,24),metal,rig,0,-.128);
  mesh(new THREE.CylinderGeometry(.103,.117,.16,18),blackMetal,rig,0,.38);
  const jaws = [];
  const prongPoints = [
    new THREE.Vector3(.12,0,0), new THREE.Vector3(.39,-.23,0),
    new THREE.Vector3(.53,-.55,0), new THREE.Vector3(.40,-.78,0)
  ];
  const prongCurve = new THREE.CatmullRomCurve3(prongPoints);
  const jawGeometry = new THREE.TubeGeometry(prongCurve, 15, .043, 7, false);
  for (let index = 0; index < 3; index++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = index * Math.PI * 2 / 3 + .24;
    pivot.position.y = -.16;
    const knuckle = new THREE.Group();
    pivot.add(knuckle);
    mesh(jawGeometry,metal,knuckle);
    mesh(new THREE.SphereGeometry(.062,10,8),rubber,knuckle,.40,-.78);
    mesh(new THREE.SphereGeometry(.073,12,8),metal,knuckle,.125,0);
    rig.add(pivot);
    jaws.push(knuckle);
  }
  const cable = mesh(new THREE.CylinderGeometry(.022,.022,1,10),metal,scene);
  cable.receiveShadow = false;
  const beamUp = new THREE.Vector3(0,1,0);
  const start = new THREE.Vector3(), end = new THREE.Vector3(), cableDirection = new THREE.Vector3();
  const guideForce = new CANNON.Vec3();
  const guideOrigin = new CANNON.Vec3();
  const upright = new CANNON.Vec3(0,1,0), frontward = new CANNON.Vec3(0,0,1);
  const cubeUp = new CANNON.Vec3(), cubeForward = new CANNON.Vec3();
  const temp = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(beamUp, -1.25);
  const aimWorld = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const responsive = { compact: null, width: 0, height: 0 };
  let roomGroup, world, cableJoint, trolley, clawBody, ballMesh, halfWidth, farZ, nearZ;
  let ballBodies = [], cubes = [], toys = [];
  let selected = null;
  let pose = {x:.5,y:.54};
  let task, joint, heldCube, handle = 0, last = 0, activeUntil = 0, dead = false;
  let arrival = 0;
  let hasEntered = false;
  let started = false;
  let opening = .32;

  function body(shape, mass, group, mask, position) {
    const entity = new CANNON.Body({
      mass, shape, position:new CANNON.Vec3(...position),
      collisionFilterGroup:group, collisionFilterMask:mask,
      linearDamping:group === CUBE ? .46 : .16, angularDamping:group === CUBE ? .7 : .30,
      allowSleep:true, sleepSpeedLimit:.17, sleepTimeLimit:.65
    });
    world.addBody(entity);
    return entity;
  }

  function box(sizes, position) {
    const shape = new CANNON.Box(new CANNON.Vec3(...sizes.map(size=>size/2)));
    body(shape,0,FRAME,CUBE|BALL|CLAW,position);
  }

  function toy(type, unit, depth, size, arriving) {
    const object=new THREE.Group();
    roomGroup.add(object);
    const geometry=new THREE.SphereGeometry(1,18,12);
    function part(scale,x,y,z,material,tilt=0) {
      const model=mesh(geometry,material,object,x*size,y*size,z*size);
      model.scale.set(...scale.map(value=>value*size));
      model.rotation.z=tilt;
      return model;
    }
    if(type==="duck") {
      part([.64,.38,.52],0,-.21,0,duckSkin);
      part([.36,.36,.32],.26,.19,.11,duckSkin);
      part([.27,.10,.21],.42,.105,.38,duckBill,-.08);
      part([.34,.16,.14],-.16,-.15,.42,duckSkin,-.23);
      part([.042,.055,.024],.27,.26,.412,eyes);
      part([.042,.055,.024],.48,.245,.354,eyes);
    } else {
      part([.49,.45,.35],0,-.16,0,plush);
      part([.46,.38,.36],0,.31,.04,plush);
      for(const side of [-1,1]) {
        part([.145,.33,.13],side*.24,.70,.01,plush,-.23*side);
        part([.086,.231,.08],side*.24,.71,.096,innerEar,-.23*side);
        part([.14,.17,.16],side*.37,-.27,.21,plush,-.28*side);
        part([.035,.047,.025],side*.15,.34,.371,eyes);
      }
      part([.072,.049,.036],0,.265,.405,innerEar);
    }
    const toyBody=body(new CANNON.Box(new CANNON.Vec3(size*.47,size*.49,size*.40)),.62,
      CUBE,FRAME|CUBE|BALL,[worldX(unit,depth),arriving ? 8.5+size : 2.5,depth]);
    toyBody.quaternion.setFromEuler(0,type==="duck" ? -.47 : .19,type==="duck" ? .14 : -.19);
    toyBody.angularFactor.set(.14,.72,.14);
    toyBody.angularDamping=.78;
    return {object,toyBody,anchorX:worldX(unit,depth),anchorZ:depth};
  }

  function worldX(unit, depth) {
    const effectiveDistance = camera.position.z - depth + 1.05;
    return (unit-.5) * 2 * effectiveDistance * Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * camera.aspect;
  }

  function layout(arriving) {
    if (roomGroup) {
      scene.remove(roomGroup);
      const geometries = new Set();
      roomGroup.traverse(node=>{if (node.geometry) geometries.add(node.geometry);});
      geometries.forEach(geometry=>geometry.dispose());
      cubes.forEach(cube=>cube.materials.forEach(material=>material.dispose()));
      ballMesh.material.dispose();
      ballMesh.dispose();
    }
    roomGroup = new THREE.Group();
    scene.add(roomGroup);
    world = new CANNON.World({gravity:new CANNON.Vec3(0,-9.82,0), allowSleep:true});
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = .52;
    world.defaultContactMaterial.restitution = .19;
    world.solver.iterations = 12;
    const compact = responsive.compact;
    halfWidth = Math.max(compact ? 2.4 : 4.3, worldX(.99,-3.5)+.4);
    farZ = -4.3;
    nearZ = 5.55;
    box([halfWidth*2,.55,10.3],[0,-.31,.52]);
    box([halfWidth*2,11,.32],[0,5.4,farZ]);
    box([.30,11,10.3],[-halfWidth,5.4,.52]);
    box([.30,11,10.3],[halfWidth,5.4,.52]);
    box([halfWidth*2,3,.25],[0,1,nearZ]);

    const rng = random(751);
    const radius = compact ? .321 : .42;
    const columns = compact ? 11 : 19;
    const rows = compact ? 8 : 7;
    const frontCount = compact ? 12 : 21;
    const packedCount = compact ? 40 : 22;
    const ballMaterial = new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.39,metalness:.08,
      clearcoat:.56,clearcoatRoughness:.35,bumpMap:plasticBump,bumpScale:.007,envMapIntensity:.72});
    ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1,16,11),ballMaterial,columns*rows+frontCount+packedCount);
    ballMesh.castShadow = ballMesh.receiveShadow = true;
    ballMesh.frustumCulled = false;
    roomGroup.add(ballMesh);
    ballBodies = [];
    function addBall(x,y,z,r,mass=.19) {
      const ball = body(new CANNON.Sphere(r),mass,BALL,BALL|CUBE|CLAW|FRAME,[x,y,z]);
      ballMesh.setColorAt(ballBodies.length,new THREE.Color(palette[Math.floor(rng()*palette.length)]));
      ballBodies.push({ball,r});
    }
    for (let row=0;row<rows;row++) {
      for (let col=0;col<columns;col++) {
        const r = radius*(.72+rng()*.55);
        const span = halfWidth*1.94;
        const x = ((col+.32+rng()*.39)/columns-.5)*span;
        const z = -3.65 + row*(8.25/rows)+rng()*.38;
        const y = arriving && rng() > .55 ? 7.7+rng()*4.1 : r+.12+rng()*.51;
        addBall(x,y,z,r);
      }
    }
    for(let i=0;i<frontCount;i++) {
      const r=radius*(1.07+rng()*.57);
      const x=((i+rng()*.55)/frontCount-.5)*halfWidth*1.92;
      addBall(x,r+.12+rng()*.48,3.75+rng()*1.35,r);
    }

    const positions = compact ? [[.25,-2.86,1.90],[.75,-2.80,1.90],[.30,1.95,.48],[.70,2.02,.49]]
      : [[.18,-1.3,.89],[.39,.43,.83],[.60,-.88,.94],[.80,.57,.87]];
    const baseSize = compact ? clamp(worldX(.80,1.8),.65,1.31) : 1.68;
    const makeCube = size => new RoundedBoxGeometry(size,size,size,4,size*.092);
    const standardCube = makeCube(baseSize);
    const nearCube = compact ? makeCube(baseSize*.84) : standardCube;
    cubes = links.map((link,index) => {
      const [unit,z,support] = positions[index];
      const x=worldX(unit,z);
      const near = compact && index>=2;
      const size = near ? baseSize*.84 : baseSize;
      const r=size*.255;
      for(const across of [-1,1]) for(const front of [-1,1]) {
        const px=x+across*size*.30, pz=z+front*size*.30;
        addBall(px,support-r,pz,r,0);
        if (compact && index < 2) {
          addBall(px,support-r*3,pz,r*1.1,0);
          addBall(px,support-r*5,pz,r*1.13,0);
        }
      }
      const shine = {roughness:.32,metalness:.13,clearcoat:.75,clearcoatRoughness:.29,
        bumpMap:plasticBump,bumpScale:.012,envMapIntensity:.74};
      const colored = new THREE.MeshPhysicalMaterial({color:0xffffff,map:trims[index],...shine});
      const front = new THREE.MeshPhysicalMaterial({color:0xffffff,map:decals[index],...shine,clearcoat:.49});
      const object = mesh(near ? nearCube : standardCube,[colored,colored,colored,colored,front,colored],roomGroup);
      const half = size/2;
      const cubeBody = body(new CANNON.Box(new CANNON.Vec3(half,half,half)),
        1.85,CUBE,FRAME|CUBE|BALL,[x,arriving ? 8.6+index*.63 : support+half+.09,z]);
      const angle=[.26,-.33,.36,-.31][index];
      cubeBody.quaternion.setFromEuler(0,angle,0);
      cubeBody.angularFactor.set(.20,1,.20);
      if (arriving) cubeBody.angularVelocity.y=[.16,-.22,.25,-.18][index];
      return {link, object, cubeBody, size, front, materials:[colored,front], anchorX:x, anchorZ:z, angle};
    });
    for(const [unit,z] of (compact ? [[.40,-.34],[.64,-.24],[.51,2.64],[.50,3.42]] : [[.31,1.14],[.69,.87]])) {
      addBall(worldX(unit,z),compact ? .31 : .36,z,compact ? .36 : .41,0);
    }
    const toyLayout=compact
      ? [["duck",.50,-.26,.58,1.02],["bunny",.51,2.75,.53,.76]]
      : [["duck",.29,.60,.83,1.08],["bunny",.735,.82,.87,1.09]];
    toys=toyLayout.map(([type,unit,z,scale,support]) => {
      const x=worldX(unit,z);
      const r=compact ? .33 : .43;
      for(const side of [-1,1]) addBall(x+side*scale*.23,support-r,z,r,0);
      return toy(type,unit,z,scale,arriving);
    });

    trolley = body(new CANNON.Sphere(.01),0,0,0,[0,8.8,0]);
    trolley.type = CANNON.Body.KINEMATIC;
    clawBody = body(new CANNON.Sphere(.28),.82,CLAW,BALL,[0,5,0]);
    clawBody.addShape(new CANNON.Sphere(.17),new CANNON.Vec3(0,-.62,0));
    clawBody.linearDamping = .58;
    clawBody.angularDamping = .92;
    clawBody.allowSleep = false;
    cableJoint = new CANNON.DistanceConstraint(trolley,clawBody,3.5,1e5);
    world.addConstraint(cableJoint);
    arrival=arriving ? 3.12 : 0;
    if(!arriving) for (let index=0;index<100;index++) world.step(FIXED_STEP);
  }

  function resize() {
    const width = chamber.clientWidth;
    const height = chamber.clientHeight;
    if (!width || !height || (width===responsive.width && height===responsive.height)) return;
    const compact = width/height < 1;
    const rebuild = compact !== responsive.compact || !world;
    if (rebuild && (task || joint)) cancel();
    responsive.compact = compact;
    responsive.width = width;
    responsive.height = height;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1,compact ? 1.4 : 1.55));
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.position.set(0,compact ? 2.66 : 2.63,compact ? 12.7 : 13.3);
    camera.lookAt(0,compact ? 3.35 : 3.55,-.4);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (rebuild) layout(!hasEntered);
    if (started) wake(3100);
  }

  function updateAim() {
    ray.setFromCamera({x:pose.x*2-1,y:1-pose.y*2},camera);
    ray.ray.intersectPlane(plane,aimWorld);
    aimWorld.x = clamp(aimWorld.x,-halfWidth+.35,halfWidth-.35);
    aimWorld.z = clamp(aimWorld.z,farZ+.3,nearZ-.35);
  }

  function drive(dt) {
    updateAim();
    const picked = task?.cube;
    let goalX = picked ? picked.cubeBody.position.x : aimWorld.x;
    let goalZ = picked ? picked.cubeBody.position.z : aimWorld.z;
    let length = 3.08 + pose.y*.52;
    let jawAngle = .24;
    if (task) {
      task.elapsed += dt;
      const elapsed = task.elapsed;
      if (elapsed > .16 && task.closedAt === undefined) {
        const palm = picked ? picked.cubeBody.position.y + picked.size*.5 + .57 : 1.21;
        length = trolley.position.y - palm;
        const gap = Math.hypot(clawBody.position.x-goalX,clawBody.position.z-goalZ);
        const heightError = Math.abs(clawBody.position.y-palm);
        const inReach = gap < (picked ? picked.size*.55 : .52) && heightError < .48;
        if (elapsed >= .67 && (inReach || elapsed >= 1.55)) {
          task.closedAt = elapsed;
          task.phase("closed");
          if (picked && gap < picked.size*.85 && heightError < .90) {
            joint = [-1,1].map(side => {
              const grip = side * Math.min(.27,picked.size*.22);
              const hinge = new CANNON.PointToPointConstraint(clawBody,new CANNON.Vec3(grip,-.68,0),
                picked.cubeBody,new CANNON.Vec3(grip,picked.size*.48,0),1500);
              hinge.collideConnected = false;
              world.addConstraint(hinge);
              return hinge;
            });
            heldCube = picked;
            picked.cubeBody.wakeUp();
          }
        }
      }
      if (task.closedAt !== undefined) {
        const liftTime = elapsed-task.closedAt;
        jawAngle = -.27;
        goalX = task.pickX;
        goalZ = task.pickZ;
        length = liftTime < .13 ? cableJoint.distance : 3.36;
        if (liftTime >= .13 && !task.lifting) {
          task.lifting = true;
          task.phase("lift");
        }
        if (liftTime >= .73) {
          const complete = task.finish;
          const held = Boolean(joint);
          if (!held) cancel(false);
          else task = null;
          complete(held);
        }
      }
    } else if (joint) {
      goalX=trolley.position.x;
      goalZ=trolley.position.z;
      length=3.36;
      jawAngle=-.27;
    }
    const blend = 1-Math.exp(-dt*14);
    const nextX = clamp(goalX,-halfWidth+.3,halfWidth-.3);
    trolley.position.x += (nextX-trolley.position.x)*blend;
    trolley.position.z += (goalZ-trolley.position.z)*blend;
    guideForce.set(
      18*(trolley.position.x-clawBody.position.x)-5.8*clawBody.velocity.x, 0,
      18*(trolley.position.z-clawBody.position.z)-5.8*clawBody.velocity.z
    );
    clawBody.applyForce(guideForce,guideOrigin);
    for (const cube of cubes) {
      if (cube === heldCube) continue;
      const {cubeBody, anchorX, anchorZ, angle} = cube;
      if (cubeBody.position.y > 4) continue;
      const xError=anchorX-cubeBody.position.x;
      const zError=anchorZ-cubeBody.position.z;
      if (Math.hypot(xError,zError) < .055 && cubeBody.sleepState === CANNON.Body.SLEEPING) continue;
      guideForce.set(
        clamp(26*xError-7*cubeBody.velocity.x,-31,31), 0,
        clamp(26*zError-7*cubeBody.velocity.z,-31,31)
      );
      cubeBody.applyForce(guideForce,guideOrigin);
      cubeBody.quaternion.vmult(upright,cubeUp);
      cubeBody.quaternion.vmult(frontward,cubeForward);
      const yawOffset=angle-Math.atan2(cubeForward.x,cubeForward.z);
      cubeBody.torque.x+=-18*cubeUp.z-6*cubeBody.angularVelocity.x;
      cubeBody.torque.y+=8*Math.atan2(Math.sin(yawOffset),Math.cos(yawOffset))-3*cubeBody.angularVelocity.y;
      cubeBody.torque.z+=18*cubeUp.x-6*cubeBody.angularVelocity.z;
    }
    for (const {toyBody, anchorX, anchorZ} of toys) {
      if (toyBody.position.y > 3 || toyBody.sleepState === CANNON.Body.SLEEPING) continue;
      guideForce.set(10*(anchorX-toyBody.position.x)-3*toyBody.velocity.x, 0,
        10*(anchorZ-toyBody.position.z)-3*toyBody.velocity.z);
      toyBody.applyForce(guideForce,guideOrigin);
    }
    cableJoint.distance += (length-cableJoint.distance)*(1-Math.exp(-dt*12));
    opening += (jawAngle-opening)*blend;
    jaws.forEach(jaw=>{jaw.rotation.z=opening;});
  }

  function projectLink(cube) {
    const half = cube.size/2;
    cube.object.updateMatrixWorld(true);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const x of [-half,half]) {
      for (const y of [-half,half]) {
        for (const z of [-half,half]) {
          temp.set(x,y,z).applyMatrix4(cube.object.matrixWorld).project(camera);
          left=Math.min(left,temp.x); right=Math.max(right,temp.x);
          top=Math.min(top,-temp.y); bottom=Math.max(bottom,-temp.y);
        }
      }
    }
    const width = responsive.width/2, height = responsive.height/2;
    cube.link.style.setProperty("--hit-left", Math.round((left+1)*width+5)+"px");
    cube.link.style.setProperty("--hit-top", Math.round((top+1)*height+5)+"px");
    cube.link.style.setProperty("--hit-width", Math.max(44,Math.round((right-left)*width-10))+"px");
    cube.link.style.setProperty("--hit-height", Math.max(44,Math.round((bottom-top)*height-10))+"px");
  }

  function frame(time) {
    handle = 0;
    if (dead || document.hidden) return;
    const dt = Math.min(.075,Math.max(.001,last ? (time-last)/1000 : FIXED_STEP));
    last = time;
    drive(dt);
    world.step(FIXED_STEP,dt,5);
    for(const cube of cubes) {
      if(cube===heldCube) continue;
      const body=cube.cubeBody;
      const reach=responsive.compact ? cube.size*.17 : cube.size*.44;
      const x=clamp(body.position.x,cube.anchorX-reach,cube.anchorX+reach);
      const z=clamp(body.position.z,cube.anchorZ-reach,cube.anchorZ+reach);
      if(x!==body.position.x) {body.position.x=x;body.velocity.x=0;body.aabbNeedsUpdate=true;}
      if(z!==body.position.z) {body.position.z=z;body.velocity.z=0;body.aabbNeedsUpdate=true;}
    }
    if (arrival > 0) {
      arrival-=dt;
      if (arrival <= 0) {
        hasEntered=true;
        settled?.();
      }
    }
    for (let index=0;index<ballBodies.length;index++) {
      const {ball,r}=ballBodies[index];
      dummy.position.copy(ball.position);
      dummy.quaternion.copy(ball.quaternion);
      dummy.scale.setScalar(r);
      dummy.updateMatrix();
      ballMesh.setMatrixAt(index,dummy.matrix);
    }
    ballMesh.instanceMatrix.needsUpdate = true;
    cubes.forEach(cube=>{
      cube.object.position.copy(cube.cubeBody.position);
      cube.object.quaternion.copy(cube.cubeBody.quaternion);
      cube.front.emissive.set(cube.link.id===selected ? 0x548260 : 0x000000);
      cube.front.emissiveIntensity = .19;
      if (!task && !joint) projectLink(cube);
    });
    toys.forEach(({object,toyBody})=>{
      object.position.copy(toyBody.position);
      object.quaternion.copy(toyBody.quaternion);
    });
    rig.position.copy(clawBody.position);
    rig.quaternion.copy(clawBody.quaternion);
    start.copy(trolley.position);
    end.set(0,.42,0).applyQuaternion(rig.quaternion).add(rig.position);
    cableDirection.subVectors(start,end);
    cable.position.addVectors(start,end).multiplyScalar(.5);
    cable.scale.y=cableDirection.length();
    cable.quaternion.setFromUnitVectors(beamUp,cableDirection.normalize());
    renderer.render(scene,camera);
    if (task || arrival > 0 || time < activeUntil) handle = requestAnimationFrame(frame);
    else last = 0;
  }

  function wake(duration=950) {
    if (dead || document.hidden) return;
    activeUntil=Math.max(activeUntil,performance.now()+duration);
    if (!handle) handle=requestAnimationFrame(frame);
  }

  function cancel(resolve=true) {
    if (joint) {
      joint.forEach(hinge=>world.removeConstraint(hinge));
      joint = null;
    }
    heldCube = null;
    const previous = task;
    task = null;
    if (resolve) previous?.finish(false);
    wake();
  }

  chamber.prepend(canvas);
  resize();
  await renderer.compileAsync(scene,camera);
  started = true;
  wake(3100);
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(chamber);
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();
    dead=true;
    cancel();
    sizeObserver.disconnect();
    canvas.remove();
    lost?.();
  });
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) last = 0;
    else wake(500);
  });
  return {
    aim(point, id) {pose=point;selected=id;wake();},
    pick(id, phase) {
      cancel();
      const cube=cubes.find(item=>item.link.id===id);
      phase("lower");
      return new Promise(finish=>{
        task={cube,phase,finish,elapsed:0,
          pickX:cube?.cubeBody.position.x??aimWorld.x,pickZ:cube?.cubeBody.position.z??aimWorld.z};
        wake(1500);
      });
    },
    cancel,
  };
}
