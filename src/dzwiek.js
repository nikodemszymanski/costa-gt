/* Local V8 synthesis. Schedule short overlapping buffers against the audio clock. */
(() => {
  "use strict";
  const {random,TAU}=Geo;
  const rate=48000;
  function resonator(f,decay) {
    const r=Math.exp(-1/(rate*decay)), a=2*r*Math.cos(TAU*f/rate), b=r*r, gain=Math.sin(TAU*f/rate);
    let u=0,v=0;
    return x=>{const y=x*gain+a*u-b*v; v=u;u=y;return y;};
  }
  // The race and the trailer share one engine voice and different buffer sinks.
  function motor(makeBuffer){
    const deep=resonator(78,.014),pipe=resonator(158,.008),high=resonator(512,.004),friction=resonator(1370,.002);
    let phase=0,seq=0,hiss=0,rumble=0,rev=18,skid=0,intensity=0;
    const randomValue=random(84085), pulses=[1.1,.71,.97,1.11,.52,.9,.62,.56];
    return (p,wet,rain,gas,n)=>{
      const b=makeBuffer(n), l=b.getChannelData(0),r=b.getChannelData(1);
      for (let i=0;i<n;i++){
        const white=randomValue()-.5, wind=randomValue()-.5;
        hiss+=.197*(white-hiss); rumble+=.026*(wind-rumble);
        rev+=.00086*(16+p.rpm*84+gas*3-rev);
        phase+=rev*4/rate;
        let pulse=0;
        if (phase>=1) {phase-=1;seq=(seq+1)%8;pulse=pulses[seq]+.106*white;}
        const v=pulse+.018*hiss+.014*rumble;
        const engine=.38*deep(v)+.32*pipe(v)+.113*high(pulse)+.12*Math.sin(TAU*(seq+phase)/4);
        const rush=(.14+.32*wet)*p.speed/49;
        skid+=.0015*(Math.min(1,p.slip+Math.abs(p.side)*.032)-skid);
        intensity+=.002*(.234+.132*gas+.026*p.boost-intensity);
        const road=rush*(hiss*.79+rumble*1.92)+skid*.113*friction(white)+p.crash**3*rumble*7;
        const y=Math.tanh(engine*1.6)*intensity+road;
        l[i]=Math.tanh(y+rain*white*.076);r[i]=Math.tanh(y+rain*wind*.076);
      }
      return b;
    };
  }
  class Mixer {
    constructor(){
      this.ctx=new AudioContext();
      this.main=this.ctx.createGain();
      this.main.gain.value=.54;
      this.main.connect(this.ctx.destination);
      this.until=0;this.muted=false;
      this.render=motor(n=>this.ctx.createBuffer(2,n,rate));
    }
    mute(m){this.muted=m;this.main.gain.setTargetAtTime(m?0:.54,this.ctx.currentTime,.01);}
    tone(f,delay=0,len=.139,volume=.092) {
      if(this.muted)return;
      const c=this.ctx, osc=c.createOscillator(), env=c.createGain(),t=c.currentTime+delay;
      osc.type="triangle";osc.frequency.value=f;
      env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(volume,t+.008);
      env.gain.exponentialRampToValueAtTime(.0001,t+len);
      osc.connect(env);env.connect(this.main);osc.start(t);osc.stop(t+len);
    }
    sync(p,condition,gas,race,drive,ahead=.116){
      if(this.muted)return;
      const now=this.ctx.currentTime;
      if(this.until<now)this.until=now+.006;
      while(this.until<now+ahead){
        const source=this.ctx.createBufferSource();
        source.buffer=this.render(p,condition.wet,condition.rain*(CoastTrack.id===3?.12:1),gas,2400);
        source.connect(this.main);source.start(this.until);
        this.until+=.05;
      }
    }
  }
  globalThis.DriveAudio={Mixer,motor};
})();
