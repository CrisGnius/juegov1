/* Constructores de la Galaxia (Phaser 3) — versión con assets integrados
   - Usa imágenes y sonidos del pack que te compartí.
   - Estructura esperada:
       /index.html
       /game.js
       /assets/ (bg_hangar.png, avatar_*.png, ship_area.png, chat_window.png, chat_bubble.png,
                 tool_*.png, piece_ok.png, crane.png, hud_panel.png, music.wav, good.wav, bad.wav)
*/

const WIDTH = 2048;
const HEIGHT = 2732;
const CENTER = { x: WIDTH/2, y: HEIGHT/2 };

const COLORS = { GREEN:'GREEN', RED:'RED', BLUE:'BLUE' };
const EVENT  = { RUSH_TURN:'RUSH_TURN', FRUSTRATION:'FRUSTRATION', CHAT_NOISE:'CHAT_NOISE' };
const TOOL   = { PLAN:'PLAN', CHEER:'CHEER', MEGA:'MEGA' };
const STATE  = { INTRO:0, BRIEF:1, PLAY:2, WIN:3, LOSE:4 };

class MainScene extends Phaser.Scene {
  constructor(){ super('main'); }

  preload() {
    // IMÁGENES
    this.load.image('bg',           'assets/bg_hangar.png');
    this.load.image('avatarGreen',  'assets/avatar_green.png');
    this.load.image('avatarRed',    'assets/avatar_red.png');
    this.load.image('avatarBlue',   'assets/avatar_blue.png');
    this.load.image('shipArea',     'assets/ship_area.png');
    this.load.image('chatWindow',   'assets/chat_window.png');
    this.load.image('chatBubble',   'assets/chat_bubble.png');
    this.load.image('toolPlan',     'assets/tool_plan.png');
    this.load.image('toolCheer',    'assets/tool_cheer.png');
    this.load.image('toolMega',     'assets/tool_mega.png');
    this.load.image('pieceOK',      'assets/piece_ok.png');
    this.load.image('crane',        'assets/crane.png');
    this.load.image('hudPanel',     'assets/hud_panel.png');

    // SONIDOS
    this.load.audio('BGM',     'assets/music.wav');
    this.load.audio('sfxGood', 'assets/good.wav');
    this.load.audio('sfxBad',  'assets/bad.wav');
  }

