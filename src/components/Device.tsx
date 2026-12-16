import {useEffect,useLayoutEffect,useRef,useState,type FormEvent} from 'react';
import {install,usePwa} from '../pwa';
import {makePin} from '../utils/protection';
import {enrolDevice} from '../utils/deviceAuth';
import {useScreenLock} from '../useScreenLock';
export {useScreenLock};

const field='w-full bg-paper rounded-lg p-3 border border-hairline text-ink';
const button='rounded-lg bg-accent px-4 py-3 text-white text-sm';
const card='bg-surface border border-hairline rounded-xl p-5 space-y-3 text-sm';
const hint='text-xs text-ink-muted leading-relaxed';

type Lock=ReturnType<typeof useScreenLock>;
export function PinScreen({lock}:{lock:Lock}) {
  const controller=useRef(new AbortController());
  const dialog=useRef<HTMLDialogElement>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useLayoutEffect(()=>{
    controller.current=new AbortController();
    const node=dialog.current!;
    node.showModal();
    return ()=>{controller.current.abort();node.close();};
  },[]);
  async function attempt(pin:string|null) {
    setBusy(true);
    setError('');
    const fallback='Device verification unavailable or cancelled. Use your Finora PIN.';
    try {
      if(!await lock.unlock(pin,controller.current.signal))
        setError(pin===null?fallback:'Incorrect PIN. Try again.');
    } catch {setError(pin===null?fallback:'Unable to verify the PIN in this browser.');}
    finally {setBusy(false);}
  }
  function unlock(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=e.currentTarget;
    const pin=String(new FormData(form).get('pin'));
    form.reset();
    if(!busy && !lock.remaining) void attempt(pin);
  }
  return <dialog ref={dialog} aria-label="Finora locked" onCancel={e=>e.preventDefault()}
    className="m-auto w-80 bg-paper text-ink backdrop:bg-paper">
    <form onSubmit={unlock} className="p-5 space-y-4 text-center">
      <img src={import.meta.env.BASE_URL+'finora-192.png'} alt="" className="mx-auto w-16"/>
      <h1 className="text-2xl font-display">Finora locked</h1>
      {lock.device && (lock.available ?
        <button type="button" className={button} disabled={busy} onClick={()=>attempt(null)}>Unlock with device</button> :
        <p className={hint}>Device verification unavailable. Use your Finora PIN.</p>)}
      <label className="block" htmlFor="unlock-pin">Finora PIN</label>
      <input id="unlock-pin" disabled={busy||!!lock.remaining} className={field} type="password" name="pin" aria-label="PIN" autoComplete="off" inputMode="numeric" maxLength={8} required/>
      {lock.remaining ? <p role="alert">Try your PIN again in {lock.remaining}s.</p> : error && <p role="alert">{error}</p>}
      <button disabled={busy||!!lock.remaining} className={button}>Unlock</button>
    </form>
  </dialog>;
}

