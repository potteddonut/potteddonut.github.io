/**
 * bouquet-snowfall.js
 * creates a gentle snowfall effect in the background using CSS animations.
 * snowflakes are simple text characters (*, •, ❄, ·) for a lightweight, pixel-y feel.
 * uses a wrapper element so horizontal drift and vertical fall animations don't conflict.
 */
(function () {
	const container = document.getElementById("snowfall");
	if (!container) return;

	// respect reduced motion
	const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (reduced) return;

	const SNOWFLAKE_CHARS = ["*", "•", "·", "❄", "✦", "⋆"];
	const MIN_SIZE = 8;
	const MAX_SIZE = 16;
	const MIN_FALL_DURATION = 8;  // seconds
	const MAX_FALL_DURATION = 18;
	const MIN_DRIFT_DURATION = 3;
	const MAX_DRIFT_DURATION = 8;
	const TARGET_COUNT = 35; // number of snowflakes on screen at once

	let flakes = [];

	function random(min, max) {
		return min + Math.random() * (max - min);
	}

	function createFlake() {
		// wrapper for horizontal drift
		const wrapper = document.createElement("span");
		wrapper.className = "snowflake-wrapper";
		const drift = random(-30, 30);
		wrapper.style.position = "absolute";
		wrapper.style.top = "-10px";
		wrapper.style.left = random(0, 100) + "vw";
		wrapper.style.willChange = "transform";
		wrapper.style.setProperty("--drift", drift + "vw");
		wrapper.style.animation = `drift ${random(MIN_DRIFT_DURATION, MAX_DRIFT_DURATION)}s ease-in-out infinite alternate`;

		// inner element for vertical fall + rotation
		const flake = document.createElement("span");
		flake.className = "snowflake";
		flake.textContent = SNOWFLAKE_CHARS[Math.floor(Math.random() * SNOWFLAKE_CHARS.length)];
		flake.style.display = "block";
		flake.style.color = "#fff";
		flake.style.fontFamily = "\"Courier New\", Courier, monospace";
		flake.style.fontSize = random(MIN_SIZE, MAX_SIZE) + "px";
		flake.style.lineHeight = "1";
		flake.style.opacity = random(0.4, 0.85);
		flake.style.textShadow = "0 0 2px #fff, 0 0 4px #c9a0ff";
		flake.style.animation = `fall ${random(MIN_FALL_DURATION, MAX_FALL_DURATION)}s linear infinite`;
		// stagger initial positions
		flake.style.animationDelay = random(-MAX_FALL_DURATION, 0) + "s";

		wrapper.appendChild(flake);
		container.appendChild(wrapper);
		return { wrapper, flake };
	}

	function init() {
		for (let i = 0; i < TARGET_COUNT; i++) {
			flakes.push(createFlake());
		}
		// recycle flakes when animation ends
		container.addEventListener("animationiteration", recycleFlake);
		container.addEventListener("animationend", recycleFlake);
	}

	function recycleFlake(e) {
		if (!e.target.classList.contains("snowflake")) return;
		const flake = e.target;
		const wrapper = flake.parentElement;
		if (!wrapper) return;

		// reset wrapper (drift)
		const drift = random(-30, 30);
		wrapper.style.left = random(0, 100) + "vw";
		wrapper.style.setProperty("--drift", drift + "vw");
		wrapper.style.animationDuration = random(MIN_DRIFT_DURATION, MAX_DRIFT_DURATION) + "s";

		// reset flake (fall)
		flake.style.fontSize = random(MIN_SIZE, MAX_SIZE) + "px";
		flake.style.opacity = random(0.4, 0.85);
		flake.style.animationDuration = random(MIN_FALL_DURATION, MAX_FALL_DURATION) + "s";
		flake.style.animationDelay = "0s";
		flake.textContent = SNOWFLAKE_CHARS[Math.floor(Math.random() * SNOWFLAKE_CHARS.length)];

		// force reflow to restart animations
		void wrapper.offsetWidth;
		void flake.offsetWidth;
	}

	// start when DOM is ready
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", init);
	} else {
		init();
	}
})();