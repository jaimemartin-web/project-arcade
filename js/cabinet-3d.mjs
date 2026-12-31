import * as THREE from "./vendor/three.module.min.js";
import * as CANNON from "./vendor/cannon-es.js";
import { RoundedBoxGeometry } from "./vendor/RoundedBoxGeometry.js";

const FIXED_STEP = 1 / 60;
const BALL = 1;
const CUBE = 2;
const FRAME = 4;
const CLAW = 16;
const clamp = THREE.MathUtils.clamp;
const OPEN_JAW = .46;
const REST_JAW = .24;
const EMPTY_JAW = -.51;
const EYELET_HEIGHT = .485;
const LIFT_LENGTH = 3.42-EYELET_HEIGHT;
const MAX_TILT = Math.PI/6;
const RAIL_HEIGHT = 8.8;
const PARK_HEIGHT = 17.6;

class LoadWire extends CANNON.DistanceConstraint {
  constructor(trolley,claw,length) {
    super(trolley,claw,length,200);
    this.eyelet = new CANNON.Vec3(0,EYELET_HEIGHT,0);
    this.distanceEquation.maxForce = 0;
  }

  update() {
    const {ni,ri,rj} = this.distanceEquation;
    this.bodyB.quaternion.vmult(this.eyelet,rj);
    this.bodyB.position.vadd(rj,ni);
    ni.vsub(this.bodyA.position,ni);
    ni.normalize();
    ni.scale(this.distance,ri);
  }
}
const palette = [0x655875,0x83738e,0x52445e,0x342c40,0xa291ac,0x63536f,0x715d72,0x876d79,0x8c769c,0x4c4057];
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
  enclosure.background = new THREE.Color(0x68566f);
  const panels = [
    [0xffe2cf, 3.3, 0, 4, 3, 8, 3],
    [0xead7ff, 2, -5, 3, 1, 2, 7],
    [0xb99ace, 1.4, 5, 1, -2, 3, 6],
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
  fluid.addColorStop(0,"#251b34");
  fluid.addColorStop(.40,"#4a365f");
  fluid.addColorStop(.69,"#594369");
  fluid.addColorStop(1,"#2a1e3a");
  ctx.fillStyle=fluid;
  ctx.fillRect(0,0,1536,1024);
  for (const [x,y,r,color] of [[1050,342,790,"#8a729a"],[275,770,550,"#4f3d69"],[620,305,540,"#6c547f"]]) {
    const glow=ctx.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);
    glow.addColorStop(1,color+"00");
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,1536,1024);
  }
  const rng=random(214);
  for(let i=0;i<21000;i++){
    const x=rng()*1536, y=rng()*1024;
    ctx.fillStyle=i%2 ? "#efdcff19" : "#180b2c1d";
    ctx.fillRect(x,y,1+rng()*2,1+rng()*2);
  }
  const spacing = 18;
  for(let x=0;x<1536;x+=spacing){
    ctx.fillStyle = "#22173152";
    ctx.fillRect(x,0,1.15,1024);
    ctx.fillStyle = "#e7d6fa16";
    ctx.fillRect(x+1.5,0,1,1024);
  }
  for(let y=0;y<1024;y+=spacing){
    ctx.fillStyle = "#271a3455";
    ctx.fillRect(0,y,1536,1.15);
    ctx.fillStyle = "#e7d6fa18";
    ctx.fillRect(0,y+1.5,1536,1);
  }
  ctx.fillStyle = "#e7d6fa22";
  for(let y=0;y<1024;y+=spacing) for(let x=0;x<1536;x+=spacing){
    ctx.fillRect(x+1,y+1,1.1,1.1);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function faceTexture(link,logo,anisotropy,projectFont,compact) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  ctx.scale(2,2);
  ctx.imageSmoothingQuality = "high";
  const titled = link.id === "backoffice" || link.id === "uninorte" || link.id === "portal";
  if (logo?.naturalWidth) {
    const maxWidth = !compact && link.id==="gotham-prize" ? 380 : 446;
    const scale = Math.min(maxWidth/logo.naturalWidth,(titled ? (compact ? 148 : 170) : 220)/logo.naturalHeight);
    const width = logo.naturalWidth*scale, height = logo.naturalHeight*scale;
    ctx.drawImage(logo,256-width/2,(titled ? (compact ? 167 : 186) : 241)-height/2,width,height);
  }
  if (titled || !logo?.naturalWidth) {
    ctx.fillStyle = "#f6edda";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const about = link.id === "profile";
    ctx.font = about ? "800 82px Geist, sans-serif" : projectFont;
    if (about) ctx.fillText(link.dataset.title,256,243,436);
    else if (compact && titled) {
      ctx.font = "700 68px Geist, sans-serif";
      const split = link.dataset.title.lastIndexOf(" ");
      const y = 291;
      ctx.fillText(link.dataset.title.slice(0,split),256,y);
      ctx.fillText(link.dataset.title.slice(split+1),256,y+70);
    } else ctx.fillText(link.dataset.title,256,titled ? 329 : 244);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

function volleyballTextures() {
  const canvas = document.createElement("canvas");
  const width = canvas.width = 1024;
  const height = canvas.height = 512;
  const relief = document.createElement("canvas");
  relief.width = width;
  relief.height = height;
  const color = canvas.getContext("2d");
  const bump = relief.getContext("2d");
  const bands = ["#eca405","#f0eee7","#162e96","#eca405","#f0eee7","#162e96","#eca405"];
  const boundaries = [.18,.32,.43,.57,.69,.81];
  const wave = (latitude, x) => {
    const phase = x / width * Math.PI * 2;
    const bend = .105*Math.sin(phase-.62)+.035*Math.sin(2*phase+1.35);
    return (latitude + bend*Math.sin(Math.PI*clamp(latitude,0,1)))*height;
  };
  color.fillStyle = bands[0];
  color.fillRect(0,0,width,height);
  bump.fillStyle = "#aaa";
  bump.fillRect(0,0,width,height);
  for (const [index,boundary] of boundaries.entries()) {
    const edge = new Path2D();
    edge.moveTo(0,wave(boundary,0));
    for (let x=4;x<=width;x+=4) edge.lineTo(x,wave(boundary,x));
    const panel = new Path2D(edge);
    panel.lineTo(width,height);
    panel.lineTo(0,height);
    panel.closePath();
    color.fillStyle = bands[index+1];
    color.fill(panel);
    color.strokeStyle = "#191a3a35";
    color.lineWidth = 1.8;
    color.stroke(edge);
    bump.strokeStyle = "#767676";
    bump.lineWidth = 2.9;
    bump.stroke(edge);
  }
  bump.fillStyle = "#777";
  for (let row=0,y=3;y<height;row++,y+=6) {
    bump.beginPath();
    for (let x=row%2 ? 5 : 1;x<width;x+=8) {
      bump.moveTo(x+1.3,y);
      bump.ellipse(x,y,1.3,.87,0,0,Math.PI*2);
    }
    bump.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(relief);
  map.wrapS = bumpMap.wrapS = THREE.RepeatWrapping;
  return {map,bumpMap};
}

export async function createCabinet(chamber, links, { lost, settled, replay = true } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "cabinet-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:"low-power"});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.transmissionResolutionScale = .60;
  const scene = new THREE.Scene();
  const backdrop = backdropTexture();
  scene.background = backdrop;
  const reflection = lightbox(renderer);
  scene.environment = reflection.texture;
  scene.environmentIntensity = .68;
  scene.add(new THREE.HemisphereLight(0xf2e5ff, 0x9d82b0, 1.13));

  const key = new THREE.DirectionalLight(0xffeadf, 1.40);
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
  const rim = new THREE.DirectionalLight(0xdcc3ff, 1.02);
  rim.position.set(5, 4, -2);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xebd9ff, .48);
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
    document.fonts.load("800 82px Geist"),
    document.fonts.load("700 58px Geist")
  ]);
  const colors = links.map(link => getComputedStyle(link).getPropertyValue("--shell").trim());
  const ledColors = links.map(link => getComputedStyle(link).getPropertyValue("--led").trim());
  const printFiltering = Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const titleMeasure = document.createElement("canvas").getContext("2d");
  titleMeasure.font = "700 58px Geist, sans-serif";
  const titleWidths = links.filter(link=>link.id==="backoffice" || link.id==="uninorte")
    .map(link=>titleMeasure.measureText(link.dataset.title).width);
  const projectFont = "700 "+Math.floor(58*Math.min(1,415/Math.max(1,...titleWidths)))+"px Geist, sans-serif";
  const layouts = new Map();
  function prizePrints(compact) {
    if (!layouts.has(compact)) {
      layouts.set(compact,links.map((link,index) => link.id==="volleyball-prize" ? null
        : faceTexture(link,imported[index],printFiltering,projectFont,compact)));
    }
    return layouts.get(compact);
  }
  const volleyballSurface = volleyballTextures();
  const metal = new THREE.MeshStandardMaterial({color:0xcdd6e1, metalness:.95, roughness:.23,
    bumpMap:steelGrain, bumpScale:.006, envMapIntensity:1.45});
  const blackMetal = new THREE.MeshStandardMaterial({color:0x343842, metalness:.81, roughness:.31,
    envMapIntensity:1.25});
  const rubber = new THREE.MeshStandardMaterial({color:0x202127, roughness:.74});
  const cableJacket = new THREE.MeshStandardMaterial({color:0x151923, roughness:.34, metalness:.14});
  const duckSkin = new THREE.MeshPhysicalMaterial({color:0xc6933b,roughness:.59,clearcoat:.16,clearcoatRoughness:.45});
  const duckBill = new THREE.MeshStandardMaterial({color:0xa96039,roughness:.63});
  const eyes = new THREE.MeshStandardMaterial({color:0x272521,roughness:.53});
  const rig = new THREE.Group();
  scene.add(rig);
  function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(geometry,material);
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  const motorProfile = [
    [.11,-.22],[.14,-.20],[.14,-.15],[.185,-.14],[.20,-.12],[.20,-.085],
    [.176,-.066],[.176,.02],[.21,.036],[.22,.06],[.22,.12],[.205,.14],
    [.181,.14],[.181,.43],[.165,.46],[.075,.46],[.058,.49],[0,.49]
  ].map(([radius,height]) => new THREE.Vector2(radius,height));
  mesh(new THREE.LatheGeometry(motorProfile,32),metal,rig);
  for (const y of [-.166,.021,.347,.364]) {
    mesh(new THREE.CylinderGeometry(y<0 ? .148 : .183,y<0 ? .148 : .183,.015,24),blackMetal,rig,0,y);
  }
  const plug = mesh(new THREE.CylinderGeometry(.061,.071,.14,16),blackMetal,rig,.193,.333);
  plug.rotation.z = -Math.PI/2;
  const slider = mesh(new THREE.CylinderGeometry(.073,.073,.25,18),metal,rig,0,-.25);
  mesh(new THREE.CylinderGeometry(.115,.115,.054,24),blackMetal,slider,0,-.125);
  const jaws = [];
  const blade = new THREE.Shape();
  blade.moveTo(-.044,.035);
  blade.quadraticCurveTo(.47,-.29,.553,-.65);
  blade.quadraticCurveTo(.628,-.92,.384,-1.16);
  blade.lineTo(.335,-1.125);
  blade.quadraticCurveTo(.552,-.907,.493,-.663);
  blade.quadraticCurveTo(.414,-.33,-.044,-.035);
  blade.closePath();
  const jawGeometry = new THREE.ExtrudeGeometry(blade,{
    depth:.061, bevelEnabled:true, bevelThickness:.009, bevelSize:.009, bevelSegments:2, curveSegments:12
  });
  jawGeometry.translate(0,0,-.0305);
  const bootGeometry = new RoundedBoxGeometry(.076,.224,.114,2,.017);
  const pinGeometry = new THREE.CylinderGeometry(.046,.046,.18,16);
  pinGeometry.rotateX(Math.PI/2);
  const linkGeometry = new THREE.CylinderGeometry(.022,.022,1,10);
  for (let index = 0; index < 3; index++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = index * Math.PI * 2 / 3 + .47;
    pivot.position.y = -.39;
    mesh(new RoundedBoxGeometry(.315,.095,.137,2,.018),blackMetal,pivot,.148,.041);
    mesh(pinGeometry,metal,pivot,.298,0);
    const knuckle = new THREE.Group();
    knuckle.position.x = .298;
    pivot.add(knuckle);
    mesh(jawGeometry,metal,knuckle);
    const boot = mesh(bootGeometry,rubber,knuckle,.406,-1.099);
    boot.rotation.z = -.64;
    const link = mesh(linkGeometry,metal,pivot);
    link.castShadow = false;
    rig.add(pivot);
    jaws.push({knuckle,link,azimuth:pivot.rotation.y,angle:REST_JAW});
  }
  const cable = mesh(new THREE.CylinderGeometry(.018,.018,1,10),metal,scene);
  cable.receiveShadow = false;
  // The power lead keeps the same turns while the winch pays out the load cable.
  const coilTurns = 30, coilSegments = coilTurns*8, coilSides = 6;
  const coilGeometry = new THREE.BufferGeometry();
  const coilVertices = new THREE.BufferAttribute(new Float32Array((coilSegments+1)*coilSides*3),3);
  const coilNormals = new THREE.BufferAttribute(new Float32Array(coilVertices.array.length),3);
  coilVertices.setUsage(THREE.DynamicDrawUsage);
  coilNormals.setUsage(THREE.DynamicDrawUsage);
  coilGeometry.setAttribute("position",coilVertices);
  coilGeometry.setAttribute("normal",coilNormals);
  const coilIndices = [];
  for (let i=0;i<coilSegments;i++) for (let j=0;j<coilSides;j++) {
    const a=i*coilSides+j, b=i*coilSides+(j+1)%coilSides;
    coilIndices.push(a,b,a+coilSides,b,b+coilSides,a+coilSides);
  }
  coilGeometry.setIndex(coilIndices);
  const coil = mesh(coilGeometry,cableJacket,scene);
  coil.castShadow = coil.receiveShadow = false;
  coil.frustumCulled = false;
  const beamUp = new THREE.Vector3(0,1,0);
  const start = new THREE.Vector3(), end = new THREE.Vector3(), cableDirection = new THREE.Vector3();
  const leadStart = new THREE.Vector3(), leadEnd = new THREE.Vector3();
  const coilAxis = new THREE.Vector3(), radial = new THREE.Vector3(), tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const winding = Array.from({length:coilSegments+1},(_,i) => {
    const theta = i/coilSegments*coilTurns*2*Math.PI;
    return [Math.cos(theta),Math.sin(theta)];
  });
  const coilRing = Array.from({length:coilSides},(_,i) => {
    const theta = i/coilSides*2*Math.PI;
    return [Math.cos(theta),Math.sin(theta)];
  });
  const actuator = new THREE.Vector3(), rodEnd = new THREE.Vector3(), rodDirection = new THREE.Vector3();
  const guideForce = new CANNON.Vec3();
  const guideOrigin = new CANNON.Vec3();
  const upright = new CANNON.Vec3(0,1,0), frontward = new CANNON.Vec3(0,0,1);
  const prizeInverse = new CANNON.Quaternion(), prizeError = new CANNON.Quaternion();
  const prizeFacing = new THREE.Quaternion();
  const clawUp = new CANNON.Vec3(), clawForward = new CANNON.Vec3();
  const neutralYaw = new CANNON.Quaternion();
  const jawDirection = new CANNON.Vec3();
  const temp = new THREE.Vector3();
  const aimWorld = new THREE.Vector3();
  const dragRay = new THREE.Raycaster();
  const dragNdc = new THREE.Vector2();
  let dragHeight = 0;
  const dummy = new THREE.Object3D();
  const responsive = { compact: null, width: 0, height: 0 };
  let roomGroup, world, cableJoint, trolley, clawBody, ballMesh, halfWidth, farZ, nearZ;
  let ballBodies = [], cubes = [], toys = [];
  let prizesByBody;
  let selected = null;
  let pose = {x:.5,y:.54};
  let directAim = false;
  let clawDrag;
  let task, joint, heldCube, heldRest, handle = 0, last = 0, activeUntil = 0, dead = false;
  let accumulator = 0;
  let quietTime = 0;
  let slowFrames = 0;
  let arrival = 0;
  let parkingProgress = 1;
  let hasEntered = !replay;
  let started = false;
  let winchSpeed = 0;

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

  function duck(unit,depth,size,support) {
    const object = new THREE.Group();
    roomGroup.add(object);
    const geometry = new THREE.SphereGeometry(1,18,12);
    function part(scale,x,y,z,material,tilt=0) {
      const model = mesh(geometry,material,object,x*size,y*size,z*size);
      model.scale.set(...scale.map(value=>value*size));
      model.rotation.z = tilt;
    }
    part([.64,.38,.52],0,-.21,0,duckSkin);
    part([.36,.36,.32],.26,.19,.11,duckSkin);
    part([.27,.10,.21],.42,.105,.38,duckBill,-.08);
    part([.34,.16,.14],-.16,-.15,.42,duckSkin,-.23);
    part([.042,.055,.024],.27,.26,.412,eyes);
    part([.042,.055,.024],.48,.245,.354,eyes);
    const x = worldX(unit,depth);
    const toyBody = body(new CANNON.Box(new CANNON.Vec3(size*.47,size*.49,size*.40)),.62,
      CUBE,FRAME|CUBE|BALL,[x,support+size*.49+.02,depth]);
    toyBody.quaternion.setFromEuler(0,-.47,.14);
    toyBody.angularFactor.set(.14,.72,.14);
    toyBody.angularDamping = .78;
    return {object,toyBody,anchorX:x,anchorZ:depth};
  }

  function worldX(unit, depth) {
    const effectiveDistance = camera.position.z - depth + 1.05;
    return (unit-.5) * 2 * effectiveDistance * Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * camera.aspect;
  }

  function resinPrize(size,color,light,map,hasHoverRim) {
    const object = new THREE.Group();
    roomGroup.add(object);
    const pigment = new THREE.Color(color);
    const resin = new THREE.MeshPhysicalMaterial({
      color:pigment.clone().lerp(new THREE.Color(0xc8ced5),.055),
      transmission:.58,thickness:size*.29,ior:1.48,roughness:.31,metalness:0,
      attenuationColor:pigment.clone().lerp(new THREE.Color(0xffffff),.23),
      attenuationDistance:size*.73,clearcoat:.62,clearcoatRoughness:.29,envMapIntensity:.84
    });
    const hoverRim = hasHoverRim ? {value:0} : null;
    if (hoverRim) {
      resin.onBeforeCompile = shader => {
        shader.uniforms.hoverRim = hoverRim;
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>","#include <common>\nuniform float hoverRim;")
          .replace("#include <opaque_fragment>",`
            float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
            outgoingLight += vec3(hoverRim * smoothstep(0.25, 0.95, edge));
            #include <opaque_fragment>`);
      };
    }
    const core = new THREE.MeshStandardMaterial({color,emissive:light,emissiveIntensity:0,
      roughness:.60,metalness:.04});
    const print = new THREE.MeshBasicMaterial({map,transparent:true,alphaTest:.025,
      depthWrite:false,toneMapped:false});
    const inset = size*.80;
    mesh(new THREE.SphereGeometry(inset*.5,32,24),core,object);
    const shell = mesh(new THREE.SphereGeometry(size*.5,32,24),resin,object);
    shell.castShadow = false;
    const labelGeometry = new THREE.PlaneGeometry(size*.86,size*.86,22,22);
    const vertices = labelGeometry.attributes.position;
    const radiusSquared = (size*.506)**2;
    for(let i=0;i<vertices.count;i++){
      const distanceSquared = vertices.getX(i)**2+vertices.getY(i)**2;
      vertices.setZ(i,Math.sqrt(Math.max(.0025*radiusSquared,radiusSquared-distanceSquared)));
    }
    labelGeometry.computeBoundingSphere();
    const label = mesh(labelGeometry,print,object);
    label.castShadow = label.receiveShadow = false;
    return {object,innerLight:core,hoverRim,materials:[resin,core,print]};
  }

  function layout(arriving) {
    if (roomGroup) {
      scene.remove(roomGroup);
      const geometries = new Set();
      roomGroup.traverse(node=>{if (node.geometry) geometries.add(node.geometry);});
      geometries.forEach(geometry=>geometry.dispose());
      cubes.forEach(cube=>{
        cube.materials.forEach(material=>material.dispose());
      });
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
    const widthMargin = compact ? .26 : 1.3;
    halfWidth = Math.max(compact ? 2.4 : 4.3,worldX(.99,-3.5)+widthMargin);
    farZ = -4.3;
    nearZ = 5.55;
    box([halfWidth*2,.55,10.3],[0,-.31,.52]);
    box([halfWidth*2,11,.32],[0,5.4,farZ]);
    box([.30,11,10.3],[-halfWidth,5.4,.52]);
    box([.30,11,10.3],[halfWidth,5.4,.52]);
    box([halfWidth*2,3,.25],[0,1,nearZ]);

    const rng = random(751);
    const radius = compact ? .321 : .42;
    const columns = Math.max(compact ? 11 : 19,Math.ceil(halfWidth*1.95/(radius*2.15)));
    const rows = compact ? 8 : 9;
    const frontCount = Math.max(compact ? 12 : 21,Math.ceil(halfWidth*1.94/(radius*1.75)));
    const packedCount = links.length*(compact ? 4 : 3)+(compact ? 22 : 2);
    const ballMaterial = new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.73,metalness:.07,
      clearcoat:.10,clearcoatRoughness:.62,bumpMap:plasticBump,bumpScale:.006,envMapIntensity:.56});
    ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1,18,12),ballMaterial,columns*rows+frontCount+packedCount);
    ballMesh.castShadow = ballMesh.receiveShadow = true;
    ballMesh.frustumCulled = false;
    roomGroup.add(ballMesh);
    ballBodies = [];
    function addBall(x,y,z,r,mass=.19) {
      const ball = body(new CANNON.Sphere(r),mass,BALL,BALL|CUBE|FRAME|(mass ? CLAW : 0),[x,y,z]);
      ballMesh.setColorAt(ballBodies.length,new THREE.Color(palette[Math.floor(rng()*palette.length)]));
      ballBodies.push({ball,r});
    }
    // Horizontal position, depth, compact support height and size multiplier.
    const positions = compact ? {
      cargo:[.50,2.38,.44,.94], backoffice:[.75,-2.8,1.90,1], uninorte:[.205,1.24,.60,.84],
      "gotham-prize":[.25,-2.86,1.90,.82], profile:[.795,1.24,.60,.84],
      "volleyball-prize":[.65,-.43,1.62,.67], portal:[.50,-2.23,1.34,.79],
    } : {
      cargo:[.296,1.26,0,1.08], backoffice:[.501,1.05,0,1.07], uninorte:[.692,.48,0,1],
      "gotham-prize":[.405,-2.28,0,.82], profile:[.871,.88,0,1.01],
      "volleyball-prize":[.775,2.45,0,.88], portal:[.156,-2.10,0,.87],
    };
    const composition = Math.min(1,1.72/camera.aspect);
    const baseSize = compact ? clamp(worldX(.82,1.8),.72,1.40) : 1.80*clamp(camera.aspect/1.55,.62,1);
    const decals = prizePrints(compact);
    const placements = links.map(link => {
      const [unit,depth,compactSupport,sizeMultiplier] = positions[link.id];
      const x=worldX(.5+(unit-.5)*composition,depth);
      const isBall = link.id==="volleyball-prize";
      const size = isBall ? sizeMultiplier : baseSize*sizeMultiplier;
      return {link,depth,compactSupport,x,isBall,size};
    });
    const landingPockets = compact ? placements.filter(prize => prize.link.id === "cargo") : placements;
    function addLooseBall(x,y,z,r) {
      // Keep the landing pockets clear while the surrounding bed settles.
      if (landingPockets.some(prize=>Math.hypot(prize.x-x,prize.depth-z)<prize.size*.47+r*.58)) return;
      addBall(x,y,z,r);
    }
    for (let row=0;row<rows;row++) {
      for (let col=0;col<columns;col++) {
        const r = radius*(.72+rng()*.55);
        const span = halfWidth*1.94;
        const x = ((col+.18+(row%2)*.31+rng()*.30)/columns-.5)*span;
        const z = -3.65 + row*(8.25/rows)+rng()*.38;
        const y = r+.02+rng()*.38;
        addLooseBall(x,y,z,r);
      }
    }
    for(let i=0;i<frontCount;i++) {
      const r=radius*(.91+rng()*.36);
      const x=((i+rng()*.55)/frontCount-.5)*halfWidth*1.92;
      addLooseBall(x,r+.12+rng()*.48,3.75+rng()*1.35,r);
    }
    cubes = placements.map(({link,depth,compactSupport,x,isBall,size},index) => {
      const half = size/2;
      let seatedY;
      if (compact) {
        const r=size*.255;
        for(const across of [-1,1]) for(const front of [-1,1]) {
          const px=x+across*size*.30, pz=depth+front*size*.30;
          addBall(px,compactSupport-r,pz,r,0);
          if (compactSupport>=1.9) {
            addBall(px,compactSupport-r*3,pz,r*1.1,0);
            addBall(px,compactSupport-r*5,pz,r*1.13,0);
          }
        }
        seatedY=compactSupport+half+.09;
      } else {
        // Three ground-level balls make a seat, with the prize nestled between them.
        const r=isBall ? .32 : .45;
        const ring=half*.72;
        for (const angle of [-Math.PI/2,Math.PI/6,5*Math.PI/6]) {
          addBall(x+Math.cos(angle)*ring,r-.035,depth+Math.sin(angle)*ring,r,0);
        }
        seatedY=r-.035+Math.sqrt((half+r)**2-ring**2)+.025;
      }
      const drop = arriving && !isBall;
      const cubeBody = body(new CANNON.Sphere(half),isBall ? .64 : 1.85,CUBE,FRAME|CUBE|BALL,
        [x,drop ? 8.6+index*.56 : seatedY,depth]);
      if (!isBall && (arriving || compact)) world.removeBody(cubeBody);
      const yaw=[.08,-.075,.07,compact ? -.07 : .025,-.12,.52,.065][index];
      const lean=[-.066,.047,-.036,.066,.046,0,-.051][index];
      const restRotation = new CANNON.Quaternion().setFromEuler(lean*.65,yaw,lean);
      cubeBody.quaternion.copy(restRotation);
      if (drop) {
        const direction = Math.sign(lean);
        cubeBody.angularVelocity.set(-direction*(.23+.05*index),direction*.20,direction*(.54-.04*index));
      }
      let render;
      if (isBall) {
        const skin = new THREE.MeshStandardMaterial({...volleyballSurface,bumpScale:.012,roughness:.69,
          emissive:0xae8044,emissiveIntensity:0});
        const object = mesh(new THREE.SphereGeometry(half,40,28),skin,roomGroup);
        render = {object,innerLight:skin,materials:[skin]};
      } else {
        render = resinPrize(size,colors[index],ledColors[index],decals[index],link.id === "gotham-prize");
      }
      return {link,cubeBody,size,isBall,...render,lit:0,squash:0,landed:!drop,landTime:Infinity,
        fallSpeed:0,anchorX:x,anchorZ:depth,seatedY,restRotation,lean};
    });
    prizesByBody = new Map(cubes.map(prize=>[prize.cubeBody,prize]));
    if (compact) for(const [unit,z] of [[.40,-.34],[.64,-.24],[.31,2.64],[.69,3.42]]) {
      addBall(worldX(unit,z),.31,z,.36,0);
    }
    const toyLayout=compact ? [[.5,-.42,.50,.84]] : [[.5-.37*composition,2.36,.61,.57]];
    toys=toyLayout.map(([unit,z,scale,support]) => {
      const x=worldX(unit,z);
      const r=compact ? .33 : .43;
      for(const side of [-1,1]) addBall(x+side*scale*.23,support-r,z,r,0);
      return duck(unit,z,scale,support);
    });
    ballMesh.count = ballBodies.length;

    // Settle the prize bed before the project cubes enter the simulation.
    for (let step=0;step<210;step++) {
      world.step(FIXED_STEP);
      if (!world.hasActiveBodies) break;
    }
    if (arriving || compact) cubes.forEach(({cubeBody,isBall}) => {if (!isBall) world.addBody(cubeBody);});
    const rail = arriving ? PARK_HEIGHT : RAIL_HEIGHT;
    trolley = body(new CANNON.Sphere(.01),0,0,0,[0,rail,0]);
    trolley.type = CANNON.Body.KINEMATIC;
    trolley.allowSleep = false;
    clawBody = body(new CANNON.Sphere(.24),1.08,CLAW,BALL,[0,rail-3.35,0]);
    if (arriving) clawBody.type = CANNON.Body.KINEMATIC;
    for (const jaw of jaws) {
      jaw.contacts = [[.508,-.71,.085],[.403,-1.10,.083]].map(([x,y,radius]) => {
        clawBody.addShape(new CANNON.Sphere(radius));
        return {x,y,offset:clawBody.shapeOffsets.at(-1)};
      });
    }
    positionJawContacts();
    clawBody.updateBoundingRadius();
    clawBody.updateMassProperties();
    clawBody.linearDamping = .20;
    clawBody.angularDamping = .40;
    clawBody.allowSleep = false;
    cableJoint = new LoadWire(trolley,clawBody,3.35-EYELET_HEIGHT);
    world.addConstraint(cableJoint);
    winchSpeed = 0;
    quietTime = 0;
    arrival=arriving ? 3.12 : 0;
    parkingProgress = arriving ? 0 : 1;
  }

  function resize() {
    const width = chamber.clientWidth;
    const height = chamber.clientHeight;
    if (!width || !height || (width===responsive.width && height===responsive.height)) return;
    const compact = width/height < 1;
    const widthBand = Math.ceil(width/height * 4);
    const rebuild = compact !== responsive.compact || widthBand !== responsive.widthBand || !world;
    if (rebuild && (task || joint)) cancel();
    responsive.compact = compact;
    responsive.widthBand = widthBand;
    responsive.width = width;
    responsive.height = height;
    const density = Math.min(2,Math.max(1.25,devicePixelRatio || 1));
    const pixelBudget = compact ? 1600000 : 3600000;
    const pixelRatio = Math.min(density,Math.sqrt(pixelBudget/(width*height)));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    const textureAspect = backdrop.image.width/backdrop.image.height;
    backdrop.repeat.set(Math.min(1,camera.aspect/textureAspect),Math.min(1,textureAspect/camera.aspect));
    backdrop.offset.set((1-backdrop.repeat.x)*.5,(1-backdrop.repeat.y)*.5);
    camera.position.set(0,compact ? 2.66 : 2.63,compact ? 12.7 : 13.3);
    camera.lookAt(0,compact ? 3.35 : 3.55,-.4);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (rebuild) layout(!hasEntered);
    if (started) wake(3100);
  }

  function updateAim() {
    const depth = clamp((pose.y-.35)/.53,0,1);
    aimWorld.z = THREE.MathUtils.lerp(farZ+.9,nearZ-1.2,depth);
    let aimX = worldX(pose.x,aimWorld.z);
    if (directAim) {
      const candidate = cubes.find(prize=>prize.link.id===selected);
      const center = candidate?.cubeBody.position;
      if (clawDrag) {
        aimWorld.z = clawDrag.depth;
        dragNdc.set(clawDrag.x*2-1,1-clawDrag.y*2);
        dragRay.setFromCamera(dragNdc,camera);
        const {origin,direction} = dragRay.ray;
        const distance = (aimWorld.z-origin.z)/direction.z;
        aimX = origin.x+direction.x*distance;
        let minimum = 2.92;
        for (const prize of cubes) {
          const position = prize.cubeBody.position;
          const gap = Math.hypot(position.x-aimX,position.z-aimWorld.z);
          const clearance = 1-THREE.MathUtils.smoothstep(gap,prize.size*.42,prize.size*.82+.55);
          minimum = Math.max(minimum,2.92+clearance*Math.max(0,position.y+prize.size*.5+1.18-2.92));
        }
        dragHeight = clamp(origin.y+direction.y*distance+.46,minimum,RAIL_HEIGHT-1.12);
      } else {
        if (center) aimWorld.z = THREE.MathUtils.lerp(aimWorld.z,center.z,.68);
        const perUnit = temp.set(1,RAIL_HEIGHT-3.36,aimWorld.z).project(camera).x;
        aimX = (pose.x*2-1)/perUnit;
        if (center) aimX = THREE.MathUtils.lerp(aimX,center.x,.26);
      }
    }
    aimWorld.x = clamp(aimX,-halfWidth+.35,halfWidth-.35);
  }

  function positionJawContacts() {
    for (const {contacts,angle,azimuth} of jaws) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for (const {x,y,offset} of contacts) {
        const radius = .298+x*cos-y*sin;
        offset.set(radius*Math.cos(azimuth),-.39+x*sin+y*cos,-radius*Math.sin(azimuth));
      }
    }
    clawBody.aabbNeedsUpdate = true;
  }

  function stabilizeClaw() {
    clawBody.quaternion.vmult(upright,clawUp);
    clawBody.quaternion.vmult(frontward,clawForward);
    const yaw = Math.atan2(clawForward.x,clawForward.z);
    const velocity = clawBody.angularVelocity;
    const tilt = Math.acos(clamp(clawUp.y,-1,1));
    if (tilt > MAX_TILT) {
      neutralYaw.setFromEuler(0,yaw,0);
      clawBody.quaternion.slerp(neutralYaw,1-MAX_TILT/tilt,clawBody.quaternion);
      clawBody.aabbNeedsUpdate = true;
      velocity.x *= .6;
      velocity.z *= .6;
    }
    const load = heldCube ? 1 : 1.8;
    clawBody.torque.x = -load*clawUp.z-.6*velocity.x;
    clawBody.torque.z = load*clawUp.x-.6*velocity.z;
    clawBody.torque.y = -2.6*yaw-.85*velocity.y;
    const maxAngularSpeed = 2.6;
    const speed = velocity.length();
    if (speed > maxAngularSpeed) velocity.scale(maxAngularSpeed/speed,velocity);
  }

  function grip(cube) {
    const position = cube.cubeBody.position;
    heldRest = {position:position.clone(),rotation:cube.cubeBody.quaternion.clone()};
    joint = [-1,1].map(side => {
      const point = new CANNON.Vec3(position.x+side*cube.size*.23,position.y+cube.size*.40,position.z+cube.size*.12);
      const hinge = new CANNON.PointToPointConstraint(clawBody,clawBody.pointToLocalFrame(point),
        cube.cubeBody,cube.cubeBody.pointToLocalFrame(point),1500);
      hinge.collideConnected = false;
      world.addConstraint(hinge);
      return hinge;
    });
    heldCube = cube;
    cube.cubeBody.wakeUp();
  }

  function gripAngle(cube, azimuth) {
    const {position} = cube.cubeBody;
    jawDirection.set(Math.cos(azimuth),0,-Math.sin(azimuth));
    clawBody.quaternion.vmult(jawDirection,jawDirection);
    const radius = cube.size*.5;
    const offset = (position.x-clawBody.position.x)*jawDirection.x +
      (position.z-clawBody.position.z)*jawDirection.z;
    return clamp(Math.asin(clamp((radius+offset-.255)/1.17,-1,1))-.35,EMPTY_JAW,OPEN_JAW);
  }

  function drive(dt) {
    if (parkingProgress < 1) {
      const clear = cubes.every(prize => prize.isBall || prize.cubeBody.position.y+prize.size*.85 < 4.2);
      if (clear || parkingProgress > 0) parkingProgress = Math.min(1,parkingProgress+dt/.92);
      const ease = parkingProgress*parkingProgress*(3-2*parkingProgress);
      trolley.position.y = THREE.MathUtils.lerp(PARK_HEIGHT,RAIL_HEIGHT,ease);
      clawBody.position.y = trolley.position.y-3.35;
      clawBody.aabbNeedsUpdate = true;
      if (parkingProgress===1) {
        clawBody.type = CANNON.Body.DYNAMIC;
        clawBody.updateMassProperties();
      }
      return;
    }
    const picked = task?.cube;
    let goalX = picked?.cubeBody.position.x ?? (arrival > 0 ? 0 : aimWorld.x);
    let goalZ = picked?.cubeBody.position.z ?? (arrival > 0 ? 0 : aimWorld.z);
    let length = 3.14+pose.y*.30-EYELET_HEIGHT;
    let maxSpeed = 5;
    let jawAngle = REST_JAW;
    const heldByFinger = Boolean(clawDrag && !task && !joint);
    if (heldByFinger) {
      length = Math.hypot(trolley.position.x-goalX,trolley.position.z-goalZ,
        trolley.position.y-dragHeight-EYELET_HEIGHT);
      maxSpeed = 9;
      jawAngle = .18;
    }
    if (task) {
      task.elapsed += dt;
      const {stage,elapsed} = task;
      if (stage === "align") length = task.startLength;
      const gap = Math.hypot(clawBody.position.x-goalX,clawBody.position.z-goalZ);
      if (stage === "align" && ((elapsed >= .16 && gap < .28) || elapsed > .85)) {
        task.stage = "lower";
        task.elapsed = 0;
        task.phase("lower");
      }
      if (stage === "lower") {
        const palm = picked ? picked.cubeBody.position.y+picked.size*.5+.85 : 1.67;
        length = trolley.position.y-palm-EYELET_HEIGHT;
        if ((Math.abs(clawBody.position.y-palm) < .13 && Math.abs(clawBody.velocity.y)<.8 &&
             gap < (picked ? picked.size*.44 : .50)) || elapsed > 1.85) {
          task.stage = "close";
          task.elapsed = 0;
          task.length = cableJoint.distance;
          task.pickX = goalX;
          task.pickZ = goalZ;
          task.grippable = picked && gap < picked.size*.52 && Math.abs(clawBody.position.y-palm)<.44;
          task.phase("closed");
        }
      }
      jawAngle = OPEN_JAW;
      if (stage === "close" || stage === "lift") {
        goalX = task.pickX;
        goalZ = task.pickZ;
        length = stage === "close" ? task.length : LIFT_LENGTH;
        maxSpeed = heldCube ? 3.4 : 4.1;
        jawAngle = EMPTY_JAW;
        if (stage === "close" && elapsed >= .29) {
          if (task.grippable) grip(picked);
          task.stage = "lift";
          task.elapsed = 0;
          task.phase("lift");
        }
        if (stage === "lift" && elapsed > .37 && Math.abs(cableJoint.distance-length) < .08 &&
            Math.abs(clawBody.velocity.y) < .85) {
          const complete = task.finish;
          const held = Boolean(joint);
          task = null;
          complete(held);
        }
      }
    } else if (joint) {
      goalX=trolley.position.x;
      goalZ=trolley.position.z;
      length=LIFT_LENGTH;
      jawAngle=EMPTY_JAW;
    }
    const blend = 1-Math.exp(-dt*11);
    const nextX = clamp(goalX,-halfWidth+.3,halfWidth-.3);
    const following = directAim && !task && !joint;
    const xLimit = heldByFinger ? 11 : following ? 9 : 7;
    const zLimit = following ? 7 : 5.5;
    const xAcceleration = (heldByFinger ? 68 : following ? 48 : 35)*dt;
    const zAcceleration = (following ? 42 : 30)*dt;
    const response = heldByFinger ? 15 : following ? 10 : 7;
    const xSpeed = clamp((nextX-trolley.position.x)*response,-xLimit,xLimit);
    const zSpeed = clamp((goalZ-trolley.position.z)*response,-zLimit,zLimit);
    trolley.velocity.x += clamp(xSpeed-trolley.velocity.x,-xAcceleration,xAcceleration);
    trolley.velocity.z += clamp(zSpeed-trolley.velocity.z,-zAcceleration,zAcceleration);
    // The carriage tracks the cursor while the hanging assembly catches up under tension.
    const centering = following ? 28 : task ? 22 : 9;
    const damping = following ? 8 : task ? 8.5 : 4.2;
    const idleHeight = trolley.position.y-length-EYELET_HEIGHT;
    const excessRise = clawBody.position.y-idleHeight-.24;
    const snub = !task && !joint && excessRise > 0
      ? -22*excessRise-4*Math.max(0,clawBody.velocity.y) : 0;
    if (heldByFinger) {
      // Steer the hand-held claw itself, with the powered carriage following behind it.
      guideForce.set(
        clamp(92*(goalX-clawBody.position.x)-16*clawBody.velocity.x,-105,105),
        clamp(53*(dragHeight-clawBody.position.y)-12*clawBody.velocity.y,-58,58)+clawBody.mass*9.82,
        clamp(82*(goalZ-clawBody.position.z)-16*clawBody.velocity.z,-90,90)
      );
    } else {
      guideForce.set(
        centering*(trolley.position.x-clawBody.position.x)-damping*clawBody.velocity.x,snub,
        centering*(trolley.position.z-clawBody.position.z)-damping*clawBody.velocity.z
      );
    }
    clawBody.applyForce(guideForce,guideOrigin);
    stabilizeClaw();
    for (const cube of cubes) {
      const {cubeBody, anchorX, anchorZ} = cube;
      const held = cube === heldCube;
      if (!cube.isBall && cube.landed && cubeBody.sleepState !== CANNON.Body.SLEEPING) {
        // Let contacts roll the prize, then gradually guide its print back into view.
        cubeBody.quaternion.conjugate(prizeInverse);
        cube.restRotation.mult(prizeInverse,prizeError);
        const settled = clamp((cube.landTime-.10)/.65,0,1);
        const spring = (held ? 14 : 9+27*settled) * (prizeError.w<0 ? -1 : 1);
        const damping = held ? 2.6 : 2.8+2.4*settled;
        const {angularVelocity,torque} = cubeBody;
        torque.x += spring*prizeError.x-damping*angularVelocity.x;
        torque.y += spring*prizeError.y-damping*angularVelocity.y;
        torque.z += spring*prizeError.z-damping*angularVelocity.z;
      }
      if (held || cubeBody.position.y > 4) continue;
      const xError=anchorX-cubeBody.position.x;
      const zError=anchorZ-cubeBody.position.z;
      if (Math.hypot(xError,zError) < .055 && cubeBody.sleepState === CANNON.Body.SLEEPING) continue;
      guideForce.set(
        clamp(26*xError-7*cubeBody.velocity.x,-31,31), 0,
        clamp(26*zError-7*cubeBody.velocity.z,-31,31)
      );
      cubeBody.applyForce(guideForce,guideOrigin);
    }
    for (const {toyBody, anchorX, anchorZ} of toys) {
      if (toyBody.position.y > 3 || toyBody.sleepState === CANNON.Body.SLEEPING) continue;
      guideForce.set(10*(anchorX-toyBody.position.x)-3*toyBody.velocity.x, 0,
        10*(anchorZ-toyBody.position.z)-3*toyBody.velocity.z);
      toyBody.applyForce(guideForce,guideOrigin);
    }
    const remaining = length-cableJoint.distance;
    const acceleration = heldCube ? 8.5 : heldByFinger ? 38 : 12.5;
    const speed = Math.sign(remaining)*Math.min(maxSpeed,Math.sqrt(2*acceleration*Math.abs(remaining)));
    winchSpeed += clamp(speed-winchSpeed,-acceleration*dt,acceleration*dt);
    const payout = winchSpeed*dt;
    if (Math.sign(payout) === Math.sign(remaining) && Math.abs(payout) >= Math.abs(remaining)) {
      cableJoint.distance = length;
      winchSpeed = 0;
    } else {
      cableJoint.distance += payout;
    }
    const contactedCube = heldCube || (task?.stage === "close" && task.grippable ? picked : null);
    let openness = 0;
    for (const jaw of jaws) {
      const target = contactedCube ? gripAngle(contactedCube,jaw.azimuth) : jawAngle;
      jaw.angle += (target-jaw.angle)*blend;
      jaw.knuckle.rotation.z = jaw.angle;
      openness += jaw.angle/jaws.length;
    }
    positionJawContacts();
    slider.position.y = -.30+openness*.21;
    for (const {link,angle} of jaws) {
      actuator.set(.092,slider.position.y-.125+.39,0);
      rodEnd.set(.298-.072*Math.cos(angle)-.078*Math.sin(angle),-.072*Math.sin(angle)+.078*Math.cos(angle),0);
      setRod(link,actuator,rodEnd,rodDirection);
    }
  }

  function projectedBounds(object,halfWidth,bottomY,topY,halfDepth) {
    object.updateMatrixWorld(true);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const x of [-halfWidth,halfWidth]) {
      for (const y of [bottomY,topY]) {
        for (const z of [-halfDepth,halfDepth]) {
          temp.set(x,y,z).applyMatrix4(object.matrixWorld).project(camera);
          left=Math.min(left,temp.x); right=Math.max(right,temp.x);
          top=Math.min(top,-temp.y); bottom=Math.max(bottom,-temp.y);
        }
      }
    }
    const width = responsive.width/2, height = responsive.height/2;
    return {left:(left+1)*width,top:(top+1)*height,width:(right-left)*width,height:(bottom-top)*height};
  }

  function prizeBounds(cube) {
    const half = cube.size/2;
    const width = responsive.width/2, height = responsive.height/2;
    const {position,scale} = cube.object;
    temp.set(-half*scale.x,half*scale.y,0).applyQuaternion(camera.quaternion).add(position).project(camera);
    const left = (temp.x+1)*width, top = (1-temp.y)*height;
    temp.set(half*scale.x,-half*scale.y,0).applyQuaternion(camera.quaternion).add(position).project(camera);
    return {left,top,width:(temp.x+1)*width-left,height:(1-temp.y)*height-top};
  }

  function projectLink(cube) {
    const {left,top,width,height} = prizeBounds(cube);
    cube.link.style.setProperty("--hit-left", Math.round(left+5)+"px");
    cube.link.style.setProperty("--hit-top", Math.round(top+5)+"px");
    cube.link.style.setProperty("--hit-width", Math.max(44,Math.round(width-10))+"px");
    cube.link.style.setProperty("--hit-height", Math.max(44,Math.round(height-10))+"px");
  }

  function setRod(rod,from,to,direction) {
    direction.subVectors(to,from);
    rod.position.addVectors(from,to).multiplyScalar(.5);
    rod.scale.y = direction.length();
    rod.quaternion.setFromUnitVectors(beamUp,direction.normalize());
  }

  function drawSuspension() {
    rig.position.copy(clawBody.position);
    rig.quaternion.copy(clawBody.quaternion);
    end.set(0,EYELET_HEIGHT,0).applyQuaternion(rig.quaternion).add(rig.position);
    start.set(trolley.position.x,Math.max(12.4,trolley.position.y+.2),trolley.position.z);
    setRod(cable,end,start,cableDirection);

    leadStart.copy(start);
    leadStart.x += .78;
    leadStart.z -= .16;
    leadEnd.set(.26,.333,0).applyQuaternion(rig.quaternion).add(rig.position);
    coilAxis.subVectors(leadEnd,leadStart);
    const sway = clamp((start.x-rig.position.x)*.34,-.32,.32);
    const windingRate = coilTurns*2*Math.PI;
    for (let i=0;i<=coilSegments;i++) {
      const t = i/coilSegments;
      const [cos,sin] = winding[i];
      const bow = Math.sin(t*Math.PI);
      const radius = .106*Math.min(1,t*22,(1-t)*22);
      radial.set(cos,0,-sin);
      tangent.set(coilAxis.x+sway*Math.PI*Math.cos(t*Math.PI)-sin*radius*windingRate,
        coilAxis.y,coilAxis.z-cos*radius*windingRate).normalize();
      binormal.crossVectors(tangent,radial).normalize();
      radial.crossVectors(binormal,tangent);
      const x = leadStart.x+coilAxis.x*t+sway*bow+radius*cos;
      const y = leadStart.y+coilAxis.y*t;
      const z = leadStart.z+coilAxis.z*t-radius*sin;
      for (let j=0;j<coilSides;j++) {
        const [u,v] = coilRing[j];
        const nx = radial.x*u+binormal.x*v;
        const ny = radial.y*u+binormal.y*v;
        const nz = radial.z*u+binormal.z*v;
        const index = i*coilSides+j;
        coilNormals.setXYZ(index,nx,ny,nz);
        coilVertices.setXYZ(index,x+.016*nx,y+.016*ny,z+.016*nz);
      }
    }
    coilVertices.needsUpdate = coilNormals.needsUpdate = true;
  }

  function settleLooseSupports() {
    let moving = false;
    for (const {bi,bj} of world.contacts) {
      const ball = bi.collisionFilterGroup===BALL ? bi : bj;
      const prize = prizesByBody.get(ball===bi ? bj : bi);
      if (ball.collisionFilterGroup!==BALL || !ball.mass || !prize?.landed || prize===heldCube || prize.isBall) continue;
      const center = prize.cubeBody.position;
      const rise = ball.position.y-center.y;
      const trapped = center.y>prize.seatedY+.24 && rise<-.38*prize.size && Math.abs(prize.cubeBody.velocity.y)<.6;
      const balancedOnTop = rise>.42*prize.size;
      if ((!trapped && !balancedOnTop) || ball.velocity.lengthSquared()>.64) continue;
      const x = ball.position.x-center.x;
      const z = ball.position.z-center.z;
      const reach = Math.hypot(x,z+.07);
      if (reach>.36*prize.size) continue;
      const force = (trapped ? 2.9 : .72)/Math.max(.08,reach);
      ball.wakeUp();
      ball.force.x += force*x;
      ball.force.z += force*(z+.07);
      moving = true;
    }
    return moving;
  }

  function frame(time) {
    handle = 0;
    if (dead || document.hidden) return;
    const elapsed = last ? (time-last)/1000 : FIXED_STEP;
    const dt = clamp(elapsed,.001,.20);
    slowFrames = elapsed > .045 ? slowFrames+1 : 0;
    if (slowFrames >= 5 && renderer.transmissionResolutionScale > .40) {
      // Lower the refraction buffer while keeping the visible scene and prize prints sharp.
      renderer.transmissionResolutionScale = .40;
      slowFrames = 0;
    }
    last = time;
    updateAim();
    accumulator += dt;
    let settlingBed = false;
    while (accumulator >= FIXED_STEP) {
      for (const prize of cubes) if (!prize.landed) prize.fallSpeed = prize.cubeBody.velocity.y;
      drive(FIXED_STEP);
      if (!responsive.compact) settlingBed = settleLooseSupports() || settlingBed;
      world.step(FIXED_STEP);
      for (const prize of cubes) {
        prize.landTime += FIXED_STEP;
        if (prize.landed || prize.fallSpeed > -.65) continue;
        const body = prize.cubeBody;
        const landed = world.contacts.some(({bi,bj}) =>
          (bi===body && (bj.collisionFilterGroup & (BALL|FRAME))) ||
          (bj===body && (bi.collisionFilterGroup & (BALL|FRAME))));
        if (!landed) continue;
        prize.landed = true;
        prize.landTime = 0;
        body.velocity.y = clamp(-prize.fallSpeed*.13,.86,1.34);
        const turn = Math.sign(prize.lean)*clamp(-prize.fallSpeed*.12,.24,.85);
        body.angularVelocity.x -= turn*.52;
        body.angularVelocity.z += turn;
      }
      accumulator -= FIXED_STEP;
    }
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
      arrival=Math.max(parkingProgress < 1 ? .01 : 0,arrival-dt);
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
    let lightMoving = false;
    cubes.forEach(cube=>{
      cube.object.position.copy(cube.cubeBody.position);
      cube.object.quaternion.copy(cube.cubeBody.quaternion);
      if (!cube.isBall) {
        const deviation = prizeFacing.copy(cube.restRotation).angleTo(cube.object.quaternion);
        const landingTurn = cube.landed ? Math.exp(-Math.max(0,cube.landTime-.10)*2.15) : 1;
        const gripTurn = cube.squash/.071;
        const maxTurn = .12+.31*Math.max(landingTurn,gripTurn);
        if (deviation>maxTurn) cube.object.quaternion.slerp(prizeFacing,1-maxTurn/deviation);
        if (cube.cubeBody.angularVelocity.lengthSquared()>.0064) lightMoving = true;
      }
      const target = cube.link.id===selected ? 1 : 0;
      cube.lit += (target-cube.lit)*(1-Math.exp(-dt*(directAim ? 15 : 8)));
      if (Math.abs(cube.lit-target)<.007) cube.lit=target;
      else lightMoving = true;
      cube.innerLight.emissiveIntensity = cube.lit*(cube.isBall ? .065 : directAim ? 1.38 : .85);
      if (cube.hoverRim) cube.hoverRim.value = directAim ? 0 : cube.lit * .075;
      const pinched = heldCube===cube || (task?.cube===cube && task.stage==="close" && task.grippable);
      const squeeze = pinched ? (cube.isBall ? .027 : .071) : 0;
      cube.squash += (squeeze-cube.squash)*(1-Math.exp(-dt*14));
      const {landTime} = cube;
      const bounce = landTime < .68 ? .16*Math.exp(-landTime*5.5)*Math.sin(landTime*19) : 0;
      cube.object.scale.set(1-cube.squash+.45*bounce,1+.54*cube.squash-bounce,1-cube.squash+.45*bounce);
      cube.object.position.y -= cube.size*.45*bounce;
      if (landTime < .68 || Math.abs(squeeze-cube.squash)>.001) lightMoving = true;
      if (!task && !joint) projectLink(cube);
    });
    toys.forEach(({object,toyBody})=>{
      object.position.copy(toyBody.position);
      object.quaternion.copy(toyBody.quaternion);
    });
    const trolleyError = Math.hypot(trolley.position.x-aimWorld.x,trolley.position.z-aimWorld.z);
    const movingClaw = clawBody.velocity.lengthSquared() > .0025 ||
      clawBody.angularVelocity.lengthSquared() > .0049 || Math.abs(winchSpeed) > .04 ||
      (!joint && trolleyError > .028);
    quietTime = movingClaw ? 0 : quietTime+dt;
    const keepRunning = task || arrival > 0 || lightMoving || settlingBed || quietTime < .24 || time < activeUntil;
    drawSuspension();
    renderer.render(scene,camera);
    if (keepRunning) handle = requestAnimationFrame(frame);
    else last = 0;
  }

  function wake(duration=950) {
    if (dead || document.hidden || !started) return;
    activeUntil=Math.max(activeUntil,performance.now()+duration);
    if (!handle) handle=requestAnimationFrame(frame);
  }

  function cancel(resolve=true) {
    clawDrag = undefined;
    if (joint) {
      joint.forEach(hinge=>world.removeConstraint(hinge));
      joint = null;
    }
    if (heldCube && heldRest) {
      const body = heldCube.cubeBody;
      body.position.copy(heldRest.position);
      body.quaternion.copy(heldRest.rotation);
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.aabbNeedsUpdate = true;
      body.wakeUp();
    }
    heldRest = null;
    heldCube = null;
    const previous = task;
    task = null;
    if (resolve) previous?.finish(false);
    wake();
  }

  chamber.prepend(canvas);
  resize();
  await renderer.compileAsync(scene,camera);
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
  function visibilityChanged() {
    if (document.hidden) last = 0;
    else wake(500);
  }
  document.addEventListener("visibilitychange",visibilityChanged);
  return {
    start() {
      if (started || dead) return;
      started = true;
      frame(performance.now());
    },
    bounds(id) {
      const prize = cubes.find(item => item.link.id===id);
      if (prize) return prizeBounds(prize);
    },
    clawHandle() {
      if (!started || dead || parkingProgress<1) return;
      const bounds = projectedBounds(rig,.93,-1.52,.48,.63);
      temp.set(0,-.46,0).applyMatrix4(rig.matrixWorld).project(camera);
      return {...bounds,x:(temp.x+1)*responsive.width/2,y:(1-temp.y)*responsive.height/2,depth:rig.position.z};
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(handle);
      sizeObserver.disconnect();
      document.removeEventListener("visibilitychange",visibilityChanged);
      renderer.dispose();
      canvas.remove();
    },
    aim(point,id,fromTouch,drag) {pose=point;selected=id;directAim=fromTouch;clawDrag=drag;quietTime=0;wake(150);},
    pick(id, phase) {
      cancel();
      updateAim();
      const cube=cubes.find(item=>item.link.id===id);
      return new Promise(finish=>{
        task={cube,phase,finish,stage:"align",elapsed:0,startLength:cableJoint.distance};
        wake(1500);
      });
    },
    cancel,
  };
}
