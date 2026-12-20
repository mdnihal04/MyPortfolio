/* ========== Interactive 3D DNA & Rain Background ========== */
(function () {
    const canvas = document.getElementById('bg-3d-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Theme cache
    let skinColor = '#ec1839';
    let isDark = false;

    function hexToRgb(hex) {
        const clean = hex.trim().replace('#', '');
        if (clean.length === 3) {
            return {
                r: parseInt(clean[0] + clean[0], 16),
                g: parseInt(clean[1] + clean[1], 16),
                b: parseInt(clean[2] + clean[2], 16)
            };
        }
        const num = parseInt(clean, 16);
        if (Number.isNaN(num)) return { r: 236, g: 24, b: 57 };
        return {
            r: (num >> 16) & 255,
            g: (num >> 8) & 255,
            b: num & 255
        };
    }

    function updateTheme() {
        isDark = document.body.classList.contains('dark');
        const computed = getComputedStyle(document.documentElement).getPropertyValue('--skin-color').trim();
        if (computed) skinColor = computed;
    }

    // Observe body class (dark/light) and theme stylesheet changes
    const themeObserver = new MutationObserver(updateTheme);
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.querySelectorAll('.alternate-style').forEach(link => {
        const linkObserver = new MutationObserver(updateTheme);
        linkObserver.observe(link, { attributes: true, attributeFilter: ['disabled'] });
    });

    // Resize handler
    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    // Interactive state (smoothly interpolated)
    const state = {
        mouseX: 0,
        mouseY: 0,
        targetMouseX: 0,
        targetMouseY: 0,
        scroll: 0,
        targetScroll: 0,
        scrollVelocity: 0,
        sectionTilt: 0,
        targetSectionTilt: 0,
        time: 0
    };

    window.addEventListener('mousemove', (e) => {
        state.targetMouseX = (e.clientX / width - 0.5) * 2;
        state.targetMouseY = (e.clientY / height - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length > 0) {
            state.targetMouseX = (e.touches[0].clientX / width - 0.5) * 2;
            state.targetMouseY = (e.touches[0].clientY / height - 0.5) * 2;
        }
    }, { passive: true });

    // Listen to smooth scrolling on every .section (sections are fixed & scrollable)
    let lastScrollTop = 0;
    document.querySelectorAll('.section').forEach((sec, idx) => {
        sec.addEventListener('scroll', () => {
            const st = sec.scrollTop;
            const maxScroll = Math.max(sec.scrollHeight - sec.clientHeight, 1);
            const norm = st / maxScroll;
            state.scrollVelocity = Math.max(-4, Math.min(4, (st - lastScrollTop) * 0.08));
            lastScrollTop = st;
            state.targetScroll = norm + idx * 0.25;
        }, { passive: true });
    });

    // React to nav clicks for smooth 3D camera tilt
    document.querySelectorAll('.nav a, .hire-me').forEach((link, idx) => {
        link.addEventListener('click', () => {
            state.targetSectionTilt = (idx % 5 - 2) * 0.14;
            lastScrollTop = 0;
            state.scrollVelocity = 1.6;
        });
    });

    // Also react to wheel events even on short sections
    window.addEventListener('wheel', (e) => {
        state.targetScroll += e.deltaY * 0.0008;
        state.scrollVelocity = Math.max(-4, Math.min(4, state.scrollVelocity + e.deltaY * 0.004));
    }, { passive: true });

    // 3D Projection helper
    const FOV = 620;
    function project(x, y, z) {
        const scale = FOV / (FOV + z + 380);
        return {
            x: width * 0.5 + x * scale,
            y: height * 0.5 + y * scale,
            scale,
            z
        };
    }

    function rotate3D(x, y, z, rx, ry, rz) {
        // Rotate Y
        const cy = Math.cos(ry), sy = Math.sin(ry);
        let x1 = x * cy - z * sy;
        let z1 = x * sy + z * cy;
        // Rotate X
        const cx = Math.cos(rx), sx = Math.sin(rx);
        let y2 = y * cx - z1 * sx;
        let z2 = y * sx + z1 * cx;
        // Rotate Z
        const cz = Math.cos(rz), sz = Math.sin(rz);
        let x3 = x1 * cz - y2 * sz;
        let y3 = x1 * sz + y2 * cz;
        return { x: x3, y: y3, z: z2 };
    }

    // ---- 3D Raindrops ----
    const RAIN_COUNT = 110;
    const rainDrops = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
        rainDrops.push({
            x: (Math.random() - 0.5) * 1600,
            y: (Math.random() - 0.5) * 1200,
            z: Math.random() * 700 - 200,
            speed: 3 + Math.random() * 7,
            length: 18 + Math.random() * 38,
            alpha: 0.15 + Math.random() * 0.45
        });
    }

    // ---- 3D Ambient Particles ----
    const PARTICLE_COUNT = 55;
    const particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push({
            x: (Math.random() - 0.5) * 1200,
            y: (Math.random() - 0.5) * 900,
            z: Math.random() * 600 - 200,
            size: 1.2 + Math.random() * 2.8,
            driftX: (Math.random() - 0.5) * 0.35,
            driftY: (Math.random() - 0.5) * 0.35,
            phase: Math.random() * Math.PI * 2
        });
    }

    // ---- Background Mode Support ----
    let bgMode = 'both'; // 'both' | 'dna' | 'rain'
    window.setBg3DMode = function (mode) {
        if (mode === 'dna' || mode === 'rain' || mode === 'both') {
            bgMode = mode;
        }
    };

    // ---- Main Render Loop ----
    function draw() {
        state.time += 0.012;

        // Smooth damping
        state.mouseX += (state.targetMouseX - state.mouseX) * 0.05;
        state.mouseY += (state.targetMouseY - state.mouseY) * 0.05;
        state.scroll += (state.targetScroll - state.scroll) * 0.06;
        state.sectionTilt += (state.targetSectionTilt - state.sectionTilt) * 0.04;
        state.scrollVelocity *= 0.92;

        const rgb = hexToRgb(skinColor);
        const accentRgb = isDark
            ? { r: Math.min(255, rgb.r + 45), g: Math.min(255, rgb.g + 45), b: Math.min(255, rgb.b + 45) }
            : rgb;
        const secondaryRgb = isDark
            ? { r: 120, g: 195, b: 255 }
            : { r: 78, g: 115, b: 223 };

        ctx.clearRect(0, 0, width, height);

        // Subtle radial glow matching theme
        const glowX = width * (0.55 + state.mouseX * 0.08);
        const glowY = height * (0.5 + state.mouseY * 0.08);
        const grad = ctx.createRadialGradient(glowX, glowY, 20, glowX, glowY, Math.max(width, height) * 0.65);
        grad.addColorStop(0, `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${isDark ? 0.09 : 0.06})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        const rx = state.mouseY * 0.22 + state.sectionTilt * 0.4;
        const ry = state.time * 0.35 + state.scroll * 2.2 + state.mouseX * 0.45;
        const rz = -0.38 + state.mouseX * 0.08 + state.sectionTilt;

        // 1. Draw 3D Rain
        if (bgMode === 'both' || bgMode === 'rain') {
            const rainBoost = 1 + Math.abs(state.scrollVelocity) * 0.85;
            const driftX = state.mouseX * 2.2;
            ctx.lineCap = 'round';
            for (let i = 0; i < rainDrops.length; i++) {
                const d = rainDrops[i];
                d.y += d.speed * rainBoost;
                d.x += driftX * (1 - d.z / 900);
                if (d.y > 680) {
                    d.y = -680;
                    d.x = (Math.random() - 0.5) * 1600;
                }
                if (d.x > 900) d.x = -900;
                if (d.x < -900) d.x = 900;

                const p1 = project(d.x, d.y, d.z);
                const p2 = project(d.x - driftX * 0.8, d.y - d.length, d.z);
                if (p1.scale <= 0 || p2.scale <= 0) continue;

                const alpha = d.alpha * (isDark ? 0.65 : 0.42) * Math.min(1, p1.scale * 1.15);
                const useAccent = i % 4 === 0;
                const c = useAccent ? accentRgb : secondaryRgb;
                ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(3)})`;
                ctx.lineWidth = Math.max(0.7, 1.8 * p1.scale);
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
            }
        }

        // 2. Draw Ambient 3D Particles
        for (let i = 0; i < particles.length; i++) {
            const pt = particles[i];
            pt.x += pt.driftX;
            pt.y += pt.driftY + Math.sin(state.time + pt.phase) * 0.15;
            if (pt.x > 650) pt.x = -650;
            if (pt.x < -650) pt.x = 650;
            if (pt.y > 500) pt.y = -500;
            if (pt.y < -500) pt.y = 500;

            const rot = rotate3D(pt.x, pt.y, pt.z, rx * 0.4, ry * 0.15, 0);
            const p = project(rot.x, rot.y, rot.z);
            if (p.scale <= 0) continue;

            const alpha = (isDark ? 0.45 : 0.28) * Math.min(1, p.scale);
            const c = i % 2 === 0 ? accentRgb : secondaryRgb;
            ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, pt.size * p.scale, 0, Math.PI * 2);
            ctx.fill();
        }

        // 3. Draw 3D DNA Double Helix
        if (bgMode === 'both' || bgMode === 'dna') {
            const nodes = [];
            const pairCount = 34;
            const spacing = 22;
            const radius = Math.min(width, height) < 700 ? 78 : 112;
            const dnaOffsetX = width > 991 ? width * 0.12 : 0;

            for (let i = 0; i < pairCount; i++) {
                const t = i - (pairCount - 1) / 2;
                const yBase = t * spacing + ((state.scroll * 120) % spacing);
                const angle = i * 0.38 + state.time * 1.15 + state.scroll * 3.0;

                const xA = Math.cos(angle) * radius;
                const zA = Math.sin(angle) * radius;
                const xB = Math.cos(angle + Math.PI) * radius;
                const zB = Math.sin(angle + Math.PI) * radius;

                const rA = rotate3D(xA, yBase, zA, rx, ry * 0.35, rz);
                const rB = rotate3D(xB, yBase, zB, rx, ry * 0.35, rz);

                const pA = project(rA.x + dnaOffsetX, rA.y, rA.z);
                const pB = project(rB.x + dnaOffsetX, rB.y, rB.z);

                const avgZ = (rA.z + rB.z) * 0.5;
                nodes.push({ pA, pB, rA, rB, avgZ, index: i });
            }

            // Depth-sort back to front
            nodes.sort((a, b) => b.avgZ - a.avgZ);

            // Draw backbone connectors
            ctx.lineWidth = 1.6;
            for (let i = 0; i < nodes.length - 1; i++) {
                // Find neighbor by original index for smooth helix ribbons
                const cur = nodes[i];
                const next = nodes.find(n => n.index === cur.index + 1);
                if (!next) continue;

                const depthA = Math.max(0.12, Math.min(0.85, (1 - (cur.rA.z + 200) / 500)));
                ctx.strokeStyle = `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${(depthA * (isDark ? 0.55 : 0.38)).toFixed(3)})`;
                ctx.beginPath();
                ctx.moveTo(cur.pA.x, cur.pA.y);
                ctx.lineTo(next.pA.x, next.pA.y);
                ctx.stroke();

                const depthB = Math.max(0.12, Math.min(0.85, (1 - (cur.rB.z + 200) / 500)));
                ctx.strokeStyle = `rgba(${secondaryRgb.r}, ${secondaryRgb.g}, ${secondaryRgb.b}, ${(depthB * (isDark ? 0.55 : 0.38)).toFixed(3)})`;
                ctx.beginPath();
                ctx.moveTo(cur.pB.x, cur.pB.y);
                ctx.lineTo(next.pB.x, next.pB.y);
                ctx.stroke();
            }

            // Draw rungs & nucleotide spheres
            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                const depthFactor = Math.max(0.15, Math.min(1, 1 - (n.avgZ + 220) / 520));
                const alpha = depthFactor * (isDark ? 0.72 : 0.5);

                // Base pair rung
                const rungGrad = ctx.createLinearGradient(n.pA.x, n.pA.y, n.pB.x, n.pB.y);
                rungGrad.addColorStop(0, `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${(alpha * 0.65).toFixed(3)})`);
                rungGrad.addColorStop(1, `rgba(${secondaryRgb.r}, ${secondaryRgb.g}, ${secondaryRgb.b}, ${(alpha * 0.65).toFixed(3)})`);
                ctx.strokeStyle = rungGrad;
                ctx.lineWidth = Math.max(0.8, 1.8 * ((n.pA.scale + n.pB.scale) * 0.5));
                ctx.beginPath();
                ctx.moveTo(n.pA.x, n.pA.y);
                ctx.lineTo(n.pB.x, n.pB.y);
                ctx.stroke();

                // Strand A node
                const rSizeA = Math.max(2, 5.8 * n.pA.scale);
                ctx.fillStyle = `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${alpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(n.pA.x, n.pA.y, rSizeA, 0, Math.PI * 2);
                ctx.fill();

                // Soft highlight core on Strand A
                ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.45).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(n.pA.x - rSizeA * 0.25, n.pA.y - rSizeA * 0.25, rSizeA * 0.35, 0, Math.PI * 2);
                ctx.fill();

                // Strand B node
                const rSizeB = Math.max(2, 5.8 * n.pB.scale);
                ctx.fillStyle = `rgba(${secondaryRgb.r}, ${secondaryRgb.g}, ${secondaryRgb.b}, ${alpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(n.pB.x, n.pB.y, rSizeB, 0, Math.PI * 2);
                ctx.fill();

                // Soft highlight core on Strand B
                ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.45).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(n.pB.x - rSizeB * 0.25, n.pB.y - rSizeB * 0.25, rSizeB * 0.35, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        requestAnimationFrame(draw);
    }

    updateTheme();
    requestAnimationFrame(draw);
})();
