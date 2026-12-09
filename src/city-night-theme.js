/** Night Atlas: presentation-only styles shared by the Telegram and browser City screen. */
export const cityNightTheme = `
#map-panel,#city-map-window{
  --atlas-ink:#08141c;--atlas-panel:#101f2a;--atlas-line:#2b4350;--atlas-dim:#a9bfcc;
  --atlas-accent:#a3eadf;--atlas-route:#ffda8b;--atlas-text:#edf8fb;
}
#map-panel .atlas-hero{min-height:225px;padding:17px 16px 16px;border-color:#41606e;border-radius:20px;box-shadow:0 10px 24px #02070c70;background:#102633;margin:8px 0 15px}
.atlas-hero:before{background-size:cover;background-position:center 45%;opacity:.65}
#map-panel .atlas-hero:after{z-index:-1;background:linear-gradient(100deg,#081722f9 6%,#081722d6 45%,#1026312e 100%),linear-gradient(0deg,#08141def 2%,transparent 90%)}
.atlas-hero-image{position:absolute;inset:0;width:100%;height:100%;z-index:-2;object-fit:cover;opacity:.95}
.atlas-heading{max-width:100%;display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.atlas-kicker,#map-panel .atlas-kicker{font-size:10px;font-weight:800;letter-spacing:.14em;color:var(--atlas-accent);margin:0;text-transform:uppercase}
#map-panel .atlas-hero h2{color:var(--atlas-text);font:650 clamp(25px,7vw,39px)/1.04 system-ui,sans-serif;letter-spacing:-.045em;margin:0;max-width:100%;overflow-wrap:anywhere}
#map-panel .atlas-hero-context{color:#d5e6ed;font-size:12px;max-width:none;margin:0}
.atlas-hero-actions{display:grid;grid-template-columns: minmax(0,1.15fr) minmax(0,1fr);gap:8px;align-items:stretch;margin-top:12px}
#map-panel .atlas-hero-actions button{margin:0;min-height:46px;padding:8px 7px;font-size:12px;font-weight:750;border-radius:12px}
#map-panel #city-location-open{align-self:stretch;background:var(--atlas-accent);border-color:#b9f4e9;color:#11292c}
#map-panel #show-map,#city-map-window #map-scale,#city-map-window #city-map-close{background:#152b37;color:#f2fbff;border:1px solid #426371}
#map-panel .atlas-block .section-head{padding:0 2px;align-items:baseline}
#map-panel .atlas-block .section-head h2,#location-panel h2{font-weight:730;font-size:18px;color:var(--atlas-text)}
.atlas-section-index{color:#8eacbb;letter-spacing:.08em;font-size:10px;font-weight:700}
#map-panel .place{background:#12232e;border-color:#2b4553;min-height:102px}
#map-panel .place.active{border-color:var(--atlas-accent);box-shadow:inset 0 0 0 1px #98e3d33b}
#map-panel .place .card-body strong{color:var(--atlas-text)}
#map-panel .place .card-body small{color:#bed1d9}
#map-panel .place .art:not(.gym,.restaurant,.waterfront){background:linear-gradient(150deg,#25444d,#102631);color:#bae6e1}
#map-panel #location-panel{background:#101f2b;border-color:#2e4856}
#map-panel .tabs button{background:#122633;border-color:#334d5b;color:#b8cbd7}
#map-panel .tabs button[aria-selected="true"]{background:#2b5159;border-color:#9cdbd3;color:#f2fffc;box-shadow:none}
#city-map-window{background:radial-gradient(ellipse at 60% 19%,#213e4b,#08141c 77%);color:var(--atlas-text)}
#city-map-window .city-location-kicker{color:var(--atlas-accent)}
#city-map-window .map-shell{border-color:#385867;border-radius:17px;background:#0d222b}
#city-map-window .legend{display:flex;flex-wrap:wrap;gap:4px 11px;background:#122834;color:#e0edf1;border-top:1px solid #345160;padding:8px 10px}
#city-map-window .legend i{background:var(--atlas-accent)}
#city-map-window .legend span:nth-child(2) i{background:transparent;border:1px solid #fff3cc}
#city-map-window .legend span:nth-child(3) i{background:transparent;border:1px dashed #7ad8c4}
#city-map-window .legend span:nth-child(4) i{border-radius:1px;background:var(--atlas-route)}
#city-map-window #map .road{stroke:#264b59;stroke-width:9;stroke-linecap:round}
#city-map-window #map .lane{stroke:#7897a4;stroke-width:.7;opacity:.65}
#city-map-window #map .route{stroke:#78dccc;stroke-width:1.75;stroke-dasharray:3 4}
#city-map-window #map .planned-route{stroke:var(--atlas-route);stroke-width:3.5;stroke-dasharray:none}
#city-map-window #map .tile{fill:#122e3a;stroke:#4e717d;stroke-width:1}
#city-map-window #map .node.reachable .tile{stroke:#8bd5cd}
#city-map-window #map .node.current .tile{fill:#205261;stroke:var(--atlas-accent);stroke-width:2}
#city-map-window #map .node.selected .tile,#city-map-window #map .node:focus .tile{stroke:#ffe8b5;stroke-width:2}
#city-map-window #map .building{stroke:#d9f3f5}
#city-map-window #map .pin{fill:var(--atlas-accent);stroke:#0d3134}
#city-map-window #map .map-people{fill:#a3d8f8;stroke:#173f55}
#city-map-window #city-map-destinations button{background:#132834;border-color:#3e5969}
#city-map-window #city-map-destinations button[aria-pressed="true"]{background:#354a45;border-color:var(--atlas-route)}
#city-map-window #map{max-height:min(46vh,460px)}
#city-map-window #city-map-route{position:sticky;bottom:0;z-index:2;background:#132834;border-color:#38596a;box-shadow:0 6px 16px #041017a0}
#city-map-window #city-map-route-text{color:#d2e4ed}
#city-map-window #city-map-step{background:var(--atlas-route);border-color:#ffebbe;color:#332316}
#city-map-window #city-map-title{font-size:22px}
#city-map-window .atlas-map-position{color:#deebf2;margin:5px 0 10px;font-size:12px;overflow-wrap:anywhere}
.atlas-map-position strong{color:#9ee7d9}
@media(min-width:700px){#map-panel .atlas-hero{padding:21px 22px;min-height:235px}#map-panel .atlas-hero-actions{max-width:390px}}
@media(max-width:350px){#map-panel .atlas-hero{padding:14px 12px}.atlas-hero-actions{gap:6px}#map-panel .atlas-hero-actions button{font-size:11px}}
`;
