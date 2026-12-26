// SPDX-License-Identifier: MPL-2.0
// Written by scripts/whats-new.mjs from docs/releases/: do not edit (npm run news:build).
export const NEWS = [
	{
		"version": "0.5.6",
		"date": "2026-12-26",
		"en": {
			"summary": "Your cards over the game, tabs and views you can change, and buttons that match the game again.",
			"sections": [
				{
					"kind": "before",
					"blocks": [
						[
							"li",
							"**Your own tools that read the app's API**: its texts are now in English by default, and the browser language is no longer read. Add `?lang=fr` to keep French."
						],
						[
							"li",
							"**VoiceAttack**: import the new profile to drop the “ESP” order, which the game ignores."
						],
						[
							"li",
							"**Views**: a view already made keeps its items. Make a new one from the Xeneon Edge – pilot template to get its new layout."
						]
					]
				},
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Overlays over the game"
						],
						[
							"li",
							"Show a card of a tab, one of your views, one of its sections or a plugin over Star Citizen, on a see-through background."
						],
						[
							"li",
							"**Home** places the overlays, **Insert** hides them. Each one has its place, size, background and content."
						],
						[
							"li",
							"An overlay follows its tab: same content, look and colors, your own changes included."
						],
						[
							"li",
							"While placing, pull a side to close the empty room, or a corner to make everything bigger; one button on each overlay opens its options (original size, background, OBS)."
						],
						[
							"li",
							"Each overlay can be left out of screen captures (OBS, Discord, screenshots), or copied as a link for an OBS Browser source."
						],
						[
							"li",
							"They need the overlay program, already in the portable version (for the exe: `sc-telemetry-overlay-0.5.6.zip`), and the game in **Borderless Window**. The mouse goes through them: their buttons show their state but cannot be clicked."
						],
						[
							"li",
							"The **📖 Guide** button of the overlays window explains step by step how to install them, with a link to a [short video](https://youtube.com/shorts/JdnSEFixclM)."
						],
						[
							"li",
							"A plugin shows its overlay only if you accept it when you turn it on."
						],
						[
							"h",
							"Tabs and views your way"
						],
						[
							"li",
							"The padlock opens the app's own tabs too: move, rename, resize, recolor or remove any item. **↺ Reset** brings the original back."
						],
						[
							"li",
							"**＋ New view** copies any tab, or starts empty with the same look. **⧉ Duplicate** copies a tab or a view."
						],
						[
							"li",
							"Pick your colors for a view, a section or a single item."
						],
						[
							"h",
							"Charged pings"
						],
						[
							"li",
							"Quick Commands has three buttons. A press starts the charge at once, and the game sends the ping when it ends. Set each time in ⚙ Options > Ship, up to 10 seconds."
						],
						[
							"h",
							"Hologram"
						],
						[
							"li",
							"Nine ships redrawn (Defender, Khartu-al, Hornet Mk I, Constellation, Merlin and Archimedes, Blade, Mustang, Sabre, MPUV)."
						],
						[
							"li",
							"A page shows every ship in 3D, without the game: ☰ > Docs, at the top of the app."
						],
						[
							"h",
							"External access under watch"
						],
						[
							"li",
							"After 5 refused calls within 10 minutes, the app pauses the access and tells you."
						],
						[
							"h",
							"Shields and gauges"
						],
						[
							"li",
							"Ships with 1 or 2 shields always show four sides. To see them as the game sends them: ⚙ Options > Ship."
						],
						[
							"li",
							"When the game lowers the max of a gauge, the part out of reach is hatched red."
						],
						[
							"h",
							"Docs page"
						],
						[
							"li",
							"**☰ > Docs**, at the top of the app, gathers the ships in 3D, the API and the guides."
						],
						[
							"h",
							"What's new in the app"
						],
						[
							"li",
							"This text opens by itself the first time you start a new version. Read it again, with the earlier versions, in ⚙ Options > Help > What's new."
						]
					]
				},
				{
					"kind": "changes",
					"blocks": [
						[
							"li",
							"**Lighter top bar**: the full screen of the whole app, Docs and the version move to a new **☰** menu. Plugins and external access are an icon with a number, with their text when something needs your attention."
						],
						[
							"li",
							"**⚙ Options** reorganised: a search field over every tab, a new **Ship** tab for shields, heading, warning lights and charged pings, and one card per setting."
						],
						[
							"li",
							"**Ship** tab redrawn in the style of Character and Quick Commands, with every ship function as a key."
						],
						[
							"li",
							"**Xeneon Edge – pilot** view: a large Ship · Flight screen on the left, and the same sizes in every look, from 1000 pixels wide."
						],
						[
							"li",
							"Views: more modern bars, with one color per resource, and a new Heading arc style."
						],
						[
							"li",
							"State words are the game's own (COUPLED, DEPLOYED…). The coupling tile is lit when COUPLED."
						],
						[
							"li",
							"**ESP** and **Stability** are display only: the game answers OK to their commands and changes nothing."
						],
						[
							"li",
							"Logs of external access and plugins: identical calls take a single line, and those that need your attention are highlighted."
						],
						[
							"li",
							"**About** brought up to date: what the app does with the game and the Internet, credits, license and useful links."
						],
						[
							"li",
							"The app always opens on the **Character** tab."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"The coupling button works again, and decoupled mode says DECOUPLED."
						],
						[
							"li",
							"G-Safe, speed limiter and other flight settings say OFF when they are off, and their buttons work again. Proximity assist says ON even far from any obstacle."
						],
						[
							"li",
							"A ship with no quantum fuel tank shows “—”, no longer 0 % in red."
						],
						[
							"li",
							"In stealth mode, NAV / SCM says STEALTH."
						]
					]
				}
			]
		},
		"fr": {
			"summary": "Tes cartes par-dessus le jeu, des onglets et des vues que tu modifies, et des boutons de nouveau d'accord avec le jeu.",
			"sections": [
				{
					"kind": "before",
					"blocks": [
						[
							"li",
							"**Tes propres outils qui lisent l'API de l'appli** : ses textes sont maintenant en anglais par défaut, et la langue du navigateur n'est plus lue. Ajoute `?lang=fr` pour garder le français."
						],
						[
							"li",
							"**VoiceAttack** : importe le nouveau profil pour retirer l'ordre « ESP », que le jeu ignore."
						],
						[
							"li",
							"**Vues** : une vue déjà créée garde ses cases. Crée-en une nouvelle depuis le modèle Xeneon Edge – pilote pour avoir sa nouvelle disposition."
						]
					]
				},
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Overlays par-dessus le jeu"
						],
						[
							"li",
							"Affiche une carte d'un onglet, une de tes vues, une de ses sections ou un plugin par-dessus Star Citizen, sur un fond transparent."
						],
						[
							"li",
							"**Home** place les overlays, **Inser** les cache. Chacun a sa place, sa taille, son fond et son contenu."
						],
						[
							"li",
							"Un overlay suit son onglet : même contenu, même habillage, mêmes couleurs, tes modifications comprises."
						],
						[
							"li",
							"Pendant le placement, tire un bord pour resserrer les espaces vides, ou un coin pour tout agrandir ; un bouton sur chaque overlay ouvre ses options (taille d'origine, fond, OBS)."
						],
						[
							"li",
							"Chaque overlay peut être retiré des captures d'écran (OBS, Discord, captures Windows), ou copié en lien pour une source Navigateur d'OBS."
						],
						[
							"li",
							"Il faut le programme d'overlay, déjà dans la version portable (pour l'exe : `sc-telemetry-overlay-0.5.6.zip`), et le jeu en **Borderless Window**. La souris les traverse : leurs boutons montrent leur état, mais on ne peut pas cliquer dessus."
						],
						[
							"li",
							"Le bouton **📖 Guide** de la fenêtre des overlays explique l'installation pas à pas, avec un lien vers une [courte vidéo](https://youtube.com/shorts/Bu_Qqabemyw)."
						],
						[
							"li",
							"Un plugin n'affiche son overlay que si tu l'acceptes en l'activant."
						],
						[
							"h",
							"Onglets et vues à ton goût"
						],
						[
							"li",
							"Le cadenas ouvre aussi les onglets de l'appli : déplace, renomme, redimensionne, recolore ou retire chaque élément. **↺ Réinitialiser** remet l'original."
						],
						[
							"li",
							"**＋ Nouvelle vue** copie n'importe quel onglet, ou part d'une vue vide avec la même apparence. **⧉ Dupliquer** copie un onglet ou une vue."
						],
						[
							"li",
							"Choisis tes couleurs pour une vue, une section ou une seule case."
						],
						[
							"h",
							"Pings chargés"
						],
						[
							"li",
							"Quick Commands a trois boutons. Un appui lance la charge tout de suite, et le jeu envoie le ping à la fin. Règle chaque durée dans ⚙ Options > Vaisseau, 10 secondes au plus."
						],
						[
							"h",
							"Hologramme"
						],
						[
							"li",
							"Neuf vaisseaux redessinés (Defender, Khartu-al, Hornet Mk I, Constellation, Merlin et Archimedes, Blade, Mustang, Sabre, MPUV)."
						],
						[
							"li",
							"Une page montre tous les vaisseaux en 3D, sans le jeu : ☰ > Docs, en haut de l'appli."
						],
						[
							"h",
							"Accès externes surveillés"
						],
						[
							"li",
							"Après 5 appels refusés en 10 minutes, l'appli met l'accès en pause et te le signale."
						],
						[
							"h",
							"Boucliers et jauges"
						],
						[
							"li",
							"Les vaisseaux à 1 ou 2 boucliers s'affichent toujours avec 4 côtés. Pour les voir comme le jeu les envoie : ⚙ Options > Vaisseau."
						],
						[
							"li",
							"Quand le jeu baisse le max d'une jauge, la partie hors d'atteinte est hachurée en rouge."
						],
						[
							"h",
							"Page Docs"
						],
						[
							"li",
							"**☰ > Docs**, en haut de l'appli, réunit les vaisseaux en 3D, l'API et les guides."
						],
						[
							"h",
							"Nouveautés dans l'appli"
						],
						[
							"li",
							"Ce texte s'ouvre tout seul au premier démarrage d'une nouvelle version. Relis-le, avec les versions précédentes, dans ⚙ Options > Aide > Nouveautés."
						]
					]
				},
				{
					"kind": "changes",
					"blocks": [
						[
							"li",
							"**Barre du haut allégée** : le plein écran de toute l'appli, Docs et la version passent dans un nouveau menu **☰**. Les plugins et les accès externes sont une icône avec un chiffre, avec leur texte quand quelque chose demande ton attention."
						],
						[
							"li",
							"**⚙ Options** réorganisées : un champ de recherche dans tous les onglets, un nouvel onglet **Vaisseau** pour les boucliers, le cap, les voyants et les pings chargés, et une carte par réglage."
						],
						[
							"li",
							"Onglet **Vaisseau** refait dans le style de Personnage et Quick Commands, avec toutes les fonctions du vaisseau en touches."
						],
						[
							"li",
							"Vue **Xeneon Edge – pilote** : un grand écran Vaisseau · Vol à gauche, et les mêmes dimensions dans tous les habillages, dès 1000 pixels de large."
						],
						[
							"li",
							"Vues : des barres plus modernes, avec une couleur par ressource, et un nouveau style Arc de cap."
						],
						[
							"li",
							"Les mots d'état sont ceux du jeu (COUPLÉ, DÉPLOYÉ…). La case Couplage est allumée en COUPLÉ."
						],
						[
							"li",
							"**ESP** et **Stabilité** sont en affichage seul : le jeu répond OK à leurs commandes sans rien changer."
						],
						[
							"li",
							"Journaux des accès externes et des plugins : les appels identiques tiennent sur une ligne, et ceux qui demandent ton attention sont surlignés."
						],
						[
							"li",
							"**À propos** remis à jour : ce que l'appli fait avec le jeu et Internet, crédits, licence et liens utiles."
						],
						[
							"li",
							"L'appli s'ouvre toujours sur l'onglet **Personnage**."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"Le bouton Couplage marche de nouveau, et le mode découplé indique DÉCOUPLÉ."
						],
						[
							"li",
							"G-Safe, le limiteur et les autres réglages de vol indiquent OFF quand ils sont coupés, et leurs boutons marchent de nouveau. L'assistance de proximité indique ON même loin de tout obstacle."
						],
						[
							"li",
							"Un vaisseau sans réservoir quantique affiche « — », et non plus 0 % en rouge."
						],
						[
							"li",
							"En mode furtif, NAV / SCM indique FURTIF."
						]
					]
				}
			]
		}
	},
	{
		"version": "0.5.5",
		"date": "2026-12-22",
		"en": {
			"summary": "A 3D hologram of your ship, your character's status at a glance, and one tab for plugin settings.",
			"sections": [
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Hologram of your ship"
						],
						[
							"li",
							"The ship you fly shows in 3D in the middle of the shields, in place of the app icon: Instrument panel, **Ship** tab and your views. It takes the colours of your theme."
						],
						[
							"li",
							"Its flame grows with the speed, changes colour with the boost and quantum travel, and goes out when the engines are off."
						],
						[
							"li",
							"Its outline turns to the warning colour when the hull is under 50 %, then the whole ship to the danger colour under 25 %."
						],
						[
							"li",
							"The landing gear unfolds on most ships. The engines of the Cutlass and the Prospector turn down for VTOL, the wings of the Corsair, the Reliant and the Arrow move, and the Arrow's canopy opens."
						],
						[
							"li",
							"Tap the hologram to open it in large on the Instrument panel or in a view, then turn it with the mouse or a finger."
						],
						[
							"li",
							"To get the app icon back: ⚙ Options > Display > « Ship in the middle of the shields »."
						],
						[
							"p",
							"**The ships were made with AI help, from pictures of the ships: there may be mistakes.** 197 ships have a hologram. The other ships and the ground vehicles keep the app icon."
						],
						[
							"h",
							"Character status"
						],
						[
							"li",
							"In the **Character** tab, the badge at the top right says where your character is, with an icon and a colour: on foot, pilot (landed or flying), gunner, crew, seated, EVA, downed (yellow), dead (red), menu open, no character."
						],
						[
							"li",
							"When the air is not breathable, a warning shows next to the badge instead of replacing it: a small orange mark in EVA, where it is normal, a red alert elsewhere."
						],
						[
							"li",
							"The same badge heads the « Who, where, mode » card of your views."
						],
						[
							"li",
							"Automatic view switching uses the same icons, with a pickaxe for Mining and a claw for Salvage."
						],
						[
							"h",
							"Plugin settings"
						],
						[
							"li",
							"One **Plugin settings** tab holds the pages only used to set a plugin up, instead of one tab each. You choose the place of each page in the Plugins window (**Where to show it**)."
						]
					]
				},
				{
					"kind": "changes",
					"blocks": [
						[
							"li",
							"**Character** tab: the Vital signs card has the same background as the other cards."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"A plugin tab no longer stays on « This content is blocked » after the app restarts. It opens again by itself, and says so when the plugin does not answer yet."
						]
					]
				}
			]
		},
		"fr": {
			"summary": "Un hologramme 3D de ton vaisseau, le statut de ton perso d'un coup d'œil et un seul onglet pour régler les plugins.",
			"sections": [
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Hologramme de ton vaisseau"
						],
						[
							"li",
							"Le vaisseau que tu pilotes s'affiche en 3D au centre des boucliers, à la place de l'icône de l'appli : Instrument de bord, onglet **Vaisseau** et tes vues. Il prend les couleurs de ton thème."
						],
						[
							"li",
							"Sa flamme s'allonge avec la vitesse, change de couleur avec le boost et le saut quantique, et s'éteint quand les moteurs sont coupés."
						],
						[
							"li",
							"Son contour prend la couleur d'attention quand la coque passe sous 50 %, puis tout le vaisseau la couleur de danger sous 25 %."
						],
						[
							"li",
							"Le train d'atterrissage se déplie sur la plupart des vaisseaux. Les réacteurs du Cutlass et du Prospector basculent en VTOL, les ailes du Corsair, du Reliant et de l'Arrow bougent, et la verrière de l'Arrow s'ouvre."
						],
						[
							"li",
							"Un appui sur l'hologramme, dans l'Instrument de bord ou dans une vue, l'ouvre en grand ; tourne-le à la souris ou au doigt."
						],
						[
							"li",
							"Pour retrouver l'icône de l'appli : ⚙ Options > Affichage > « Vaisseau au centre des boucliers »."
						],
						[
							"p",
							"**Les vaisseaux ont été faits avec l'aide de l'IA, d'après des images des vaisseaux : il peut y avoir des erreurs.** 197 vaisseaux ont leur hologramme. Les autres vaisseaux et les véhicules terrestres gardent l'icône de l'appli."
						],
						[
							"h",
							"Statut du perso"
						],
						[
							"li",
							"Dans l'onglet **Personnage**, la pastille en haut à droite dit où en est ton perso, avec une icône et une couleur : à pied, pilote (posé ou en vol), mitrailleur, équipage, assis, EVA, à terre (jaune), mort (rouge), menu ouvert, personnage absent."
						],
						[
							"li",
							"Quand l'air est irrespirable, un avertissement s'affiche à côté de la pastille au lieu de la remplacer : un petit repère orange en EVA, où c'est normal, une alerte rouge ailleurs."
						],
						[
							"li",
							"La même pastille apparaît en tête de la carte « Qui, où, mode » de tes vues."
						],
						[
							"li",
							"Le changement de vue automatique prend les mêmes icônes, avec une pioche pour Minage et une pince pour Récupération."
						],
						[
							"h",
							"Réglages des plugins"
						],
						[
							"li",
							"Un seul onglet **Réglages des plugins** réunit les pages qui servent seulement à régler un plugin, au lieu d'un onglet chacune. Tu choisis la place de chaque page dans la fenêtre Plugins (**Où l'afficher**)."
						]
					]
				},
				{
					"kind": "changes",
					"blocks": [
						[
							"li",
							"Onglet **Personnage** : la carte Signes vitaux a le même fond que les autres cartes."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"L'onglet d'un plugin ne reste plus sur « Ce contenu est bloqué » après un redémarrage de l'appli. Il se rouvre tout seul, et le dit quand le plugin ne répond pas encore."
						]
					]
				}
			]
		}
	},
	{
		"version": "0.5.4",
		"date": "2026-12-20",
		"en": {
			"summary": "Full screen on one tab, a pulse like a medical monitor, the health you can still recover, and shield icons.",
			"sections": [
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Full screen on one tab"
						],
						[
							"li",
							"A second full screen button, next to the first one, shows the open tab only, without the header and the tabs. An **Exit** button at the top right (or Esc) leaves it."
						],
						[
							"li",
							"The first button still puts the whole app in full screen."
						],
						[
							"h",
							"Recoverable health"
						],
						[
							"li",
							"When an injury lowers the game's health max, the health dial in the **Character** tab shows it: an orange mark at the max, pale segments up to it (health you can still recover), hatched red segments above it (blocked until the injury is treated), and « MAX 95 % » under HEALTH."
						],
						[
							"li",
							"Health stays on a scale of 100, like in the game."
						],
						[
							"h",
							"Pulse and temperature"
						],
						[
							"li",
							"In the **Character** tab, the pulse shows like a medical monitor: a trace sweeps at the rate sent by the game and the icon beats with it. The number, icon and trace turn orange from 100 bpm and red from 140 bpm. When Windows or the phone asks to reduce motion, the trace stays still."
						],
						[
							"li",
							"The body temperature takes a colour (blue below 35 °C, light blue from 35 to 35.9 °C, orange from 38 to 39.4 °C, red from 39.5 °C), with a small 32 to 42 °C scale that shows where it stands."
						]
					]
				},
				{
					"kind": "changes",
					"blocks": [
						[
							"li",
							"**Shields**: an icon replaces the « Down » word, on the Instrument panel, the Ship tab and your views. A red crossed-out shield when the shields are down, a grey shield when they are switched off (NAV mode or generators off). NAV mode used to show « Down » in red."
						]
					]
				}
			]
		},
		"fr": {
			"summary": "Le plein écran d'un seul onglet, un pouls façon moniteur médical, la santé encore récupérable et des icônes pour les boucliers.",
			"sections": [
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Plein écran d'un onglet"
						],
						[
							"li",
							"Un second bouton plein écran, à côté du premier, n'affiche que l'onglet ouvert, sans l'en-tête ni les onglets. Un bouton **Quitter** en haut à droite (ou Échap) en sort."
						],
						[
							"li",
							"Le premier bouton met toujours toute l'appli en plein écran."
						],
						[
							"h",
							"Santé récupérable"
						],
						[
							"li",
							"Quand une blessure baisse le max de santé du jeu, la jauge Santé de l'onglet **Personnage** le montre : un trait orange au max, des segments pâles jusqu'à lui (santé encore récupérable), des segments hachurés rouge au-dessus (bloqués tant que la blessure n'est pas soignée), et « MAX 95 % » sous SANTÉ."
						],
						[
							"li",
							"La santé reste sur 100, comme dans le jeu."
						],
						[
							"h",
							"Pouls et température"
						],
						[
							"li",
							"Dans l'onglet **Personnage**, le pouls s'affiche comme sur un moniteur médical : un tracé défile au rythme envoyé par le jeu et l'icône bat avec lui. Le chiffre, l'icône et le tracé passent en orange à partir de 100 bpm et en rouge à partir de 140 bpm. Si Windows ou le téléphone demande de réduire les animations, le tracé reste figé."
						],
						[
							"li",
							"La température du corps prend une couleur (bleu sous 35 °C, bleu clair de 35 à 35,9 °C, orange de 38 à 39,4 °C, rouge à partir de 39,5 °C), avec une petite réglette de 32 à 42 °C qui montre où elle se situe."
						]
					]
				},
				{
					"kind": "changes",
					"blocks": [
						[
							"li",
							"**Boucliers** : une icône remplace le mot « Tombés », dans l'Instrument de bord, l'onglet Vaisseau et tes vues. Un bouclier barré rouge quand les boucliers sont tombés, un bouclier gris quand ils sont désactivés (mode Navigation ou générateurs coupés). Avant, le mode Navigation affichait « Tombés » en rouge."
						]
					]
				}
			]
		}
	},
	{
		"version": "0.5.3",
		"date": "2026-12-20",
		"en": {
			"summary": "Foldable cards everywhere, PC included, and a cleaner layout on phones.",
			"sections": [
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Foldable cards"
						],
						[
							"li",
							"Cards fold everywhere, PC included: **⚙ Options > Display > Foldable cards**. By default they fold on a phone or a tablet only."
						],
						[
							"li",
							"A click on a card's title folds it or opens it again. Folded, the card shows its title and a short summary. It works on the Instrument panel, the Ship parts, Character, Quick Commands, the RPG sheet (mission strip and Physiology and environment included) and your own views. Each device keeps its folded cards."
						],
						[
							"li",
							"An **Open all / Fold all** button on the right of the tabs. On a tablet it is an icon next to full screen, so the tabs stay on one line."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"**Health** is read on a fixed scale of 100. After an injury the game lowers the maximum too, so the app showed 100 % while the game showed 95 %."
						],
						[
							"li",
							"On a phone, the RPG sheet shows the **whole balance** (\"6,1 M aUEC\", no longer \"6,1 M…\"). A value too long for its box is written smaller instead of being cut."
						],
						[
							"li",
							"On a phone, during a **quantum jump**: \"Arrival in\" stays inside the ring, the \"Traveling\" badge no longer hides the fold arrow, the destination (or \"No destination selected.\") is shown whole, and the system name is no longer cut in the middle of a word."
						],
						[
							"li",
							"On a phone, the **mission giver** goes on its own line above the mission title instead of covering \"Tracked mission\"."
						]
					]
				}
			]
		},
		"fr": {
			"summary": "Des cartes repliables partout, PC compris, et une mise en page plus propre sur téléphone.",
			"sections": [
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Cartes repliables"
						],
						[
							"li",
							"Les cartes se replient partout, PC compris : **⚙ Options > Affichage > Cartes repliables**. Par défaut, elles se replient seulement sur téléphone et tablette."
						],
						[
							"li",
							"Un clic sur le titre d'une carte la replie ou la rouvre. Repliée, la carte montre son titre et un court résumé. Ça marche dans l'Instrument de bord, les parties du Vaisseau, Personnage, Quick Commands, la Fiche RPG (bandeau de mission et Physiologie et environnement compris) et tes propres vues. Chaque appareil retient ses cartes repliées."
						],
						[
							"li",
							"Un bouton **Tout ouvrir / Tout replier** à droite des onglets. Sur tablette, c'est une icône à côté du plein écran, pour que les onglets tiennent sur une ligne."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"La **santé** est lue sur 100. Après une blessure, le jeu baisse aussi le maximum, et l'appli affichait 100 % quand le jeu affichait 95 %."
						],
						[
							"li",
							"Sur téléphone, la Fiche RPG affiche le **solde en entier** (« 6,1 M aUEC » et non plus « 6,1 M… »). Une valeur trop longue pour sa case est écrite plus petit au lieu d'être coupée."
						],
						[
							"li",
							"Sur téléphone, pendant un **saut quantique** : « Arrivée dans » reste dans le cercle, le badge « En saut » ne cache plus la flèche de repli, la destination (ou « Aucune destination choisie. ») s'affiche en entier, et le nom du système n'est plus coupé au milieu d'un mot."
						],
						[
							"li",
							"Sur téléphone, le **donneur de la mission** passe sur sa propre ligne au-dessus du titre, au lieu de recouvrir « Mission suivie »."
						]
					]
				}
			]
		}
	},
	{
		"version": "0.5.2",
		"date": "2026-12-19",
		"en": {
			"summary": "Warning lights and a Commands card on the Instrument panel, a layout made for phones and tablets, intoxication levels in words, and a guide to write your own plugins.",
			"sections": [
				{
					"kind": "before",
					"blocks": [
						[
							"li",
							"The VoiceAttack file is now named `sc-telemetry-voiceattack-0.5.2.zip` (it was `sc-telemetry-voice-…`). Install it the same way."
						],
						[
							"li",
							"**Opening or closing the doors** is no longer a dangerous action: the phone no longer asks to confirm it, and a plugin allowed to fly can do it. **Unlocking** the doors stays protected."
						]
					]
				},
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Instrument panel"
						],
						[
							"li",
							"**Warning lights** of the ship: power, weapons, thrusters, shields, cooling, quantum, radar, proximity, impact and missile. They are at the top of the tab by default; **⚙ Options > Display** moves them into the Ship card or removes them (kept on each device)."
						],
						[
							"li",
							"A **Commands** card under Functions: ATC, ATC cargo, Flight ready and Eject. **Functions** gains Doors, Locks and Night vision. Functions holds what has a state, Commands what you trigger once."
						],
						[
							"h",
							"Phone and tablet"
						],
						[
							"li",
							"Upright on a phone, the Instrument panel is one readable column: the ring at the top, gauges on the full width, warning lights and functions in 2 columns. Sideways and on a tablet, functions go in 3 columns and commands fit on one row. No name or value is cut, even on a 360 px screen."
						],
						[
							"li",
							"A tap on a card's title folds or opens it. Each device keeps its folded cards. A folded card shows a summary next to its title: warning light alerts, hull, jump time, objectives of the tracked mission or FPS."
						],
						[
							"h",
							"Intoxication"
						],
						[
							"li",
							"Intoxication shows the game's level in words: **Sober**, **Mild**, **Intoxicated** or **Overdose**, instead of a number. Mild is orange, Intoxicated and Overdose are red. The RPG sheet shows an **Overdose** effect."
						],
						[
							"h",
							"Plugins"
						],
						[
							"li",
							"**Write your own plugin**: a guide (`examples/plugins/GUIDE.en.md`, in French in `GUIDE.fr.md`), a small kit (`examples/plugins/kit/sct-plugin-kit.mjs`, MIT licence, with its tests) and a second example, `page-telemetrie`, a plugin with its own page."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"At the game's main menu or while it loads, the top bar shows **Game connected** instead of **Waiting for the game**, and the telemetry setup help button is hidden."
						],
						[
							"li",
							"During a quantum jump, the Navigation card no longer shows the time left twice: it stays in the ring."
						],
						[
							"li",
							"**⚙ Options > Display**: the hint under the Heading buttons no longer touches the buttons."
						]
					]
				}
			]
		},
		"fr": {
			"summary": "Des voyants et une carte Commandes dans l'Instrument de bord, une mise en page pensée pour le téléphone et la tablette, les niveaux d'intoxication en toutes lettres et un guide pour écrire tes propres plugins.",
			"sections": [
				{
					"kind": "before",
					"blocks": [
						[
							"li",
							"Le fichier VoiceAttack s'appelle maintenant `sc-telemetry-voiceattack-0.5.2.zip` (avant : `sc-telemetry-voice-…`). Il s'installe de la même façon."
						],
						[
							"li",
							"**Ouvrir ou fermer les portes** n'est plus une action dangereuse : le téléphone ne demande plus de confirmation, et un plugin qui a le droit de piloter peut le faire. Le **déverrouillage** des portes reste protégé."
						]
					]
				},
				{
					"kind": "new",
					"blocks": [
						[
							"h",
							"Instrument de bord"
						],
						[
							"li",
							"Les **voyants** du vaisseau : puissance, armes, propulseurs, boucliers, refroidissement, quantum, radar, proximité, impact et missile. Ils sont en haut de l'onglet par défaut ; **⚙ Options > Affichage** les met dans la carte Vaisseau ou les enlève (choix gardé sur chaque appareil)."
						],
						[
							"li",
							"Une carte **Commandes** sous Fonctions : ATC, ATC cargo, Prêt au vol et Éjection. **Fonctions** gagne Portes, Verrous et Vision nocturne. Fonctions regroupe ce qui a un état, Commandes ce qui se déclenche une fois."
						],
						[
							"h",
							"Téléphone et tablette"
						],
						[
							"li",
							"En portrait sur un téléphone, l'Instrument de bord tient sur une seule colonne lisible : l'anneau en haut, les jauges sur toute la largeur, les voyants et les fonctions sur 2 colonnes. En paysage et sur une tablette, les fonctions passent sur 3 colonnes et les commandes tiennent sur une ligne. Plus aucun nom ni valeur coupés, même sur un écran de 360 px."
						],
						[
							"li",
							"Un appui sur le titre d'une carte la replie ou l'ouvre. Chaque appareil retient ses cartes repliées. Une carte repliée affiche un résumé à côté de son titre : alertes des voyants, coque, temps de saut, objectifs de la mission suivie ou FPS."
						],
						[
							"h",
							"Intoxication"
						],
						[
							"li",
							"L'intoxication affiche le niveau du jeu en toutes lettres : **Sobre**, **Légère**, **Intoxiqué** ou **Overdose**, et non plus un nombre. Légère est en orange, Intoxiqué et Overdose en rouge. La Fiche RPG montre l'effet **Overdose**."
						],
						[
							"h",
							"Plugins"
						],
						[
							"li",
							"**Écrire ton propre plugin** : un guide (`examples/plugins/GUIDE.fr.md`, en anglais dans `GUIDE.en.md`), un petit kit (`examples/plugins/kit/sct-plugin-kit.mjs`, licence MIT, avec ses tests) et un deuxième exemple, `page-telemetrie`, un plugin avec sa propre page."
						]
					]
				},
				{
					"kind": "fixes",
					"blocks": [
						[
							"li",
							"Au menu principal du jeu ou pendant le chargement, la barre du haut affiche **Jeu connecté** et non plus **En attente du jeu**, et le bouton d'aide à l'activation de la télémétrie disparaît."
						],
						[
							"li",
							"Pendant un saut quantique, la carte Navigation n'affiche plus deux fois le temps restant : il reste dans le cercle."
						],
						[
							"li",
							"**⚙ Options > Affichage** : le texte d'aide sous les boutons du Cap ne touche plus les boutons."
						]
					]
				}
			]
		}
	}
];
