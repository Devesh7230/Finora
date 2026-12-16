import {useEffect,useRef,useState} from 'react';
import {calculate,splitBill,voiceDraft} from '../utils/quickEntry';

const button='rounded-lg border border-hairline px-3 min-h-11 text-sm aria-pressed:bg-accent aria-pressed:text-white';
const field='w-full rounded-lg border border-hairline bg-surface px-3 h-11 text-base';
const panel='rounded-xl bg-paper p-3 space-y-2 text-sm';

export function CalculatorPanel({amount,apply}:{amount:string;apply:(amount:string)=>void}) {
  const [op,setOp]=useState('+');
  const [right,setRight]=useState('');
  const split=op==='Split';
  const result=calculate(amount,op,right);
  const shares=splitBill(amount,right);
  return <section className={panel}>
    <p>Enter the amount above, then choose an operation.</p>
    <div className="grid grid-cols-5 gap-1">
      {['+','−','×','÷','Split'].map(k=><button key={k} type="button" className={button+' px-1'} aria-pressed={op===k}
        onClick={()=>{if(split!==(k==='Split')) setRight('');setOp(k);}}>{k}</button>)}
    </div>
    <label className="block">{split?'People (2–999)':'Second number'}
      <input className={field} value={right} inputMode={split?'numeric':'decimal'} maxLength={15}
        onKeyDown={e=>{if(e.key==='Enter') e.preventDefault();}}
        onChange={e=>setRight(e.target.value)}/>
    </label>
    {split?<>
      {shares.map(g=><button type="button" key={g.amount} className={button+' block w-full'} onClick={()=>apply(g.amount)}>
        {g.people} × ₹{g.amount} · Use ₹{g.amount}
      </button>)}
      {shares.length>0 && <p>Choose your share. Extra paise go to the first group. Only your share will be entered.</p>}
    </>:result && <button type="button" className={button} onClick={()=>{apply(result);setRight('');}}>Use ₹{result}</button>}
    {right && !(split?shares.length:result) && <p role="status">{split?'Each person needs a share of at least ₹0.01. Check the amount and group size.':'Check both numbers. The result must be positive and within the entry limit.'}</p>}
  </section>;
}

interface LocalSpeech {
  processLocally:boolean;
  lang:string;
  start():void;
  abort():void;
  onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
  onerror:(event:{error:string})=>void;
  onend:()=>void;
}
type Engine=new()=>LocalSpeech;
const manual='On-device speech unavailable. Type the amount and description instead.';

export function VoiceEntry({apply}:{apply:(amount:string,title:string)=>void}) {
  const [message,setMessage]=useState('');
  const [text,setText]=useState('');
  const [listening,setListening]=useState(false);
  const active=useRef<LocalSpeech|null>(null);
  const draft=voiceDraft(text);
  function stop(){
    const engine=active.current;
    active.current=null;
    engine?.abort();
  }
  useEffect(()=>{
    function cancel(){
      if(document.hidden){stop();setListening(false);setText('');}
    }
    document.addEventListener('visibilitychange',cancel);
    return ()=>{document.removeEventListener('visibilitychange',cancel);stop();};
  },[]);
  function listen(){
    setText('');
    setMessage('');
    const api=window as Window & {SpeechRecognition?:Engine;webkitSpeechRecognition?:Engine};
    const Recognition=api.SpeechRecognition??api.webkitSpeechRecognition;
    if(!Recognition) return setMessage(manual);
    try {
      const engine=new Recognition();
      if(!('processLocally' in engine)) return setMessage(manual);
      engine.processLocally=true;
      if(!engine.processLocally) return setMessage(manual);
      engine.lang='en-IN';
      active.current=engine;
      engine.onresult=e=>{
        if(active.current===engine) setText(e.results[0][0].transcript);
      };
      engine.onerror=e=>{
        if(active.current===engine) setMessage(e.error==='not-allowed'?'Microphone permission denied. Enter manually.':manual);
      };
      engine.onend=()=>{
        if(active.current===engine){active.current=null;setListening(false);}
      };
      setListening(true);
      engine.start();
    } catch {stop();setListening(false);setMessage(manual);}
  }
  return <section className={panel}>
    <p>On-device English (India). Say “250 for groceries”.</p>
    <button type="button" className={button} onClick={listening?()=>{stop();setListening(false);}:listen}>
      {listening?'Stop listening':'Start listening'}
    </button>
    {message && <p role="status">{message}</p>}
    {text && <div className="space-y-2 break-words">
      <p>Heard “{text}”</p>
      {draft?<button type="button" className={button} onClick={()=>apply(draft.amount,draft.title)}>
        Use ₹{draft.amount} {draft.title}
      </button>:<p>Try again with the amount in digits first, or type the entry.</p>}
      <p>Review the amount, description and category before saving.</p>
    </div>}
  </section>;
}
