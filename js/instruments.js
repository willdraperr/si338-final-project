/* instruments.js

   One antique instrument per mental model, drawn as a single-color line drawing.
   Each one plays for a second when its page opens, stops, and runs again on hover.

   Model pages: <div data-instrument="governor"></div> inside <figure class="instrument">
   Home cards:  <div data-instrument="governor" data-card></div> inside a .card-link

   Every instrument has:
     label      its name, for screen readers
     art(id)    returns the drawing; `id` keeps clip-path names unique on the page
     rig(p)     gets every element marked data-p="name" and returns two functions:
       intro(t)     places the parts for the opening, with t from 0 to 1
       run(dt, on)  moves the parts forward dt seconds; `on` is true while hovered.
                    Returns false once everything has come to rest

   What the shapes look like is set by their class names in css/instruments.css  */

(function () {

    const TAU = Math.PI * 2;
    const rad = (deg) => deg * Math.PI / 180;
    const mix = (a, b, k) => a + (b - a) * k;
    const ramp = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
    const smooth = (k) => k * k * (3 - 2 * k);
    const easeOut = (k) => 1 - Math.pow(1 - k, 3);
    // eases past the target, then settles on it
    const overshoot = (k, amount = 1.4) => 1 + (amount + 1) * Math.pow(k - 1, 3) + amount * Math.pow(k - 1, 2);
    const n = (value) => Math.round(value * 100) / 100;
    const at = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];
    const times = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');
    const place = (el, x, y, turn = 0, sx = 1, sy = sx) =>
        el.setAttribute('transform', `translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`);

    const ticks = (cx, cy, r1, r2, count, from, sweep, attrs) => times(count, (i) => {
        const deg = from + sweep * i;
        const [x1, y1] = at(cx, cy, r1, deg);
        const [x2, y2] = at(cx, cy, r2, deg);
        return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" ${attrs}/>`;
    });

    const arc = (cx, cy, r, from, to) => {
        const [x1, y1] = at(cx, cy, r, from);
        const [x2, y2] = at(cx, cy, r, to);
        return `M${n(x1)} ${n(y1)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${n(x2)} ${n(y2)}`;
    };

    const gear = (teeth, r, depth) => {
        const step = 360 / teeth;
        let d = '';
        for (let i = 0; i < teeth; i++) {
            [[-0.32, r - depth], [-0.18, r], [0.18, r], [0.32, r - depth]].forEach(([shift, radius]) => {
                const [x, y] = at(0, 0, radius, (i + shift) * step);
                d += `${d ? 'L' : 'M'}${n(x)} ${n(y)}`;
            });
        }
        return d + 'Z';
    };

    const INSTRUMENTS = {};

    /* FIRST PRINCIPLES: comes apart into its real pieces, then is rebuilt from the base */
    INSTRUMENTS.chronometer = {
        label: 'Marine chronometer',
        art: () => {
            const layer = (name, thick, under, face) =>
                `<g data-p="${name}" data-thick="${thick}"><g data-p="${name}Under">${under}</g><g data-p="${name}Face">${face}</g></g>`;
            const wheel = (name, x, y, teeth, r) => `
                <g transform="translate(${x} ${y})"><g data-p="${name}">
                    <path d="${gear(teeth, r, 7)}" class="part"/><circle r="${r * .7}" class="part"/>
                    ${ticks(0, 0, 0, r * .7, 3, 0, 120, 'class="bar-edge" stroke-width="9"')}${ticks(0, 0, 0, r * .74, 3, 0, 120, `class="bar" stroke-width="5"`)}
                    <circle r="8" class="part"/>
                </g></g>`;
            return `${layer('case', 24, '<circle r="150" class="part"/>',
                '<circle cy="-176" r="20" class="ring-edge"/><circle cy="-176" r="20" class="ring"/><circle r="150" class="part"/><circle r="136" class="part"/>')}
            ${layer('plate', 7, '<circle r="126" class="part"/>',
                `<circle r="126" class="part"/><circle r="112" class="guide"/>${times(3, (i) => { const [x, y] = at(0, 0, 94, 30 + i * 120); return `<circle cx="${n(x)}" cy="${n(y)}" r="7" class="part"/>`; })}`)}
            ${layer('train', 6, '', wheel('gearA', -38, 26, 24, 68) + wheel('gearB', 57, 45, 13, 38) + wheel('gearC', 38, -49, 18, 52))}
            ${layer('dial', 5, '<circle r="130" class="part"/>',
                `<circle r="130" class="part"/>
                 ${ticks(0, 0, 110, 116, 60, 0, 6, 'class="detail thin"')}${ticks(0, 0, 98, 116, 12, 0, 30, 'class="detail"')}
                 <circle cy="50" r="24" class="detail"/>
                 <g transform="translate(0 50)"><path data-p="seconds" d="M0 0V-19" class="detail"/></g>
                 <path data-p="hour" d="M0 14V-58" class="hand" stroke-width="7"/><path data-p="minute" d="M0 18V-92" class="hand" stroke-width="4"/>
                 <circle r="7" class="solid"/>`)}
            ${layer('bezel', 9, '<circle r="142" class="ring-edge wide"/><circle r="142" class="ring wide"/>', '<circle r="142" class="ring-edge wide"/><circle r="142" class="ring wide"/>')}`;
        },
        // opens in pieces and builds itself in one second; hovering takes it apart again
        rig: (p) => {
            const layers = ['case', 'plate', 'train', 'dial', 'bezel'];
            const seated = [0, 4, 8, 14, 18];
            let k = 1, turn = 0;
            const draw = () => {
                const open = smooth(ramp(k, 0, 0.5));
                const squash = mix(0.97, 0.36, open);
                const rise = Math.sqrt(1 - squash * squash);
                const size = mix(0.98, 0.84, open);
                const base = mix(240, 352, open);
                layers.forEach((name, i) => {
                    const lifted = smooth(ramp(k, 0.1 + (4 - i) * 0.12, 0.6 + (4 - i) * 0.1));
                    const y = base - (seated[i] + i * 66 * (i ? lifted : 0)) * rise;
                    place(p[name + 'Face'], 260, y, 0, size, size * squash);
                    place(p[name + 'Under'], 260, y + p[name].dataset.thick * rise, 0, size, size * squash);
                });
                p.gearA.setAttribute('transform', `rotate(${n(turn)})`);
                p.gearB.setAttribute('transform', `rotate(${n(-turn * 24 / 13 + 6)})`);
                p.gearC.setAttribute('transform', `rotate(${n(-turn * 24 / 18 + 4)})`);
                p.minute.setAttribute('transform', `rotate(${n(60 - k * 300)})`);
                p.hour.setAttribute('transform', `rotate(${n(305 - k * 25)})`);
                p.seconds.setAttribute('transform', `rotate(${n(turn * 3)})`);
            };
            return {
                intro: (t) => { k = 1 - smooth(ramp(t, 0.08, 1)); turn = 130 * easeOut(t); draw(); },
                run: (dt, on) => {
                    k = Math.min(1, Math.max(0, k + (on ? dt : -dt) ));
                    turn += dt * (on ? 60 : k > 0 ? 40 : 0);
                    draw();
                    return on || k > 0;
                },
            };
        },
    };

    /* FEEDBACK LOOPS: speed lifts the balls, the balls close the valve, the valve cuts the speed */
    INSTRUMENTS.governor = {
        label: 'Centrifugal governor',
        art: () => {
            const bar = (name, w) => `<path data-p="${name}Line" class="bar-edge" stroke-width="${w + 4}"/><path data-p="${name}" class="bar" stroke-width="${w}"/>`;
            const arm = (k) => `<g data-p="arm${k}"><path data-p="linkLine${k}" class="bar-edge" stroke-width="9"/><path data-p="link${k}" class="bar" stroke-width="5"/><g data-p="ball${k}"><circle r="27" class="part"/></g></g>`;
            return `
            <path d="M24 414H480" class="guide"/>
            <circle cx="420" cy="322" r="80" class="ring-edge wheel"/><circle cx="420" cy="322" r="80" class="ring wheel"/>
            <g transform="translate(420 322)"><g data-p="fly">${ticks(0, 0, 0, 75, 6, 0, 60, 'class="bar-edge" stroke-width="7"')}${ticks(0, 0, 0, 76, 6, 0, 60, 'class="bar" stroke-width="3.5"')}</g></g>
            <path d="M336 322H420" class="bar-edge" stroke-width="10"/><path d="M336 322H420" class="bar" stroke-width="6"/><circle cx="420" cy="322" r="12" class="part"/>
            <rect x="24" y="340" width="210" height="32" class="part"/>
            <path d="M228 414L246 358H366L384 414Z" class="part"/>
            <circle cx="92" cy="356" r="29" class="part"/><g transform="translate(92 356)"><path data-p="valve" d="M-20 0H20" class="hand" stroke-width="6"/></g>
            <path d="M184 340V236" class="bar-edge" stroke-width="9"/><path d="M184 340V236" class="bar" stroke-width="5"/>
            ${bar('rod', 3)}${bar('crank', 5)}
            <g data-p="back"></g>
            <rect x="301" y="62" width="10" height="296" class="part"/>
            <g data-p="sleeve"><rect x="-22" y="-19" width="44" height="12" rx="2" class="part"/><rect x="-13" y="-7" width="26" height="15" class="part"/><rect x="-22" y="8" width="44" height="12" rx="2" class="part"/></g>
            ${bar('lever', 7)}<circle cx="184" cy="236" r="7" class="part"/><circle data-p="joint" r="6" class="part"/>
            <g data-p="front"></g>${arm('A')}${arm('B')}
            <path d="M286 76V62A20 20 0 0 1 326 62V76Z" class="part"/><circle cx="306" cy="34" r="8" class="part"/>
            <path d="M270 340L284 316H328L342 340Z" class="part"/><g data-p="crown" class="detail"></g>
            <path d="M348 298L332 310V334L348 346Z" class="part"/><g data-p="pinion" class="detail"></g>`;
        },
        // spins up in one second and holds; hovering lets the real feedback loop run
        rig: (p) => {
            const arm = 158, low = rad(17), high = rad(62), rest = rad(47), face = 0.32;
            const s = { speed: 0, angle: low, drift: 0, spin: 0, flow: 0, valve: 1 };
            let was = false, from = null;
            const valveFor = (angle) => Math.min(1, Math.max(0.04, 1.22 - 1.3 * (angle - low) / (high - low)));
            const step = (dt) => {
                s.valve = valveFor(s.angle);
                s.speed = Math.max(0, s.speed + (s.valve * 9.5 - 0.62 * s.speed) * dt);
                const pull = 15 * Math.sin(s.angle) - s.speed * s.speed * Math.sin(s.angle) * Math.cos(s.angle) * 0.62;
                s.drift += (-pull * 1.5 - 1.7 * s.drift) * dt;
                s.angle += s.drift * dt;
                if (s.angle < low) { s.angle = low; s.drift = 0; }
                if (s.angle > high) { s.angle = high; s.drift = 0; }
                s.spin += s.speed * 0.95 * dt;
                s.flow += s.valve * 150 * dt;
            };
            const draw = () => {
                const top = 70, drop = arm * Math.cos(s.angle), sleeve = top + drop * 1.24;
                ['A', 'B'].forEach((name, i) => {
                    const around = Math.cos(s.spin + i * Math.PI), depth = Math.sin(s.spin + i * Math.PI);
                    const x = 306 + (12 + arm * Math.sin(s.angle)) * around, y = top + drop + depth * 7;
                    const elbow = [mix(306 + 12 * around, x, 0.62), mix(top, y, 0.62)];
                    const d = `M${n(306 + 12 * around)} ${top}L${n(x)} ${n(y)}M${n(elbow[0])} ${n(elbow[1])}L${n(306 + 20 * around)} ${n(sleeve - 14)}`;
                    p['link' + name].setAttribute('d', d);
                    p['linkLine' + name].setAttribute('d', d);
                    place(p['ball' + name], x, y, 0, 1 + depth * 0.09);
                    const side = depth > 0 ? p.front : p.back;
                    if (p['arm' + name].parentNode !== side) side.appendChild(p['arm' + name]);
                });
                place(p.sleeve, 306, sleeve);
                const far = 236 - (sleeve - 236) * 0.75;
                const lever = `M282 ${n(sleeve + 1)}L184 236L110 ${n(far)}`;
                p.lever.setAttribute('d', lever); p.leverLine.setAttribute('d', lever);
                p.joint.setAttribute('cx', 110); p.joint.setAttribute('cy', n(far));
                const plate = mix(82, 4, s.valve);
                const [hx, hy] = at(92, 356, 32, -98 + (90 - plate) * 0.45);
                const rod = `M110 ${n(far)}L${n(hx)} ${n(hy)}`, crank = `M92 356L${n(hx)} ${n(hy)}`;
                p.rod.setAttribute('d', rod); p.rodLine.setAttribute('d', rod);
                p.crank.setAttribute('d', crank); p.crankLine.setAttribute('d', crank);
                p.valve.setAttribute('transform', `rotate(${n(plate)})`);
                p.fly.setAttribute('transform', `rotate(${n(s.spin * 28)})`);
                // gear teeth foreshortened around a turning cone
                p.crown.innerHTML = times(18, (i) => { const a = s.spin + i * TAU / 18; return Math.sin(a) > 0 ? `<path d="M${n(306 + 22 * Math.cos(a))} 316L${n(306 + 36 * Math.cos(a))} 340"/>` : ''; });
                p.pinion.innerHTML = times(12, (i) => { const a = s.spin * 1.5 + i * TAU / 12; return Math.sin(a) > 0 ? `<path d="M332 ${n(322 + 12 * Math.cos(a))}L348 ${n(322 + 24 * Math.cos(a))}"/>` : ''; });
            };
            return {
                intro: (t) => {
                    s.angle = mix(low, rest, overshoot(ramp(t, 0.1, 1), 1.3));
                    s.valve = valveFor(s.angle);
                    s.spin = face + TAU * 1.5 * (easeOut(t) - 1);
                    s.speed = 6 * (1 - t); s.flow = 160 * easeOut(t);
                    was = false; from = { spin: s.spin, angle: s.angle, t: 1, end: s.spin };
                    draw();
                },
                run: (dt, on) => {
                    if (on) {
                        if (!was) { s.speed = 8.5; s.drift = 0; }
                        was = true; from = null;
                        for (let i = 0; i < 4; i++) step(dt / 4);
                        draw();
                        return true;
                    }
                    if (!from) {
                        // coast to a stop with the arms side-on
                        const end = face + Math.PI * Math.ceil((s.spin + s.speed * 0.3 - face) / Math.PI);
                        from = { spin: s.spin, angle: s.angle, end, t: 0, speed: s.speed };
                    }
                    was = false;
                    if (from.t >= 1) return false;
                    from.t = Math.min(1, from.t + dt / 0.9);
                    s.spin = mix(from.spin, from.end, easeOut(from.t));
                    s.angle = mix(from.angle, rest, smooth(from.t));
                    s.valve = valveFor(s.angle);
                    s.speed = from.speed * (1 - from.t);
                    draw();
                    return true;
                },
            };
        },
    };

    /* SURVIVORSHIP BIAS: shows only the planes that came back */
    INSTRUMENTS.radar = {
        label: 'Radar scope',
        art: (id) => {
            const [ax, ay] = at(0, 0, 164, -46);
            return `
            <defs><clipPath id="${id}r"><circle cx="260" cy="206" r="163"/></clipPath></defs>
            <path d="M176 366L156 414H364L344 366Z" class="part"/><path d="M96 414H424" class="guide"/>
            <circle cx="260" cy="206" r="194" class="part"/>
            ${ticks(260, 206, 176, 182, 72, 0, 5, 'class="detail thin"')}${ticks(260, 206, 174, 186, 12, 0, 30, 'class="detail"')}
            <circle cx="260" cy="206" r="164" class="part"/>
            <g clip-path="url(#${id}r)">
                <circle cx="260" cy="206" r="55" class="guide thin"/><circle cx="260" cy="206" r="110" class="guide thin"/><path d="M96 206H424M260 42V370" class="guide thin"/>
                <g data-p="sweep"><path d="M0 0L${n(ax)} ${n(ay)}A164 164 0 0 1 164 0Z" class="glow"/><path d="M0 0H164" class="trace"/></g>
                <g data-p="planes"></g>
            </g>`;
        },
        // one full sweep on opening; hovering keeps it turning and shows who never came back
        rig: (p) => {
            // [bearing, range, made it back]
            const fleet = [[18, .72, 1], [52, .5, 0], [77, .82, 0], [101, .36, 0], [128, .7, 1], [150, .86, 0], [171, .52, 0], [196, .78, 0], [214, .4, 0], [233, .68, 0], [255, .87, 0], [276, .56, 1], [297, .8, 0], [318, .44, 0], [341, .85, 0], [355, .33, 0]];
            const NS = 'http://www.w3.org/2000/svg';
            const planes = fleet.map(([deg, far, back]) => {
                const [x, y] = at(260, 206, far * 158, deg);
                const el = document.createElementNS(NS, 'path');
                el.setAttribute('d', 'M0 -13L2.6 -5L14 2V5L2.6 2.5L2 9L6 12V14L0 12.5L-6 14V12L-2 9L-2.6 2.5L-14 5V2L-2.6 -5Z');
                el.setAttribute('transform', `translate(${n(x)} ${n(y)}) rotate(${deg * 7 % 60 - 30}) scale(${back ? 1.15 : .9})`);
                el.setAttribute('class', back ? 'solid' : 'missing');
                p.planes.appendChild(el);
                return { el, deg, back };
            });
            let deg = -30, shown = 0, seen = 1;
            const draw = () => {
                place(p.sweep, 260, 206, deg);
                planes.forEach(({ el, deg: d, back }) => {
                    const ago = ((deg - d) % 360 + 360) % 360;
                    const lit = seen < 1 && (d + 30 + 360) % 360 > seen * 360 ? 0 : 1;
                    el.setAttribute('opacity', n(back ? lit * (.3 + .7 * Math.pow(1 - ago / 360, 1.5)) : shown * (.65 + .35 * (1 - ago / 360))));
                });
            };
            let pace = 0;
            return {
                intro: (t) => { seen = smooth(t); deg = -30 + 360 * seen; shown = 0; pace = 0; draw(); },
                run: (dt, on) => {
                    pace += ((on ? 200 : 0) - pace) * Math.min(1, dt * 6);
                    deg = (deg + pace * dt) % 360;
                    shown = Math.min(1, Math.max(0, shown + (on ? dt : -dt) / 0.6));
                    draw();
                    return on || pace > 1 || shown > 0;
                },
            };
        },
    };

    // a straight bar drawn as two parallel lines
    const bar = (d, w = 5) => `<path d="${d}" class="bar-edge" stroke-width="${w + 3.6}"/><path d="${d}" class="bar" stroke-width="${w}"/>`;
    const barP = (name, w = 5) => `<path data-p="${name}Line" class="bar-edge" stroke-width="${w + 3.6}"/><path data-p="${name}" class="bar" stroke-width="${w}"/>`;
    const setBar = (p, name, d) => { p[name].setAttribute('d', d); p[name + 'Line'].setAttribute('d', d); };
    // teeth or marks sliding round the rim of a disc seen from the side
    const rim = (cx, rx, y1, y2, count, turn) => times(count, (i) => {
        const a = turn + i * TAU / count;
        return Math.sin(a) > 0 ? `<path d="M${n(cx + rx * Math.cos(a))} ${y1}V${y2}"/>` : '';
    });

    /* INVERSION: the telescope is flipped over so its errors cancel out */
    INSTRUMENTS.transit = {
        label: 'Surveyor\u2019s transit',
        art: () => `
            ${bar('M232 396L170 436')}${bar('M288 396L350 436')}${bar('M260 396V436')}
            <path d="M120 436H400" class="guide"/>
            <rect x="196" y="384" width="128" height="12" rx="2" class="part"/>
            ${[214, 260, 306].map((x) => `<rect x="${x - 4}" y="352" width="8" height="32" class="part"/><rect x="${x - 11}" y="362" width="22" height="11" rx="2" class="part"/><path d="M${x - 5.5} 362V373M${x} 362V373M${x + 5.5} 362V373" class="detail thin"/>`).join('')}
            <rect x="126" y="332" width="268" height="20" rx="3" class="part"/><g data-p="scale" class="detail thin"></g>
            <rect x="150" y="318" width="220" height="14" rx="2" class="part"/>
            <path d="M190 318L250 156H270L330 318H306L260 194L214 318Z" class="part"/>
            <path d="M229 278H291" class="detail"/>
            <g transform="translate(260 166)"><g data-p="scope">
                <circle r="66" class="part"/><circle r="50" class="detail thin"/>${ticks(0, 0, 54, 62, 72, 0, 5, 'class="detail thin"')}${ticks(0, 0, 50, 62, 12, 0, 30, 'class="detail"')}
                <path d="M-70 24V34H70V24" class="detail"/><rect x="-52" y="25" width="104" height="17" rx="8.5" class="part"/><path d="M-9 26V41M9 26V41" class="detail thin"/><ellipse data-p="bubble" cy="33" rx="7" ry="4" class="solid"/>
                <rect x="-92" y="-14" width="190" height="28" class="part"/>
                <path d="M98 -18H122L138 -23V23L122 18H98Z" class="part"/><path d="M122 -18V18" class="detail thin"/>
                <rect x="-112" y="-10" width="20" height="20" class="part"/><path d="M-112 -7L-126 -12V12L-112 7Z" class="part"/>
                <path d="M-60 -14V14M64 -14V14" class="detail"/>
                <rect x="24" y="-24" width="16" height="10" rx="2" class="part"/>
            </g><circle r="17" class="part"/><circle r="6" class="solid"/></g>`,
        rig: (p) => {
            let k = 0;
            const draw = (turn) => {
                p.scope.setAttribute('transform', `rotate(${n(-turn)})`);
                p.scale.innerHTML = rim(260, 132, 338, 352, 64, rad(turn));
                p.bubble.setAttribute('cx', n(26 * Math.sin(rad(turn))));
            };
            return {
                intro: (t) => { k = 0; draw(180 * (1 - overshoot(smooth(ramp(t, 0.05, 1)), 0.7))); },
                run: (dt, on) => {
                    k = Math.min(1, Math.max(0, k + (on ? dt : -dt) / 1.1));
                    draw(180 * smooth(k));
                    return k !== (on ? 1 : 0);
                },
            };
        },
    };

    /* SECOND-ORDER THINKING: one crank, and the motion passes from each arm to the next */
    INSTRUMENTS.orrery = {
        label: 'Orrery',
        orbits: [[66, 9, 214], [112, 14, 228], [164, 19, 242], [216, 12, 256]],
        art: () => `
            <path d="M120 422H400" class="guide"/>
            <path d="M172 422L186 404H334L348 422Z" class="part"/><path d="M212 404Q246 392 248 330H272Q274 392 308 404Z" class="part"/>
            ${bar('M272 356H392', 6)}<rect x="296" y="346" width="12" height="20" rx="2" class="part"/>
            ${barP('crank', 6)}<circle data-p="grip" r="8" class="part"/>
            ${INSTRUMENTS.orrery.orbits.map(([r]) => `<ellipse cx="260" cy="128" rx="${r}" ry="${n(r * .3)}" class="guide thin"/>`).join('')}
            <g data-p="back"></g>
            <rect x="255" y="128" width="10" height="150" class="part"/>
            ${[[34, 270], [50, 288], [66, 306], [82, 324]].map(([r, y], i) => `<path d="M${260 - r} ${y}V${y + 12}A${r} ${n(r * .16)} 0 0 0 ${260 + r} ${y + 12}V${y}" class="part"/><g data-p="teeth${i}" class="detail thin"></g><ellipse cx="260" cy="${y}" rx="${r}" ry="${n(r * .16)}" class="part"/>`).reverse().join('')}
            <rect x="255" y="200" width="10" height="70" class="part"/>
            <circle cx="260" cy="128" r="30" class="solid"/>${ticks(260, 128, 36, 44, 16, 0, 22.5, 'class="detail"')}
            <g data-p="front"></g>
            ${INSTRUMENTS.orrery.orbits.map(([, size], i) => `<g data-p="arm${i}">${barP('beam' + i, 4)}<g data-p="planet${i}">
                ${i === 3 ? '<ellipse rx="24" ry="7" transform="rotate(-14)" class="detail"/>' : ''}<circle r="${size}" class="part"/>
                ${i === 2 ? '<path d="M-18 -6H18M-18.5 4H18.5" class="detail thin"/>' : ''}${i === 3 ? '<path d="M-23.5 5.8A24 7 -14 0 0 23.5 -5.8" class="detail"/>' : ''}</g>
                ${i === 1 ? '<circle data-p="moon" r="5" class="solid"/>' : ''}</g>`).join('')}`,
        rig: (p) => {
            const { orbits } = INSTRUMENTS.orrery;
            const rest = [2.5, 0.5, 3.75, 5.75];
            const rate = [2.6, 1.7, 1.05, 0.62];
            const turn = [0, 0, 0, 0];
            const pace = [0, 0, 0, 0];
            let hand = 0, handPace = 0, held = 0;
            const draw = () => {
                const y = 356 + 34 * Math.cos(hand);
                setBar(p, 'crank', `M392 356V${n(y)}H414`);
                place(p.grip, 418, y);
                const order = orbits.map(([r, , low], i) => {
                    const a = rest[i] + turn[i];
                    const px = 260 + r * Math.cos(a), depth = Math.sin(a), py = 128 + r * .3 * depth;
                    setBar(p, 'beam' + i, `M260 ${low}L${n(px)} ${n(low + r * .3 * depth)}V${n(py)}`);
                    place(p['planet' + i], px, py);
                    if (i === 1) place(p.moon, px + 27 * Math.cos(a * 4), py + 9 * Math.sin(a * 4));
                    return [depth, i];
                }).sort((a, b) => a[0] - b[0]);
                order.forEach(([depth, i]) => (depth > 0 ? p.front : p.back).appendChild(p['arm' + i]));
                [34, 50, 66, 82].forEach((r, i) => { p['teeth' + i].innerHTML = rim(260, r, [276, 295, 315, 335][i], [286, 305, 325, 345][i], 16 + i * 8, -turn[i] * 1.5); });
            };
            return {
                intro: (t) => {
                    // each arm starts a beat after the one before it
                    orbits.forEach((_, i) => { turn[i] = -rate[i] * 1.5 * (1 - easeOut(ramp(t, i * 0.12, 0.64 + i * 0.12))); pace[i] = 0; });
                    hand = TAU * easeOut(t) + 0.5; handPace = held = 0;
                    draw();
                },
                run: (dt, on) => {
                    held = on ? held + dt : 0;
                    handPace += ((on ? 5 : 0) - handPace) * Math.min(1, dt * 6);
                    hand += handPace * dt;
                    orbits.forEach((_, i) => {
                        pace[i] += ((on && held > i * 0.4 ? rate[i] : 0) - pace[i]) * Math.min(1, dt * 5);
                        turn[i] += pace[i] * dt;
                    });
                    draw();
                    return on || handPace > 0.02;
                },
            };
        },
    };

    /* CIRCLE OF COMPETENCE: the plate only works for one latitude. Stars light up inside its horizon */
    INSTRUMENTS.astrolabe = {
        label: 'Astrolabe',
        // [angle, distance] of the star pointers on the turning net
        stars: [[14, 76], [48, 128], [82, 58], [118, 104], [150, 134], [186, 82], [214, 126], [248, 62], [282, 118], [318, 94], [344, 136]],
        // stereographic projection for latitude 42: circles of equal height above the horizon
        ring: (height) => {
            const s = Math.sin(rad(42)) + Math.sin(rad(height));
            return [-98.5 * Math.cos(rad(42)) / s, 98.5 * Math.cos(rad(height)) / s];
        },
        art: (id) => {
            const { stars, ring } = INSTRUMENTS.astrolabe;
            return `
            <defs><clipPath id="${id}a"><circle r="150"/></clipPath></defs>
            <circle cx="260" cy="24" r="15" class="ring-edge"/><circle cx="260" cy="24" r="15" class="ring"/>
            <path d="M206 66Q214 40 238 46Q246 34 260 34T282 46Q306 40 314 66Z" class="part"/><circle cx="260" cy="50" r="5" class="detail"/>
            <g transform="translate(260 240)">
                <circle r="186" class="part"/><circle r="164" class="detail"/>
                ${ticks(0, 0, 168, 176, 120, 0, 3, 'class="detail thin"')}${ticks(0, 0, 164, 180, 24, 0, 15, 'class="detail"')}
                <circle r="150" class="part"/>
                <g clip-path="url(#${id}a)">
                    <path d="M0 -150V150M-150 0H150" class="guide thin"/><circle r="98.5" class="guide thin"/><circle r="64.7" class="guide thin"/>
                    ${[10, 20, 30, 40, 50, 60, 70, 80].map((h) => { const [y, r] = ring(h); return `<circle cy="${n(y)}" r="${n(r)}" class="guide thin"/>`; }).join('')}
                    <circle cy="${n(ring(0)[0])}" r="${n(ring(0)[1])}" class="glow"/><circle cy="${n(ring(0)[0])}" r="${n(ring(0)[1])}" class="detail"/>
                </g>
                <g data-p="net">
                    <circle r="147" class="ring-edge"/><circle r="147" class="ring"/>
                    ${bar('M-144 0H-92M92 0H144M0 144V62', 5)}
                    <circle cy="-42.7" r="102" class="ring-edge zodiac"/><circle cy="-42.7" r="102" class="ring zodiac"/>
                    ${ticks(0, -42.7, 97, 107, 36, 0, 10, 'class="detail thin"')}
                    ${stars.map(([deg, far], i) => {
                        const [x, y] = at(0, 0, far, deg);
                        // each pointer grows out of the nearer ring and curls to its star
                        const away = Math.hypot(x, y + 42.7);
                        const outer = 147 - far < Math.abs(away - 102);
                        const lean = rad((outer ? deg : Math.atan2(y + 42.7, x) * 180 / Math.PI) + 14);
                        const [bx, by] = outer ? [147 * Math.cos(lean), 147 * Math.sin(lean)] : [102 * Math.cos(lean), 102 * Math.sin(lean) - 42.7];
                        const [cx, cy] = [mix(x, bx, 0.35) + (by - y) * 0.35, mix(y, by, 0.35) - (bx - x) * 0.35];
                        return `<path d="M${n(bx)} ${n(by)}Q${n(cx)} ${n(cy)} ${n(x)} ${n(y)}" class="detail"/><circle data-p="star${i}" cx="${n(x)}" cy="${n(y)}" r="5.5" class="part"/>`;
                    }).join('')}
                </g>
                <g data-p="rule"><path d="M-176 -5H-16V5H-176ZM16 -5H176V5H16Z" class="part"/><circle r="16" class="part"/></g>
                <circle r="5" class="solid"/>
            </g>`;
        },
        rig: (p) => {
            const { stars, ring } = INSTRUMENTS.astrolabe;
            const [edgeY, edgeR] = ring(0);
            let turn = 0, pace = 0;
            const draw = () => {
                p.net.setAttribute('transform', `rotate(${n(turn)})`);
                p.rule.setAttribute('transform', `rotate(${n(-32 - turn * 0.5)})`);
                stars.forEach(([deg, far], i) => {
                    const [x, y] = at(0, 0, far, deg + turn);
                    p['star' + i].setAttribute('class', Math.hypot(x, y - edgeY) < edgeR ? 'solid' : 'part');
                });
            };
            return {
                intro: (t) => { turn = -150 * (1 - easeOut(t)) + 20; pace = 0; draw(); },
                run: (dt, on) => {
                    pace += ((on ? 46 : 0) - pace) * Math.min(1, dt * 5);
                    turn += pace * dt;
                    draw();
                    return on || pace > 0.3;
                },
            };
        },
    };

    /* OCCAM'S RAZOR: the messy curve on top really is the sum of the three simple waves below */
    INSTRUMENTS.analyzer = {
        label: 'Harmonic analyzer',
        waves: [[24, 1, 0], [13, 3, 0.6], [8, 8, 1.4]],
        xs: [128, 260, 392],
        art: () => {
            const { waves, xs } = INSTRUMENTS.analyzer;
            const sum = Array.from({ length: 181 }, (_, i) => `${n(70 + i * 380 / 180)} ${n(72 + waves.reduce((y, [size, count, start]) => y + size * Math.sin(i / 180 * TAU * count + start), 0))}`).join('L');
            return `
            <path d="M24 428H496" class="guide"/>
            <rect x="52" y="16" width="416" height="112" rx="3" class="part"/><path d="M70 72H450" class="guide thin"/>
            <path d="M${sum}" class="detail"/>
            <path d="M44 150V428M476 150V428" class="bar-edge" stroke-width="11.6"/><path d="M44 150V428M476 150V428" class="bar" stroke-width="8"/>
            ${bar('M44 154H476', 7)}${bar('M44 246H476', 7)}
            ${xs.map((x, i) => `
                <path d="M${x} 236V276" class="bar-edge" stroke-width="7.6"/><path d="M${x} 236V276" class="bar" stroke-width="4"/>
                <path d="M${x - 40} 154V246M${x + 40} 154V246" class="detail"/>
                <rect x="${x - 47}" y="191" width="14" height="18" rx="3" class="part"/><rect x="${x + 33}" y="191" width="14" height="18" rx="3" class="part"/>
                <circle cx="${x}" cy="200" r="32" class="part"/><g data-p="ball${i}" class="detail thin" transform="translate(${x} 200) rotate(-24)"></g>
                <rect x="${x - 58}" y="276" width="116" height="116" rx="3" class="part"/><path d="M${x - 50} 334H${x + 50}" class="guide thin"/>
                <path data-p="wave${i}" class="trace"/><circle data-p="pen${i}" r="4.5" class="solid"/>`).join('')}
            ${barP('stem', 4)}<rect data-p="slide" x="-13" y="145" width="26" height="18" rx="3" class="part"/><circle data-p="tip" r="7" class="part"/>`;
        },
        rig: (p) => {
            const { waves, xs } = INSTRUMENTS.analyzer;
            let u = 1, wait = 0;
            const draw = () => {
                const x = 70 + 380 * u;
                const y = 72 + waves.reduce((all, [size, count, start]) => all + size * Math.sin(u * TAU * count + start), 0);
                setBar(p, 'stem', `M${n(x)} ${n(y)}V148`);
                place(p.slide, x, 0);
                place(p.tip, x, y);
                waves.forEach(([size, count, start], i) => {
                    // each wave is drawn at the same relative height, enlarged to fit its own panel
                    const spot = (v) => [xs[i] - 50 + 100 * v, 334 + size * (1.5 + i * 0.35) * Math.sin(v * TAU * count + start)];
                    const steps = Math.max(1, Math.round(120 * u));
                    p['wave' + i].setAttribute('d', 'M' + Array.from({ length: steps + 1 }, (_, k) => spot(u * k / steps).map(n).join(' ')).join('L'));
                    const [px, py] = spot(u);
                    place(p['pen' + i], px, py);
                    const roll = u * TAU * (0.6 + i * 0.45);
                    p['ball' + i].innerHTML = times(4, (k) => {
                        const c = Math.cos(roll + k * Math.PI / 4);
                        return `<path d="M0 -32A${n(Math.abs(c) * 32)} 32 0 0 ${c > 0 ? 1 : 0} 0 32"/>`;
                    }) + '<path d="M-32 0A32 9 0 0 0 32 0"/>';
                });
            };
            return {
                intro: (t) => { u = smooth(t); wait = 0; draw(); },
                run: (dt, on) => {
                    // always finishes the line it is on before it rests
                    if (u >= 1) {
                        if (!on) { wait = 0; return false; }
                        wait -= dt;
                        if (wait <= 0) { u = 0; wait = 0.6; }
                        return true;
                    }
                    u = Math.min(1, u + dt / 2.2);
                    draw();
                    return true;
                },
            };
        },
    };

    /* MAP VS. TERRITORY: the rings swing, the needle settles away from the map's north */
    INSTRUMENTS.compass = {
        label: 'Ship\u2019s compass',
        art: (id) => {
            const star = (r, inner, turn) => times(4, (i) => {
                const a = turn + i * 90;
                const [tx, ty] = at(0, 0, r, a - 90), [lx, ly] = at(0, 0, inner, a - 135), [rx, ry] = at(0, 0, inner, a - 45);
                return `<path d="M0 0L${n(lx)} ${n(ly)}L${n(tx)} ${n(ty)}Z" class="part"/><path d="M0 0L${n(rx)} ${n(ry)}L${n(tx)} ${n(ty)}Z" class="part"/>`;
            });
            return `
            <defs><clipPath id="${id}m"><rect x="20" y="10" width="480" height="420"/></clipPath></defs>
            <rect x="20" y="10" width="480" height="420" class="part"/>
            <g clip-path="url(#${id}m)" class="guide thin">
                <path d="M20 80H500M20 150H500M20 220H500M20 290H500M20 360H500M100 10V430M180 10V430M340 10V430M420 10V430"/>
                ${times(5, (k) => `<path d="M${88 - k * 17} ${70 + k * 2}C${92 - k * 10} ${34 - k * 12} ${150 + k * 9} ${30 - k * 10} ${150 + k * 15} ${72}S${124 + k * 6} ${124 + k * 15} ${98 - k * 6} ${112 + k * 15}S${80 - k * 14} ${96 + k * 6} ${88 - k * 17} ${70 + k * 2}Z"/>`)}
                ${times(5, (k) => `<path transform="translate(520 440) rotate(180)" d="M${88 - k * 17} ${70 + k * 2}C${92 - k * 10} ${34 - k * 12} ${150 + k * 9} ${30 - k * 10} ${150 + k * 15} ${72}S${124 + k * 6} ${124 + k * 15} ${98 - k * 6} ${112 + k * 15}S${80 - k * 14} ${96 + k * 6} ${88 - k * 17} ${70 + k * 2}Z"/>`)}
                <path d="M20 330C60 322 74 352 104 350S140 392 176 430M500 60C466 70 470 100 440 108S420 60 380 10"/>
            </g>
            <path d="M260 430V24M252 40L260 22L268 40" class="detail"/>
            <g transform="translate(260 226)">
                <g data-p="outer"><circle r="168" class="ring-edge gimbal"/><circle r="168" class="ring gimbal"/></g>
                <path d="M-190 -8H-172V8H-190ZM172 -8H190V8H172Z" class="part"/>
                <g data-p="inner"><circle r="142" class="part"/><circle r="142" class="ring-edge gimbal"/><circle r="142" class="ring gimbal"/></g>
                <path d="M-7 -165V-146H7V-165ZM-7 165V146H7V165Z" class="part"/>
                <circle r="120" class="part"/><circle r="110" class="detail"/>
                <g data-p="card">
                    ${ticks(0, 0, 98, 106, 72, 0, 5, 'class="detail thin"')}${ticks(0, 0, 92, 106, 8, 0, 45, 'class="detail"')}
                    ${star(46, 11, 45)}${star(76, 15, 0)}
                </g>
                <path data-p="gap" class="glow strong"/>
                <path d="M0 -106V-60" class="detail" stroke-dasharray="4 5"/>
                <g data-p="needle"><path d="M0 -100L8 0H-8Z" class="solid"/><path d="M0 100L8 0H-8Z" class="part"/></g>
                <circle r="6" class="part"/>
            </g>`;
        },
        rig: (p) => {
            const drift = -20;
            let sea = 0, clock = 0;
            const draw = (roll, pitch, needle) => {
                p.outer.setAttribute('transform', `scale(1 ${n(Math.cos(rad(roll)))})`);
                p.inner.setAttribute('transform', `scale(${n(Math.cos(rad(pitch)))} ${n(Math.cos(rad(roll * .35)))})`);
                p.needle.setAttribute('transform', `rotate(${n(needle)})`);
                p.card.setAttribute('transform', `rotate(${n((needle - drift) * 0.12)})`);
                p.gap.setAttribute('d', needle < -0.5 && needle > -90 ? `${arc(0, 0, 98, -90 + needle, -90)}L0 0Z` : '');
            };
            return {
                intro: (t) => {
                    const calm = 1 - smooth(t);
                    sea = clock = 0;
                    draw(58 * calm * Math.cos(t * 11), 52 * calm * Math.sin(t * 9 + 1), drift + 150 * calm * Math.cos(t * 10));
                },
                run: (dt, on) => {
                    sea = Math.min(1, Math.max(0, sea + (on ? dt : -dt) / 0.9));
                    clock += dt;
                    const k = smooth(sea);
                    draw(50 * k * Math.sin(clock * 2.6), 46 * k * Math.sin(clock * 1.9 + 0.8), drift + k * (17 * Math.sin(clock * 3.1) + 9 * Math.sin(clock * 5.3)));
                    return on || sea > 0;
                },
            };
        },
    };

    /* MARGIN OF SAFETY: a curved tube straightens under pressure and drives the needle through a gear */
    INSTRUMENTS.gauge = {
        label: 'Bourdon pressure gauge',
        angle: (value) => 135 + value * 1.35,
        art: () => {
            const { angle } = INSTRUMENTS.gauge;
            const band = (r1, r2, a, b) => {
                const [x, y] = at(0, 0, r2, b), [z, w] = at(0, 0, r1, a);
                return `${arc(0, 0, r1, a, b)}L${n(x)} ${n(y)}A${r2} ${r2} 0 0 0 ${at(0, 0, r2, a).map(n).join(' ')}L${n(z)} ${n(w)}Z`;
            };
            const teeth = times(9, (i) => { const a = -28 + i * 7; const [x1, y1] = at(0, 0, 54, a), [x2, y2] = at(0, 0, 61, a); return `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" class="detail"/>`; });
            return `
            <path d="M40 428H480" class="guide"/>
            <rect x="60" y="400" width="400" height="28" class="part"/><rect x="216" y="394" width="88" height="34" rx="3" class="part"/><rect x="242" y="376" width="36" height="20" class="part"/>
            <g transform="translate(260 196)">
                <circle r="188" class="part"/><circle r="176" class="part"/>
                <path d="${arc(0, 0, 166, angle(0), angle(200))}" class="detail"/>
                ${ticks(0, 0, 158, 166, 41, angle(0), 6.75, 'class="detail thin"')}${ticks(0, 0, 150, 166, 11, angle(0), 27, 'class="detail"')}
                <path d="${band(148, 166, angle(160), angle(200))}" class="solid"/>
                <path d="${band(148, 166, angle(80), angle(160))}" class="glow strong"/>
                ${barP('tube', 17)}
                <rect x="-46" y="94" width="50" height="42" rx="3" class="part"/><path d="M-21 136V176" class="detail"/>
                ${barP('link', 4)}
                <g transform="translate(40 60)"><g data-p="sector"><path d="M0 0L${at(0, 0, 54, -30).map(n).join(' ')}A54 54 0 0 1 ${at(0, 0, 54, 30).map(n).join(' ')}Z" class="part"/>${teeth}<path d="M-4 -7H-46V7H-4" class="part"/><circle r="9" class="part"/></g><circle r="3" class="solid"/></g>
                <g data-p="pinion"><path d="${gear(10, 15, 5)}" class="part"/></g>
                <circle data-p="joint" r="5" class="part"/><circle data-p="tail" r="5" class="part"/>
                <g data-p="needle"><path d="M-34 -6L-28 0L-34 6L0 4L146 0L0 -4Z" class="solid"/></g><circle r="6" class="part"/>
            </g>`;
        },
        rig: (p) => {
            const { angle } = INSTRUMENTS.gauge;
            let since = 9;
            const draw = (value) => {
                p.needle.setAttribute('transform', `rotate(${n(angle(value))})`);
                p.pinion.setAttribute('transform', `rotate(${n(angle(value))})`);
                // the gear turns the other way, by the ratio of the two wheels
                const lean = (80 - value) * 1.35 / 4.1;
                const face = Math.atan2(-60, -40) * 180 / Math.PI;
                p.sector.setAttribute('transform', `rotate(${n(face + lean)})`);
                const push = value / 100;
                const tube = Array.from({ length: 41 }, (_, i) => at(-0, 0, 108 + 9 * push * i / 40, 102 + (262 - 13 * push) * i / 40).map(n).join(' '));
                setBar(p, 'tube', 'M' + tube.join('L'));
                const tip = tube[40].split(' ').map(Number);
                const [tx, ty] = at(40, 60, 42, face + lean + 180);
                setBar(p, 'link', `M${tip[0]} ${tip[1]}L${n(tx)} ${n(ty)}`);
                place(p.joint, tip[0], tip[1]);
                place(p.tail, tx, ty);
            };
            const surge = (t) => 98 * Math.exp(-2.1 * t) * Math.sin(4.6 * t);
            return {
                intro: (t) => { since = 9; draw(t >= 1 ? 80 : 80 * (1 - Math.exp(-4.5 * t) * Math.cos(9 * t) * (1 - t * t))); },
                run: (dt, on) => {
                    if (on && since > 2) since = 0;
                    since += dt;
                    draw(since > 2.4 ? 80 : Math.max(0, 80 + surge(since) + (on ? Math.sin(since * 43) * 0.7 : 0)));
                    return on || since < 2.4;
                },
            };
        },
    };

    /* ===================================
    PLAYER
    =================================== */

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    document.querySelectorAll('[data-instrument]').forEach((host, i) => {
        const def = INSTRUMENTS[host.dataset.instrument];
        if (!def) return;

        const card = host.hasAttribute('data-card') ? host.closest('.card-link') : null;
        const figure = host.closest('.instrument');
        let holder = host;
        if (!card) {
            holder = document.createElement('button');
            holder.type = 'button';
            holder.className = 'instrument_button';
            holder.setAttribute('aria-label', `${def.label}: run or stop`);
            host.appendChild(holder);
        }
        holder.innerHTML = `<svg class="line-art" viewBox="0 0 520 440" aria-hidden="true" focusable="false">${def.art('instrument' + i)}</svg>`;

        const parts = {};
        holder.querySelectorAll('[data-p]').forEach((el) => { parts[el.dataset.p] = el; });
        const rig = def.rig(parts);

        let clock = card || calm.matches ? 1 : 0;
        let on = false;
        let frame = 0;
        let last = 0;

        const tick = (now) => {
            const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
            last = now;
            let moving = true;
            if (clock < 1) {
                clock = Math.min(1, clock + dt);
                rig.intro(clock);
            } else {
                moving = rig.run(dt, on);
            }
            frame = moving ? requestAnimationFrame(tick) : 0;
        };
        const wake = () => {
            if (frame) return;
            last = performance.now();
            frame = requestAnimationFrame(tick);
        };
        const set = (value) => {
            on = value;
            wake();
        };

        rig.intro(clock);
        if (clock < 1) wake();

        // the sentence is part of the hover area, so it can be read without closing
        const area = card || figure || host;
        const mouse = (fn) => (e) => { if (e.pointerType === 'mouse') fn(e); };
        area.addEventListener('pointerover', mouse((e) => {
            if (e.target === area || on) return;
            area.classList.add('is-open');
            if (!calm.matches) set(true);
        }));
        area.addEventListener('pointerleave', mouse(() => {
            area.classList.remove('is-open');
            set(false);
        }));

        // touch and keyboard have no hover, so a tap or Enter starts and stops it
        if (!card) {
            holder.addEventListener('click', (e) => {
                if (e.pointerType === 'mouse') return;
                set(!on);
                area.classList.toggle('is-open', on);
            });
        }
    });
})();
