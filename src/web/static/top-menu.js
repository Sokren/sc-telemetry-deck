// SPDX-License-Identifier: MPL-2.0
// ☰ menu of the top bar: full screen, fold all, Docs, and what works fine (plugins running, new external calls). The
// bar itself only keeps the state of the game, what needs attention, the padlock and ⚙ Options.

/**
 * @param {object} ctx
 * @param {HTMLElement} ctx.button
 * @param {HTMLElement} ctx.menu
 * @param {HTMLElement} ctx.news where the quiet pills go, as rows
 * @param {HTMLElement[]} ctx.pills pills of the bar; a quiet one (`.ok`) is hidden there by style.css
 */
export function createTopMenu({ button, menu, news, pills }) {
	const rows = () => [...menu.querySelectorAll("button, a")].filter((el) => el.offsetParent);
	function show(open) {
		if (open)
			news.replaceChildren(
				...pills
					.filter((p) => !p.hidden && p.classList.contains("ok"))
					.map((p) => {
						const row = document.createElement("button");
						row.type = "button";
						// « 🧩 2 plugins »: the emoji takes the place of the icon.
						const [icon, ...words] = p.textContent.split(" ");
						const mark = document.createElement("i");
						mark.textContent = icon;
						row.append(mark, words.join(" "));
						row.title = p.title;
						row.addEventListener("click", () => p.click());
						return row;
					}),
			);
		menu.hidden = !open;
		button.setAttribute("aria-expanded", String(open));
	}
	button.addEventListener("click", () => {
		show(menu.hidden);
		if (!menu.hidden) rows()[0]?.focus({ focusVisible: false });
	});
	menu.addEventListener("click", (e) => {
		if (e.target.closest("button, a")) show(false);
	});
	document.addEventListener("pointerdown", (e) => {
		if (!menu.hidden && !menu.contains(e.target) && !button.contains(e.target)) show(false);
	});
	menu.parentElement.addEventListener("focusout", (e) => {
		if (e.relatedTarget && !menu.parentElement.contains(e.relatedTarget)) show(false);
	});
	menu.parentElement.addEventListener("keydown", (e) => {
		if (menu.hidden) return;
		const list = rows();
		const at = list.indexOf(document.activeElement);
		if (e.key === "Escape") {
			show(false);
			button.focus();
		} else if (e.key === "ArrowDown") list[(at + 1) % list.length]?.focus();
		else if (e.key === "ArrowUp") list[(at <= 0 ? list.length : at) - 1]?.focus();
		else return;
		e.preventDefault();
	});
}
