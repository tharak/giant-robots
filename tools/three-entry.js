// What the game uses of three.js: tools/vendor_three.sh bundles just this into web/js/vendor/three.js.
export {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points, InstancedMesh, LineSegments,
  BufferGeometry, BufferAttribute, PlaneGeometry, CircleGeometry, RingGeometry, SphereGeometry,
  MeshStandardMaterial, MeshBasicMaterial, PointsMaterial, LineBasicMaterial, ShaderMaterial,
  DirectionalLight, HemisphereLight, AmbientLight, PointLight,
  Vector2, Vector3, Vector4, Matrix4, Quaternion, Euler, Raycaster, Plane, Box3, Sphere,
  CanvasTexture, DataTexture, RGBAFormat, WebGLRenderTarget,
  AdditiveBlending, NormalBlending, DoubleSide, FrontSide, BackSide,
  PCFShadowMap, BasicShadowMap, SRGBColorSpace, LinearSRGBColorSpace, ACESFilmicToneMapping, NoToneMapping, DynamicDrawUsage, REVISION,
  // The duel (web/js/duel/) only:
  Texture, DepthTexture, PMREMGenerator, OrthographicCamera, SpotLight, InterleavedBuffer, InterleavedBufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  HalfFloatType, UnsignedIntType, RepeatWrapping, ClampToEdgeWrapping, LinearFilter, NearestFilter, LinearMipmapLinearFilter, CustomBlending, OneFactor, OneMinusSrcAlphaFactor,
} from 'three';
export { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
