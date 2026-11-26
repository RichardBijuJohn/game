import Phaser from 'phaser';
import { getSharedAudio } from '../systems/AudioSystem.js';

const palette = {
  ink: 0x090d14,
  panel: 0x121a27,
  border: 0x293449,
  orange: 0xff7147,
  cyan: 0x51e6dd,
  text: '#f4f6fb',
  muted: '#99a6ba',
};

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.audio = getSharedAudio();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());
    this.cameras.main.setBackgroundColor(palette.ink);

    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, palette.ink).setOrigin(0);
    this.drawBackdrop(width, height);

    this.add.text(76, 64, 'DRIFT / LEGENDS', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color: palette.cyan,
      letterSpacing: 4,
    });

    this.add.text(72, 152, 'OWN THE', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '23px',
      fontStyle: 'bold',
      color: palette.muted,
      letterSpacing: 5,
    });
    this.add.text(66, 166, 'NIGHT.', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '104px',
      fontStyle: 'bold',
      color: palette.text,
      letterSpacing: 1,
    });
    this.add.text(76, 285, 'Find your line. Hold the drift. Leave them behind.', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      color: palette.muted,
    });

    const best = Number(localStorage.getItem('drift-legends-best') || 0);
    this.add.rectangle(78, 360, 320, 76, palette.panel)
      .setOrigin(0)
      .setStrokeStyle(1, palette.border);
    this.add.text(98, 377, 'PERSONAL BEST', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: palette.muted,
      letterSpacing: 2,
    });
    this.add.text(98, 395, best ? best.toLocaleString() : '— — —', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '25px',
      fontStyle: 'bold',
      color: palette.text,
    });
    this.add.text(242, 404, 'DRIFT POINTS', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '10px',
      color: palette.cyan,
      letterSpacing: 1,
    });

    this.add.text(80, 490, 'YOUR CAR. YOUR LINE. YOUR LEGEND.', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: palette.muted,
      letterSpacing: 2,
    });
    const button = this.add.rectangle(190, 555, 232, 60, palette.orange)
      .setInteractive({ useHandCursor: true });
    const buttonText = this.add.text(190, 555, 'ENTER GARAGE  →', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '17px',
      fontStyle: 'bold',
      color: '#11131a',
      letterSpacing: 1,
    }).setOrigin(0.5);
    button.on('pointerover', () => {
      button.setFillStyle(0xff906e);
      buttonText.setScale(1.03);
      this.audio.ui();
    });
    button.on('pointerout', () => {
      button.setFillStyle(palette.orange);
      buttonText.setScale(1);
    });
    button.on('pointerdown', () => this.enterGarage());

    const audioLabel = this.add.text(80, 655, this.audio.muted ? 'SOUND OFF' : 'SOUND ON', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
      color: palette.muted,
      letterSpacing: 1,
    }).setInteractive({ useHandCursor: true });
    audioLabel.on('pointerdown', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      audioLabel.setText(this.audio.muted ? 'SOUND OFF' : 'SOUND ON');
      this.audio.ui();
    });

    this.add.text(80, 690, 'WASD / ARROWS  DRIVE    SPACE  DRIFT    SHIFT  NITRO', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '10px',
      color: '#65728a',
      letterSpacing: 1,
    });

    this.drawHeroCar(width, height);
    this.input.keyboard.once('keydown-ENTER', () => this.enterGarage());
  }

  drawBackdrop(width, height) {
    const graphics = this.add.graphics();
    graphics.lineStyle(1, 0x253146, 0.42);
    for (let x = 0; x <= width; x += 64) graphics.lineBetween(x, 0, x, height);
    for (let y = 0; y <= height; y += 64) graphics.lineBetween(0, y, width, y);

    graphics.fillStyle(palette.cyan, 0.035).fillCircle(1000, 340, 300);
    graphics.fillStyle(palette.orange, 0.045).fillCircle(940, 390, 210);

    const road = this.add.graphics();
    road.lineStyle(118, 0x131d29, 0.98);
    road.strokePoints([
      { x: 585, y: 120 },
      { x: 820, y: 120 },
      { x: 1090, y: 290 },
      { x: 1050, y: 540 },
      { x: 870, y: 675 },
    ], false);
    road.lineStyle(2, 0x526279, 0.34);
    road.strokePoints([
      { x: 585, y: 120 },
      { x: 820, y: 120 },
      { x: 1090, y: 290 },
      { x: 1050, y: 540 },
      { x: 870, y: 675 },
    ], false);
    for (let i = 0; i < 36; i += 1) {
      const x = Phaser.Math.Between(500, width - 30);
      const y = Phaser.Math.Between(26, height - 20);
      const dot = this.add.circle(x, y, Phaser.Math.FloatBetween(0.8, 2), i % 4 === 0 ? palette.orange : 0x64748b, 0.45);
      if (i % 3 === 0) {
        this.tweens.add({ targets: dot, alpha: 0.12, duration: Phaser.Math.Between(900, 2200), yoyo: true, repeat: -1 });
      }
    }

    this.add.text(width - 76, 62, 'SEASON 01   /   NIGHT RUN', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '10px',
      color: palette.muted,
      letterSpacing: 2,
    }).setOrigin(1, 0);
  }

  drawHeroCar(width, height) {
    const car = this.add.container(width - 390, 382);
    const glow = this.add.ellipse(0, 45, 490, 180, palette.cyan, 0.06);
    const shadow = this.add.ellipse(0, 8, 360, 116, 0x000000, 0.62);
    const body = this.add.graphics();
    body.fillStyle(0xff7147).fillRoundedRect(-184, -54, 368, 108, 34);
    body.fillStyle(0xffa07f, 0.32).fillRoundedRect(-146, -42, 278, 84, 25);
    body.fillStyle(0x111a26).fillRoundedRect(-64, -43, 150, 86, 27);
    body.fillStyle(0x72d9e7, 0.9).fillRoundedRect(-50, -33, 65, 66, 19);
    body.fillStyle(0x24495b).fillRoundedRect(20, -33, 53, 66, 18);
    body.fillStyle(0x080b10).fillRoundedRect(-140, -67, 82, 16, 5);
    body.fillStyle(0x080b10).fillRoundedRect(64, -67, 82, 16, 5);
    body.fillStyle(0x080b10).fillRoundedRect(-140, 51, 82, 16, 5);
    body.fillStyle(0x080b10).fillRoundedRect(64, 51, 82, 16, 5);
    body.fillStyle(0xf4ffff, 0.95).fillRoundedRect(154, -31, 16, 22, 6);
    body.fillStyle(0xf4ffff, 0.95).fillRoundedRect(154, 9, 16, 22, 6);
    const light = this.add.ellipse(192, 0, 230, 160, palette.orange, 0.12);
    car.add([glow, shadow, light, body]);
    car.setAngle(-7);
    this.tweens.add({ targets: car, y: car.y - 7, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    this.add.text(width - 386, 505, '06  /  BUILT TO SLIDE', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: palette.cyan,
      letterSpacing: 2,
    }).setOrigin(0.5);
    this.add.text(width - 76, height - 28, 'DRIVE FAST. STAY SHARP.', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '10px',
      color: '#65728a',
      letterSpacing: 2,
    }).setOrigin(1, 0.5);
  }

  enterGarage() {
    this.audio.ui();
    this.scene.start('GarageScene');
  }
}
