/* MELKINO Firebase Sync Loader
   مرحله پایه اتصال Firestore: داده‌های مهم localStorage را در کالکشن melkino_kv سینک می‌کند.
   این فایل برای نسخه تست/لانچ اولیه است؛ در نسخه نهایی باید با Firebase Auth و Security Rules سخت‌گیرانه جایگزین شود.
*/
(function(){
  'use strict';

  const MIRROR_KEYS = new Set([
    'melkino_admin_plans_v2',
    'melkino_settings',
    'melkino_runtime_settings',
    'melkino_property_form_options',
    'melkino_non_subscription_services',
    'melkino_sales_terms',
    'melkino_global_announcements',
    'melkino_codes',
    'melkino_users',
    'melkino_properties',
    'melkino_agency_pages',
    'melkino_marketers',
    'melkino_marketer_daily_assignments',
    'melkino_marketer_daily_reports',
    'melkino_staff_employees',
    'melkino_staff_call_logs',
    'melkino_support_tickets',
    'melkino_online_chats',
    'melkino_service_requests',
    'melkino_system_change_history',
    'melkino_assignment_statuses',
    'melkino_security_events'
  ]);

  const NEVER_SYNC_PREFIXES = [
    'mk_seen_ann_',
    'mkx_seen_',
    'firebase:',
    'firestore:'
  ];

  const NEVER_SYNC_KEYS = new Set([
    'melkino_user',
    'melkino_admin_session',
    'melkino_auth_session',
    'melkino_staff_session',
    'melkino_staff_user',
    'melkino_marketer_user',
    'melkino_last_activity',
    'melkino_login_failures',
    'melkino_selected_photos',
    'melkino_selected_pin',
    'melkino_announcement_dismissed_at',
    'adminLoggedIn',
    'isAdmin'
  ]);

  const META_PREFIX = 'mk_cloud_ts__';
  const PROJECT_ID = 'melkino-app-a4727';
  const COLLECTION = 'melkino_kv';
  const rawSet = Storage.prototype.setItem;
  const rawRemove = Storage.prototype.removeItem;
  const rawGet = Storage.prototype.getItem;
  const queue = [];

  let api = null;
  let signedUser = null;
  let bootPulled = false;
  let flushing = false;

  window.MELKINO_FIREBASE = {
    projectId: PROJECT_ID,
    collection: COLLECTION,
    ready: false,
    mode: 'starting',
    lastError: '',
    keys: Array.from(MIRROR_KEYS),
    flush: flushQueue,
    pull: pullAll
  };

  function shouldSync(key){
    key = String(key || '');
    if(!key || NEVER_SYNC_KEYS.has(key)) return false;
    if(NEVER_SYNC_PREFIXES.some(p => key.startsWith(p))) return false;
    return MIRROR_KEYS.has(key);
  }

  function enc(key){
    try{
      return btoa(unescape(encodeURIComponent(key))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    }catch(e){
      return encodeURIComponent(key).replace(/%/g,'_');
    }
  }

  function metaKey(key){ return META_PREFIX + key; }

  function setLocalFromCloud(key, value, ts){
    try{
      rawSet.call(localStorage, key, String(value ?? ''));
      rawSet.call(localStorage, metaKey(key), String(ts || Date.now()));
    }catch(e){}
  }

  function enqueueSet(key, value){
    if(!shouldSync(key)) return;
    const ts = Date.now();
    try{ rawSet.call(localStorage, metaKey(key), String(ts)); }catch(e){}
    queue.push({type:'set', key:String(key), value:String(value ?? ''), ts});
    scheduleFlush();
  }

  function enqueueRemove(key){
    if(!shouldSync(key)) return;
    const ts = Date.now();
    queue.push({type:'remove', key:String(key), value:null, ts});
    scheduleFlush();
  }

  Storage.prototype.setItem = function(key, value){
    const result = rawSet.apply(this, arguments);
    if(this === localStorage) enqueueSet(key, value);
    return result;
  };

  Storage.prototype.removeItem = function(key){
    const result = rawRemove.apply(this, arguments);
    if(this === localStorage) enqueueRemove(key);
    return result;
  };

  function scheduleFlush(){
    if(!api || !signedUser) return;
    clearTimeout(window.__mkCloudFlushTimer);
    window.__mkCloudFlushTimer = setTimeout(flushQueue, 250);
  }

  async function flushQueue(){
    if(flushing || !api || !signedUser || !queue.length) return;
    flushing = true;
    window.MELKINO_FIREBASE.mode = 'syncing';
    try{
      const batch = queue.splice(0, queue.length);
      const lastByKey = new Map();
      batch.forEach(item => lastByKey.set(item.key, item));
      for(const item of lastByKey.values()){
        const ref = api.doc(api.db, COLLECTION, enc(item.key));
        await api.setDoc(ref, {
          key: item.key,
          value: item.value,
          deleted: item.type === 'remove',
          updatedAtMs: item.ts,
          updatedAt: api.serverTimestamp(),
          source: 'web-localStorage-bridge'
        }, { merge: true });
      }
      window.MELKINO_FIREBASE.mode = 'ready';
    }catch(err){
      window.MELKINO_FIREBASE.lastError = err && err.message ? err.message : String(err);
      window.MELKINO_FIREBASE.mode = 'error';
      // برگردان به صف تا بعداً دوباره امتحان شود.
      // برای جلوگیری از تکرار بی‌نهایت، فقط وضعیت خطا ثبت می‌شود.
      console.warn('MELKINO Firebase sync failed:', err);
    }finally{
      flushing = false;
    }
  }

  async function pullOne(key){
    const ref = api.doc(api.db, COLLECTION, enc(key));
    const snap = await api.getDoc(ref);
    if(!snap.exists()) return false;
    const data = snap.data() || {};
    if(data.deleted) return false;
    const remoteTs = Number(data.updatedAtMs || 0);
    const localTs = Number(rawGet.call(localStorage, metaKey(key)) || 0);
    const localVal = rawGet.call(localStorage, key);
    if(localVal === null || remoteTs > localTs){
      setLocalFromCloud(key, data.value || '', remoteTs);
      return true;
    }
    return false;
  }

  async function pullAll(){
    if(!api || !signedUser) return false;
    let changed = false;
    window.MELKINO_FIREBASE.mode = 'pulling';
    try{
      for(const key of MIRROR_KEYS){
        changed = (await pullOne(key)) || changed;
      }
      bootPulled = true;
      window.MELKINO_FIREBASE.ready = true;
      window.MELKINO_FIREBASE.mode = 'ready';
      try{ window.dispatchEvent(new CustomEvent('melkino:firebase-ready', { detail: { changed } })); }catch(e){}
      return changed;
    }catch(err){
      window.MELKINO_FIREBASE.lastError = err && err.message ? err.message : String(err);
      window.MELKINO_FIREBASE.mode = 'error';
      console.warn('MELKINO Firebase pull failed:', err);
      return false;
    }
  }

  function pushExistingLocalKeys(){
    for(const key of MIRROR_KEYS){
      try{
        const val = rawGet.call(localStorage, key);
        if(val !== null) enqueueSet(key, val);
      }catch(e){}
    }
  }

  import('./melkino-firebase.js').then(mod => {
    api = mod;
    window.MELKINO_FIREBASE.mode = 'authenticating';
    return api.signInAnonymously(api.auth).catch(err => {
      // اگر Anonymous Auth فعال نباشد، اتصال Firestore برای نوشتن کار نمی‌کند.
      window.MELKINO_FIREBASE.lastError = err && err.message ? err.message : String(err);
      window.MELKINO_FIREBASE.mode = 'auth-error';
      throw err;
    });
  }).then(() => {
    api.onAuthStateChanged(api.auth, async user => {
      if(!user) return;
      signedUser = user;
      window.MELKINO_FIREBASE.uid = user.uid;
      if(!bootPulled){
        await pullAll();
        pushExistingLocalKeys();
        flushQueue();
      }
    });
  }).catch(err => {
    window.MELKINO_FIREBASE.lastError = err && err.message ? err.message : String(err);
    console.warn('MELKINO Firebase bootstrap failed:', err);
  });
})();
