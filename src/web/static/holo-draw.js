// SPDX-License-Identifier: MPL-2.0
// Draws a hologram (mesh from holo-mesh.js) on a canvas: shield ring (2D), then the ship in real 3D (WebGL, one context
// shared by every hologram of the page, copied to each canvas). Every colour comes from the theme: hull = --link,
// details = --accent, boost = --warn, quantum = --quantum, shields = --ok / --warn / --bad.

let C = {},
	COL = {},
	LIGHT = false;

/** Reads the theme's colours again: at start and after each change of theme or accent. */
export function readColours() {
	const cs = getComputedStyle(document.documentElement),
		v = (n) => cs.getPropertyValue("--" + n).trim(),
		rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)),
		ink = (c, m) => c.map((x) => Math.round(x * m));
	LIGHT = cs.colorScheme === "light";
	const link = rgb(v("link")),
		accent = rgb(v("accent")),
		warn = rgb(v("warn"));
	C = {
		text: v("text"),
		line: v("line"),
		strong: v("line-strong"),
		muted: v("muted"),
		hull: LIGHT ? ink(link, 0.62) : link,
		gold: LIGHT ? ink(accent, 0.8) : accent,
		boost: LIGHT ? ink(warn, 0.95) : warn,
		quantum: rgb(v("quantum")),
	};
	C.base = rgb(v("panel")).map((x, i) => Math.round(x * (LIGHT ? 0.9 : 0.72) + link[i] * (LIGHT ? 0.1 : 0.05)));
	COL = { ok: v("ok"), warn: v("warn"), bad: v("bad") };
	C.worn = LIGHT ? ink(warn, 0.95) : warn;
	C.danger = rgb(v("bad"));
}

// Views: rows of a rotation matrix (screen right, screen up, towards the eye) for a ship with x right, y nose, z up.
export const VIEWPOINTS = {
	top: [
		[1, 0, 0],
		[0, 1, 0],
		[0, 0, 1],
	],
	three: turn([-0.95, 0, 0], [0, 0, 0.6]),
	side: [
		[0, -1, 0],
		[0, 0, 1],
		[-1, 0, 0],
	],
	front: [
		[-1, 0, 0],
		[0, 0, 1],
		[0, 1, 0],
	],
	back: [
		[1, 0, 0],
		[0, 0, 1],
		[0, -1, 0],
	],
	bottom: [
		[-1, 0, 0],
		[0, 1, 0],
		[0, 0, -1],
	],
};
export function mul(A, B) {
	return A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
}
function rot([x, y, z]) {
	const a = Math.hypot(x, y, z);
	if (a < 1e-9)
		return [
			[1, 0, 0],
			[0, 1, 0],
			[0, 0, 1],
		];
	x /= a;
	y /= a;
	z /= a;
	const c = Math.cos(a),
		s = Math.sin(a),
		t = 1 - c;
	return [
		[t * x * x + c, t * x * y - s * z, t * x * z + s * y],
		[t * x * y + s * z, t * y * y + c, t * y * z - s * x],
		[t * x * z - s * y, t * y * z + s * x, t * z * z + c],
	];
}
/** Rotations (axis times angle), one after the other, as a matrix. */
export function turn(...v) {
	return v.reduce((m, r) => mul(m, rot(r)), rot([0, 0, 0]));
}
// Shortest rotation from A to B, as an axis times an angle: lets the page glide from one view to another.
export function between(A, B) {
	const D = mul(
			B,
			A[0].map((_, j) => A.map((r) => r[j])),
		),
		c = Math.max(-1, Math.min(1, (D[0][0] + D[1][1] + D[2][2] - 1) / 2)),
		a = Math.acos(c);
	if (a < 1e-4) return [0, 0, 0];
	if (a > 3.13) {
		const i = [0, 1, 2].reduce((m, k) => (D[k][k] > D[m][m] ? k : m), 0),
			v = D.map((r, k) => r[i] + (k === i ? 1 : 0)),
			l = Math.hypot(...v);
		return v.map((x) => (x / l) * a);
	}
	const s = a / (2 * Math.sin(a));
	return [(D[2][1] - D[1][2]) * s, (D[0][2] - D[2][0]) * s, (D[1][0] - D[0][1]) * s];
}