  create() {
    // ===== ESTADO =====
    this.state = STATE.INTRO;
    this.timeLeft = 180; // 3:00
    this.plan = [COLORS.GREEN, COLORS.RED, COLORS.BLUE, COLORS.GREEN, COLORS.RED, COLORS.BLUE];
    this.step = 0;
    this.penalties = 0;
    this.piecesPlaced = 0;
    this.metrics = { respectTurn:0, handledInterruptions:0, cheeredAllies:0, wrongs:0 };

    // ===== FONDO =====
    this.add.image(CENTER.x, CENTER.y, 'bg').setOrigin(0.5);

    // ===== HUD TOP =====
    this.add.image(CENTER.x, 140, 'hudPanel').setOrigin(0.5);
    this.timerText = this.addText(CENTER.x, 140, '03:00', 64, '#FFFFFF').setOrigin(0.5);
    this.objectiveText = this.addText(340, 140, 'Briefing…', 36, '#cfe9ff').setOrigin(0,0.5);
    this.powerText = this.addText(1708, 140, '', 32, '#fff59d').setOrigin(1,0.5).setAlpha(0);

    // ===== ÁREA NAVE Y SLOTS =====
    this.add.image(CENTER.x, 1080, 'shipArea').setOrigin(0.5);
    this.shipSlots = [];
    const baseX = CENTER.x - 520, gap = 190, y = 1080;
    for (let i=0;i<this.plan.length;i++){
      // guía sutil con alpha
      const guide = this.add.image(baseX + i*gap, y, 'pieceOK').setScale(0.6).setAlpha(0.18);
      guide.childPiece = null;
      this.shipSlots.push(guide);
    }

    // ===== AVATARES =====
    this.avatars = {
      GREEN: this.createAvatar(420, 2000, 'avatarGreen', 'Constructor Verde', COLORS.GREEN),
      RED:   this.createAvatar(CENTER.x, 2000, 'avatarRed', 'Constructor Rojo', COLORS.RED),
      BLUE:  this.createAvatar(1628, 2000, 'avatarBlue', 'Constructor Azul', COLORS.BLUE)
    };

    // ===== CHAT =====
    this.chatWindow = this.add.image(1620, 920, 'chatWindow').setOrigin(0.5);
    this.chatNoiseActive = false;
    this.chatMessages = [];

    // ===== HERRAMIENTAS (DRAG) =====
    this.tools = {
      PLAN:  this.createTool(360,  400, 'toolPlan',  'Plano de Turnos 📋', TOOL.PLAN),
      CHEER: this.createTool(680,  400, 'toolCheer', 'Emoji de Ánimo 👍',  TOOL.CHEER),
      MEGA:  this.createTool(1000, 400, 'toolMega',  'Megáfono 📣',        TOOL.MEGA),
    };

    // ===== BOTÓN START =====
    this.btnStart = this.addRoundRect(CENTER.x, 1800, 520, 160, 26, 0x2e7d32).setInteractive({useHandCursor:true});
    this.btnStartText = this.addText(CENTER.x, 1800, 'COMENZAR MISIÓN', 44, '#FFFFFF').setOrigin(0.5);
    this.btnStart.on('pointerdown', ()=> {
      if (this.state===STATE.INTRO || this.state===STATE.BRIEF) this.startMission();
    });

    // ===== TEXTOS GUI BAJOS =====
    this.stepText = this.addText(CENTER.x, 1500, 'Plano: VERDE → ROJO → AZUL…', 44, '#ffffff').setOrigin(0.5);
    this.starsText = this.addText(CENTER.x, 1600, '⭐️⭐️⭐️', 44, '#fff176').setOrigin(0.5);

    // ===== CLICK SOBRE NAVE PARA COLOCAR PIEZA =====
    this.input.on('pointerdown', (p)=>{
      if (this.state!==STATE.PLAY) return;
      // usa bounds de shipArea (aproximamos con rect manual)
      const area = new Phaser.Geom.Rectangle(CENTER.x-600, 1080-350, 1200, 700);
      if (area.contains(p.x, p.y)) this.tryPlacePiece();
    });

    // ===== EVENTOS =====
    this.eventQueue = [];
    this.activeEvent = null;
    this.clock = 0;

    // ===== BRIEFING INICIAL =====
    this.showBriefing();

    // ===== MÚSICA DE FONDO =====
    this.sound.play('BGM', { loop:true, volume:0.25 });
  }

  // ---------- Helpers UI ----------
  addRoundRect(x,y,w,h,r,color){
    // Rect sencillo (Phaser no redondea borde por defecto, pero nos sirve)
    const rect = this.add.rectangle(x,y,w,h,color).setOrigin(0.5);
    rect.setStrokeStyle(4, 0xffffff, 0.12);
    return rect;
  }
  addText(x,y,txt,size,color){
    return this.add.text(x,y,txt,{fontFamily:'Arial, Helvetica, sans-serif', fontSize:`${size}px`, color});
  }
  powerPhrase(text){
    this.powerText.setText(text);
    this.tweens.add({ targets:this.powerText, alpha:1, duration:140, yoyo:false,
      onComplete:()=> this.tweens.add({ targets:this.powerText, alpha:0, duration:1200 }) });
  }
  flash(color=0xffffff, dur=250){
    const f = this.add.rectangle(0,0, WIDTH,HEIGHT, color).setOrigin(0).setAlpha(0);
    this.tweens.add({ targets:f, alpha:0.25, duration:60, yoyo:true, hold:dur, onComplete:()=> f.destroy() });
  }
  fmtTime(s){ const m = Math.floor(s/60), r = Math.floor(s%60); return `${m.toString().padStart(2,'0')}:${r.toString().padStart(2,'0')}`; }

  // ---------- Brief / Start ----------
  showBriefing(){
    this.state = STATE.BRIEF;
    this.objectiveLine('Jefe: "Reglas: 1) Plano manda. 2) Escucha: uno a la vez. 3) Ánimo: nos recargamos."', 0);
    this.objectiveLine('Tienen 3 minutos. Cada error cuesta segundos. ¡Capitán, lidera al equipo!', 1600);
  }
  objectiveLine(text, delay=0){
    this.time.delayedCall(delay, ()=> this.objectiveText.setText(text));
  }
  startMission(){
    this.btnStart.disableInteractive().setAlpha(0.3);
    this.btnStartText.setAlpha(0.3);
    this.state = STATE.PLAY;
    this.timeLeft = 180;
    this.scheduleEvents();
    this.setTurnVisuals();
    this.objectiveText.setText('Plano activo: ¡Sigue el orden y completa la nave "Amistad 1"!');
    this.powerPhrase('¡Uno por uno es más veloz, si escuchamos la misma voz!');
  }

