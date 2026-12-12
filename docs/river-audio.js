// Ambient sounds share one context so muting or leaving silences both layers.
function createRiverAmbience(onChange) {
  const waterVolume=.048;
  let context, recording, foot=0;
  let enabled=false;
  let banks=[],nextMix=0;

  function shoreSounds(){
    if(!context.createStereoPanner)return;
    const noise=context.createBuffer(1,context.sampleRate*6,context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    banks=[-1,1].map(side=>{
      const pan=context.createStereoPanner();
      pan.connect(context.destination);
      function layer(buffer,frequency,rate){
        const source=context.createBufferSource(),gain=context.createGain();
        const filter=context.createBiquadFilter();
        source.buffer=buffer;source.loop=true;source.playbackRate.value=rate;
        source.loopEnd=buffer===recording?riverSounds.waterSeconds:buffer.duration;
        filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.65;
        gain.gain.value=0;
        source.connect(filter);filter.connect(gain);gain.connect(pan);
        source.start(0,side<0?0:2.7);
        return gain.gain;
      }
      return {side,pan:pan.pan,waves:layer(recording,780,1+side*.028),
        wind:layer(noise,230,1+side*.08),leaves:layer(noise,3600,1-side*.12)};
    });
  }
  function listen(eye,yaw,indoors){
    if(!enabled || !recording || context.currentTime<nextMix)return;
    const time=context.currentTime;
    nextMix=time+.08;
    for(const bank of banks){
      const dx=riverShore.bankX(eye.z,bank.side)-eye.x;
      const distance=Math.hypot(dx,eye.y);
      const near=1/(1+(distance/10)**2);
      const breeze=time*.51+bank.side*1.6+eye.z*.047;
      const gust=.51+.27*Math.sin(breeze)+.18*Math.sin(breeze*3.7);
      const shelter=indoors?.45:1;
      bank.pan.setTargetAtTime(.91*Math.cos(yaw)*dx/Math.max(2,distance),time,.11);
      bank.waves.setTargetAtTime(.071*near*shelter,time,.27);
      bank.wind.setTargetAtTime(.019*gust*shelter*(.47+near),time,.4);
      bank.leaves.setTargetAtTime(.012*near*gust**2*shelter,time,.16);
    }
  }

  function prepare() {
    context=new (window.AudioContext || window.webkitAudioContext)();
    context.onstatechange=onChange;
    const bytes=Uint8Array.from(atob(riverSounds.mp3),c=>c.charCodeAt(0));
    context.decodeAudioData(bytes.buffer).then(buffer=>{
      recording=buffer;
      const river=context.createBufferSource();
      river.buffer=recording;
      river.loop=true;
      river.loopEnd=riverSounds.waterSeconds;
      const waterGain=context.createGain();
      waterGain.gain.value=waterVolume;
      river.connect(waterGain);waterGain.connect(context.destination);river.start();
      shoreSounds();
      onChange();
    }).catch(()=>{
      enabled=false;
      recording=null;
      context.close().catch(()=>{});
      context=null;
      onChange();
    });
  }

  function start() {
    if(!window.AudioContext && !window.webkitAudioContext)return;
    enabled=true;
    if(!context)prepare();
    if(context.state!=='running')context.resume().then(onChange,onChange);
    onChange();
  }

  function step(indoors,fast) {
    if(!enabled || context?.state!=='running' || !recording)return;
    const sound=context.createBufferSource(), level=context.createGain();
    sound.buffer=recording;
    sound.playbackRate.value=(indoors?1.02:.97)+Math.random()*.05;
    level.gain.value=(indoors?.065:.082)*(fast?1.08:1);
    sound.connect(level);level.connect(context.destination);
    sound.start(0,riverSounds.firstStep+(foot++%4)*riverSounds.stepSpacing,riverSounds.stepSeconds);
    sound.onended=()=>{sound.disconnect();level.disconnect()};
  }

  function lantern(arrived) {
    if(!enabled || context?.state!=='running')return;
    const now=context.currentTime;
    if(arrived){
      // A single bell with soft, slightly inharmonic overtones.
      for(const [frequency,volume,decay] of [[880,.025,3.6],[1762,.007,2.2],[2650,.003,1]]){
        const tone=context.createOscillator(),level=context.createGain();
        tone.frequency.value=frequency;
        level.gain.setValueAtTime(0,now);
        level.gain.linearRampToValueAtTime(volume,now+.055);
        level.gain.exponentialRampToValueAtTime(.0001,now+decay);
        tone.connect(level);level.connect(context.destination);
        tone.start(now);tone.stop(now+decay);
      }
    }else{
      // Brief folds of paper opening in the breeze.
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.85),context.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      const noise=context.createBufferSource(),paper=context.createBiquadFilter(),level=context.createGain();
      noise.buffer=buffer;
      paper.type='bandpass';
      paper.frequency.setValueAtTime(2700,now);
      paper.frequency.exponentialRampToValueAtTime(960,now+.8);
      level.gain.setValueAtTime(0,now);
      for(const [offset,gain] of [[.06,.036],[.17,.009],[.26,.028],[.53,.006],[.84,0]])
        level.gain.linearRampToValueAtTime(gain,now+offset);
      noise.connect(paper);paper.connect(level);level.connect(context.destination);
      noise.start();
    }
  }

  return {start,step,lantern,listen,get playing(){return enabled && context?.state==='running' && Boolean(recording)},
    pause(){
      enabled=false;
      for(const bank of banks)for(const gain of [bank.leaves,bank.wind,bank.waves]){
        gain.cancelScheduledValues(context.currentTime);
        gain.value=0;
      }
      if(context)context.suspend().then(onChange,onChange);
    }
  };
}
