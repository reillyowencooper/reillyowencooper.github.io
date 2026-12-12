// A microscope field of view. A few stylized microbes swim across it.
// Rods divide. The ciliate eats rods. Rods swim toward the pointer.
// All positions use a 150 x 150 unit space. The canvas scales it to fit.
(function () {
    var U = 150;            // unit space, per side
    var C = U / 2;          // center
    var R = 70;             // radius of the field of view
    var INK = '#111';
    var ACCENT = '#d1495b';
    var TAU = 2 * Math.PI;

    var ROD_LENGTH = 6;     // a new rod; it divides at twice this length
    var DIVIDE_S = 22;      // seconds from birth to division, with no crowding
    var CAPACITY = 9;       // rods stop growing at this population
    var DIGEST_S = 5;       // seconds for an eaten rod to disappear

    function rand(a, b) { return a + Math.random() * (b - a); }
    function noise() { return (Math.random() - 0.5) * 3.46; } // variance 1
    function sign() { return Math.random() < 0.5 ? -1 : 1; }

    function place(o) {
        var a = rand(0, TAU), r = Math.sqrt(Math.random()) * (R - 8);
        o.x = C + r * Math.cos(a);
        o.y = C + r * Math.sin(a);
        o.heading = rand(0, TAU);
        o.boost = 1;
        // Depth drifts slowly, so each organism moves in and out of focus.
        o.depth = rand(0, TAU);
        o.depthRate = rand(0.04, 0.11);
        o.blur = 0;
        return o;
    }

    function makeRod() {
        return { kind: 'rod', speed: rand(11, 17), length: ROD_LENGTH * rand(1, 1.6), tumble: 0, pace: 1 };
    }

    function makeWorld() {
        var list = [], i;
        // Rods run in a straight line, then tumble to a new heading.
        for (i = 0; i < 6; i++) list.push(place(makeRod()));
        // Spirals swim with a wave that travels down the body.
        for (i = 0; i < 2; i++) list.push(place({ kind: 'spiral', speed: rand(7, 10), turn: 0, phase: rand(0, TAU) }));
        // One ciliate glides slowly on a wide curve.
        list.push(place({ kind: 'ciliate', speed: 6, turn: 0, meals: [] }));
        // Cocci do not swim. They drift.
        for (i = 0; i < 4; i++) list.push(place({ kind: 'coccus', count: 1, spin: 0 }));
        list.push(place({ kind: 'coccus', count: 4, spin: rand(-0.3, 0.3) }));
        // `lure` is the pointer position, or null. Rods swim toward it.
        return { list: list, lure: null };
    }

    function stepRod(o, world, crowding, dt) {
        var turning = o.tumble !== 0;
        if (turning) {
            // The rod slows down, turns, then speeds up again.
            var rate = Math.min(5 * (1.15 - o.pace), Math.abs(o.tumble) * 6 + 0.3);
            var by = Math.min(Math.abs(o.tumble), rate * dt) * (o.tumble < 0 ? -1 : 1);
            o.heading += by;
            o.tumble -= by;
        } else {
            o.heading += noise() * 0.4 * Math.sqrt(dt);
            // Chemotaxis: a rod that swims toward the lure tumbles less often.
            var chance = 0.4;
            if (world.lure) {
                var toLure = Math.atan2(world.lure.y - o.y, world.lure.x - o.x);
                chance = 0.45 * Math.exp(-1.3 * Math.cos(toLure - o.heading));
            }
            if (Math.random() < chance * dt) o.tumble = rand(0.8, 2.6) * sign();
        }
        o.pace += ((turning ? 0.3 : 1) - o.pace) * Math.min(1, 6 * dt);
        o.length += ROD_LENGTH / DIVIDE_S * Math.max(0, 1 - crowding) * dt;
    }

    function divide(o, list) {
        var twin = makeRod();
        var dx = Math.cos(o.heading) * ROD_LENGTH / 2, dy = Math.sin(o.heading) * ROD_LENGTH / 2;
        twin.length = o.length = ROD_LENGTH;
        twin.x = o.x - dx; twin.y = o.y - dy;
        o.x += dx; o.y += dy;
        twin.heading = o.heading;
        twin.tumble = rand(1.2, 2.6) * sign();
        twin.boost = 1;
        twin.depth = o.depth; twin.depthRate = rand(0.04, 0.11); twin.blur = o.blur;
        list.push(twin);
    }

    // The ciliate eats each rod that is inside its body, at about the same depth.
    function feed(ciliate, list) {
        var cos = Math.cos(ciliate.heading), sin = Math.sin(ciliate.heading);
        for (var i = list.length - 1; i >= 0; i--) {
            var o = list[i];
            if (o.kind !== 'rod' || Math.abs(o.blur - ciliate.blur) > 0.3) continue;
            var dx = o.x - ciliate.x, dy = o.y - ciliate.y;
            var lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
            if (lx * lx / 121 + ly * ly / 25 > 1) continue;
            ciliate.meals.push({ x: lx * 0.7, y: ly * 0.6, age: 0 });
            list.splice(i, 1);
        }
    }

    function step(world, dt) {
        var list = world.list, i, o, rods = 0, ciliate = null;
        for (i = 0; i < list.length; i++) if (list[i].kind === 'rod') rods++;
        var crowding = rods / CAPACITY;

        for (i = list.length - 1; i >= 0; i--) {
            o = list[i];
            var dx = o.x - C, dy = o.y - C, d = Math.sqrt(dx * dx + dy * dy);

            o.depth += o.depthRate * dt;
            o.blur = Math.max(0, (Math.sin(o.depth) - 0.3) / 0.7);

            if (o.kind === 'coccus') {
                o.x += noise() * 2.5 * Math.sqrt(dt);
                o.y += noise() * 2.5 * Math.sqrt(dt);
                o.heading += o.spin * dt;
                if (d > R - 8) { o.x -= dx / d * 4 * dt; o.y -= dy / d * 4 * dt; }
                continue;
            }

            var pace = 1;
            if (o.kind === 'rod') {
                stepRod(o, world, crowding, dt);
                pace = o.pace;
                if (o.length >= 2 * ROD_LENGTH) divide(o, list);
            } else {
                // The turn rate wanders, so the path is a smooth curve.
                var k = o.kind === 'ciliate' ? 0.25 : 0.6;
                o.turn += (-o.turn * 0.8 + noise() * k / Math.sqrt(dt)) * dt;
                o.heading += o.turn * dt;
                if (o.kind === 'spiral') o.phase += 9 * o.boost * dt;
                if (o.kind === 'ciliate') ciliate = o;
            }

            o.boost += (1 - o.boost) * Math.min(1, 2 * dt);
            o.x += Math.cos(o.heading) * o.speed * o.boost * pace * dt;
            o.y += Math.sin(o.heading) * o.speed * o.boost * pace * dt;

            // A swimmer that leaves the view comes back in on the far side.
            if (d > R + 16) { o.x = C - dx * 0.98; o.y = C - dy * 0.98; }
        }

        if (ciliate) {
            feed(ciliate, list);
            for (i = ciliate.meals.length - 1; i >= 0; i--) {
                ciliate.meals[i].age += dt;
                if (ciliate.meals[i].age > DIGEST_S) ciliate.meals.splice(i, 1);
            }
        }

        // If the rods are almost gone, a new one swims in from the edge.
        if (rods < 2 && Math.random() < 0.2 * dt) {
            var a = rand(0, TAU), rod = place(makeRod());
            rod.x = C + (R + 12) * Math.cos(a);
            rod.y = C + (R + 12) * Math.sin(a);
            rod.heading = a + Math.PI + rand(-0.5, 0.5);
            list.push(rod);
        }
    }

    // Swimmers near (x, y) turn away from it and speed up for a moment.
    function startle(world, x, y) {
        for (var i = 0; i < world.list.length; i++) {
            var o = world.list[i], dx = o.x - x, dy = o.y - y;
            if (o.kind === 'coccus' || dx * dx + dy * dy > 45 * 45) continue;
            o.heading = Math.atan2(dy, dx) + rand(-0.4, 0.4);
            o.boost = 3.5;
            o.tumble = 0;
        }
    }

    function dot(ctx, x, y, r, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
    }

    function drawOne(ctx, o) {
        var i;
        // An organism out of the focal plane is faint and a little wider.
        var wide = 1 + 0.35 * o.blur;
        ctx.save();
        ctx.globalAlpha = 1 - 0.78 * o.blur;
        ctx.translate(o.x, o.y);
        ctx.rotate(o.heading);
        ctx.strokeStyle = INK;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (o.kind === 'rod') {
            ctx.lineWidth = 2.6 * wide;
            ctx.beginPath();
            ctx.moveTo(-o.length / 2, 0);
            ctx.lineTo(o.length / 2, 0);
            ctx.stroke();
        } else if (o.kind === 'spiral') {
            ctx.lineWidth = 1.3 * wide;
            ctx.beginPath();
            for (i = 0; i <= 22; i++) {
                var s = 11 - i; // from the head to the tail
                var y = 2.4 * Math.sin(s * 0.75 + o.phase) * Math.min(1, i / 5);
                if (i === 0) ctx.moveTo(s, y); else ctx.lineTo(s, y);
            }
            ctx.stroke();
        } else if (o.kind === 'ciliate') {
            ctx.lineWidth = 1.4 * wide;
            ctx.beginPath();
            ctx.ellipse(0, 0, 13, 6, 0, 0, TAU);
            ctx.stroke();
            dot(ctx, -3, 0.5, 2.4, ACCENT);
            for (i = 0; i < o.meals.length; i++) {
                var m = o.meals[i];
                dot(ctx, m.x, m.y, 1.5 * (1 - m.age / DIGEST_S), INK);
            }
        } else {
            for (i = 0; i < o.count; i++) dot(ctx, (i - (o.count - 1) / 2) * 3.6, 0, 1.6 * wide, INK);
        }
        ctx.restore();
    }

    function draw(ctx, world, size) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, size, size);
        ctx.setTransform(size / U, 0, 0, size / U, 0, 0);
        ctx.save();
        ctx.beginPath();
        ctx.arc(C, C, R, 0, TAU);
        ctx.clip();
        // Draw the faint organisms first, so the sharp ones are on top.
        var order = world.list.slice().sort(function (a, b) { return b.blur - a.blur; });
        for (var i = 0; i < order.length; i++) drawOne(ctx, order[i]);
        ctx.restore();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(C, C, R, 0, TAU);
        ctx.stroke();
    }

    if (typeof module !== 'undefined') {
        module.exports = { makeWorld: makeWorld, step: step, startle: startle, draw: draw };
    }
    if (typeof document === 'undefined') return;

    var canvas = document.getElementById('slide');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var world = makeWorld();
    step(world, 0.001); // set the first focus values

    function render() {
        var size = Math.round(canvas.clientWidth * (window.devicePixelRatio || 1));
        if (canvas.width !== size || canvas.height !== size) {
            canvas.width = size;
            canvas.height = size;
        }
        draw(ctx, world, size);
    }

    var still = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (still) {
        // No animation: show one frame.
        render();
        window.addEventListener('resize', render);
        return;
    }

    function toUnits(e) {
        var box = canvas.getBoundingClientRect();
        return { x: (e.clientX - box.left) / box.width * U,
                 y: (e.clientY - box.top) / box.height * U };
    }
    function clearLure() { world.lure = null; }

    canvas.addEventListener('pointermove', function (e) { world.lure = toUnits(e); });
    canvas.addEventListener('pointerleave', clearLure);
    canvas.addEventListener('pointercancel', clearLure);
    canvas.addEventListener('pointerup', function (e) {
        if (e.pointerType !== 'mouse') clearLure();
    });
    canvas.addEventListener('pointerdown', function (e) {
        var p = toUnits(e);
        startle(world, p.x, p.y);
    });

    var last = null;
    function frame(now) {
        if (last !== null) step(world, Math.min((now - last) / 1000, 0.05));
        last = now;
        render();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
