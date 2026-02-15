/**
 * Variable Proximity Effect (Vanilla JS Port)
 * Applies variable font weight/width based on mouse cursor proximity.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Configuration
    const CONFIG = {
        radius: 100, // Distance of effect
        falloff: 'linear', // 'linear', 'exponential', 'gaussian'
        fromSettings: "'wght' 400, 'opsz' 9", // Base state
        toSettings: "'wght' 1000, 'opsz' 40", // Hover state
        selector: 'h1, h2, h3, h4, h5, h6, p, a, button, li, span.featured, .skill-name' // Targets
    };

    // Parse font variation settings string into a map
    function parseSettings(settingsStr) {
        return new Map(
            settingsStr.split(',')
                .map(s => s.trim())
                .map(s => {
                    const parts = s.split(' ');
                    const name = parts[0].replace(/['"]/g, '');
                    const value = parseFloat(parts[1]);
                    return [name, value];
                })
        );
    }

    const fromSettingsMap = parseSettings(CONFIG.fromSettings);
    const toSettingsMap = parseSettings(CONFIG.toSettings);

    // Pre-calculate axis deltas
    const axes = Array.from(fromSettingsMap.entries()).map(([axis, fromValue]) => ({
        axis,
        fromValue,
        toValue: toSettingsMap.get(axis) ?? fromValue
    }));

    // Mouse position tracking
    const mouse = { x: 0, y: 0 };
    let isMouseInWindow = false;

    window.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        isMouseInWindow = true;
    });

    window.addEventListener('mouseout', () => {
        // Optional: disable effect when mouse leaves window, or just let it stay at last pos
        // isMouseInWindow = false; 
    });

    // Store all character elements to animate
    const registry = [];

    // Helper: Split text content into spans
    function processElement(element) {
        // Skip if already processed or has children (unless it's simple formatting like strong/em)
        // For simplicity in this portfolio, we'll try to target leaf nodes or safe containers.
        if (element.children.length > 0 && element.tagName !== 'BUTTON' && element.tagName !== 'A') {
            // Recurse into children? Or just skip complex containers?
            // To avoid breaking layout, we should be careful.
            // Let's try to wrap text nodes directly.
            Array.from(element.childNodes).forEach(child => {
                if (child.nodeType === Node.TEXT_NODE && child.textContent.trim().length > 0) {
                    replaceTextNode(child);
                } else if (child.nodeType === Node.ELEMENT_NODE) {
                    processElement(child);
                }
            });
            return;
        }

        // Leaf-ish element (or button/link)
        // If it's a leaf, replace its content.
        let text = element.innerText;
        if (!text) return;

        // Clear content
        element.innerHTML = '';
        element.style.display = 'inline-block'; // Ensure container wraps properly

        // Rebuild with words/chars
        const words = text.split(' ');
        words.forEach((word, wordIndex) => {
            const wordSpan = document.createElement('span');
            wordSpan.style.display = 'inline-block';
            wordSpan.style.whiteSpace = 'nowrap';

            word.split('').forEach(char => {
                const charSpan = document.createElement('span');
                charSpan.textContent = char;
                charSpan.className = 'variable-proximity-char';
                // Set initial state
                charSpan.style.fontVariationSettings = CONFIG.fromSettings;

                wordSpan.appendChild(charSpan);
                registry.push({
                    element: charSpan,
                    rect: null // Will calculate lazily or on resize
                });
            });

            element.appendChild(wordSpan);

            // Add space unless it's the last word
            if (wordIndex < words.length - 1) {
                const space = document.createTextNode(' ');
                element.appendChild(space);
            }
        });

        // Add sr-only text for accessibility if needed, 
        // but since we kept the text in spans, screen readers generally read it fine.
        // We can add aria-label if necessary, but standard behavior usually works with span-broken words.
    }

    function replaceTextNode(textNode) {
        const spanWrapper = document.createElement('span');
        const words = textNode.textContent.split(' ');

        words.forEach((word, wordIndex) => {
            const wordSpan = document.createElement('span');
            wordSpan.style.display = 'inline-block';
            wordSpan.style.whiteSpace = 'nowrap';

            word.split('').forEach(char => {
                const charSpan = document.createElement('span');
                charSpan.textContent = char;
                charSpan.className = 'variable-proximity-char';
                charSpan.style.fontVariationSettings = CONFIG.fromSettings;
                wordSpan.appendChild(charSpan);
                registry.push({ element: charSpan, rect: null });
            });

            spanWrapper.appendChild(wordSpan);
            if (wordIndex < words.length - 1) {
                spanWrapper.appendChild(document.createTextNode(' '));
            }
        });

        textNode.parentNode.replaceChild(spanWrapper, textNode);
    }

    // Initialization: Find targets
    const targets = document.querySelectorAll(CONFIG.selector);
    targets.forEach(el => {
        // Only process if it doesn't already have the class (idempotency)
        if (!el.classList.contains('processed-proximity')) {
            el.classList.add('processed-proximity');
            processElement(el);
        }
    });

    // Layout Calculation
    function updateLayout() {
        registry.forEach(item => {
            item.rect = item.element.getBoundingClientRect();
        });
    }

    // Initial layout calc
    // Wait a bit for other styles/fonts to load? 
    setTimeout(updateLayout, 500);
    window.addEventListener('resize', updateLayout);
    window.addEventListener('scroll', updateLayout); // Update rects on scroll since they are relative to viewport

    // Animation Loop
    function animate() {
        if (!isMouseInWindow) {
            requestAnimationFrame(animate);
            return;
        }

        registry.forEach(item => {
            if (!item.rect) return;

            // Center of the character
            const charX = item.rect.left + item.rect.width / 2;
            const charY = item.rect.top + item.rect.height / 2;

            const dist = Math.sqrt(Math.pow(mouse.x - charX, 2) + Math.pow(mouse.y - charY, 2));

            let newSettings = CONFIG.fromSettings;

            if (dist < CONFIG.radius) {
                const norm = 1 - (dist / CONFIG.radius);
                let falloffValue = norm;

                // Falloff type
                if (CONFIG.falloff === 'exponential') falloffValue = norm * norm;
                if (CONFIG.falloff === 'gaussian') falloffValue = Math.exp(-((dist / (CONFIG.radius / 2)) ** 2) / 2);

                // Calculate interpolated settings
                newSettings = axes.map(({ axis, fromValue, toValue }) => {
                    const val = fromValue + (toValue - fromValue) * falloffValue;
                    return `'${axis}' ${val.toFixed(2)}`;
                }).join(', ');
            }

            // access style directly is fast enough for < 1000 nodes? 
            // optimization: only update if changed significantly? 
            // browser style recalc is the bottleneck.
            item.element.style.fontVariationSettings = newSettings;
        });

        requestAnimationFrame(animate);
    }

    animate();
});