/** WebGL side, made on first use: `undefined` = not tried yet, `null` = not available. */
let gpu;
function createGpu() {
	const cv = document.createElement("canvas"),
		gl = cv.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
	if (!gl) return null;
	// A phone may take the context back while the page sleeps: everything is made again on the next drawing.
	cv.addEventListener("webglcontextlost", () => {
		gpu = undefined;
	});
	/** Buffers of each mesh, for this context. */
	const made = new WeakMap();
	const HEAD = `precision highp float;uniform mat3 R;uniform vec3 shift;uniform vec2 scale;uniform vec2 px;uniform float lift;
 vec4 project(vec3 q){float w=(34.-q.z)/34.;return vec4(q.xy*scale+vec2(0.,lift*w),-q.z*w/22.,w);}`;
	const make = (vs, fs, names) => {
		const p = gl.createProgram();
		for (const [t, s] of [
			[gl.VERTEX_SHADER, HEAD + vs],
			[gl.FRAGMENT_SHADER, "precision highp float;" + fs],
		]) {
			const h = gl.createShader(t);
			gl.shaderSource(h, s);
			gl.compileShader(h);
			if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h));
			gl.attachShader(p, h);
		}
		names.forEach((n, i) => gl.bindAttribLocation(p, i, n[0]));
		gl.linkProgram(p);
		const u = {};
		for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
			const n = gl.getActiveUniform(p, i).name;
			u[n] = gl.getUniformLocation(p, n);
		}
		return { p, u, names, size: names.reduce((s, n) => s + n[1], 0) };
	};
	// Scan lines and one slow sweep, for everything drawn on the ship.
	const SCAN = "uniform vec2 sweep;uniform float scan;float lines(){float s=mod(gl_FragCoord.y,sweep.y)<sweep.y*.3?1.-scan:1.;return s;}";
	const skin = make(
		`attribute vec3 p,n,e;attribute vec2 k;uniform float grow;varying vec3 N;varying vec2 K;varying vec3 Q;
  void main(){Q=R*p+shift;N=R*n;K=k;gl_Position=project(Q);if(grow>0.){vec2 d=(R*e).xy;float l=length(d);if(l>.001)gl_Position.xy+=d/l*grow*2./px*gl_Position.w*min(1.,l*3.);gl_Position.z+=.035*gl_Position.w;}}`,
		`${SCAN}uniform vec3 base,hull,gold;uniform float light,grow;varying vec3 N;varying vec2 K;varying vec3 Q;
  void main(){vec3 c=K.y>.5?gold:hull;if(grow>0.){if(abs(N.z)>.94)discard;gl_FragColor=vec4(c,1.);return;}
   vec3 n=normalize(N),v=normalize(vec3(-Q.xy,34.-Q.z));float f=max(0.,dot(n,v)),d=max(0.,dot(n,normalize(vec3(-.45,.55,.7))));
   float a=light>.5?.16+.42*(1.-d)*K.x+.25*pow(1.-f,2.):(.04+.36*d*d*K.x+.42*pow(1.-f,4.));if(K.y>.5)a=a*.8+.16;
   gl_FragColor=vec4(mix(base,c,clamp(a,0.,.9))*lines(),1.);}`,
		[
			["p", 3],
			["n", 3],
			["e", 3],
			["k", 2],
		],
	);
	const wire = make(
		`attribute vec3 a,b;attribute vec2 s;attribute vec3 k;uniform float width;varying vec2 K;
  void main(){vec4 A=project(R*a+shift),B=project(R*b+shift);vec2 d=(B.xy/B.w-A.xy/A.w)*px;float l=length(d);d=l>.0001?d/l:vec2(1.,0.);vec4 P=s.x<.5?A:B;float w=max(width*k.z,1.);
   P.xy+=(vec2(-d.y,d.x)*s.y+d*(s.x*2.-1.)*.5)*w/px*P.w;P.z-=.006*P.w;gl_Position=P;K=k.xy;}`,
		`${SCAN}uniform vec3 hull,gold;uniform float light,fade;varying vec2 K;void main(){float a=(light>.5?min(1.,K.x*1.15):K.x)*fade;gl_FragColor=vec4((K.y>.5?gold:hull)*a,a);}`,
		[
			["a", 3],
			["b", 3],
			["s", 2],
			["k", 3],
		],
	);
	// Engine flame: a card along the exhaust that turns to face the eye, plus a round glow in the nozzle.
	const fire = make(
		`attribute vec3 p;attribute vec3 c;uniform float len,rad;varying vec3 V;
  void main(){vec3 A=R*p+shift,D=R*vec3(0.,-1.,0.);V=c;if(c.z>.5){gl_Position=project(A+D*.05+vec3(c.xy*rad*1.5,0.));gl_Position.z-=.004*gl_Position.w;return;}
   vec2 s=D.xy;float l=length(s);s=l>.001?s/l:vec2(0.,-1.);gl_Position=project(A+D*len*c.y+vec3(vec2(-s.y,s.x)*c.x*rad*1.6,0.));gl_Position.z-=.004*gl_Position.w;}`,
		`uniform vec3 col;uniform float light,power;varying vec3 V;void main(){float a,w;
   if(V.z>.5){float r=length(V.xy);a=max(0.,1.-r);a=a*a*.9;w=smoothstep(.45,0.,r);}
   else{float t=V.y,x=abs(V.x)*1.6,h=sqrt(max(0.,1.-t));float o=max(0.,1.-x/(1.5*h+.001)),b=max(0.,1.-x/(h+.001));a=o*.35*(1.-t)+b*1.1*pow(1.-t,1.3);w=smoothstep(.55,0.,x/(1.-min(t*1.8,.99)))*step(t*1.8,1.)*(1.-t*1.8);}
   a=clamp(a*power,0.,1.);if(light>.5)gl_FragColor=vec4(col*a,a);else gl_FragColor=vec4(mix(col,vec3(1.),w*.85)*a,a*.25);}`,
		[
			["p", 3],
			["c", 3],
		],
	);
	const buffer = (a) => {
		const b = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, b);
		gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
		return { b, n: a.length };
	};
	// Spokes and treads, rebuilt for the angle the wheels are at.
	const spin = (wheels, a, G) => {
		const v = [],
			seg = (p, q, al, w) => {
				for (const [e, s] of [
					[0, -1],
					[0, 1],
					[1, 1],
					[0, -1],
					[1, 1],
					[1, -1],
				])
					v.push(...p, ...q, e, s, al, 0, w);
			};
		for (const {
			at: [x, y, z],
			r,
			w,
		} of wheels) {
			const P = (d, g, t) => [x + d, y + g * Math.cos(t), z + g * Math.sin(t)],
				e = 0.02;
			for (let i = 0; i < 6; i++) {
				const t = a + (i * Math.PI) / 3;
				for (const s of [-1, 1]) seg(P(s * (w * 0.8 + e), r * 0.18, t), P(s * (w * 0.8 + e), r * 0.58, t), 0.8, 1);
			}
			for (let i = 0; i < 14; i++) {
				const t = a + (i * Math.PI) / 7;
				seg(P(-w * 0.75, r + e, t), P(w * 0.75, r + e, t), 0.5, 0.8);
			}
		}
		const A = new Float32Array(v);
		G.wheels ??= { b: gl.createBuffer(), n: A.length };
		gl.bindBuffer(gl.ARRAY_BUFFER, G.wheels.b);
		gl.bufferData(gl.ARRAY_BUFFER, A, gl.DYNAMIC_DRAW);
	};
	const card = [];
	for (const z of [0, 1])
		for (const [x, y] of [
			[-1, 0],
			[1, 0],
			[1, 1],
			[-1, 0],
			[1, 1],
			[-1, 1],
		])
			card.push([x, z ? y * 2 - 1 : y, z]);
	const use = (P, B, set) => {
		gl.useProgram(P.p);
		for (const [n, v] of Object.entries(set))
			if (P.u[n] !== undefined)
				typeof v === "number"
					? gl.uniform1f(P.u[n], v)
					: v.length === 2
						? gl.uniform2fv(P.u[n], v)
						: v.length === 3
							? gl.uniform3fv(P.u[n], v)
							: gl.uniformMatrix3fv(P.u[n], false, v);
		gl.bindBuffer(gl.ARRAY_BUFFER, B.b);
		let o = 0;
		for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
		P.names.forEach((n, i) => {
			gl.enableVertexAttribArray(i);
			gl.vertexAttribPointer(i, n[1], gl.FLOAT, false, P.size * 4, o * 4);
			o += n[1];
		});
		return B.n / P.size;
	};
	let spare = 0;
	const up = (P, B, set) => gl.drawArrays(gl.TRIANGLES, 0, use(P, B, set));
	// Returns the canvas; the picture is in its top left corner, w x h pixels.
	return (ship, w, h, o) => {
		// One size for every hologram of the page, back to small some time after the large view is closed.
		if (w * h * 4 < cv.width * cv.height) spare++;
		else spare = 0;
		if (cv.width < w || cv.height < h || spare > 60) {
			cv.width = spare > 60 ? w : Math.max(cv.width, w);
			cv.height = spare > 60 ? h : Math.max(cv.height, h);
			spare = 0;
		}
		const load = (s) => ({
			tri: buffer(s.tri),
			rim: buffer(s.rim),
			fine: buffer(s.fine),
			fire: s.plumes.map((e) => buffer(new Float32Array(card.flatMap((c) => [...e.at, ...c])))),
		});
		if (!made.has(ship)) made.set(ship, { ...load(ship), vtol: ship.vtol && load(ship.vtol), gear: ship.gear.map(load), wings: ship.wings.map(load) });
		const G = made.get(ship),
			m = o.view,
			d = o.dpr,
			S = Math.min(w, h),
			n = (c) => c.map((x) => x / 255),
			k = (S * o.zoom) / 16,
			big = Math.max(1, S / d / 520);
		const set = {
			R: [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]],
			scale: [(2 * k) / w, (2 * k) / h],
			px: [w, h],
			lift: (2 * S * (o.lift || 0)) / h,
			shift: [0, 0, 0],
			base: n(C.base),
			hull: n(C.hull),
			gold: n(C.gold),
			light: LIGHT ? 1 : 0,
			grow: 0,
			fade: 1,
			sweep: [0, 4 * d],
			scan: o.lite ? 0 : LIGHT ? 0.05 : 0.16,
			width: (o.lite ? 0.9 : big) * (LIGHT ? 1.4 : 1.1) * d,
		};
		gl.viewport(0, cv.height - h, w, h);
		gl.enable(gl.SCISSOR_TEST);
		gl.scissor(0, cv.height - h, w, h);
		gl.clearColor(0, 0, 0, 0);
		gl.depthMask(true);
		gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		gl.enable(gl.DEPTH_TEST);
		gl.depthFunc(gl.LEQUAL);
		gl.disable(gl.BLEND);
		// Hull damage, by steps: the outline takes the warning colour, then the whole ship the danger one.
		const mix3 = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t),
			hurt = n(mix3(mix3(C.hull, C.worn, o.worn || 0), C.danger, o.danger || 0));
		set.hull = n(mix3(C.hull, C.danger, o.danger || 0));
		const edge = { ...set, hull: hurt };
		// Each part with its own place: the ship, the engines turned for VTOL, the landing gear on its way out.
		const place = (rows, s) => ({ R: [0, 1, 2].flatMap((j) => rows.map((r) => r[j])), shift: s }),
			parts = [{ s: ship, G, at: {} }];
		// Turned by M around P, which itself went to Q.
		const around = (M, P, Q) => {
			const q = P.map((_, i) => Q[i] - (M[i][0] * P[0] + M[i][1] * P[1] + M[i][2] * P[2]));
			return place(mul(m, M), m.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]));
		};
		if (ship.vtol) parts.push({ s: ship.vtol, G: G.vtol, at: around(turn([((o.vtol || 0) * Math.PI) / 2, 0, 0]), ship.vtol.pivot, ship.vtol.pivot) });
		// Wings open one after the other, each in its own part of the way.
		ship.wings.forEach((g, i) => {
			const way = g.by === "gear" ? (o.gear ?? 0) : g.by === "door" ? (o.door ?? 0) : (o.wings ?? 1),
				t = Math.max(0, Math.min(1, (way - g.from) / (g.to - g.from))),
				k = t * t * (3 - 2 * t),
				a = g.turn + (g.open - g.turn) * k;
			parts.push({ s: g, G: G.wings[i], at: around(turn(g.across ? [a, 0, 0] : [0, a, 0]), g.at, g.at.map((x, j) => x + g.slide[j] * k)) });
		});
		// Under the ship: never drawn seen from above, where only the tips of the feet would stick out.
		const out = o.gear || 0,
			above = m[2][2] > 0.97,
			// Folded, nothing of it shows, even on a thin hull: the end of the way in also shrinks the legs into their joint.
			grown = (g) => Math.min(1, Math.max(0, g.late ? (out - g.from) / (1 - g.from) : out) / 0.25),
			joints = [];
		ship.gear.forEach((g, i) => {
			const size = grown(g),
				stowed = 1 - Math.max(0, (out - g.from) / (1 - g.from)),
				t = stowed * g.turn,
				by = joints[g.on],
				d = by && g.at.map((x, k) => x - by.P[k]),
				Q = (by ? by.Q.map((x, k) => x + by.M[k][0] * d[0] + by.M[k][1] * d[1] + by.M[k][2] * d[2]) : g.at).map((x, k) => x + stowed * g.slide[k] * (by ? size : 1)),
				M = turn(g.roll ? [0, t, 0] : [t, 0, 0]).map((r) => r.map((x) => x * size));
			joints.push({ M, P: g.at, Q });
			if (size > 0 && !above) parts.push({ s: g, G: G.gear[i], at: around(M, g.at, Q) });
		});
		for (const p of parts) up(skin, p.G.tri, { ...edge, ...p.at, grow: set.width * 1.25 });
		for (const p of parts) up(skin, p.G.tri, { ...set, ...p.at });
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		gl.depthMask(false);
		// Thinner in a small picture: the edges and panels show without filling the ship.
		for (const p of parts) up(wire, p.G.fine, { ...set, ...(o.lite ? { width: set.width * 0.62, fade: 0.8 } : {}), ...p.at });
		if (ship.wheels.length) {
			spin(ship.wheels, o.roll || 0, G);
			up(wire, G.wheels, set);
		}
		for (const p of parts) up(wire, p.G.rim, { ...edge, ...p.at });
		const f = o.f;
		if (f && f.len > 0.02)
			for (const p of parts) (p.s.plumes ?? []).forEach((e, i) => {
				const mix = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t),
					flick = o.still ? 1 : 1 + 0.05 * Math.sin(o.t * 41 + e.at[0]) + 0.04 * Math.sin(o.t * 67);
				up(fire, p.G.fire[i], {
					...set,
					...p.at,
					// Longer in a small picture, where a short flame would not show.
					len: e.len * f.len * flick * (o.lite ? 1.7 : 1.1),
					// Seen from above, an engine turned down hides its flame: the glow spills around it.
					rad: e.r * f.wide * (p.s === ship.vtol ? 1 + 0.9 * (o.vtol || 0) : 1),
					col: n(mix(mix(C.hull, C.boost, f.boost), C.quantum, f.q)),
					power: Math.min(1, 0.45 + f.len),
				});
			});
		gl.depthMask(true);
		return cv;
	};
}

