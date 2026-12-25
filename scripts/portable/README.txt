SC Telemetry Web {{VERSION}} - portable version / version portable
===================================================================

EN
--
The same web app as sc-telemetry-web-{{VERSION}}.exe, started with the official node.exe
(signed by the OpenJS Foundation), so Windows Smart App Control lets it run.

Start
1. Before extracting: right-click the zip > Properties > tick "Unblock" > OK.
2. Extract the whole folder (right-click > Extract All). Do not run it from inside the zip.
3. Double-click "SC Telemetry Web.cmd". The page opens in your browser;
   otherwise, or after closing it, press Enter in the black window: it reopens the page.
4. Close the black window to stop the app.

If Windows Smart App Control still blocks it
- Right-click "SC Telemetry Web.cmd" > Properties > tick "Unblock" > OK,
  then double-click it again.
- Or open a terminal in this folder (right-click in the folder > Open in Terminal)
  and type:
      .\runtime\node.exe app\server.mjs
- "Port already in use": the app is already running (the exe or another copy).
  Close it first.

Overlays over the game: the program is already here (overlay folder), nothing to install.
In the app: Options > Connections > Choose the overlays. This program is not signed:
Smart App Control may block it. The rest of the app still works.

After a game patch: replace sc_extrait.desc / actions.json in app\data\.


FR
--
La même appli web que sc-telemetry-web-{{VERSION}}.exe, lancée avec le node.exe officiel
(signé par l'OpenJS Foundation) : Windows Smart App Control la laisse donc s'exécuter.

Lancement
1. Avant d'extraire : clic droit sur le zip > Propriétés > cocher « Débloquer » > OK.
2. Extrayez tout le dossier (clic droit > Extraire tout). Ne lancez pas depuis l'intérieur du zip.
3. Double-cliquez sur « SC Telemetry Web.cmd ». La page s'ouvre dans votre navigateur ;
   sinon, ou après l'avoir fermée, appuyez sur Entrée dans la fenêtre noire : elle rouvre la page.
4. Fermez la fenêtre noire pour arrêter l'appli.

Si Windows Smart App Control bloque encore
- Clic droit sur « SC Telemetry Web.cmd » > Propriétés > cocher « Débloquer » > OK,
  puis double-cliquez de nouveau dessus.
- Ou ouvrez un terminal dans ce dossier (clic droit dans le dossier > Ouvrir dans le Terminal)
  et tapez :
      .\runtime\node.exe app\server.mjs
- « Le port est déjà utilisé » : l'appli tourne déjà (l'exe ou une autre copie).
  Fermez-la d'abord.

Overlays par-dessus le jeu : le programme est déjà là (dossier overlay), rien à installer.
Dans l'appli : Options > Connexions > Choisir les overlays. Ce programme n'est pas signé :
Smart App Control peut le bloquer. Le reste de l'appli marche quand même.

Après un patch du jeu : remplacez sc_extrait.desc / actions.json dans app\data\.

Logs / Journaux : %APPDATA%\SC Telemetry Deck\logs (Options > Logs / Journaux).
License / Licence : MPL 2.0 (LICENSE.txt). Third-party software / logiciels tiers : THIRD_PARTY_NOTICES.txt.
Source : https://github.com/Sokren/sc-telemetry-deck
