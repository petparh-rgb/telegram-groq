# 3D gym preview

In the existing fullscreen gym, select **Открыть зал в 3D**. The first release is intentionally a stylized, non-photoreal preview: volumetric furniture, window skyline, and the original procedural Sofia model with idle movement. Touch drag, two-finger pinch and accessible camera buttons orbit real geometry. The sample appearance is separate from the world's visits and does not create encounters, move Max, talk to a model provider, or change story state. Closing the preview disposes the renderer. Reduced-motion mode uses discrete rotations on request, and WebGL2 failure leaves the normal 2D view open.

The five renderer modules are lazy-loaded from exact, same-origin paths. The locked Three.js runtime is MIT-licensed; room and character are originally authored geometry without external textures, third-party accounts or CDN usage. See [Three.js WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer) for the WebGL2 requirement.

Run `pnpm test` and `python scripts/city-browser/gym-smoke.py chromium` after installing Playwright's browser.
