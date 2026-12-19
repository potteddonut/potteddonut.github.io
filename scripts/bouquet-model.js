/*
 * bouquet-model.js
 * builds the bouquet as a 3d point cloud (position, surface normal, colour
 * kind for every point). nothing here touches the page, so it can run anywhere.
 *
 * world space: y is up, the tie point (where all the stems meet) is the
 * origin, flowers sit on a dome above it, wrapping paper is a cone below.
 */
(function () {
	const B = (window.Bouquet = window.Bouquet || {});
	const TAU = Math.PI * 2;

	// ---- tiny vector + random helpers ----------------------------------------
	let seed = 11;
	const rnd = () => {
		seed |= 0;
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
	const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
	const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
	const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
	const len = (a) => Math.hypot(a[0], a[1], a[2]);
	const norm = (a) => {
		const l = len(a) || 1;
		return [a[0] / l, a[1] / l, a[2] / l];
	};

	// ---- colour kinds (index = what the renderer looks up) -------------------
	// @flower-index  every point in the cloud carries one of these kind numbers, and the
	// renderer keeps it per screen cell, so "what is under the cursor" = a kind number.
	// KIND_INFO below is the single place that says which kind is which flower, so
	// hover labels should read from it (it is exported as Bouquet.model.kindInfo).
	const KIND = { rose: 0, lily: 1, stamen: 2, delphinium: 3, baby: 4, green: 5, wrap: 6, ribbon: 7 };
	const COLORS = ["#ff5fa2", "#d9a8ff", "#ffd27a", "#7a5cff", "#f1e8ff", "#4f9a68", "#7a4cc4", "#ff8fd0"];

	// indexed by kind number (same order as KIND).
	//   key      groups kinds that are the same flower (stamens are part of the lily)
	//   label    text to show on hover
	//   isFlower false for non-flower parts, so a hover label can skip them if wanted
	//   count    how many of this flower are in the bouquet (see the assemble section)
	const KIND_INFO = [
		{ kind: KIND.rose, key: "rose", label: "Pink rose", isFlower: true, count: 7 },
		{ kind: KIND.lily, key: "lily", label: "Lily", isFlower: true, count: 4 },
		{ kind: KIND.stamen, key: "lily", label: "Lily", isFlower: true, count: 4 }, // the gold stamens in each lily's centre
		{ kind: KIND.delphinium, key: "delphinium", label: "Delphinium", isFlower: true, count: 5 }, // violet florets only
		{ kind: KIND.baby, key: "baby", label: "Baby's breath", isFlower: true, count: 16 }, // the tiny white puffs only
		{ kind: KIND.green, key: "green", label: "Stems & leaves", isFlower: false }, // every stem, the delphinium stalks, baby's breath twigs, rim leaves
		{ kind: KIND.wrap, key: "wrap", label: "Wrapping paper", isFlower: false },
		{ kind: KIND.ribbon, key: "ribbon", label: "Ribbon", isFlower: false },
	];

	const P = [];
	const N = [];
	const K = [];
	const push = (p, n, k) => {
		P.push(p[0], p[1], p[2]);
		N.push(n[0], n[1], n[2]);
		K.push(k);
	};

	// local frame: origin O, axes X, Y (= flower axis A), Z
	function frame(O, A, hint) {
		A = norm(A);
		let X = null;
		if (hint) {
			X = sub(hint, mul(A, dot(hint, A)));
			if (len(X) < 1e-6) X = null;
		}
		if (!X) X = cross(Math.abs(A[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], A);
		X = norm(X);
		return { O, X, Y: A, Z: cross(A, X) };
	}
	const toW = (f, l) => [
		f.O[0] + f.X[0] * l[0] + f.Y[0] * l[1] + f.Z[0] * l[2],
		f.O[1] + f.X[1] * l[0] + f.Y[1] * l[1] + f.Z[1] * l[2],
		f.O[2] + f.X[2] * l[0] + f.Y[2] * l[1] + f.Z[2] * l[2],
	];
	const dirW = (f, l) => [
		f.X[0] * l[0] + f.Y[0] * l[1] + f.Z[0] * l[2],
		f.X[1] * l[0] + f.Y[1] * l[1] + f.Z[1] * l[2],
		f.X[2] * l[0] + f.Y[2] * l[1] + f.Z[2] * l[2],
	];
	const WORLD = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

	// ---- primitives ----------------------------------------------------------

	// samples fn(u, v) over [0,1]x[0,1]; normals come from finite differences.
	// nv can be a number or a function of u (denser rings where the surface is bigger).
	function surface(fn, nu, nv, k, fr, open) {
		const e = 1e-3;
		for (let i = 0; i <= nu; i++) {
			const u = i / nu;
			const m = typeof nv === "function" ? nv(u) : nv;
			for (let j = 0; j < (open ? m + 1 : m); j++) {
				const w = j / m;
				const p = fn(u, w);
				if (!p || !isFinite(p[0] + p[1] + p[2])) continue;
				const du = sub(fn(Math.min(1, u + e), w), fn(Math.max(0, u - e), w));
				const dv = sub(fn(u, w + e), fn(u, w - e));
				let n = cross(du, dv);
				n = len(n) < 1e-12 ? [0, 1, 0] : norm(n);
				push(toW(fr, p), dirW(fr, n), k);
			}
		}
	}

	function line(a, b, k, n, step) {
		const d = sub(b, a);
		const count = Math.max(2, Math.round(len(d) / (step || 0.035)));
		for (let i = 0; i <= count; i++) push(add(a, mul(d, i / count)), n, k);
	}

	function sphere(c, r, count, k) {
		for (let i = 0; i < count; i++) {
			const y = 1 - (2 * (i + 0.5)) / count;
			const rad = Math.sqrt(1 - y * y);
			const phi = i * 2.39996;
			const n = [rad * Math.cos(phi), y, rad * Math.sin(phi)];
			push(add(c, mul(n, r)), n, k);
		}
	}

	// ---- flowers -------------------------------------------------------------

	// @flower pink rose  (kind: KIND.rose = 0, colour #ff5fa2, 7 in the bouquet)
	// stepped, rippled petal layers around a domed centre, plus a rounded underside
	function rose(fr, R) {
		surface(
			(u, v) => {
				const th = v * TAU;
				const layer = u * 4;
				const k = Math.floor(layer);
				const f = layer - k;
				let rho = R * (0.1 + 0.9 * Math.pow(u, 0.85));
				rho *= 1 + 0.1 * u * Math.sin(5 * th + k * 1.9);
				const y = R * 0.62 * Math.sqrt(Math.max(0, 1 - Math.pow(u, 1.6))) + 0.16 * R * u * Math.sin(Math.PI * f);
				return [rho * Math.cos(th), y, rho * Math.sin(th)];
			},
			16,
			56,
			KIND.rose,
			fr
		);
		surface(
			(u, v) => {
				const th = v * TAU;
				const rr = 1 - u;
				return [R * rr * Math.cos(th), -0.7 * R * Math.sqrt(Math.max(0, 1 - rr * rr)), R * rr * Math.sin(th)];
			},
			8,
			40,
			KIND.rose,
			fr
		);
	}

	// @flower lily  (petals: KIND.lily = 1, colour #d9a8ff; stamens: KIND.stamen = 2, colour #ffd27a; 4 in the bouquet)
	// six petals that open up, then curl back, with stamens in the middle
	function lily(fr, L) {
		for (let i = 0; i < 6; i++) {
			const alpha = (i * Math.PI) / 3;
			const k = (i % 2 ? 1.05 : 1.35) * 1.25;
			const phi0 = 0.35;
			const Ra = [Math.cos(alpha), 0, Math.sin(alpha)];
			const Lat = [-Math.sin(alpha), 0, Math.cos(alpha)];
			surface(
				(s, v) => {
					const w = 2 * v - 1;
					const phi = phi0 + k * s;
					const cx = (L * (Math.cos(phi0) - Math.cos(phi))) / k;
					const cy = (L * (Math.sin(phi) - Math.sin(phi0))) / k;
					const wd = 0.19 * L * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.75)), 0.8);
					const nh = add(mul(Ra, -Math.cos(phi)), [0, Math.sin(phi), 0]);
					const cup = 0.35 * wd * w * w;
					return [
						Ra[0] * cx + Lat[0] * w * wd + nh[0] * cup,
						cy + nh[1] * cup,
						Ra[2] * cx + Lat[2] * w * wd + nh[2] * cup,
					];
				},
				22,
				10,
				KIND.lily,
				fr,
				true
			);
		}
		for (let j = 0; j < 6; j++) {
			const b = (j * Math.PI) / 3 + 0.3;
			const Rb = [Math.cos(b), 0, Math.sin(b)];
			let tip = null;
			for (let i = 0; i <= 12; i++) {
				const s = i / 12;
				const p = add(mul(Rb, 0.5 * L * s * s), [0, 0.8 * L * s, 0]);
				push(toW(fr, p), dirW(fr, Rb), KIND.stamen);
				tip = p;
			}
			sphere(toW(fr, tip), 0.05, 10, KIND.stamen);
		}
	}

	// @flower delphinium  (florets: KIND.delphinium = 3, colour #7a5cff; 5 in the bouquet)
	// a tall green stalk with a spiral of violet florets, smaller toward the tip
	// (the stalk itself is KIND.green, not delphinium)
	function delphinium(base, A, Ls) {
		const fr = frame(base, A);
		line(base, add(base, mul(fr.Y, Ls)), KIND.green, fr.X, 0.03);
		const n = 22;
		for (let i = 0; i < n; i++) {
			const t = i / (n - 1);
			const c = add(base, mul(fr.Y, Ls * (0.12 + 0.88 * t)));
			const rho = 0.05 + 0.28 * Math.pow(1 - t, 0.8);
			const a = i * 2.39996;
			const pos = add(c, add(mul(fr.X, rho * Math.cos(a)), mul(fr.Z, rho * Math.sin(a))));
			sphere(pos, 0.17 * (1 - 0.55 * t), 46, KIND.delphinium);
		}
	}

	// @flower baby's breath  (puffs: KIND.baby = 4, colour #f1e8ff; 16 sprays in the bouquet)
	// a branching twig with tiny puffs at every tip (the twigs are KIND.green)
	function puff(c) {
		for (let i = 0; i < 10; i++) {
			const n = norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
			push(add(c, mul(n, 0.03 + rnd() * 0.05)), n, KIND.baby);
		}
	}
	function twig(O, d, Ln, depth) {
		const tip = add(O, mul(d, Ln));
		line(O, tip, KIND.green, [0, 0, 1], 0.05);
		puff(tip);
		if (depth === 0) return;
		for (let b = 0; b < 3; b++) {
			const o = add(O, mul(d, Ln * (0.5 + 0.25 * b)));
			twig(o, norm(add(d, [(rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1, (rnd() - 0.5) * 1.4])), Ln * 0.6, depth - 1);
		}
	}

	// @part leaf  (KIND.green = 5; not a flower, 9 around the rim of the wrapping paper)
	// a drooping green leaf
	function leaf(base, A, Ln, Wd) {
		const fr = frame(base, A, [0, -1, 0]);
		surface(
			(s, v) => {
				const w = 2 * v - 1;
				const wd = Wd * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.9);
				return [0.35 * Ln * s * s + 0.3 * wd * Math.abs(w), Ln * s, w * wd];
			},
			14,
			8,
			KIND.green,
			fr,
			true
		);
	}

	// ---- assemble ------------------------------------------------------------
	const ORIGIN = [0, 0, 0];
	const UP = [0, 1, 0];
	const dirOf = (azDeg, polDeg) => {
		const az = (azDeg * Math.PI) / 180;
		const pol = (polDeg * Math.PI) / 180;
		return [Math.sin(pol) * Math.cos(az), Math.cos(pol), Math.sin(pol) * Math.sin(az)];
	};
	const stemTo = (target) => line(ORIGIN, target, KIND.green, norm([target[0], 0.001, target[2] + 0.001]), 0.04);

	// @part wrapping paper  (KIND.wrap = 6, colour #7a4cc4)  and  @part ribbon band  (KIND.ribbon = 7, colour #ff8fd0)
	// wrapping paper (crinkled cone) + ribbon band
	surface(
		(u, a) => {
			const th = a * TAU;
			const r = 2.4 * u * (1 + 0.035 * u * Math.sin(14 * th));
			return [r * Math.cos(th), -2.2 + 3.8 * u, r * Math.sin(th)];
		},
		84,
		(u) => Math.max(12, Math.round((TAU * 2.4 * u) / 0.045)),
		KIND.wrap,
		WORLD
	);
	surface(
		(u, v) => {
			const th = u * TAU;
			const ph = v * TAU;
			const rr = 1.15 + 0.09 * Math.cos(ph);
			return [rr * Math.cos(th), -0.4 + 0.09 * Math.sin(ph), rr * Math.sin(th)];
		},
		120,
		10,
		KIND.ribbon,
		WORLD
	);

	// @part leaves around the rim  (KIND.green = 5)
	for (let i = 0; i < 9; i++) {
		const a = ((i * 40 + 10) * Math.PI) / 180;
		const out = [Math.cos(a), 0, Math.sin(a)];
		leaf([2.3 * out[0], 1.55, 2.3 * out[2]], add(out, [0, 0.7, 0]), 1.5, 0.34);
	}

	// @flower roses: one on top, six around it  (7 total, KIND.rose)
	const roses = [[0, 0, 3.4, 0.7]];
	for (let k = 0; k < 6; k++) roses.push([20 + 60 * k, 36, 3.05, 0.62 + 0.06 * (k % 2)]);
	roses.forEach(([az, pol, Ld, R]) => {
		const d = dirOf(az, pol);
		const head = mul(d, Ld);
		stemTo(sub(head, mul(d, 0.15)));
		rose(frame(head, d), R);
	});

	// @flower lilies, lower on the dome  (4 total, KIND.lily + KIND.stamen)
	for (let k = 0; k < 4; k++) {
		const d = dirOf(30 + 90 * k, 56);
		const head = mul(d, 3.0);
		stemTo(sub(head, mul(d, 0.1)));
		lily(frame(head, d), 0.95);
	}

	// @flower delphiniums rising up through the middle  (5 total, KIND.delphinium)
	for (let k = 0; k < 5; k++) {
		const d = dirOf(36 + 72 * k, 17);
		const base = mul(d, 2.7);
		stemTo(base);
		delphinium(base, add(mul(d, 0.5), UP), 2.4);
	}

	// @flower baby's breath filling the gaps  (16 sprays total, KIND.baby)
	for (let k = 0; k < 16; k++) {
		const d = dirOf((k * 360) / 16 + rnd() * 10, 22 + rnd() * 45);
		const base = mul(d, 2.3 + rnd() * 0.5);
		stemTo(base);
		twig(base, norm(add(d, mul(UP, 0.35))), 1.1 + rnd() * 0.4, 2);
	}

	// centre the whole thing vertically so it spins about its own middle, and measure it
	let minY = Infinity;
	let maxY = -Infinity;
	let maxR = 0;
	for (let i = 0; i < P.length; i += 3) {
		minY = Math.min(minY, P[i + 1]);
		maxY = Math.max(maxY, P[i + 1]);
		maxR = Math.max(maxR, Math.hypot(P[i], P[i + 2]));
	}
	const SHIFT = (minY + maxY) / 2;
	for (let i = 1; i < P.length; i += 3) P[i] -= SHIFT;

	B.model = {
		count: K.length,
		P: new Float32Array(P),
		N: new Float32Array(N),
		K: new Uint8Array(K),
		colors: COLORS,
		kindInfo: KIND_INFO, // label + grouping per kind number, for hover labels
		extentH: maxY - minY + 0.3, // world size used to fit the bouquet on screen
		extentW: 2 * maxR + 0.3,
	};
})();