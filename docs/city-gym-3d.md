# Memory City — 3D mode

The existing full-screen location has **Открыть в 3D**. The map and room list use the original adjacent movement API; after an authorized move, the chosen display mode reopens at the confirmed destination. Going back to 2D requires no movement.

The physical scene covers the full registered location catalog. Gym geometry was retained; independent procedural factories supply the outdoor districts, living and work areas, and leisure venues, including all their rooms. In-place 3D uses only confirmed co-location, with Max and up to five visitors visible together. The picker can preview any resident's individual model without claiming that the person is at that location. Choosing **Подойти** uses the existing confirmed meeting flow, not a local story shortcut.

Named active residents have differentiated, stylized models; any new resident also receives a deterministic 3D design. These are models, not photoreal likenesses. Nightlife uses solid neutral room geometry and does not display any private scene records in assets.

The renderer and all authored modules are lazy-loaded from exact, same-origin paths. Only generic scene geometry and original procedural model rules are served by the asset paths. No CDN, external runtime generation, new database state, or private photographs. When closed, nodes and renderer resources are disposed, and the WebGL context is released. Reduced-motion mode skips idle and auto-rotation; missing WebGL2 returns to the ordinary view.

Run `pnpm test` and `python scripts/city-browser/gym-smoke.py chromium` after installing Playwright's browser.
