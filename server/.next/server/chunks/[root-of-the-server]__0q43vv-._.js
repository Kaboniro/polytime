module.exports=[54799,(e,t,r)=>{t.exports=e.x("crypto",()=>require("crypto"))},22734,(e,t,r)=>{t.exports=e.x("fs",()=>require("fs"))},70406,(e,t,r)=>{t.exports=e.x("next/dist/compiled/@opentelemetry/api",()=>require("next/dist/compiled/@opentelemetry/api"))},18622,(e,t,r)=>{t.exports=e.x("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js",()=>require("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js"))},20635,(e,t,r)=>{t.exports=e.x("next/dist/server/app-render/action-async-storage.external.js",()=>require("next/dist/server/app-render/action-async-storage.external.js"))},24725,(e,t,r)=>{t.exports=e.x("next/dist/server/app-render/after-task-async-storage.external.js",()=>require("next/dist/server/app-render/after-task-async-storage.external.js"))},56704,(e,t,r)=>{t.exports=e.x("next/dist/server/app-render/work-async-storage.external.js",()=>require("next/dist/server/app-render/work-async-storage.external.js"))},32319,(e,t,r)=>{t.exports=e.x("next/dist/server/app-render/work-unit-async-storage.external.js",()=>require("next/dist/server/app-render/work-unit-async-storage.external.js"))},59043,(e,t,r)=>{t.exports=e.x("next/dist/server/runtime-reacts.external.js",()=>require("next/dist/server/runtime-reacts.external.js"))},93695,(e,t,r)=>{t.exports=e.x("next/dist/shared/lib/no-fallback-error.external.js",()=>require("next/dist/shared/lib/no-fallback-error.external.js"))},81111,(e,t,r)=>{t.exports=e.x("node:stream",()=>require("node:stream"))},14747,(e,t,r)=>{t.exports=e.x("path",()=>require("path"))},81001,e=>{"use strict";var t=e.i(89171),r=e.i(93458),n=e.i(71650),a=e.i(80998),s=e.i(31556);let i=new Set(["events","links"]);async function o(e){let o=await (0,r.cookies)();if(!(0,n.isAdminRequest)(o))return t.NextResponse.json({error:"Not authorized."},{status:401});let{table:l,id:d,action:T}=await e.json();if(!i.has(l))return t.NextResponse.json({error:"Unknown table."},{status:400});if(!["approve","reject","delete","archive","unarchive"].includes(T))return t.NextResponse.json({error:"Unknown action."},{status:400});let u=(0,a.default)();return"delete"===T?u.prepare(`DELETE FROM ${l} WHERE id = ?`).run(d):u.prepare(`UPDATE ${l} SET status = ? WHERE id = ?`).run({approve:"approved",unarchive:"approved",reject:"rejected",archive:"archived"}[T],d),(0,s.pingIndexNow)((0,s.pathsForChange)(l,d)),t.NextResponse.json({ok:!0})}e.s(["POST",0,o])},52491,e=>{"use strict";var t=e.i(47909),r=e.i(74017),n=e.i(96250),a=e.i(59756),s=e.i(61916),i=e.i(74677),o=e.i(69741),l=e.i(16795),d=e.i(87718),T=e.i(95169),u=e.i(47587),E=e.i(66012),c=e.i(70101),p=e.i(26937),N=e.i(10372),h=e.i(93695);e.i(52474);var L=e.i(220);let m=new t.AppRouteRouteModule({definition:{kind:r.RouteKind.APP_ROUTE,page:"/api/admin/moderate/route",pathname:"/api/admin/moderate",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/app/api/admin/moderate/route.js",nextConfigOutput:"standalone",userland:()=>e.r(81001),...{}}),{workAsyncStorage:R,workUnitAsyncStorage:f,serverHooks:A}=m;async function g(e,t,n){n.requestMeta&&(0,a.setRequestMeta)(e,n.requestMeta),m.isDev&&(0,a.addRequestMeta)(e,"devRequestTimingInternalsEnd",process.hrtime.bigint());let R="/api/admin/moderate/route";R=R.replace(/\/index$/,"")||"/";let f=await m.prepare(e,t,{srcPage:R,multiZoneDraftMode:!1});if(!f)return t.statusCode=400,t.end("Bad Request"),null==n.waitUntil||n.waitUntil.call(n,Promise.resolve()),null;let{buildId:A,deploymentId:g,params:v,nextConfig:x,parsedUrl:U,isDraftMode:O,prerenderManifest:_,routerServerContext:I,isOnDemandRevalidate:w,revalidateOnlyGenerated:X,resolvedPathname:y,clientReferenceManifest:S,serverActionsManifest:C}=f,b=(0,o.normalizeAppPath)(R),D=!!(_.dynamicRoutes[b]||_.routes[y]),F=async()=>((null==I?void 0:I.render404)?await I.render404(e,t,U,!1):t.end("This page could not be found"),null);if(D&&!O){let e=!!_.routes[y],t=_.dynamicRoutes[b];if(t&&!1===t.fallback&&!e){if(x.adapterPath)return await F();throw new h.NoFallbackError}}let k=null;!D||m.isDev||O||(k="/index"===(k=y)?"/":k);let P=!0===m.isDev||!D,M=D&&!P;C&&S&&(0,i.setManifestsSingleton)({page:R,clientReferenceManifest:S,serverActionsManifest:C});let q=e.method||"GET",j=(0,s.getTracer)(),G=j.getActiveScopeSpan(),B=!!(null==I?void 0:I.isWrappedByNextServer),H=!!(0,a.getRequestMeta)(e,"minimalMode"),K=(0,a.getRequestMeta)(e,"incrementalCache")||await m.getIncrementalCache(e,x,_,H);null==K||K.resetRequestCache(),globalThis.__incrementalCache=K;let Y={params:v,previewProps:_.preview,renderOpts:{experimental:{authInterrupts:!!x.experimental.authInterrupts,useCacheTimeout:x.experimental.useCacheTimeout},cacheComponents:!!x.cacheComponents,validationLevel:x.experimental.instantInsights.validationLevel,supportsDynamicResponse:P,incrementalCache:K,hmrRefreshHash:(0,a.getRequestMeta)(e,"hmrRefreshHash"),cacheLifeProfiles:x.cacheLife,staticPageGenerationTimeout:x.staticPageGenerationTimeout,waitUntil:n.waitUntil,onClose:e=>{t.on("close",e)},onAfterTaskError:void 0,onInstrumentationRequestError:(t,r,n,a)=>m.onRequestError(e,t,n,a,I)},sharedContext:{buildId:A,deploymentId:g}},$=new l.NodeNextRequest(e),W=new l.NodeNextResponse(t),z=d.NextRequestAdapter.fromNodeNextRequest($,(0,d.signalFromNodeResponse)(t)),V=async({previousCacheEntry:r})=>{try{if(!H&&w&&X&&!r)return t.statusCode=404,t.setHeader("x-nextjs-cache","REVALIDATED"),t.end("This page could not be found"),null;let a=await m.handle(z,Y);e.fetchMetrics=Y.renderOpts.fetchMetrics;let s=Y.renderOpts.pendingWaitUntil;s&&n.waitUntil&&(n.waitUntil(s),s=void 0);let i=Y.renderOpts.collectedTags;if(!D)return await (0,E.sendResponse)($,W,a,s),null;{let e=await a.blob(),t=(0,c.toNodeOutgoingHttpHeaders)(a.headers);i&&(t[N.NEXT_CACHE_TAGS_HEADER]=i),!t["content-type"]&&e.type&&(t["content-type"]=e.type);let r=void 0!==Y.renderOpts.collectedRevalidate&&!(Y.renderOpts.collectedRevalidate>=N.INFINITE_CACHE)&&Y.renderOpts.collectedRevalidate,n=void 0===Y.renderOpts.collectedExpire||Y.renderOpts.collectedExpire>=N.INFINITE_CACHE?!1!==r&&r>0?x.expireTime:void 0:Y.renderOpts.collectedExpire;return{value:{kind:L.CachedRouteKind.APP_ROUTE,status:a.status,body:Buffer.from(await e.arrayBuffer()),headers:t},cacheControl:{revalidate:r,expire:n}}}}catch(t){throw(null==r?void 0:r.isStale)&&await m.onRequestError(e,t,{routerKind:"App Router",routePath:R,routeType:"route",revalidateReason:(0,u.getRevalidateReason)({isStaticGeneration:M,isOnDemandRevalidate:w})},!1,I),t}},J=async(a,i)=>{try{var o,l;let a=await m.handleResponse({req:e,nextConfig:x,cacheKey:k,routeKind:r.RouteKind.APP_ROUTE,isFallback:!1,prerenderManifest:_,isRoutePPREnabled:!1,isOnDemandRevalidate:w,revalidateOnlyGenerated:X,responseGenerator:V,waitUntil:n.waitUntil,isMinimalMode:H});if(!D)return;if((null==a||null==(o=a.value)?void 0:o.kind)!==L.CachedRouteKind.APP_ROUTE)throw Object.defineProperty(Error(`Invariant: app-route received invalid cache entry ${null==a||null==(l=a.value)?void 0:l.kind}`),"__NEXT_ERROR_CODE",{value:"E701",enumerable:!1,configurable:!0});H||t.setHeader("x-nextjs-cache",w?"REVALIDATED":a.isMiss?"MISS":a.isStale?"STALE":"HIT"),O&&t.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let s=(0,c.fromNodeOutgoingHttpHeaders)(a.value.headers);H&&D||s.delete(N.NEXT_CACHE_TAGS_HEADER),!a.cacheControl||t.getHeader("Cache-Control")||s.get("Cache-Control")||s.set("Cache-Control",(0,p.getCacheControlHeader)(a.cacheControl)),await (0,E.sendResponse)($,W,new Response(a.value.body,{headers:s,status:a.value.status||200}));return}catch(t){if(t instanceof h.NoFallbackError||await m.onRequestError(e,t,{routerKind:"App Router",routePath:b,routeType:"route",revalidateReason:(0,u.getRevalidateReason)({isStaticGeneration:M,isOnDemandRevalidate:w})},!1,I),D)throw t;await (0,E.sendResponse)($,W,new Response(null,{status:500}));return}finally{(()=>{if(!a)return;let e=t.statusCode;a.setAttributes({"http.status_code":e,"next.rsc":!1}),e&&e>=500&&(a.setStatus({code:s.SpanStatusCode.ERROR}),a.setAttribute("error.type",e.toString()));let r=j.getRootSpanAttributes();if(!r)return;if(r.get("next.span_type")!==T.BaseServerSpan.handleRequest)return console.warn(`Unexpected root span type '${r.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let n=r.get("next.route")||b,o=`${q} ${n}`;a.setAttributes({"next.route":n,"http.route":n,"next.span_name":o}),a.updateName(o),i&&i!==a&&(i.setAttribute("http.route",n),i.updateName(o))})()}};if(B&&G)await J(G,void 0);else{let t=j.getActiveScopeSpan();await j.withPropagatedContext(e.headers,()=>j.trace(T.BaseServerSpan.handleRequest,{spanName:`${q} ${R}`,kind:s.SpanKind.SERVER,attributes:{"http.method":q,"http.target":e.url}},e=>J(e,t)),void 0,!B)}}e.s(["handler",0,g,"patchFetch",0,function(){return(0,n.patchFetch)({workAsyncStorage:R,workUnitAsyncStorage:f})},"routeModule",0,m,"serverHooks",0,A,"workAsyncStorage",0,R,"workUnitAsyncStorage",0,f])},71650,e=>{"use strict";var t=e.i(54799);let r="cg_admin";function n(e){let r=function(){let e=process.env.ADMIN_SECRET;if(!e)throw Error("ADMIN_SECRET is not set. Add it to .env.local before using admin login.");return e}(),n=t.default.createHmac("sha256",r).update(e).digest("hex");return`${e}.${n}`}let a="cg_admin_pending",s=e=>({httpOnly:!0,sameSite:"lax",secure:!0,path:"/",maxAge:e});e.s(["checkPassword",0,function(e){let r=process.env.ADMIN_PASSWORD;if(!r)throw Error("ADMIN_PASSWORD is not set. Add it to .env.local before using admin login.");return e.length===r.length&&t.default.timingSafeEqual(Buffer.from(e),Buffer.from(r))},"clearedCookie",0,function(){return{name:r,value:"",options:{httpOnly:!0,sameSite:"lax",secure:!0,path:"/",maxAge:0}}},"clearedPendingCookie",0,function(){return{name:a,value:"",options:s(0)}},"isAdminRequest",0,function(e){var a=e.get(r)?.value;if(!a)return!1;let s=a.lastIndexOf(".");if(-1===s)return!1;let i=a.slice(0,s),o=a.slice(s+1),l=n(i).split(".")[1];try{return"admin"===i&&t.default.timingSafeEqual(Buffer.from(o),Buffer.from(l))}catch{return!1}},"makePendingCookie",0,function(e){return{name:a,value:n(`pending:${e}`),options:s(900)}},"makeSessionCookie",0,function(){return{name:r,value:n("admin"),options:{httpOnly:!0,sameSite:"lax",secure:!0,path:"/",maxAge:1209600}}},"readPendingChallenge",0,function(e){let r=e.get(a)?.value;if(!r)return null;let s=r.lastIndexOf(".");if(-1===s)return null;let i=r.slice(0,s),o=r.slice(s+1);try{let e=n(i).split(".")[1];if(!i.startsWith("pending:")||!t.default.timingSafeEqual(Buffer.from(o),Buffer.from(e)))return null}catch{return null}return i.slice(8)}])},80998,e=>{"use strict";let t;var r=e.x("node:sqlite",()=>require("node:sqlite"),!0),n=e.i(14747),a=e.i(22734);let s=n.default.join(process.cwd(),"data");a.default.existsSync(s)||a.default.mkdirSync(s,{recursive:!0});let i=n.default.join(s,"app.db");e.s(["default",0,function(){var e;let n;return t||((t=new r.DatabaseSync(i)).exec("PRAGMA journal_mode = WAL"),(e=t).exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      url TEXT,
      host TEXT,
      category TEXT NOT NULL DEFAULT 'general',
      software TEXT,     -- free text, e.g. "Blender, Substance Painter"
      geography TEXT NOT NULL DEFAULT 'international', -- 'international' | 'region:<slug>' | 'country:<ISO2>' — see lib/geography.js
      participants INTEGER, -- admin-tracked headcount, not self-reported; NULL means unknown, not zero
      event_type TEXT NOT NULL DEFAULT 'event', -- 'event' | 'ongoing' | 'rolling'
      start_date TEXT,   -- ISO date, nullable for 'ongoing'/'rolling' with no fixed date
      end_date TEXT,
      submission_deadline TEXT,
      location TEXT DEFAULT 'online',
      no_ai INTEGER NOT NULL DEFAULT 0, -- 1 = the event prohibits AI-generated work
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected' | 'archived'
      submitted_by TEXT,
      submitter_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- No longer surfaced anywhere in the app (the Winners feature was
    -- removed — the site's focus is events + resources, not a winners
    -- showcase). Left in place, not dropped, only so any rows a prior
    -- install already had aren't destroyed by an update; nothing reads
    -- from or writes to this table anymore.
    CREATE TABLE IF NOT EXISTS winners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artist_name TEXT NOT NULL,
      competition_name TEXT NOT NULL,
      year INTEGER,
      category TEXT NOT NULL DEFAULT 'general',
      piece_title TEXT,
      image_url TEXT,
      portfolio_url TEXT,
      instagram TEXT,
      x_twitter TEXT,
      artstation TEXT,
      other_social TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_by TEXT,
      submitter_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL DEFAULT 'community', -- tool | community | tutorial | asset-library | software | other
      no_ai INTEGER NOT NULL DEFAULT 0, -- 1 = an AI-free resource
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_by TEXT,
      submitter_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- One row per page view, written only for visitors who accepted the
    -- cookie banner (see components/CookieConsent.js) — nothing here is
    -- collected before that. visitor_id is a random id from that consent
    -- cookie, not tied to a real identity. country/region are resolved
    -- server-side from the request's IP at write time (see lib/analytics.js)
    -- and that's *all* that's kept of it — the IP address itself is never
    -- written to the database.
    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      path TEXT NOT NULL,
      referrer_path TEXT,
      country TEXT,
      region TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Background crawler (crawler/daemon.js). One state row (id = 1) that the
    -- daemon heartbeats into and the admin dashboard reads/flags, plus one
    -- row per crawl run. The daemon creates the same tables itself, since it
    -- can start before the web app has opened the database.
    CREATE TABLE IF NOT EXISTS crawler_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      state TEXT NOT NULL DEFAULT 'stopped', -- 'idle' | 'running' | 'stopped'
      paused INTEGER NOT NULL DEFAULT 0,
      run_requested INTEGER NOT NULL DEFAULT 0,
      heartbeat_at TEXT,
      next_run_at TEXT,
      pid INTEGER,
      current_note TEXT
    );
    CREATE TABLE IF NOT EXISTS crawler_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      trigger TEXT NOT NULL DEFAULT 'schedule', -- 'schedule' | 'manual' | 'startup'
      status TEXT NOT NULL DEFAULT 'running',   -- 'running' | 'ok' | 'error'
      pages INTEGER NOT NULL DEFAULT 0,
      searches INTEGER NOT NULL DEFAULT 0,
      candidates INTEGER NOT NULL DEFAULT 0,
      added INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      summary TEXT -- JSON: { found: [...], unreachable: [...] }
    );

    -- Messages from the public Query form (content removal requests,
    -- corrections, questions). Not moderated content: nothing here is ever
    -- shown publicly, it is only for the admin to read and resolve.
    CREATE TABLE IF NOT EXISTS queries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL DEFAULT 'question', -- removal | correction | question | other
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      page_url TEXT,  -- the page/link/event the message is about
      contact TEXT,   -- optional email to reply to
      status TEXT NOT NULL DEFAULT 'open', -- open | resolved
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Second admin login step: one row per emailed sign-in code. Only an HMAC
    -- of the code is kept (never the code itself); see lib/adminLogin.js.
    CREATE TABLE IF NOT EXISTS admin_login_codes (
      id TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      total_attempts INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 1,
      last_sent_at INTEGER NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
    CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_date);
    CREATE INDEX IF NOT EXISTS idx_winners_status ON winners(status);
    CREATE INDEX IF NOT EXISTS idx_links_status ON links(status);
    CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON page_views(visitor_id);
  `),(n=e.prepare("PRAGMA table_info(events)").all()).some(e=>"software"===e.name)||e.exec("ALTER TABLE events ADD COLUMN software TEXT"),n.some(e=>"geography"===e.name)||e.exec("ALTER TABLE events ADD COLUMN geography TEXT NOT NULL DEFAULT 'international'"),n.some(e=>"participants"===e.name)||e.exec("ALTER TABLE events ADD COLUMN participants INTEGER"),n.some(e=>"no_ai"===e.name)||e.exec("ALTER TABLE events ADD COLUMN no_ai INTEGER NOT NULL DEFAULT 0"),e.prepare("PRAGMA table_info(crawler_state)").all().some(e=>"links_next_run_at"===e.name)||e.exec("ALTER TABLE crawler_state ADD COLUMN links_next_run_at TEXT"),e.prepare("PRAGMA table_info(links)").all().some(e=>"no_ai"===e.name)||e.exec("ALTER TABLE links ADD COLUMN no_ai INTEGER NOT NULL DEFAULT 0")),t}])},31556,e=>{"use strict";var t=e.i(80029);let r=()=>{let e=(process.env.INDEXNOW_KEY||"").trim();return/^[A-Za-z0-9-]{8,128}$/.test(e)?e:null};e.s(["indexNowKey",0,r,"pathsForChange",0,function(e,t){return"events"===e?[`/events/${t}`,"/","/competitions","/sitemap.xml"]:["/links"]},"pingIndexNow",0,function(e){let n=r();if(!n||!(0,t.isProductionUrl)())return;let a=[...new Set(e)].map(e=>(0,t.absoluteUrl)(e));fetch("https://api.indexnow.org/indexnow",{method:"POST",headers:{"Content-Type":"application/json; charset=utf-8"},body:JSON.stringify({host:new URL((0,t.siteUrl)()).host,key:n,keyLocation:(0,t.absoluteUrl)("/indexnow.txt"),urlList:a}),signal:AbortSignal.timeout(1e4)}).then(e=>{e.ok||202===e.status||console.warn(`[indexnow] ${e.status} for ${a.length} URL(s)`)}).catch(e=>console.warn("[indexnow] ping failed:",e.message))}])},80029,e=>{"use strict";function t(){return(process.env.SITE_URL||process.env.NEXT_PUBLIC_SITE_URL||"http://localhost:3000").trim().replace(/\/+$/,"")}e.s(["SITE_NAME",0,"PolyTime","SITE_TAGLINE",0,"3D art events, competitions & challenges","absoluteUrl",0,(e="/")=>t()+(e.startsWith("/")?e:"/"+e),"isProductionUrl",0,function(){return!/localhost|127\.0\.0\.1/.test(t())},"siteUrl",0,t])}];

//# sourceMappingURL=%5Broot-of-the-server%5D__0q43vv-._.js.map