class ElectricBorder {
    constructor(target, options = {}) {
        this.target = target;
        this.options = {
            color: options.color || '#5227FF',
            speed: options.speed || 1,
            chaos: options.chaos || 1,
            thickness: options.thickness || 2,
            ...options
        };

        this.id = 'eb-' + Math.random().toString(36).substr(2, 9);
        this.init();
    }

    init() {
        // Prepare target
        this.target.style.position = 'relative';
        this.target.classList.add('electric-border-instance');

        // Inject CSS variables locally or globally? 
        // Better locally on the element to support multiple colors
        this.target.style.setProperty('--electric-border-color', this.options.color);
        this.target.style.setProperty('--eb-border-width', `${this.options.thickness}px`);

        // Calculate light color (approximation since we don't have oklch in all browsers/contexts or easy JS conversion without lib)
        // We'll trust the CSS to handle `oklch` if supported, or fallback.
        // The user provided CSS uses `oklch(from ...)` which is modern.

        this.renderDOM();
        this.updateAnim();

        // Observe resize
        this.resizeObserver = new ResizeObserver(() => this.updateAnim());
        this.resizeObserver.observe(this.target);
    }

    renderDOM() {
        const { id } = this;
        // SVG Structure
        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("class", "eb-svg");
        svg.setAttribute("focusable", "false");
        svg.style.position = "absolute"; // Fix: User CSS said 'fixed' but that might break layout flow if multiple. Code said fixed.
        // Actually, React code had .eb-svg { position: fixed ... } to hide it.

        // Filter Definition
        const defs = document.createElementNS(svgNS, "defs");
        const filter = document.createElementNS(svgNS, "filter");
        filter.setAttribute("id", `turbulent-displace-${id}`);
        filter.setAttribute("x", "-20%");
        filter.setAttribute("y", "-20%");
        filter.setAttribute("width", "140%");
        filter.setAttribute("height", "140%");
        filter.setAttribute("color-interpolation-filters", "sRGB");

        // Turbulence 1
        const feTurb1 = document.createElementNS(svgNS, "feTurbulence");
        feTurb1.setAttribute("type", "turbulence");
        feTurb1.setAttribute("baseFrequency", "0.02");
        feTurb1.setAttribute("numOctaves", "10");
        feTurb1.setAttribute("result", "noise1");
        feTurb1.setAttribute("seed", "1");

        const feOffset1 = document.createElementNS(svgNS, "feOffset");
        feOffset1.setAttribute("in", "noise1");
        feOffset1.setAttribute("result", "offsetNoise1");
        const animDy1 = document.createElementNS(svgNS, "animate");
        animDy1.setAttribute("attributeName", "dy");
        animDy1.setAttribute("values", "700; 0"); // Will be updated by JS
        animDy1.setAttribute("dur", "6s");
        animDy1.setAttribute("repeatCount", "indefinite");
        feOffset1.appendChild(animDy1);

        // Turbulence 2
        const feTurb2 = document.createElementNS(svgNS, "feTurbulence");
        feTurb2.setAttribute("type", "turbulence");
        feTurb2.setAttribute("baseFrequency", "0.02");
        feTurb2.setAttribute("numOctaves", "10");
        feTurb2.setAttribute("result", "noise2");
        feTurb2.setAttribute("seed", "1");

        const feOffset2 = document.createElementNS(svgNS, "feOffset");
        feOffset2.setAttribute("in", "noise2");
        feOffset2.setAttribute("result", "offsetNoise2");
        const animDy2 = document.createElementNS(svgNS, "animate");
        animDy2.setAttribute("attributeName", "dy");
        animDy2.setAttribute("values", "0; -700"); // Will be updated by JS
        animDy2.setAttribute("dur", "6s");
        animDy2.setAttribute("repeatCount", "indefinite");
        feOffset2.appendChild(animDy2);

        // Turbulence 3 (Seed 2)
        const feTurb3 = document.createElementNS(svgNS, "feTurbulence");
        feTurb3.setAttribute("type", "turbulence");
        feTurb3.setAttribute("baseFrequency", "0.02");
        feTurb3.setAttribute("numOctaves", "10");
        feTurb3.setAttribute("result", "noise1");
        feTurb3.setAttribute("seed", "2");

        const feOffset3 = document.createElementNS(svgNS, "feOffset");
        feOffset3.setAttribute("in", "noise1");
        feOffset3.setAttribute("result", "offsetNoise3");
        const animDx1 = document.createElementNS(svgNS, "animate");
        animDx1.setAttribute("attributeName", "dx");
        animDx1.setAttribute("values", "490; 0"); // Updated by JS
        animDx1.setAttribute("dur", "6s");
        animDx1.setAttribute("repeatCount", "indefinite");
        feOffset3.appendChild(animDx1);

        // Turbulence 4 (Seed 2)
        const feTurb4 = document.createElementNS(svgNS, "feTurbulence");
        feTurb4.setAttribute("type", "turbulence");
        feTurb4.setAttribute("baseFrequency", "0.02");
        feTurb4.setAttribute("numOctaves", "10");
        feTurb4.setAttribute("result", "noise2");
        feTurb4.setAttribute("seed", "2");

        const feOffset4 = document.createElementNS(svgNS, "feOffset");
        feOffset4.setAttribute("in", "noise2");
        feOffset4.setAttribute("result", "offsetNoise4");
        const animDx2 = document.createElementNS(svgNS, "animate");
        animDx2.setAttribute("attributeName", "dx");
        animDx2.setAttribute("values", "0; -490"); // Updated by JS
        animDx2.setAttribute("dur", "6s");
        animDx2.setAttribute("repeatCount", "indefinite");
        feOffset4.appendChild(animDx2);

        // Composites & Blend
        const feComp1 = document.createElementNS(svgNS, "feComposite");
        feComp1.setAttribute("in", "offsetNoise1");
        feComp1.setAttribute("in2", "offsetNoise2");
        feComp1.setAttribute("result", "part1");

        const feComp2 = document.createElementNS(svgNS, "feComposite");
        feComp2.setAttribute("in", "offsetNoise3");
        feComp2.setAttribute("in2", "offsetNoise4");
        feComp2.setAttribute("result", "part2");

        const feBlend = document.createElementNS(svgNS, "feBlend");
        feBlend.setAttribute("in", "part1");
        feBlend.setAttribute("in2", "part2");
        feBlend.setAttribute("mode", "color-dodge");
        feBlend.setAttribute("result", "combinedNoise");

        const feDisp = document.createElementNS(svgNS, "feDisplacementMap");
        feDisp.setAttribute("in", "SourceGraphic");
        feDisp.setAttribute("in2", "combinedNoise");
        feDisp.setAttribute("scale", "30");
        feDisp.setAttribute("xChannelSelector", "R");
        feDisp.setAttribute("yChannelSelector", "B");

        // Append all to filter
        filter.append(feTurb1, feOffset1, feTurb2, feOffset2, feTurb3, feOffset3, feTurb4, feOffset4, feComp1, feComp2, feBlend, feDisp);
        defs.appendChild(filter);
        svg.appendChild(defs);

        // Layers
        const layers = document.createElement('div');
        layers.className = 'eb-layers';
        layers.innerHTML = `
            <div class="eb-stroke" style="filter: url(#turbulent-displace-${id});"></div>
            <div class="eb-glow-1"></div>
            <div class="eb-glow-2"></div>
            <div class="eb-background-glow"></div>
        `;

        this.target.appendChild(svg);
        this.target.appendChild(layers);

        this.svg = svg;
    }

