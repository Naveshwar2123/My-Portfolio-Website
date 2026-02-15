console.log('LightRays script starting...');
// Removed CDN import to use local ogl.js
const { Renderer, Program, Triangle, Mesh } = window.ogl || {};

if (!window.ogl) {
    console.error('OGL not found on window. Ensure ogl.js is loaded before this script.');
}

const DEFAULT_COLOR = '#ffffff';

const hexToRgb = hex => {
    let alpha = false,
        h = hex.slice(hex.startsWith('#') ? 1 : 0);
    if (h.length === 3) h = [...h].map(x => x + x).join('');
    else if (h.length === 8) alpha = true;
    h = parseInt(h, 16);
    return [
        (h >>> (alpha ? 24 : 16)) / 255,
        ((h >>> (alpha ? 16 : 8)) & 0xff) / 255,
        ((h >>> (alpha ? 8 : 0)) & 0xff) / 255
    ];
};

const getAnchorAndDir = (origin, w, h) => {
    const outside = 0.2;
    switch (origin) {
        case 'top-left':
            return { anchor: [0, -outside * h], dir: [0, 1] };
        case 'top-right':
            return { anchor: [w, -outside * h], dir: [0, 1] };
        case 'left':
            return { anchor: [-outside * w, 0.5 * h], dir: [1, 0] };
        case 'right':
            return { anchor: [(1 + outside) * w, 0.5 * h], dir: [-1, 0] };
        case 'bottom-left':
            return { anchor: [0, (1 + outside) * h], dir: [0, -1] };
        case 'bottom-center':
            return { anchor: [0.5 * w, (1 + outside) * h], dir: [0, -1] };
        case 'bottom-right':
            return { anchor: [w, (1 + outside) * h], dir: [0, -1] };
        case 'top-center':
        default:
            return { anchor: [0.5 * w, -outside * h], dir: [0, 1] };
    }
};

