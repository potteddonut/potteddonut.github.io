/*
 * bouquet-render.js
 * donut.c-style renderer: rotate the point cloud, project it, keep the nearest
 * point per character cell (z-buffer), and pick a character from how much the
 * surface faces the light. runs a canvas loop when the page has #bouquet.
 */
(function () {
	const B = window.Bouquet;
	const M = B.model;
	const RAMP = ".,-~:;=!*#$@";
	const LEV = RAMP.length;
	const D = 16; // camera distance
	const TILT = 0.28; // look slightly down on the bouquet
	const LIGHT = (() => {
		const l = [-0.45, 0.65, 0.62];
		const m = Math.hypot(...l);
		return l.map((x) => x / m);
	})();

	// view = { cols, rows, cw, ch, cx, cy, f }  (cell size in px, screen centre, focal length)
	// buf  = { z, s }  s = kind * LEV + brightness level, or 0xffff for an empty cell
	function project(angle, view, buf, boost) {
		const { cols, rows, cw, ch, cx, cy, f } = view;
		const cells = cols * rows;
		if (buf.z.length !== cells) {
			buf.z = new Float32Array(cells);
			buf.s = new Uint16Array(cells);
		}
		buf.z.fill(-1e9);
		buf.s.fill(0xffff);
		const cY = Math.cos(angle);
		const sY = Math.sin(angle);
		const cT = Math.cos(TILT);
		const sT = Math.sin(TILT);
		const { P, N, K } = M;
		for (let i = 0, n = M.count; i < n; i++) {
			const x = P[3 * i];
			const y = P[3 * i + 1];
			const z = P[3 * i + 2];
			const x1 = x * cY + z * sY;
			const z1 = -x * sY + z * cY;
			const y2 = y * cT - z1 * sT;
			const z2 = z1 * cT + y * sT;
			const inv = (f * boost) / (D - z2);
			const px = cx + x1 * inv;
			const py = cy - y2 * inv;
			if (px < 0 || py < 0) continue;
			const col = (px / cw) | 0;
			const row = (py / ch) | 0;
			if (col >= cols || row >= rows) continue;
			const idx = row * cols + col;
			if (z2 <= buf.z[idx]) continue;
			buf.z[idx] = z2;
			const nx = N[3 * i];
			const ny = N[3 * i + 1];
			const nz = N[3 * i + 2];
			const nx1 = nx * cY + nz * sY;
			const nz1 = -nx * sY + nz * cY;
			const ny2 = ny * cT - nz1 * sT;
			const nz2 = nz1 * cT + ny * sT;
			const l = Math.abs(nx1 * LIGHT[0] + ny2 * LIGHT[1] + nz2 * LIGHT[2]);
			buf.s[idx] = K[i] * LEV + Math.min(LEV - 1, ((0.1 + 0.9 * l) * LEV) | 0);
		}
	}

	B.RAMP = RAMP;
	B.LEV = LEV;
	B.project = project;

	// ---- browser part (skipped when there is no canvas, e.g. in tests) -------
	const canvas = typeof document !== "undefined" && document.getElementById("bouquet");
	if (!canvas) return;
	const ctx = canvas.getContext("2d");
	const spin = { angle: 0, speed: 0.35, base: 0.35 }; // radians per second
	const fx = { pulse: 0 };
	const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (reduced) spin.speed = spin.base = 0.1;

	const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
	const palette = [];
	M.colors.forEach((c, k) => {
		const rgb = hex(c);
		for (let lev = 0; lev < LEV; lev++) {
			const t = lev / (LEV - 1);
			const m = 0.28 + 0.72 * Math.pow(t, 0.8);
			const shine = 0.3 * Math.pow(t, 4); // brightest spots drift toward white
			palette[k * LEV + lev] =
				"rgb(" + rgb.map((v) => Math.min(255, Math.round(v * m + (255 - v * m) * shine))).join(",") + ")";
		}
	});

	let view = null;
	let W = 0;
	let H = 0;
	const buf = { z: new Float32Array(0), s: new Uint16Array(0) };

	function resize() {
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		W = window.innerWidth;
		H = window.innerHeight;
		canvas.width = W * dpr;
		canvas.height = H * dpr;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const bpx = Math.min(0.9 * H, (0.92 * W * M.extentH) / M.extentW);
		const fs = Math.max(6, Math.min(16, Math.round(bpx / 58)));
		ctx.font = fs + 'px "Courier New", Courier, monospace';
		ctx.textBaseline = "top";
		const cw = ctx.measureText("M").width;
		view = { cols: Math.ceil(W / cw), rows: Math.ceil(H / fs), cw, ch: fs, cx: W / 2, cy: H / 2, f: (bpx * D) / M.extentH };
	}

	function draw() {
		// clear with transparent so snowfall shows through
		ctx.clearRect(0, 0, W, H);
		const { cols, cw, ch } = view;
		let last = -1;
		for (let idx = 0, n = buf.s.length; idx < n; idx++) {
			const s = buf.s[idx];
			if (s === 0xffff) continue;
			if (s !== last) {
				ctx.fillStyle = palette[s];
				last = s;
			}
			ctx.fillText(RAMP[s % LEV], (idx % cols) * cw, ((idx / cols) | 0) * ch);
		}
	}

	let prev = performance.now();
	let lastDraw = 0;
	function frame(t) {
		requestAnimationFrame(frame);
		if (t - lastDraw < 33) return; // ~30fps is plenty and easy on phones
		const dt = Math.min(0.1, (t - prev) / 1000);
		prev = t;
		lastDraw = t;
		spin.speed += (spin.base - spin.speed) * Math.min(1, dt * 1.2); // settle back after a kick
		spin.angle += spin.speed * dt;
		fx.pulse *= Math.exp(-dt * 4);
		project(spin.angle, view, buf, 1 + 0.05 * fx.pulse);
		draw();
	}

	// true if the point (in page pixels) is on the bouquet, with a little slack
	B.hitTest = (clientX, clientY) => {
		const r = canvas.getBoundingClientRect();
		const col = Math.floor((clientX - r.left) / view.cw);
		const row = Math.floor((clientY - r.top) / view.ch);
		for (let dr = -1; dr <= 1; dr++)
			for (let dc = -1; dc <= 1; dc++) {
				const c = col + dc;
				const rr = row + dr;
				if (c >= 0 && c < view.cols && rr >= 0 && rr < view.rows && buf.s[rr * view.cols + c] !== 0xffff) return true;
			}
		return false;
	};

	// @hover-labels  which flower is under a point (page pixels)?
	// every drawn cell stores kind * LEV + brightness, so kind = floor(cell / LEV).
	// returns the entry from Bouquet.model.kindInfo ({ kind, key, label, isFlower, count })
	// or null when the point is on the black background.
	// to add a "show label on hover" feature: call B.labelAt(e.clientX, e.clientY) from a
	// pointermove handler (see bouquet-interactions.js, which already tracks hover) and
	// show info.label near the cursor. skip entries where info.isFlower is false if you
	// only want flowers labelled. this is per TYPE of flower, not per individual flower.
	B.kindAt = (clientX, clientY) => {
		const r = canvas.getBoundingClientRect();
		const col = Math.floor((clientX - r.left) / view.cw);
		const row = Math.floor((clientY - r.top) / view.ch);
		if (col < 0 || col >= view.cols || row < 0 || row >= view.rows) return -1;
		const s = buf.s[row * view.cols + col];
		return s === 0xffff ? -1 : Math.floor(s / LEV);
	};
	B.labelAt = (clientX, clientY) => {
		const k = B.kindAt(clientX, clientY);
		return k < 0 ? null : M.kindInfo[k];
	};

	B.canvas = canvas;
	B.spin = spin;
	B.fx = fx;
	window.addEventListener("resize", resize);
	resize();
	requestAnimationFrame(frame);
})();