  // ---------- Avatares & Tools ----------
  createAvatar(x,y,texture,label,colorKey){
    const img = this.add.image(x,y,texture).setOrigin(0.5);
    const name = this.addText(x, y+130, label, 30, '#ffffff').setOrigin(0.5,0);
    const avatar = { img, name, x, y, colorKey, state:'IDLE' };
    avatar.setTurn = (on)=>{
      img.setTint(on ? 0x80deea : 0xffffff);
    };
    avatar.setFrustrated = (on)=>{
      avatar.state = on?'FRUSTRATED':'IDLE';
      img.setAlpha(on?0.7:1.0);
      // matiz rojizo sutil si frustrado
      img.setTint(on?0xff9e80:0xffffff);
    };
    avatar.ackPlan = ()=>{
      const b = this.chatBubble(img.x, img.y-120, '💡 ¡Entendido!');
      this.time.delayedCall(900, ()=> b.destroy());
    };
    return avatar;
  }

  createTool(x,y,texture,label,kind){
    const icon = this.add.image(x,y,texture).setOrigin(0.5).setInteractive({ draggable:true, useHandCursor:true });
    const txt  = this.addText(x, y+82, label, 22, '#ffffff').setOrigin(0.5,0);
    icon.kind = kind;
    icon.home = { x, y };
    icon.on('drag', (pointer, dragX, dragY)=> { icon.x=dragX; icon.y=dragY; });
    icon.on('dragend', ()=> {
      const ok = this.tryApplyTool(icon.kind, icon.x, icon.y);
      this.tweens.add({ targets:icon, x:icon.home.x, y:icon.home.y, duration:120 });
      // pequeño feedback si no aplicó
      if (!ok) this.sound.play('sfxBad', { volume:0.18 });
    });
    return { icon, txt };
  }

  // ---------- Chat ----------
  chatBubble(x,y,txt){
    const b = this.add.image(x,y,'chatBubble').setOrigin(0.5);
    const t = this.addText(x,y, txt, 24, '#000000').setOrigin(0.5);
    b.destroy = ()=>{ tryDestroy(b); tryDestroy(t); };
    return b;
    function tryDestroy(o){ o && o.destroy && o.destroy(); }
  }
  spawnChatNoise(){
    this.chatNoiseActive = true;
    this.clearChatNoise();
    const samples = [
      '¡Miren mi sombrero espacial! ✨',
      '¡Tengo hambre de pizza! 🍕',
      '¿Vieron ese cometa? ☄️',
      'Selfie lunar 📸',
      '¿Quién es más rápido? 🚀'
    ];
    const count = 5 + Math.floor(Math.random()*3);
    for (let i=0;i<count;i++){
      const bx = this.chatWindow.x + (Math.random()*220-110);
      const by = this.chatWindow.y + (Math.random()*220-110);
      const b = this.chatBubble(bx,by, samples[i%samples.length]);
      this.chatMessages.push(b);
    }
  }
  clearChatNoise(){
    this.chatNoiseActive = false;
    this.chatMessages.forEach(b=> b && b.destroy());
    this.chatMessages = [];
  }

  // ---------- Turnos / Eventos ----------
  scheduleEvents(){
    this.eventQueue = [];
    let t = 3;
    const types = [EVENT.RUSH_TURN, EVENT.FRUSTRATION, EVENT.CHAT_NOISE, EVENT.RUSH_TURN, EVENT.FRUSTRATION, EVENT.CHAT_NOISE];
    for (let i=0;i<types.length;i++){
      this.eventQueue.push({ at:t, type:types[i], handled:false, expired:false, window:7 });
      t += 12 + Math.floor(Math.random()*6);
    }
    this.clock = 0;
  }
  currentColorTurn(){ return this.plan[this.step]; }
  setTurnVisuals(){
    const turn = this.currentColorTurn();
    this.avatars.GREEN.setTurn(turn===COLORS.GREEN);
    this.avatars.RED.setTurn(turn===COLORS.RED);
    this.avatars.BLUE.setTurn(turn===COLORS.BLUE);
    const label = (turn===COLORS.GREEN?'VERDE':turn===COLORS.RED?'ROJO':'AZUL');
    this.stepText.setText(`Paso ${this.step+1} de ${this.plan.length} • Turno: ${label}`);
  }

