# Design canvas generator

Builds the boards on the GritHouse design canvas from shared tokens and components (`lib.js`), one module per canvas page.

    node build.js <out-root> [<current canvas.json>] [--only=foundations,phase1,phase2,phase3]

Writes `<out-root>/project/*.dc.html` and `canvas.json`, keeping the positions of boards already on the canvas. Publish the written files to the canvas afterwards. Keep `lib.js` colours in step with `.claude/skills/grithouse-design/tokens.css`.