/** Can this browser draw holograms? Tried once, again after a lost context. */
export function canDraw() {
	if (gpu === undefined) {
		try {
			gpu = createGpu();
		} catch {
			gpu = null;
		}
	}
	return !!gpu;
}

let small;
/**
 * Draws one picture. `o`: `ship` (mesh), `view` (matrix, from above by default), `zoom`, `lift` (part of the height),
 * `ring` (shield faces laid out by `shieldLayout`, or null), `f` (flame: len, wide, boost, q), `t` (seconds), `roll` (angle
 * of the wheels), `lite` (small picture: thinner lines, longer flame), `still` (reduced motion),
 * `gear` and `vtol` (0 to 1: out, turned down), `wings` (0 folded, 1 open; open when left out), `door` (0 closed, 1 open), `worn` and `danger` (0 to 1: hull damage).
 */
export function draw(cv, o) {
	if (!canDraw()) return;
	const W = cv.clientWidth,
		H = cv.clientHeight,
		// Beyond two pixels per point, a phone draws twice as much for no visible gain.
		d = Math.min(Math.max(devicePixelRatio || 1, 1), 2),
		w = Math.round(W * d),
		h = Math.round(H * d);
	if (!w || !h) return;
	if (cv.width !== w || cv.height !== h) {
		cv.width = w;
		cv.height = h;
	}
	const c = cv.getContext("2d");
	c.setTransform(d, 0, 0, d, 0, 0);
	c.clearRect(0, 0, W, H);
	c.lineJoin = c.lineCap = "round";
	const S = Math.min(W, H),
		V = o.view || VIEWPOINTS.top;
	if (o.ring) ring(c, W / 2, H / 2, S, V, o);
	if (o.f && o.f.q > 0.02) streaks(c, W, H, V, o);
	const g = gpu(o.ship, w, h, { ...o, view: V, dpr: d });
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.drawImage(g, 0, 0, w, h, 0, 0, w, h);
	// Glow: the same picture, shrunk then stretched, added on top. Only works on dark.
	if (!LIGHT) {
		small ??= document.createElement("canvas");
		const n = o.lite ? 5 : 9,
			a = Math.ceil(w / n / d),
			b = Math.ceil(h / n / d);
		if (small.width !== a || small.height !== b) {
			small.width = a;
			small.height = b;
		}
		const s = small.getContext("2d");
		s.clearRect(0, 0, a, b);
		s.imageSmoothingQuality = "high";
		s.drawImage(g, 0, 0, w, h, 0, 0, a, b);
		c.globalCompositeOperation = "lighter";
		c.globalAlpha = 0.42;
		c.imageSmoothingQuality = "high";
		c.drawImage(small, 0, 0, a, b, 0, 0, w, h);
		c.globalAlpha = 1;
		c.globalCompositeOperation = "source-over";
	}
}
// Quantum travel: light streaks running past the ship, along its path.
function streaks(c, W, H, V, o) {
	const R = Math.min(W, H) * 0.4,
		dx = -V[0][1],
		dy = V[1][1],
		l = Math.hypot(dx, dy);
	c.save();
	c.translate(W / 2, H / 2);
	c.beginPath();
	c.arc(0, 0, R, 0, 7);
	c.clip();
	if (l > 0.05) c.rotate(Math.atan2(dy, dx) - Math.PI / 2);
	const s = Math.max(0.15, l);
	for (let i = 0; i < 46; i++) {
		const u = (i * 0.618034) % 1,
			v = (((i * 0.414) % 1) + (o.t || 0) * (1.1 + (i % 5) * 0.25) * s) % 1,
			x = (u * 2 - 1) * R,
			y = -R + v * 2.4 * R,
			n = R * (0.18 + (i % 4) * 0.08) * s;
		const g = c.createLinearGradient(0, y - n, 0, y);
		g.addColorStop(0, `rgba(${C.quantum},0)`);
		g.addColorStop(1, `rgba(${C.quantum},${(LIGHT ? 0.6 : 0.75) * o.f.q})`);
		c.strokeStyle = g;
		c.lineWidth = 1.2;
		c.beginPath();
		c.moveTo(x, y - n);
		c.lineTo(x, y);
		c.stroke();
	}
	c.restore();
}
// Shield ring: lies flat around the ship and tilts with it, so front stays at the nose.
function ring(c, cx, cy, S, V, o) {
	const R = S * 0.4,
		rad = (x) => ((x - 90) * Math.PI) / 180;
	const at = (r, a) => {
		const x = r * Math.cos(rad(a)),
			y = -r * Math.sin(rad(a)),
			z = V[2][0] * x + V[2][1] * y,
			f = 1 / (1 - (z * 0.36) / (R * 3));
		return [cx + (V[0][0] * x + V[0][1] * y) * f, cy - (V[1][0] * x + V[1][1] * y) * f];
	};
	const arc = (a, b) => {
		c.beginPath();
		for (let i = 0; i <= 72; i++) c.lineTo(...at(R, a + ((b - a) * i) / 72));
		c.stroke();
	};
	for (let a = 0; a < 360; a += 5) {
		const m = a % 90 === 0,
			l = S * (m ? 0.012 : a % 15 === 0 ? 0.013 : 0.007);
		c.strokeStyle = m ? C.muted : C.strong;
		c.lineWidth = 1;
		c.beginPath();
		c.moveTo(...at(R + S * 0.02, a));
		c.lineTo(...at(R + S * 0.02 + l, a));
		c.stroke();
	}
	for (const f of o.ring) {
		const p = Math.max(0, Math.min(100, f.percent)),
			h = f.half - f.gap,
			col = COL[f.level] ?? C.muted;
		c.lineCap = "butt";
		c.lineWidth = S * 0.013;
		c.strokeStyle = C.line;
		arc(f.centre - h, f.centre + h);
		if (p > 0) {
			c.strokeStyle = col;
			arc(f.centre - (h * p) / 100, f.centre + (h * p) / 100);
		}
		c.lineCap = "round";
		if (o.ring.length > 1 && Math.abs(V[2][2]) > 0.3) {
			c.fillStyle = f.level === "ok" ? C.text : col;
			c.font = `600 ${Math.max(10, S * 0.028)}px ui-monospace,Consolas,monospace`;
			c.textAlign = "center";
			c.textBaseline = "middle";
			c.fillText(String(Math.round(p)), ...at(S * (f.centre % 180 ? 0.462 : 0.455), f.centre));
		}
	}
}
