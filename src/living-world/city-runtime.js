import { AsyncLocalStorage } from "node:async_hooks";

// One coordinator for the server-owned City jobs. Existing database leases
// and compare-and-swap writes still own state; this layer does not bypass them.
export const CITY_RUNTIME_INTERVALS = Object.freeze({
  focus: 20_000,
  routes: 20_000,
  simulation: 5 * 60_000,
  social: 60_000,
  invitations: 5 * 60_000 + 35_000,
});

export function createCityRuntime({
  jobs, ready=()=>true, now=Date.now,
  setTimer=setTimeout, clearTimer=clearTimeout, report=()=>{},
}={}) {
  const states=new Map(Object.entries(CITY_RUNTIME_INTERVALS).map(([id,every])=>{
    const job=jobs?.[id];
    if(job!==null&&typeof job!=="function")throw new TypeError("Invalid City job: "+id);
    return [id,{job,every,timer:null,work:null,startedAt:null,finishedAt:null,lastPass:null,requested:false}];
  }));
  let active=false,epoch=0,runInOwnerScope;
  function schedule(id,delay,generation){
    const s=states.get(id);
    if(!active||epoch!==generation||!s?.job||s.timer!==null)return;
    const token=runInOwnerScope(setTimer,()=>{
      if(s.timer!==token)return;
      s.timer=null;
      void run(id,generation);
    },delay);
    s.timer=token;
    token?.unref?.();
  }
  async function run(id,generation){
    const s=states.get(id);
    if(!active||generation!==epoch||!s?.job)return;
    if(s.work||!ready()){
      schedule(id,s.every,generation);
      return;
    }
    s.startedAt=now();
    const work=Promise.resolve().then(()=>active&&generation===epoch&&ready()?s.job():undefined);
    s.work=work;
    let failed=false;
    try{await work;}catch{
      failed=true;
      try{report(id);}catch{/* Diagnostics cannot stop the worker. */}
    }finally{
      if(s.work===work)s.work=null;
      if(active&&generation===epoch){
        s.finishedAt=now();
        s.lastPass=failed?"error":"finished";
        const delay=s.requested?0:Math.max(Math.min(5_000,s.every),s.every-(s.finishedAt-s.startedAt));
        s.requested=false;
        schedule(id,delay,generation);
      }
    }
  }
  function wake(id){
    const s=states.get(id);
    if(!active||!s?.job)return false;
    if(s.work){s.requested=true;return true;}
    if(s.timer!==null){clearTimer(s.timer);s.timer=null;}
    schedule(id,0,epoch);
    return true;
  }
  return {
    start(){
      if(active)return;
      active=true;
      // The poller starts the runtime under its singleton lease. Replacing a
      // timer on call/scene close must not capture the short interactive lease.
      runInOwnerScope=AsyncLocalStorage.snapshot();
      const generation=++epoch;
      schedule("focus",0,generation);
      schedule("routes",1_000,generation);
      schedule("simulation",3_000,generation);
      schedule("social",5_000,generation);
      schedule("invitations",CITY_RUNTIME_INTERVALS.invitations,generation);
    },
    stop(){
      active=false;
      epoch++;
      runInOwnerScope=undefined;
      for(const s of states.values()){
        if(s.timer!==null)clearTimer(s.timer);
        s.timer=null;
        s.requested=false;
      }
    },
    wake,
    snapshot(){
      return {active,jobs:[...states].map(([id,s])=>({
        id,intervalMs:s.every,status:!s.job?"disabled":!active?"stopped":s.work?"running":s.lastPass??"waiting",
        startedAt:s.startedAt,finishedAt:s.finishedAt,
      }))};
    },
  };
}