  triggerEvent(ev){
    const turn = this.currentColorTurn();
    const whoTurn = (turn===COLORS.GREEN?this.avatars.GREEN:turn===COLORS.RED?this.avatars.RED:this.avatars.BLUE);
    const others = [this.avatars.GREEN, this.avatars.RED, this.avatars.BLUE].filter(a=>a!==whoTurn);

    if (ev.type===EVENT.RUSH_TURN){
      const offender = Phaser.Utils.Array.GetRandom(others);
      offender.state = 'ACTING';
      ev.fx = this.chatBubble(offender.img.x, offender.img.y-120, '☝️ ¡YO, YO!');
      this.objectiveText.setText('Jefe: "¡Usa el Plano 📋 para recordar el orden!"');
    }
    if (ev.type===EVENT.FRUSTRATION){
      whoTurn.setFrustrated(true);
      this.objectiveText.setText('Jefe: "¡Dale apoyo con el Emoji 👍!"');
    }
    if (ev.type===EVENT.CHAT_NOISE){
      this.spawnChatNoise();
      this.objectiveText.setText('Jefe: "Demasiado chat. ¡Megáfono 📣 para enfocar!"');
    }
  }
  resolveEvent(ev){
    if (!ev || ev.handled || ev.expired) return;
    ev.handled = true;
    this.metrics.handledInterruptions++;
    this.flash(0x00c853);
    this.powerPhrase('¡Una charla a la vez, para lograrlo con rapidez!');
    this.sound.play('sfxGood', { volume:0.5 });
  }
  failEvent(ev){
    if (!ev || ev.handled || ev.expired) return;
    ev.expired = true;
    this.metrics.wrongs++;
    this.flash(0xff3d00, 400);
    this.sound.play('sfxBad', { volume:0.5 });

    if (ev.type===EVENT.RUSH_TURN){
      // -10s y “quita pieza errónea”
      this.timeLeft = Math.max(0, this.timeLeft - 10);
      const slot = this.shipSlots[Math.min(this.step, this.shipSlots.length-1)];
      if (!slot.childPiece){
        slot.childPiece = this.add.image(slot.x, slot.y, 'pieceOK').setScale(0.6).setAlpha(1).setTint(0xff8a65);
        this.time.delayedCall(600, ()=>{
          slot.childPiece.destroy(); slot.childPiece = null;
        });
      }
    }
    if (ev.type===EVENT.FRUSTRATION){
      const turn = this.currentColorTurn();
      const who = (turn===COLORS.GREEN?this.avatars.GREEN:turn===COLORS.RED?this.avatars.RED:this.avatars.BLUE);
      who.setFrustrated(false);
    }
    if (ev.type===EVENT.CHAT_NOISE){
      this.clearChatNoise();
    }
  }

  // ---------- Aplicación de herramientas ----------
  tryApplyTool(kind, x, y){
    if (this.state!==STATE.PLAY) return false;

    if (kind===TOOL.PLAN){
      const turn = this.currentColorTurn();
      const offenders = [this.avatars.GREEN, this.avatars.RED, this.avatars.BLUE].filter(a=> a.state==='ACTING' && a.colorKey!==turn);
      for (const a of offenders){
        if (Phaser.Math.Distance.Between(x,y, a.img.x, a.img.y) < 140){
          a.state='IDLE'; a.ackPlan();
          if (this.activeEvent && this.activeEvent.type===EVENT.RUSH_TURN) { this.resolveEvent(this.activeEvent); this.metrics.respectTurn++; }
          return true;
        }
      }
    }

    if (kind===TOOL.CHEER){
      const targets = [this.avatars.GREEN, this.avatars.RED, this.avatars.BLUE].filter(a=> a.state==='FRUSTRATED');
      for (const t of targets){
        if (Phaser.Math.Distance.Between(x,y, t.img.x, t.img.y) < 140){
          t.setFrustrated(false);
          if (this.activeEvent && this.activeEvent.type===EVENT.FRUSTRATION) this.resolveEvent(this.activeEvent);
          this.metrics.cheeredAllies++;
          return true;
        }
      }
    }

    if (kind===TOOL.MEGA){
      const bounds = this.chatWindow.getBounds();
      if (this.chatNoiseActive && bounds.contains(x,y)){
        this.clearChatNoise();
        if (this.activeEvent && this.activeEvent.type===EVENT.CHAT_NOISE) this.resolveEvent(this.activeEvent);
        return true;
      }
    }
    return false;
  }