// Expose to window for non-module usage
window.LightRays = class LightRays {
    constructor(container, options = {}) {
        this.container = container;
        this.options = {
            raysOrigin: 'top-center',
            raysColor: DEFAULT_COLOR,
            raysSpeed: 1,
            lightSpread: 1,
            rayLength: 2,
            pulsating: false,
            fadeDistance: 1.0,
            saturation: 1.0,
            followMouse: true,
            mouseInfluence: 0.1,
            noiseAmount: 0.0,
            distortion: 0.0,
            ...options
        };

        this.mouse = { x: 0.5, y: 0.5 };
        this.smoothMouse = { x: 0.5, y: 0.5 };
        this.animationId = null;
        this.renderer = null;
        this.mesh = null;
        this.uniforms = null;
        this.isVisible = true;

        this.init();
    }

    async init() {
        if (!this.container) return;

        // Visibility Observer
        this.observer = new IntersectionObserver(
            ([entry]) => {
                this.isVisible = entry.isIntersecting;
                if (!this.isVisible && this.animationId) {
                    cancelAnimationFrame(this.animationId);
                    this.animationId = null;
                } else if (this.isVisible && !this.animationId && this.renderer) {
                    this.animationId = requestAnimationFrame(this.loop.bind(this));
                }
            },
            { threshold: 0.1 }
        );
        this.observer.observe(this.container);

        // WebGL Init
        this.renderer = new Renderer({
            dpr: Math.min(window.devicePixelRatio, 2),
            alpha: true
        });

        const gl = this.renderer.gl;
        gl.canvas.style.width = '100%';
        gl.canvas.style.height = '100%';
        gl.canvas.style.display = 'block';

        this.container.innerHTML = '';
        this.container.appendChild(gl.canvas);

        const vert = `
        attribute vec2 position;
        varying vec2 vUv;
        void main() {
            vUv = position * 0.5 + 0.5;
            gl_Position = vec4(position, 0.0, 1.0);
        }`;

        const frag = `precision highp float;
        uniform float iTime;
        uniform vec2  iResolution;
        uniform vec2  rayPos;
        uniform vec2  rayDir;
        uniform vec3  raysColor;
        uniform float raysSpeed;
        uniform float lightSpread;
        uniform float rayLength;
        uniform float pulsating;
        uniform float fadeDistance;
        uniform float saturation;
        uniform vec2  mousePos;
        uniform float mouseInfluence;
        uniform float noiseAmount;
        uniform float distortion;

        varying vec2 vUv;

        float noise(vec2 st) {
            return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
        }

        float rayStrength(vec2 raySource, vec2 rayRefDirection, vec2 coord,
                        float seedA, float seedB, float speed) {
            vec2 sourceToCoord = coord - raySource;
            vec2 dirNorm = normalize(sourceToCoord);
            float cosAngle = dot(dirNorm, rayRefDirection);

            float distortedAngle = cosAngle + distortion * sin(iTime * 2.0 + length(sourceToCoord) * 0.01) * 0.2;
            
            float spreadFactor = pow(max(distortedAngle, 0.0), 1.0 / max(lightSpread, 0.001));

            float distance = length(sourceToCoord);
            float maxDistance = iResolution.x * rayLength;
            float lengthFalloff = clamp((maxDistance - distance) / maxDistance, 0.0, 1.0);
            
            float fadeFalloff = clamp((iResolution.x * fadeDistance - distance) / (iResolution.x * fadeDistance), 0.5, 1.0);
            float pulse = pulsating > 0.5 ? (0.8 + 0.2 * sin(iTime * speed * 3.0)) : 1.0;

            float baseStrength = clamp(
                (0.45 + 0.15 * sin(distortedAngle * seedA + iTime * speed)) +
                (0.3 + 0.2 * cos(-distortedAngle * seedB + iTime * speed)),
                0.0, 1.0
            );

            return baseStrength * lengthFalloff * fadeFalloff * spreadFactor * pulse;
        }

        void mainImage(out vec4 fragColor, in vec2 fragCoord) {
            vec2 coord = vec2(fragCoord.x, iResolution.y - fragCoord.y);
            
            vec2 finalRayDir = rayDir;
            if (mouseInfluence > 0.0) {
                vec2 mouseScreenPos = mousePos * iResolution.xy;
                vec2 mouseDirection = normalize(mouseScreenPos - rayPos);
                finalRayDir = normalize(mix(rayDir, mouseDirection, mouseInfluence));
            }

            vec4 rays1 = vec4(1.0) *
                        rayStrength(rayPos, finalRayDir, coord, 36.2214, 21.11349,
                                    1.5 * raysSpeed);
            vec4 rays2 = vec4(1.0) *
                        rayStrength(rayPos, finalRayDir, coord, 22.3991, 18.0234,
                                    1.1 * raysSpeed);

            fragColor = rays1 * 0.5 + rays2 * 0.4;

            if (noiseAmount > 0.0) {
                float n = noise(coord * 0.01 + iTime * 0.1);
                fragColor.rgb *= (1.0 - noiseAmount + noiseAmount * n);
            }

            float brightness = 1.0 - (coord.y / iResolution.y);
            fragColor.x *= 0.1 + brightness * 0.8;
            fragColor.y *= 0.3 + brightness * 0.6;
            fragColor.z *= 0.5 + brightness * 0.5;

            if (saturation != 1.0) {
                float gray = dot(fragColor.rgb, vec3(0.299, 0.587, 0.114));
                fragColor.rgb = mix(vec3(gray), fragColor.rgb, saturation);
            }

            fragColor.rgb *= raysColor;
        }

        void main() {
            vec4 color;
            mainImage(color, gl_FragCoord.xy);
            gl_FragColor  = color;
        }`;

        this.uniforms = {
            iTime: { value: 0 },
            iResolution: { value: [1, 1] },
            rayPos: { value: [0, 0] },
            rayDir: { value: [0, 1] },
            raysColor: { value: hexToRgb(this.options.raysColor) },
            raysSpeed: { value: this.options.raysSpeed },
            lightSpread: { value: this.options.lightSpread },
            rayLength: { value: this.options.rayLength },
            pulsating: { value: this.options.pulsating ? 1.0 : 0.0 },
            fadeDistance: { value: this.options.fadeDistance },
            saturation: { value: this.options.saturation },
            mousePos: { value: [0.5, 0.5] },
            mouseInfluence: { value: this.options.mouseInfluence },
            noiseAmount: { value: this.options.noiseAmount },
            distortion: { value: this.options.distortion }
        };

        const geometry = new Triangle(gl);
        const program = new Program(gl, {
            vertex: vert,
            fragment: frag,
            uniforms: this.uniforms
        });

        this.mesh = new Mesh(gl, { geometry, program });

        // Event Listeners
        this.resizeHandler = this.updatePlacement.bind(this);
        window.addEventListener('resize', this.resizeHandler);

        if (this.options.followMouse) {
            this.mouseHandler = this.handleMouseMove.bind(this);
            window.addEventListener('mousemove', this.mouseHandler);
        }

        this.updatePlacement();
        this.animationId = requestAnimationFrame(this.loop.bind(this));
    }

    updatePlacement() {
        if (!this.container || !this.renderer) return;

        this.renderer.dpr = Math.min(window.devicePixelRatio, 2);

        const { clientWidth: wCSS, clientHeight: hCSS } = this.container;
        this.renderer.setSize(wCSS, hCSS);

        const dpr = this.renderer.dpr;
        const w = wCSS * dpr;
        const h = hCSS * dpr;

        this.uniforms.iResolution.value = [w, h];

        const { anchor, dir } = getAnchorAndDir(this.options.raysOrigin, w, h);
        this.uniforms.rayPos.value = anchor;
        this.uniforms.rayDir.value = dir;
    }

    handleMouseMove(e) {
        if (!this.container) return;
        const rect = this.container.getBoundingClientRect();
        // Mouse calc might need to be relative to screen if container is full screen or relative to container
        // React code used relative to container.
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        this.mouse = { x, y };
    }

    loop(t) {
        if (!this.renderer || !this.uniforms || !this.mesh) return;

        this.uniforms.iTime.value = t * 0.001;

        if (this.options.followMouse && this.options.mouseInfluence > 0.0) {
            const smoothing = 0.92;
            this.smoothMouse.x = this.smoothMouse.x * smoothing + this.mouse.x * (1 - smoothing);
            this.smoothMouse.y = this.smoothMouse.y * smoothing + this.mouse.y * (1 - smoothing);
            this.uniforms.mousePos.value = [this.smoothMouse.x, this.smoothMouse.y];
        }

        this.renderer.render({ scene: this.mesh });
        this.animationId = requestAnimationFrame(this.loop.bind(this));
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        window.removeEventListener('resize', this.resizeHandler);
        if (this.mouseHandler) {
            window.removeEventListener('mousemove', this.mouseHandler);
        }
        if (this.observer) this.observer.disconnect();

        // OGL/WebGL cleanup if possible
        if (this.renderer && this.renderer.gl && this.renderer.gl.canvas.parentNode) {
            this.renderer.gl.canvas.parentNode.removeChild(this.renderer.gl.canvas);
        }
    }
}
