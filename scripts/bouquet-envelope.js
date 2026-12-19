/**
 * bouquet-envelope.js
 * handles the pixel envelope modal that appears when clicking the bouquet.
 * integrates with Bouquet.onClick system.
 */
(function () {
	const B = window.Bouquet;
	if (!B) return;

	const overlay = document.getElementById("envelope-overlay");
	const yesBtn = document.getElementById("envelope-yes");
	const noBtn = document.getElementById("envelope-no");
	const messageEl = document.getElementById("envelope-message");

	if (!overlay || !yesBtn || !noBtn || !messageEl) return;

	let isOpen = false;
	let lastFocused = null;

	// alternative messages for subsequent opens
	const messages = [
		"hey there!\n\nthis bouquet was made with code and a lot of patience.\nhope it made you smile :)",
		"you clicked again!\n\nmaybe you really like these flowers?\nor maybe you just like clicking things.\neither way, hi again!",
		"third time's the charm.\n\nif you keep clicking, i might run out of things to say.\n...but the bouquet will keep spinning forever.",
		"okay, you got me.\n\nhere's a secret: the snowflakes are just CSS animations.\nand the bouquet? just math and patience.\nbut the smile on your face? that's real.",
		"you're persistent.\n\ni like that.\n\nthanks for spending time here.\nreally, it means a lot."
	];

	function openEnvelope() {
		if (isOpen) return;
		isOpen = true;

		// update message based on click count
		const clickCount = B.state.clicks;
		const msgIndex = Math.min(clickCount - 1, messages.length - 1);
		messageEl.textContent = messages[msgIndex];

		// store last focused element for accessibility
		lastFocused = document.activeElement;

		// show overlay
		overlay.hidden = false;
		// force reflow for transition
		void overlay.offsetWidth;
		overlay.classList.add("open");

		// focus management
		yesBtn.focus();

		// trap focus
		document.addEventListener("keydown", trapFocus);
		document.addEventListener("keydown", handleEscape);
		overlay.addEventListener("click", handleOverlayClick);
		yesBtn.addEventListener("click", handleYes);
		noBtn.addEventListener("click", handleNo);

		// announce to screen readers
		B.say("envelope opened", 2000);
	}

	function closeEnvelope() {
		if (!isOpen) return;
		isOpen = false;

		overlay.classList.remove("open");

		// wait for transition then hide
		setTimeout(() => {
			overlay.hidden = true;
		}, 300);

		// cleanup listeners
		document.removeEventListener("keydown", trapFocus);
		document.removeEventListener("keydown", handleEscape);
		overlay.removeEventListener("click", handleOverlayClick);
		yesBtn.removeEventListener("click", handleYes);
		noBtn.removeEventListener("click", handleNo);

		// restore focus
		if (lastFocused) lastFocused.focus();
	}

	function trapFocus(e) {
		if (e.key !== "Tab") return;
		const focusable = [yesBtn, noBtn];
		const currentIdx = focusable.indexOf(document.activeElement);
		if (currentIdx === -1) return;

		if (e.shiftKey) {
			if (currentIdx === 0) {
				e.preventDefault();
				focusable[focusable.length - 1].focus();
			}
		} else {
			if (currentIdx === focusable.length - 1) {
				e.preventDefault();
				focusable[0].focus();
			}
		}
	}

	function handleEscape(e) {
		if (e.key === "Escape") closeEnvelope();
	}

	function handleOverlayClick(e) {
		if (e.target === overlay) closeEnvelope();
	}

	function handleYes() {
		B.say("yay! 💜", 2000);
		closeEnvelope();
	}

	function handleNo() {
		B.say("that's okay too.", 2000);
		closeEnvelope();
	}

	// register with Bouquet click system
	B.onClick(openEnvelope);
})();