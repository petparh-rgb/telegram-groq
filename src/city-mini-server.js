import { verifyCityInitData } from "./city-mini-auth.js";
import { cityMiniHtml, cityMiniScript } from "./city-mini-page.js";
import { CITY_LOCATIONS } from "./city-navigation.js";

export function createCityMiniHandler({ botToken, allowedUsers, loadState, isReady = () => true }) {
  const headers = {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; script-src 'self' https://telegram.org; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
  };
  return function handle(request, response, path) {
    if (!["/city-app","/city-app.js","/city-api"].includes(path)) return false;
    const send = (status,type,body) => {
      response.writeHead(status,{...headers,"content-type":type+"; charset=utf-8"});
      response.end(body);
    };
    const json = (status,body) => send(status,"application/json",JSON.stringify(body));
    if(request.method!=="GET"){json(405,{error:"method_not_allowed"});return true;}
    if(path==="/city-app"){send(200,"text/html",cityMiniHtml);return true;}
    if(path==="/city-app.js"){send(200,"application/javascript",cityMiniScript);return true;}
    const userId=verifyCityInitData(request.headers["x-telegram-init-data"],botToken,allowedUsers);
    if(userId===null){json(401,{error:"unauthorized"});return true;}
    if(!isReady()){json(503,{error:"not_ready"});return true;}
    void Promise.resolve().then(()=>loadState(userId)).then(state=>{
      json(200,{
        currentId:state.view.location.id,clock:state.view.clock,paused:Boolean(state.paused),
        locations:CITY_LOCATIONS.map(({id,name,links,description})=>({id,name,links,description})),
        visitors:state.visitors.map(({name,activity})=>({name,activity})),
      });
    }).catch(()=>json(503,{error:"unavailable"}));
    return true;
  };
}
