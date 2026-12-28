const vertexSource = `
  attribute vec3 point;
  attribute vec3 normal;
  uniform vec2 angle;
  uniform vec2 aspect;
  varying vec3 surface;
  varying vec3 direction;

  vec3 rotate(vec3 v) {
    float cx = cos(angle.x), sx = sin(angle.x);
    float cy = cos(angle.y), sy = sin(angle.y);
    v = vec3(v.x, cx * v.y - sx * v.z, sx * v.y + cx * v.z);
    return vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);
  }

  void main() {
    surface = rotate(point);
    direction = rotate(normal);
    float depth = 4.8 - surface.z;
    gl_Position = vec4(surface.xy * aspect * 2.62, depth * .56 - 2.1, depth);
  }
`;

const fragmentSource = `
  precision mediump float;
  varying vec3 surface;
  varying vec3 direction;

  void main() {
    vec3 n = normalize(direction);
    vec3 view = normalize(vec3(0., 0., 4.8) - surface);
    vec3 reflection = reflect(-view, n);
    float rim = pow(1. - max(dot(n, view), 0.), 2.5);
    float sky = smoothstep(-.7, .8, reflection.y);
    float left = pow(max(dot(reflection, normalize(vec3(-.72, .48, .47))), 0.), 7.);
    float right = pow(max(dot(reflection, normalize(vec3(.66, .35, -.54))), 0.), 11.);
    float low = pow(max(dot(reflection, normalize(vec3(.26, -.86, .44))), 0.), 8.);
    float strip = exp(-12. * abs(reflection.x + .26 * reflection.y + .29)) * sky;
    vec3 color = mix(vec3(.035, .065, .16), vec3(.24, .43, .83), sky);
    color += left * vec3(.75, .81, 1.) + right * vec3(.38, .55, 1.);
    color += low * vec3(.15, .25, .57) + strip * vec3(.25, .37, .58);
    color += rim * vec3(.23, .39, .69);
    gl_FragColor = vec4(color / (.78 + color * .36), 1.);
  }
`;

const normalize = (vector) => {
  const length = Math.hypot(...vector);
  return vector.map((component) => component / length);
};
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];

function knot(t) {
  const radius = 1.12 + .42 * Math.cos(3 * t);
  return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), .49 * Math.sin(3 * t)];
}

function makeMesh(compact) {
  const length = compact ? 144 : 216;
  const sides = compact ? 18 : 22;
  const vertices = [];
  const triangles = [];

  for (let ring = 0; ring <= length; ring++) {
    const t = ring / length * 2 * Math.PI;
    const center = knot(t);
    const before = knot(t - .001);
    const after = knot(t + .001);
    const tangent = normalize(after.map((value, axis) => value - before[axis]));
    const horizontal = normalize(cross(tangent, [0, 0, 1]));
    const vertical = cross(tangent, horizontal);
    const twist = t * 2;
    const wide = horizontal.map((value, axis) => value * Math.cos(twist) + vertical[axis] * Math.sin(twist));
    const narrow = cross(tangent, wide);

    for (let side = 0; side <= sides; side++) {
      const u = side / sides * 2 * Math.PI;
      const a = Math.cos(u);
      const b = Math.sin(u);
      const point = center.map((value, axis) => value + .30 * a * wide[axis] + .14 * b * narrow[axis]);
      const normal = normalize(wide.map((value, axis) => a * value / .30 + b * narrow[axis] / .14));
      vertices.push(...point, ...normal);
      if (ring < length && side < sides) {
        const i = ring * (sides + 1) + side;
        const j = i + sides + 1;
        triangles.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
  }

  return { vertices: new Float32Array(vertices), triangles: new Uint16Array(triangles) };
}

function createRenderer(canvas, coarsePointer) {
  const gl = canvas.getContext('webgl', { antialias: !coarsePointer.matches, alpha: true });
  if (!gl) return null;
  const program = gl.createProgram();

  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const { vertices, triangles } = makeMesh(coarsePointer.matches);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
  for (const [name, offset] of [['point', 0], ['normal', 12]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
  }
  gl.enable(gl.DEPTH_TEST);
  const angle = gl.getUniformLocation(program, 'angle');
  const aspect = gl.getUniformLocation(program, 'aspect');

  let ready = false;
  let displayed = false;

  function resize() {
    const density = Math.min(window.devicePixelRatio, coarsePointer.matches ? 1 : 1.5);
    const cssWidth = canvas.clientWidth;
    const width = Math.round(cssWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    if (!width || !height || gl.isContextLost()) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    const scale = cssWidth < 500 ? .9 : 1;
    gl.uniform2f(aspect, scale * Math.min(1, height / width), scale * Math.min(1, width / height));
    ready = true;
  }

  function draw(x, y) {
    if (!ready || gl.isContextLost()) return;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(angle, x, y);
    gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    if (!displayed) {
      displayed = true;
      canvas.classList.add('is-rendered');
    }
  }

  resize();
  return { draw, resize };
}

export function mountHeroSculpture(canvas, reducedMotion, coarsePointer) {
  let render;
  try {
    render = createRenderer(canvas, coarsePointer);
  } catch (error) {
    console.warn('3D hero unavailable:', error.message);
  }

  if (render) {
    let frame = 0;
    let visible = false;
    let paused = false;
    let elapsed = 0;
    let previous = 0;
    let lastDraw = 0;
    let targetX = 0;
    let targetY = 0;
    let tiltX = 0;
    let tiltY = 0;

    function draw(now) {
      frame = 0;
      if (reducedMotion.matches) {
        render.draw(.33, -.36);
        return;
      }

      elapsed += previous ? Math.min(now - previous, 50) * .001 : 0;
      previous = now;
      if (!coarsePointer.matches || now - lastDraw >= 32) {
        lastDraw = now;
        tiltX += (targetX - tiltX) * .065;
        tiltY += (targetY - tiltY) * .065;
        render.draw(.33 + Math.sin(elapsed * .28) * .23 + tiltX, -.36 + elapsed * .17 + tiltY);
      }
      if (visible && !document.hidden) frame = requestAnimationFrame(draw);
    }

    function update() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      if (visible && !paused && !document.hidden && render) frame = requestAnimationFrame(draw);
    }

    const scene = canvas.closest('.hero-studio');
    scene.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
      const bounds = scene.getBoundingClientRect();
      targetX = ((event.clientY - bounds.top) / bounds.height - .5) * -.9;
      targetY = ((event.clientX - bounds.left) / bounds.width - .5) * .9;
    });
    scene.addEventListener('pointerleave', () => { targetX = targetY = 0; });

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(scene);
    new ResizeObserver(() => {
      render?.resize();
      if (reducedMotion.matches) render?.draw(.33, -.36);
    }).observe(canvas);
    reducedMotion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      canvas.classList.remove('is-rendered');
      render = null;
      update();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      render = createRenderer(canvas, coarsePointer);
      update();
    });
    return (next) => {
      if (paused === next) return;
      paused = next;
      update();
    };
  }
}