  // ---------- Colocar pieza en orden ----------
  tryPlacePiece(){
    if (this.step >= this.plan.length) return;
    const turn = this.currentColorTurn();
    const who = (turn===COLORS.GREEN?this.avatars.GREEN:turn===COLORS.RED?this.avatars.RED:this.avatars.BLUE);
    if (who.state==='FRUSTRATED') return;
    if (this.chatNoiseActive) return;
    if (this.activeEvent && this.activeEvent.type===EVENT.RUSH_TURN && !this.activeEvent.handled) return;

    const slot = this.shipSlots[this.step];
    const piece = this.add.image(slot.x, slot.y, 'pieceOK').setScale(0.6).setAlpha(0.0);
    slot.childPiece = piece;
    this.tweens.add({ targets:piece, alpha:1, scale:0.66, duration:200, yoyo:true });

    this.piecesPlaced++;
    this.powerPhrase('¡Un equipo que se apoya, cualquier error lo arrolla!');
    this.sound.play('sfxGood', { volume:0.4 });

    this.step++;
    if (this.step >= this.plan.length){
      this.finishMission(true);
    } else {
      this.setTurnVisuals();
    }
  }

  // ---------- Fin de misión ----------
  calcStars(){
    const score = (this.timeLeft) - (this.penalties*8) + (this.piecesPlaced*2);
    if (score >= 120) return 3;
    if (score >= 60)  return 2;
    return 1;
  }
  finishMission(victory){
    this.state = victory?STATE.WIN:STATE.LOSE;
    this.clearChatNoise();
    if (this.activeEvent && !this.activeEvent.handled) this.activeEvent.expired = true;

    const stars = this.calcStars();
    this.starsText.setText(stars===3?'⭐️⭐️⭐️':stars===2?'⭐️⭐️':'⭐️');

    const msg = victory ? '¡Misión Cumplida, Capitán!' : 'Misión Fallida.';
    const details = `Respetaste tu turno ${this.metrics.respectTurn} veces, manejaste ${this.metrics.handledInterruptions} interrupciones y animaste ${this.metrics.cheeredAllies} veces.`;
    if (this.summaryText) this.summaryText.destroy();
    this.summaryText = this.addText(CENTER.x, 1740, `${msg}\n${details}`, 44, '#ffffff').setOrigin(0.5);
  }

  // ---------- UPDATE ----------
  update(_, delta){
    if (this.state!==STATE.PLAY) {
      if (this.state===STATE.BRIEF) this.timerText.setText('03:00');
      return;
    }

    // Timer
    this.timeLeft -= delta/1000;
    if (this.timeLeft < 0) this.timeLeft = 0;
    this.timerText.setText(this.fmtTime(this.timeLeft));
    if (this.timeLeft<=0){ this.finishMission(false); return; }

    // Eventos
    this.clock += delta/1000;
    if (!this.activeEvent && this.eventQueue.length>0) {
      if (this.clock >= this.eventQueue[0].at){
        this.activeEvent = this.eventQueue.shift();
        this.activeEvent.startedAt = this.clock;
        this.triggerEvent(this.activeEvent);
      }
    }
    if (this.activeEvent){
      const t = this.clock - this.activeEvent.startedAt;
      if (t >= this.activeEvent.window){
        if (!this.activeEvent.handled) this.failEvent(this.activeEvent);
        if (this.activeEvent.type===EVENT.RUSH_TURN && this.activeEvent.fx){ this.activeEvent.fx.destroy(); }
        this.activeEvent = null;
      }
    }
  }
}

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#0b0f1a',
  scene: [MainScene],
};
new Phaser.Game(config);
