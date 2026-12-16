const CACHE_NAME = 'finora-shell-__REVISION__';
const SHELL = /* BUILD_FILES */ [];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL.map(path => new Request(new URL(path, self.registration.scope), {cache: 'reload'}))))

  );
});

self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('finora-shell-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);

  if (request.method !== 'GET' || url.origin !== scopeUrl.origin ||
      !url.pathname.startsWith(scopeUrl.pathname)) return;

  const key = request.mode === 'navigate' ? scopeUrl.href : request;
  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => (await cache.match(key, {ignoreVary: true})) || fetch(request))
  );
});

self.addEventListener('push',event=>{
  event.waitUntil(navigator.locks.request('finora-delivery',async()=>{
    const {at}=event.data?.json()??{};
    const age=Date.now()-at;
    if(!Number.isSafeInteger(at)||age < -60000||age>=900000) return;
    const cache=await caches.open('finora-push-v1');
    const scope=self.registration.scope;
    const plan=await cache.match(scope+'push-plan');
    const last=await cache.match(scope+'last-push');
    if(!plan || !(await plan.json()).includes(at) || (last && Number(await last.text())>=at)) return;
    await self.registration.showNotification('Finora',{
      body:'Open Finora to review your reminders.',tag:'finora-reminder',renotify:true
    });
    await cache.put(scope+'last-push',new Response(String(at)));
  }));
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow(self.registration.scope+'#reminders'));
});
