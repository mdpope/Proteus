import fs from 'node:fs';

// Original two-note chime shared with the web/desktop synthesizer.
const rate=44100,duration=.28,count=Math.ceil(rate*duration),bytes=Buffer.alloc(44+count*2);
bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(count*2,40);
for(let index=0;index<count;index++){const time=index/rate;let value=0;for(const [offset,frequency] of [[0,740],[.11,988]]){const t=time-offset;if(t<0||t>.16)continue;const envelope=t<.012?Math.exp(Math.log(.0001)+(Math.log(.08)-Math.log(.0001))*t/.012):t<.15?Math.exp(Math.log(.08)+(Math.log(.0001)-Math.log(.08))*(t-.012)/.138):.0001;value+=Math.sin(2*Math.PI*frequency*t)*envelope;}bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,value))*32767),44+index*2);}
fs.writeFileSync('ios/Proteus/instant-message.wav',bytes);