    updateAnim() {
        const { speed, chaos } = this.options;
        const width = this.target.offsetWidth;
        const height = this.target.offsetHeight;

        // Update Filters
        const dyAnims = this.svg.querySelectorAll('feOffset > animate[attributeName="dy"]');
        if (dyAnims.length >= 2) {
            dyAnims[0].setAttribute('values', `${height}; 0`);
            dyAnims[1].setAttribute('values', `0; -${height}`);
        }

        const dxAnims = this.svg.querySelectorAll('feOffset > animate[attributeName="dx"]');
        if (dxAnims.length >= 2) {
            dxAnims[0].setAttribute('values', `${width}; 0`);
            dxAnims[1].setAttribute('values', `0; -${width}`);
        }

        const baseDur = 6;
        const dur = Math.max(0.001, baseDur / (speed || 1));
        [...dyAnims, ...dxAnims].forEach(a => a.setAttribute('dur', `${dur}s`));

        const disp = this.svg.querySelector('feDisplacementMap');
        if (disp) disp.setAttribute('scale', String(30 * (chaos || 1)));

        // Restart animations to sync
        /* 
           Restarting SMIL animations in JS is tricky across browsers. 
           Often unnecessary if values update live. 
           We'll leave it unless it glitches.
        */

        // Force filter region update
        const filter = this.svg.querySelector('filter');
        if (filter) {
            filter.setAttribute('x', '-200%');
            filter.setAttribute('y', '-200%');
            filter.setAttribute('width', '500%');
            filter.setAttribute('height', '500%');
        }
    }
}
