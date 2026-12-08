// A short two-note chime; audio policy or OS Focus may suppress playback.
export async function playInstantMessageChime(){
 const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)return false;
 const context=new Audio();try{
  await context.resume();if(context.state!=='running')return false;
  const start=context.currentTime;
  for(const [offset,frequency] of [[0,740],[0.11,988]]){
   const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type='sine';oscillator.frequency.value=frequency;
   gain.gain.setValueAtTime(0.0001,start+offset);gain.gain.exponentialRampToValueAtTime(0.08,start+offset+0.012);gain.gain.exponentialRampToValueAtTime(0.0001,start+offset+0.15);
   oscillator.connect(gain).connect(context.destination);oscillator.start(start+offset);oscillator.stop(start+offset+0.16);
  }
  setTimeout(()=>void context.close().catch(()=>{}),500);return true;
 }catch{await context.close().catch(()=>{});return false;}
}
