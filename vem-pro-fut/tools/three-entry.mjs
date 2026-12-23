/* Só o que a cena usa do Three.js. Para gerar vendor/three.js de novo, numa pasta temporária:
   npm i three@0.180 esbuild
   npx esbuild <caminho>/tools/three-entry.mjs --bundle --minify --format=iife --global-name=THREE --outfile=<caminho>/vendor/three.js
   (com NODE_PATH apontando para o node_modules dessa pasta) */
export {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture,
  CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, Fog,
  Group, HalfFloatType, HemisphereLight, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, MeshToonMaterial, NearestFilter, Object3D, PCFSoftShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
  QuadraticBezierCurve3, Raycaster, RedFormat, RingGeometry, Scene, ShaderMaterial, Shape, ExtrudeGeometry, SphereGeometry,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