export function DeviceSettings({lock}:{lock:Lock}) {
  const app=usePwa();
  const [changing,setChanging]=useState(false);
  const [delay,setDelay]=useState(lock.delay);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [persistent,setPersistent]=useState<boolean>();
  const [storageMessage,setStorageMessage]=useState('');
  useEffect(()=>{navigator.storage?.persisted?.().then(setPersistent).catch(()=>{});},[]);
  async function requestStorage() {
    try {
      const ok=await navigator.storage.persist();
      setPersistent(ok);
      setStorageMessage(ok?'':'The browser did not grant persistence. Keep regular backups.');
    } catch {setStorageMessage('Persistence is unavailable in this browser.');}
  }
  async function configure(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=e.currentTarget;
    const data=new FormData(form);
    const pin=String(data.get('pin'));
    const task=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    if(busy || lock.remaining || !task) return;
    setBusy(true);
    setMessage('');
    try {
      if(lock.record && !await lock.checkPin(pin)) return setMessage('Incorrect PIN.');
      const config=JSON.parse(lock.record??'{}');
      if(task==='remove') {
        lock.change(null);
        setDelay(60);
        setMessage('Screen lock removed.');
      } else if(task==='delay') {
        lock.change(JSON.stringify({...config,delay}));
        setMessage('Lock timing saved.');
      } else if(task==='enableDevice') {
        const device=await enrolDevice();
        lock.change(JSON.stringify({...config,device}));
        setMessage('Device unlock enabled.');
      } else if(task==='removeDevice') {
        lock.change(JSON.stringify({...config,device:undefined}));
        setMessage('Device unlock removed from Finora.');
      } else if(task==='pin') {
        const next=lock.record?String(data.get('next')):pin;
        if(next!==data.get('confirm')) return setMessage('PINs do not match.');
        if(lock.record && next===pin) return setMessage('Choose a different PIN.');
        const fresh=JSON.parse(await makePin(next));
        lock.change(JSON.stringify({...config,...fresh}));
        setChanging(false);
        setMessage(lock.record?'PIN changed.':'Screen lock enabled.');
      }
    } catch {setMessage(task==='enableDevice'?'Device setup cancelled or unavailable. Your PIN still works.':'Unable to update screen lock. Check browser storage access.');}
    finally {form.reset();setBusy(false);}
  }
  return <div className="grid gap-4 md:grid-cols-2 items-start">
    <section className={card}>
      <h2 className="font-display text-lg font-semibold">Finora on Android</h2>
      {app.installed ? <p>Installed on this device.</p> : <>
        {app.prompt && <button className={button} onClick={install}>Install Finora</button>}
        <p>Open Finora in Chrome, tap ⋮ and choose Add to Home screen, then Install. Open the app once online before using it offline.</p>
      </>}
      <p className={hint}>{app.online?'Online':'Offline'} · {app.ready?'Offline files ready':'Offline files not confirmed'}</p>
      {app.error && <p>{app.error}</p>}
      <hr className="border-hairline"/>
      <h3 className="font-semibold">Device storage</h3>
      <p className={hint}>Ask the browser to keep Finora’s data when space runs low. Clearing site data still removes it. Save a separate backup.</p>
      {persistent ? <p>Persistent storage granted</p> :
        typeof navigator.storage?.persist==='function' ? <button className={button} onClick={requestStorage}>Request persistent storage</button> : <p>Unavailable in this browser</p>}
      {storageMessage && <p role="status">{storageMessage}</p>}
    </section>
    <section className={card}>
      <h2 className="font-display text-lg font-semibold">Screen lock</h2>
      <p className={hint}>Locks on launch and after your chosen time in the background. Browser data stays unencrypted. Back up first and keep your PIN safe. There is no PIN recovery.</p>
      <form key={lock.record??'setup'} className="space-y-3" onSubmit={configure}>
        <fieldset className="space-y-3" disabled={busy||!!lock.remaining||lock.locked}>
          <label className="block">{lock.record?'Current PIN':'New PIN (4–8 digits)'}
            <input type="password" className={field} pattern="[0-9]{4,8}" name="pin" inputMode="numeric" autoComplete="off" required/>
          </label>
          {lock.record && <p className={hint}>Enter your current PIN to confirm any lock setting. Five incorrect attempts pause PIN entry for 30 seconds.</p>}
          {changing && <label className="block">New PIN (4–8 digits)
            <input type="password" name="next" className={field} pattern="[0-9]{4,8}" required inputMode="numeric" autoComplete="off"/>
          </label>}
          {!lock.record || changing ? <>
            <label className="block">Confirm PIN
              <input className={field} type="password" name="confirm" inputMode="numeric" autoComplete="off" required/>
            </label>
            <button value="pin" className={button}>{changing?'Save new PIN':'Enable PIN'}</button>
            {changing && <button type="button" className="px-3" onClick={()=>setChanging(false)}>Cancel</button>}
          </> : <>
            <button type="submit" hidden disabled/>
            <div className="flex justify-between">
              <button type="button" className="underline" onClick={()=>{setChanging(true);setMessage('');}}>Change PIN</button>
              <button value="remove" className="text-carmine p-2">Remove PIN</button>
            </div>
            <label className="block">Lock after leaving Finora
              <select className={field} value={delay} onChange={e=>setDelay(Number(e.target.value))}>
                <option value={0}>Immediately</option><option value={30}>30 seconds</option>
                <option value={60}>1 minute</option><option value={300}>5 minutes</option><option value={900}>15 minutes</option>
              </select>
            </label>
            <button className={button} value="delay">Save lock timing</button>
            <h3 className="font-semibold">Device unlock</h3>
            <p className={hint}>Your device may offer fingerprint, face or screen PIN. Keep your Finora PIN as a fallback. Removing the link here leaves the passkey in your device’s password manager.</p>
            {lock.device ? <button className={button} value="removeDevice">Remove device unlock</button> :
              lock.available ? <button className={button} value="enableDevice">Enable device unlock</button> :
              <p className={hint}>Device verification unavailable in this browser.</p>}
          </>}
        </fieldset>
      </form>
      {lock.remaining ? <p role="alert">Try your PIN again in {lock.remaining}s.</p> : message && <p role="status">{message}</p>}
      <hr className="border-hairline"/>
      <label className="flex gap-2"><input type="checkbox" checked={lock.privatePreviews} onChange={e=>{
        try {lock.preview(e.target.checked);} catch {setMessage('Unable to save preview settings.');}
      }}/>Private notification previews</label>
      <p className={hint}>Hide reminder details and automatic payment pop-ups. Open the bell to review and confirm payments.</p>
    </section>
  </div>;
}

export function PasswordForm({decrypt,onSubmit,onCancel}:{decrypt:boolean,onSubmit:(password:string)=>Promise<void>,onCancel:()=>void}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const password=String(data.get('password'));
    if(!decrypt && password!==data.get('confirm')) return setError('Passwords do not match.');
    setBusy(true);
    try { await onSubmit(password); }
    catch { setError(decrypt?'Incorrect password or damaged backup.':'Could not encrypt this backup. Try again in a secure browser.'); }
    finally {setBusy(false);}
  }
  return <form onSubmit={submit} className="space-y-3 text-sm">
    <p className={hint}>{decrypt?'Enter the password used for this file.':'Use at least 12 characters. Keep the password separately. A lost password cannot be recovered.'}</p>
    <label className="block">Backup password
      <input className={field} name="password" type="password" autoComplete={decrypt?'current-password':'new-password'} minLength={decrypt?1:12} required/>
    </label>
    {!decrypt && <label className="block">Confirm password<input className={field} type="password" name="confirm" autoComplete="new-password" required/></label>}
    {error && <p role="alert">{error}</p>}
    <button className={button} disabled={busy}>{busy?'Working…':decrypt?'Decrypt backup':'Download encrypted backup'}</button>
    <button type="button" disabled={busy} onClick={onCancel} className="ml-3">Cancel</button>
  </form>;
}
