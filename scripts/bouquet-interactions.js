/*
 * bouquet-interactions.js
 * the whole bouquet is ONE clickable thing. clicking anywhere on it (not the
 * black background) fires every handler registered with Bouquet.onClick.
 *
 * add an interaction:
 *
 *   Bouquet.onClick((ctx) => {
 *     Bouquet.say("hello");
 *   });
 *
 * ctx = {
 *   count,   // how many times the bouquet has been clicked so far (1 on the first click)
 *   angle,   // current rotation in radians, 0..2pi
 *   event,   // the original click / keypress event
 * }
 *
 * helpers:
 *   Bouquet.say(text, ms)   show a line of text under the bouquet (ms = 0 keeps it up)
 *   Bouquet.kick(speed)     spin faster for a moment, then ease back (radians/second)
 *   Bouquet.pulse()         flash + a quick swell
 *   Bouquet.spin            { angle, speed, base }  change .base to change the resting speed
 *   Bouquet.state           { clicks }  put your own progress/flags here
 *
 * every click already does a kick + pulse; handlers run after that.
 */
(function () {
	const B = window.Bouquet;
	const canvas = B.canvas;
	const caption = document.getElementById("caption");
	const tooltip = document.getElementById("flower-tooltip");
	if (!canvas) return;

	const TAU = Math.PI * 2;
	const handlers = [];
	B.state = { clicks: 0 };
	B.onClick = (fn) => handlers.push(fn);

	// ---- helpers -------------------------------------------------------------

	B.kick = (speed = 2.4) => {
		B.spin.speed = Math.max(B.spin.speed, speed);
	};

	B.pulse = () => {
		B.fx.pulse = 1;
		canvas.classList.remove("flash");
		void canvas.offsetWidth; // restart the css animation
		canvas.classList.add("flash");
	};
	canvas.addEventListener("animationend", () => canvas.classList.remove("flash"));

	let captionTimer;
	B.say = (text, ms = 3000) => {
		caption.textContent = text;
		caption.classList.add("show");
		clearTimeout(captionTimer);
		if (ms) captionTimer = setTimeout(() => caption.classList.remove("show"), ms);
	};
	// ---- flower tooltip ------------------------------------------------------
	let tooltipTimer = null;

	function showFlowerTooltip(clientX, clientY) {
		if (!tooltip) return;
		const info = B.labelAt(clientX, clientY);
		// only show for actual flowers, not stems/leaves/wrap/ribbon
		if (!info || !info.isFlower) {
			hideFlowerTooltip();
			return;
		}
		// label in lowercase as requested
		tooltip.textContent = info.label.toLowerCase();
		tooltip.hidden = false;
		// position near cursor, slightly offset
		tooltip.style.left = clientX + 18 + "px";
		tooltip.style.top = clientY - 32 + "px";
		// force reflow then show
		void tooltip.offsetWidth;
		tooltip.classList.add("show");
	}

	function hideFlowerTooltip() {
		if (!tooltip) return;
		tooltip.classList.remove("show");
		// wait for transition then hide
		clearTimeout(tooltipTimer);
		tooltipTimer = setTimeout(() => {
			tooltip.hidden = true;
		}, 150);
	}


	// ---- pointer + keyboard --------------------------------------------------

	function fire(event) {
		B.state.clicks++;
		B.kick();
		B.pulse();
		const ctx = {
			count: B.state.clicks,
			angle: ((B.spin.angle % TAU) + TAU) % TAU,
			event,
		};
		handlers.forEach((fn) => fn(ctx));
	}

	function setHover(on) {
		canvas.classList.toggle("hover", on);
		canvas.style.cursor = on ? "pointer" : "default";
	}

	canvas.addEventListener("pointermove", (e) => {
		setHover(B.hitTest(e.clientX, e.clientY));
		showFlowerTooltip(e.clientX, e.clientY);
	});
	canvas.addEventListener("pointerleave", () => {
		setHover(false);
		hideFlowerTooltip();
	});
	canvas.addEventListener("click", (e) => {
		if (B.hitTest(e.clientX, e.clientY)) fire(e);
	});
	canvas.addEventListener("keydown", (e) => {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			fire(e);
		}
	});

	// ---- your interactions go below this line --------------------------------
	// example (uncomment to try):
	// B.onClick((ctx) => B.say("click number " + ctx.count));
})();
